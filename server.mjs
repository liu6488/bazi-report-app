// 知命 · 本地排盘 —— 零依赖 HTTP 服务
// 表单收生辰/性别/出生地/现居地，排盘后生成白话解读（Markdown + HTML）。

import http from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { resolvePlace } from './places.mjs';
import { buildChart } from './chart.mjs';
import { buildPlainReading } from './plain-reading.mjs';
import { buildMarkdown, renderReportHtml } from './report-doc.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENGINE = path.join(__dirname, 'engine');
const OUT_DIR = path.join(__dirname, 'outputs');
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 3788);

function runScript(script, args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(ENGINE, 'scripts', script), ...args], {
      cwd: ENGINE,
      env: { ...process.env },
      windowsHide: true,
    });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('error', (err) => resolve({ code: -1, stdout, stderr: stderr + String(err) }));
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

// 农历 -> 公历日期（返回 YYYY-MM-DD）；引擎按立春分界，日期取正午为代表
async function lunarToSolar(y, m, d, leap) {
  const lunarArg = `${y}-${m}-${d}${leap ? ' 闰' : ''}`;
  const r = await runScript('lunar.mjs', ['--lunar', lunarArg]);
  if (r.code !== 0) return { ok: false, reason: `农历转换失败：${r.stderr.trim() || '日期可能不存在'}` };
  const match = r.stdout.match(/公历：\*\*(\d{4}-\d{2}-\d{2})\*\*/);
  if (!match) return { ok: false, reason: '农历转换未返回公历日期' };
  return { ok: true, date: match[1] };
}

function safeStamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function slugName(name) {
  return String(name || '命主').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 20) || '命主';
}

function json(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}

async function handleReport(req, res) {
  let raw = '';
  req.on('data', (chunk) => {
    raw += chunk;
    if (raw.length > 64 * 1024) req.destroy();
  });
  req.on('end', async () => {
    try {
      const body = JSON.parse(raw || '{}');
      const { name, gender, calendarType, year, month, day, hour, minute, birthplace, currentCity } = body;

      if (!['男', '女'].includes(gender)) return json(res, 400, { error: '性别须为男或女' });
      if (!['solar', 'lunar'].includes(calendarType)) return json(res, 400, { error: '历法须为阳历或农历' });
      const y = Number(year), mo = Number(month), da = Number(day);
      const hh = Number(hour), mi = Number(minute || 0);
      if (![y, mo, da, hh, mi].every(Number.isFinite)) return json(res, 400, { error: '日期时间须为数字' });
      if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || da < 1 || da > 31 || hh < 0 || hh > 23 || mi < 0 || mi > 59) {
        return json(res, 400, { error: '日期时间超出范围' });
      }

      const geo = resolvePlace(birthplace);
      if (!geo.ok) return json(res, 400, { error: geo.reason });

      let solarDate = `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
      if (calendarType === 'lunar') {
        const conv = await lunarToSolar(y, mo, da, false);
        if (!conv.ok) return json(res, 400, { error: conv.reason });
        solarDate = conv.date;
      }

      const time = `${solarDate} ${String(hh).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
      await mkdir(OUT_DIR, { recursive: true });
      const stamp = safeStamp();

      let chart;
      try {
        chart = buildChart({ time, gender, longitude: geo.longitude });
      } catch (err) {
        return json(res, 500, { error: `排盘失败：${String(err.message || err)}` });
      }
      const plain = buildPlainReading(chart);

      const displayName = slugName(name);
      const base = `知命-${displayName}-${stamp}`;
      const htmlPath = path.join(OUT_DIR, `${base}.html`);
      const mdPath = path.join(OUT_DIR, `${base}.md`);
      const docInput = {
        name: displayName,
        gender,
        solarDate,
        birthplace: geo.label,
        currentCity: String(currentCity || '').trim(),
        chart,
        plain,
      };
      const markdown = buildMarkdown(docInput);
      const html = renderReportHtml(docInput);
      await writeFile(mdPath, markdown, 'utf8');
      await writeFile(htmlPath, html, 'utf8');

      return json(res, 200, {
        name: displayName,
        gender,
        calendarType,
        inputDate: body.dateText || `${y}-${mo}-${da} ${hh}:${mi}`,
        solarDate,
        birthplace: geo.label,
        placeNote: geo.note || '',
        currentCity: docInput.currentCity,
        htmlUrl: `/outputs/${encodeURIComponent(path.basename(htmlPath))}`,
        mdUrl: `/outputs/${encodeURIComponent(path.basename(mdPath))}`,
        markdown,
        chart: {
          stdTimeText: chart.stdTimeText,
          usedTimeText: chart.usedTimeText,
          shichen: chart.shichen,
          lunarText: chart.lunarText,
          correction: chart.correction,
          startYunText: chart.startYunText,
          pillars: chart.pillars,
          dayGan: chart.dayGan,
          dayZhi: chart.dayZhi,
          dayWuxing: chart.dayWuxing,
          strengthLabel: chart.strengthLabel,
          xi: chart.xi,
          ji: chart.ji,
          tiaoHou: chart.tiaoHou,
          season: chart.season,
          monthZhi: chart.monthZhi,
          geju: chart.geju,
          counts: chart.counts,
          shensha: chart.shensha,
          xunKong: chart.xunKong,
          xunKongHits: chart.xunKongHits,
          currentDayunIndex: chart.currentDayunIndex,
        },
        plain: {
          summary: plain.summary,
          dims: plain.dims,
          year: plain.year,
          dayunList: plain.dayunList,
        },
      });
    } catch (err) {
      return json(res, 500, { error: `服务异常：${String(err)}` });
    }
  });
}

async function serveStatic(res, filePath, contentType) {
  if (!existsSync(filePath)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const data = await readFile(filePath);
  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': data.length,
    'Cache-Control': 'no-cache',
  });
  res.end(data);
}

// 通用 public 静态服务：支持 /vendor/vue.global.prod.js 等任意前端资源
const STATIC_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

function servePublic(res, pathname) {
  let rel;
  try {
    rel = decodeURIComponent(pathname === '/' ? '/index.html' : pathname);
  } catch {
    res.writeHead(400); res.end('Bad path'); return;
  }
  const ext = path.extname(rel).toLowerCase();
  if (!STATIC_TYPES[ext]) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const filePath = path.resolve(PUBLIC_DIR, '.' + rel);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  return serveStatic(res, filePath, STATIC_TYPES[ext]);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (req.method === 'POST' && url.pathname === '/api/report') {
    return handleReport(req, res);
  }
  if (req.method === 'GET' && url.pathname.startsWith('/outputs/')) {
    const file = decodeURIComponent(url.pathname.slice('/outputs/'.length));
    if (file.includes('..') || file.includes('/') || file.includes('\\')) {
      res.writeHead(400); res.end('Bad path'); return;
    }
    const filePath = path.join(OUT_DIR, file);
    const ct = file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8';
    return serveStatic(res, filePath, ct);
  }
  if (req.method === 'GET') {
    return servePublic(res, url.pathname);
  }
  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not found');
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(`\n端口 ${PORT} 已被占用。\n`);
    console.error('处理方式（任选其一）：');
    console.error('  1. 关掉占用该端口的旧进程（PowerShell）：');
    console.error(`     Get-NetTCPConnection -LocalPort ${PORT} | Select-Object OwningProcess`);
    console.error('     Stop-Process -Id <上面查到的PID>');
    console.error('  2. 换个端口启动：');
    console.error(`     PORT=4000 node server.mjs   (Windows cmd 用: set PORT=4000 && node server.mjs)`);
    console.error('');
    process.exit(1);
  }
  console.error('服务启动失败：', err);
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`知命已启动： http://localhost:${PORT}`);
  console.log(`报告输出目录： ${OUT_DIR}`);
});
