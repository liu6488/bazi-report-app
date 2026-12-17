// 传统命理符号的自研加权分数示例：按大运与流年干支计算模型内部数值；--html 出 SVG 曲线图。
// 分数、曲线、峰谷只描述公式输出，不预测财富、收入、现实事件或行动时机。
//
// 打分模型（本包自撰，可解释加权，非古籍定论）：
//   基准 50 → 财星透干/支藏加减 → 食伤生财加减 → 喜忌加减 → 身能否担财 → 比劫夺财 → 冲财星之根
//
// 依赖内置于 vendor/，用相对路径引用，安装后无需 npm install。

import { Solar } from '../vendor/lunar-typescript/dist/index.mjs';
import { parseDateTime, formatDateTime, toTrueSolarTime } from './trueSolarTime.mjs';
import { resolveCityLongitude } from './cityLongitude.mjs';
import { writeFileSync } from 'node:fs';
import { strength, xiYong, caiScore, caiRootZhi, KE, GAN_WUXING, scoreLevel } from './mingli.mjs';

function parseArgs(argv) {
  const map = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) { map[key] = next; i++; }
      else map[key] = 'true';
    }
  }
  if (!map.time) throw new Error('缺少参数 --time "YYYY-MM-DD HH:mm"');
  const g = map.gender ?? '男';
  let longitude;
  if (map.longitude) {
    longitude = resolveCityLongitude(map.longitude);
    if (longitude === undefined) throw new Error(`无法识别地点：${map.longitude}`);
  }
  return {
    time: map.time,
    gender: g === '女' || g === '0' ? 0 : 1,
    sect: map.sect === '1' ? 1 : 2,
    longitude,
    dayunCount: map.count ? Number.parseInt(map.count, 10) : 8,
    liunianCount: map.liunian ? Number.parseInt(map.liunian, 10) : 10,
    liunianAll: map.liunian === undefined, // 不给 --liunian 就列出全部流年
    html: map.html,
    name: map.name,
  };
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 档位配色：旺偏红（中国传统"涨为红"），弱偏蓝 */
const LEVEL_COLOR = { 旺: '#c9563f', 偏旺: '#c98b3f', 平: '#a89f8d', 偏弱: '#6b8fa8', 弱: '#5b8fc3' };

function renderHtml(r) {
  const pts = r.points;
  const n = pts.length;
  if (!n) return '<p>无数据</p>';
  const W = 940, H = 420;
  const PL = 46, PR = 18, PT = 30, PB = 62;
  const iw = W - PL - PR;
  const ih = H - PT - PB;
  const x0 = +pts[0].year;
  const x1 = +pts[n - 1].year;
  const px = (year) => PL + ((year - x0) / Math.max(1, x1 - x0)) * iw;
  const py = (v) => PT + ih - (v / 100) * ih;

  // 档位色带
  const bands = [
    [70, 100, '旺', '#c9563f'], [58, 70, '偏旺', '#c9563f'],
    [45, 58, '平', '#a89f8d'], [33, 45, '偏弱', '#5b8fc3'], [0, 33, '弱', '#5b8fc3'],
  ];
  const bandSvg = bands.map(([lo, hi, name, color]) =>
    `<rect x="${PL}" y="${py(hi).toFixed(1)}" width="${iw}" height="${(py(lo) - py(hi)).toFixed(1)}" fill="${color}" opacity="0.06"/>`
    + `<text x="${PL + 4}" y="${(py(hi) + 12).toFixed(1)}" font-size="10" fill="${color}" opacity="0.75">${name} ${lo}</text>`
  ).join('');

  const gridY = [0, 25, 50, 75, 100].map((v) =>
    `<line x1="${PL}" y1="${py(v).toFixed(1)}" x2="${PL + iw}" y2="${py(v).toFixed(1)}" stroke="#3a2f1f" stroke-width="1"/>`
    + `<text x="${PL - 8}" y="${(py(v) + 3.5).toFixed(1)}" font-size="10" fill="#8a8272" text-anchor="end">${v}</text>`
  ).join('');

  // 大运分段
  const dayunMarks = r.dayun.filter((d) => d.ganzhi).map((d) => {
    const x = px(+d.year.split(' → ')[0]);
    return `<line x1="${x.toFixed(1)}" y1="${PT}" x2="${x.toFixed(1)}" y2="${PT + ih}" stroke="#5a4b32" stroke-dasharray="2 3"/>`
      + `<text x="${(x + 4).toFixed(1)}" y="${PT + 12}" font-size="10" fill="#b08d4f">${esc(d.ganzhi)}</text>`;
  }).join('');

  const line = pts.map((p) => `${px(+p.year).toFixed(1)},${py(p.score).toFixed(1)}`).join(' ');
  const area = `${px(+pts[0].year).toFixed(1)},${py(0).toFixed(1)} ${line} ${px(+pts[n - 1].year).toFixed(1)},${py(0).toFixed(1)}`;

  const dots = pts.map((p) =>
    `<circle cx="${px(+p.year).toFixed(1)}" cy="${py(p.score).toFixed(1)}" r="2.2" fill="#f3d99c" opacity="0.85"/>`
  ).join('');

  const marks = [
    ...r.peaks.map((p) => ({ p, color: '#c9563f', label: '峰' })),
    ...r.valleys.map((p) => ({ p, color: '#5b8fc3', label: '谷' })),
  ].map(({ p, color, label }) => {
    const x = px(+p.year).toFixed(1);
    const y = py(p.score).toFixed(1);
    return `<circle cx="${x}" cy="${y}" r="4.5" fill="none" stroke="${color}" stroke-width="1.6"/>`
      + `<text x="${x}" y="${(+y - 10).toFixed(1)}" font-size="10.5" fill="${color}" text-anchor="middle">${label} ${p.year}·${p.score}</text>`;
  }).join('');

  const xTicks = [];
  const stepY = Math.max(1, Math.ceil((x1 - x0) / 10));
  for (let y = Math.ceil(x0 / stepY) * stepY; y <= x1; y += stepY) {
    xTicks.push(`<text x="${px(y).toFixed(1)}" y="${PT + ih + 16}" font-size="10" fill="#8a8272" text-anchor="middle">${y}</text>`);
  }

  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(r.name)} · 传统符号模型年度分值</title>
<style>
:root{--bg:#0e0b08;--panel:#181209;--gold:#d4af6e;--gold-b:#f3d99c;--ink:#ece4d3;--dim:#a89f8d;--line:#3a2f1f;}
*{box-sizing:border-box}
body{margin:0;padding:24px;background:var(--bg);color:var(--ink);
 font-family:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif;}
.wrap{max-width:980px;margin:0 auto}
h1{font-size:20px;color:var(--gold-b);margin:0 0 4px;letter-spacing:2px}
.sub{color:var(--dim);font-size:12.5px;margin-bottom:18px;line-height:1.8}
.card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:18px;margin-bottom:16px}
.foot{color:#7d7566;font-size:11.5px;line-height:1.8;border-top:1px solid var(--line);padding-top:12px}
</style></head><body><div class="wrap">
<h1>传统符号自研评分示例 · ${esc(r.name)}</h1>
<div class="sub">
排盘时间：${esc(r.usedText)}（${esc(r.gender)}）　·　${esc(r.correctionNote)}<br>
日主：<b style="color:var(--gold-b)">${esc(r.dayGan)}</b>　·　身${esc(r.strengthLabel)}（${r.strengthTotal}）　·　喜用：${esc(r.xi.join('、'))}　·　忌：${esc(r.ji.join('、'))}　·　财星：${esc(r.caiWx)}
</div>
<div class="card">
<svg viewBox="0 0 ${W} ${H}" width="100%" height="auto" role="img" aria-label="传统符号自研模型分值曲线">
  ${bandSvg}
  ${gridY}
  ${dayunMarks}
  <polygon points="${area}" fill="#d4af6e" opacity="0.10"/>
  <polyline points="${line}" fill="none" stroke="#f3d99c" stroke-width="1.8"/>
  ${dots}
  ${marks}
  ${xTicks.join('')}
  <text x="${PL + iw}" y="${H - 8}" font-size="10" fill="#7d7566" text-anchor="end">横轴：年份　纵轴：自研模型分值（0-100）</text>
</svg>
</div>
<div class="foot">
分数由「财星透干与有根、食伤生源、喜忌、身强弱标签、比劫与地支关系」按本包自设规则加权算出，不是古籍定论，也未经现实财务数据验证。<br>
曲线、峰谷和档位只反映这套公式如何处理干支符号，不表示收入、资产、财富变化、现实事件或发生概率，不应用于投资、职业或其他决策。纯属传统文化娱乐内容。
</div>
</div></body></html>`;
}

function main() {
  const args = parseArgs(process.argv);
  const stdTime = parseDateTime(args.time);
  let usedTime = stdTime;
  let correctionNote = '未做真太阳时校正（未提供出生地，按钟表时间排盘）';
  if (args.longitude !== undefined) {
    const r = toTrueSolarTime(stdTime, args.longitude);
    usedTime = r.trueSolarTime;
    correctionNote = `已按经度 ${args.longitude}° 校正：合计 ${r.totalOffsetMinutes.toFixed(1)} 分`;
  }

  const solar = Solar.fromYmdHms(
    usedTime.getFullYear(), usedTime.getMonth() + 1, usedTime.getDate(),
    usedTime.getHours(), usedTime.getMinutes(), usedTime.getSeconds()
  );
  const ec = solar.getLunar().getEightChar();

  const pillars = [
    { name: '年柱', ganzhi: ec.getYear() },
    { name: '月柱', ganzhi: ec.getMonth() },
    { name: '日柱', ganzhi: ec.getDay() },
    { name: '时柱', ganzhi: ec.getTime() },
  ];
  const dayGan = ec.getDayGan();
  const st = strength(pillars, dayGan);
  const xy = xiYong(dayGan, pillars[1].ganzhi[1], st.label);
  const caiWx = KE[GAN_WUXING[dayGan]];
  const roots = caiRootZhi(pillars, dayGan);
  const ctx = { dayGan, xi: xy.xi, ji: xy.ji, strengthLabel: st.label, caiRootZhi: roots };

  const yun = ec.getYun(args.gender, args.sect);
  const dayun = [];
  const points = [];
  let di = 0; // 实运序号：童限（未入运）不计入

  // getDaYun(n) 返回的第 1 项是童限（干支为空），故多取 1 项，保证 --count 指"实运步数"
  yun.getDaYun(args.dayunCount + 1).forEach((dy) => {
    const ganzhi = dy.getGanZhi();
    if (!ganzhi) return; // 童限未入运，不打分
    di += 1;
    const dyScore = caiScore(ctx, ganzhi);
    const row = {
      label: `第${di}步`,
      ganzhi,
      age: `${dy.getStartAge()} → ${dy.getEndAge()} 岁`,
      year: `${dy.getStartYear()} → ${dy.getEndYear()}`,
      score: dyScore.score,
      level: dyScore.level,
      parts: dyScore.parts,
    };
    dayun.push(row);

    // 每步大运固定 10 个流年；传超过 10 会越界跑到下一步大运的年份，造成重复，故写死 10
    dy.getLiuNian(10).forEach((ln) => {
      const raw = caiScore(ctx, ln.getGanZhi());
      // 流年模型分 = 流年自身分值 0.6 + 所属大运分值 0.4；仅为公式组合，不解释现实事件
      const score = Math.round(raw.score * 0.6 + dyScore.score * 0.4);
      points.push({
        year: ln.getYear(),
        ganzhi: ln.getGanZhi(),
        dayunLabel: row.label,
        score,
        level: scoreLevel(score),
        parts: raw.parts,
      });
    });
  });

  // 流年按年份升序去重（跨运相邻年可能重复一年，取先出现的）
  points.sort((a, b) => +a.year - +b.year);
  const uniq = [];
  for (const p of points) if (!uniq.some((q) => q.year === p.year)) uniq.push(p);
  points.length = 0;
  points.push(...uniq);

  // --liunian N：从起运年起，只保留 N 个年份（默认全部）
  const liunianLimit = args.liunianAll ? points.length : Math.min(args.liunianCount, points.length);
  const shown = liunianLimit >= points.length ? points : points.slice(0, liunianLimit);

  const byScore = [...shown].sort((a, b) => b.score - a.score);
  const peaks = byScore.slice(0, 3);
  const valleys = byScore.slice(-3).reverse();

  const lines = [];
  lines.push('## 传统干支符号模型年度分值');
  lines.push('');
  lines.push(`- 排盘时间：${formatDateTime(usedTime)}（${args.gender === 1 ? '男' : '女'}）`);
  lines.push(`- ${correctionNote}`);
  lines.push(`- 日主：**${dayGan}**（${GAN_WUXING[dayGan]}）　·　身${st.label}（${st.total}：得令 ${st.deLing}（${st.deLingLabel}）/ 得地 ${st.deDi} / 得生 ${st.deSheng} / 得助 ${st.deZhu}）`);
  lines.push(`- 喜用：${xy.xi.join('、')}　·　忌：${xy.ji.join('、')}　·　${xy.note}`);
  lines.push(`- **财星：${caiWx}**　·　命局财星有根于：${roots.join('、') || '无明显之根'}`);
  lines.push('');
  lines.push('**说明**：以下数字是本包自设加权公式对干支符号的计算结果。分数高低、峰值和低谷仅表示公式内部的相对排序，不说明现实中是否进账、破财或发生任何事件，也不构成行动或投资建议。');
  lines.push('');
  lines.push('### 大运模型分值（十年一档）');
  lines.push('');
  lines.push('| 大运 | 干支 | 年龄 | 年份 | 模型分值 | 分值区间 | 加减项 |');
  lines.push('|---|---|---|---|---|---|---|');
  for (const d of dayun) {
    lines.push(`| ${d.label} | ${d.ganzhi} | ${d.age} | ${d.year} | **${d.score}** | ${d.level} | ${d.parts.join('；') || '无加减'} |`);
  }
  lines.push('');
  lines.push('### 流年模型分值（逐年）');
  lines.push('');
  lines.push('| 年份 | 流年干支 | 所属大运 | 模型分值 | 分值区间 |');
  lines.push('|---|---|---|---|---|');
  for (const p of shown) {
    lines.push(`| ${p.year} | ${p.ganzhi} | ${p.dayunLabel} | ${p.score} | ${p.level} |`);
  }
  lines.push('');
  lines.push(`**模型分值靠前年份（公式排序）**：${peaks.map((p) => `${p.year}（${p.score}）`).join('、')}`);
  lines.push('');
  lines.push(`**模型分值靠后年份（公式排序）**：${valleys.map((p) => `${p.year}（${p.score}）`).join('、')}`);
  lines.push('');
  lines.push('> 模型口径：基准 50 → 财星透干/支藏加减 → 食伤生源加减 → 喜忌加减 → 身能否担财 → 比劫夺财 → 冲财之根。');
  lines.push('>');
  lines.push('> **以上仅为自研公式对传统干支符号的计算结果，不代表收入、财富或现实事件，不构成任何决策建议。仅供传统文化娱乐参考。**');

  console.log(lines.join('\n'));

  if (args.html) {
    const hv = String(args.html).trim();
    const outPath = (hv === 'true' || hv === '1')
      ? `传统符号模型分值-${usedTime.getFullYear()}${String(usedTime.getMonth() + 1).padStart(2, '0')}${String(usedTime.getDate()).padStart(2, '0')}.html`
      : hv;
    const html = renderHtml({
      name: args.name || '传统符号模型分值',
      gender: args.gender === 1 ? '男' : '女',
      usedText: formatDateTime(usedTime),
      correctionNote,
      dayGan,
      strengthLabel: st.label,
      strengthTotal: st.total,
      xi: xy.xi, ji: xy.ji, caiWx,
      dayun, points: shown, peaks, valleys,
    });
    writeFileSync(outPath, html, 'utf8');
    console.error(`\n[HTML] 已生成：${outPath}`);
  }
}

main();
