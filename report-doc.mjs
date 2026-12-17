// 报告输出层：把命盘 + 白话解读渲染成 Markdown（下载 / 复制）与独立 HTML（完整报告）。

const esc = (s) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function mdEscape(s) {
  return String(s ?? '').replace(/([|*_`])/g, '\\$1');
}

export function buildMarkdown({ name, gender, solarDate, birthplace, currentCity, chart, plain }) {
  const L = [];
  L.push('# 知命 · 命理白话解读', '');
  const meta = [`**${name}**`, gender, `公历 ${chart.stdTimeText}`, birthplace];
  if (currentCity) meta.push(`现居 ${currentCity}`);
  L.push(meta.join('　·　'), '');
  L.push(`真太阳时 ${chart.usedTimeText}（${chart.shichen}）${chart.lunarText ? `　·　农历 ${chart.lunarText}` : ''}`, '');

  L.push('## 四柱', '');
  L.push('| | 年柱 | 月柱 | 日柱 | 时柱 |', '|---|---|---|---|---|');
  L.push(`| 天干 | ${chart.pillars.map((p) => `${p.gan} ${p.ganShiShen}`).join(' | ')} |`);
  L.push(`| 地支 | ${chart.pillars.map((p) => `${p.zhi}（${p.zhiWuxing}）`).join(' | ')} |`);
  L.push(`| 藏干 | ${chart.pillars.map((p) => p.cang.map((x) => `${x.gan}${x.wuxing}·${x.shiShen}`).join(' ')).join(' | ')} |`);
  L.push('');

  L.push('## 一句话看懂', '', plain.summary.text, '');

  for (const d of plain.dims) {
    L.push(`## ${d.title}`, '', `### ${d.headline}`, '', d.lead, '');
    for (const p of d.paragraphs) L.push(p, '');
    L.push(`> 命理依据：${d.basis}`, '');
  }

  L.push(`## 今年运势（${plain.year.title}）`, '', `**${plain.year.signal}**`, '');
  for (const p of plain.year.paragraphs) L.push(p, '');
  L.push(`> 命理依据：流年${chart.currentYear.ganzhi}，${String(chart.currentYear.analysis.reading || '').split('\n')[0]}`, '');

  L.push('## 五行与喜忌', '');
  L.push(`五行计数：${['木', '火', '土', '金', '水'].map((w) => `${w} ${chart.counts[w]}`).join('　·　')}`, '');
  L.push(`喜用：${chart.xi.join('、') || '未定'}`, '');
  L.push(`忌用：${chart.ji.join('、') || '未定'}`, '');
  if (chart.tiaoHou) L.push(`调候：${chart.tiaoHou}（${chart.season}月生）`, '');
  L.push('');

  L.push('## 大运一览', '');
  L.push('| 大运 | 年龄 | 年份 | 十神 | 概述 |', '|---|---|---|---|---|');
  for (const d of plain.dayunList) {
    L.push(`| ${d.ganzhi}${d.isCurrent ? '（当前）' : ''} | ${d.age} | ${d.years} | ${d.shiShen} | ${mdEscape(d.plain)} |`);
  }
  L.push('');
  if (chart.startYunText) L.push(chart.startYunText, '');

  L.push('## 神煞一览', '');
  L.push('| 神煞 | 分类 | 落点 | 传统含义 |', '|---|---|---|---|');
  for (const s of chart.shensha) {
    L.push(`| ${mdEscape(s.name)} | ${mdEscape(s.kind)} | ${mdEscape(s.pillars.join('、') || '-')} | ${mdEscape(s.note)} |`);
  }
  L.push('');
  L.push('---', '', '知命 · 本地排盘，命盘由历法引擎按真太阳时排定，解读由本地规则生成。', '');

  return L.join('\n');
}

/* 与页面共用同一套排版口径：中文字族优先（一套字形覆盖中英数）、六档字阶 13/16/18/21/28、只用 400 与 600 两档字重 */
const REPORT_CSS = `
:root{color-scheme:light dark;--bg:#f5f5f7;--card:#ffffff;--ink:#1d1d1f;--ink2:#48484a;--ink3:#636366;--line:rgba(29,29,31,.10);--accent:#0066cc;--accent-soft:rgba(0,102,204,.10);--chip:#0066cc;--chip-ink:#fff;
--fs-cap:13px;--fs-body:16px;--fs-lead:18px;--fs-title:21px;
--font:"PingFang SC","Hiragino Sans GB","Microsoft YaHei UI","Microsoft YaHei","Source Han Sans SC","Noto Sans CJK SC","Segoe UI",system-ui,-apple-system,sans-serif}
@media (prefers-color-scheme:dark){:root{--bg:#08090b;--card:#12141a;--ink:#f5f5f7;--ink2:#c4c4cb;--ink3:#8f8f96;--line:rgba(255,255,255,.10);--accent:#2997ff;--accent-soft:rgba(41,151,255,.14);--chip:#2997ff;--chip-ink:#04121f}}
*{box-sizing:border-box}
html,body{margin:0;padding:0}
body{background:var(--bg);color:var(--ink);font-family:var(--font);font-size:var(--fs-body);line-height:1.75;-webkit-font-smoothing:antialiased;padding:0 20px 64px}
.wrap{max-width:720px;margin:0 auto}
header{padding:44px 0 24px}
.brand{font-size:var(--fs-cap);letter-spacing:.06em;color:var(--accent);font-weight:600;margin:0 0 12px;line-height:1.5}
h1{font-size:clamp(28px,6vw,34px);line-height:1.25;letter-spacing:-.01em;margin:0 0 10px;font-weight:600}
.meta{font-size:var(--fs-cap);color:var(--ink3);margin:0;line-height:1.75}
h2{font-size:var(--fs-cap);letter-spacing:.06em;color:var(--ink3);font-weight:600;margin:0 0 14px;line-height:1.5}
section{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:24px 22px;margin:0 0 14px}
.summary{font-size:var(--fs-lead);line-height:1.75;margin:0;color:var(--ink)}
table{width:100%;border-collapse:collapse;font-size:var(--fs-cap);line-height:1.7}
th,td{text-align:left;padding:9px 6px;border-bottom:1px solid var(--line);vertical-align:top}
th{color:var(--ink3);font-weight:600}
tbody th{white-space:nowrap;font-weight:400}
tr:last-child td{border-bottom:0}
.mono{font-variant-numeric:tabular-nums;white-space:nowrap}
.dim .label{font-size:var(--fs-cap);letter-spacing:.06em;color:var(--accent);font-weight:600;margin:0 0 8px;line-height:1.5}
.dim h3{font-size:var(--fs-title);line-height:1.4;letter-spacing:0;margin:0 0 8px;font-weight:600}
.dim .lead{color:var(--ink2);font-size:var(--fs-lead);line-height:1.65;margin:0 0 18px}
.dim p{margin:0 0 16px;font-size:var(--fs-body);line-height:1.8;color:var(--ink2)}
.dim p:last-of-type{margin-bottom:0}
.basis{margin-top:16px;padding-top:12px;border-top:1px dashed var(--line);font-size:var(--fs-cap);color:var(--ink3);line-height:1.75}
.badge{display:inline-block;padding:4px 12px;border-radius:999px;background:var(--chip);color:var(--chip-ink);font-size:var(--fs-cap);font-weight:400;margin-right:8px;vertical-align:2px;line-height:1.5}
.badge.mixed{background:transparent;color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
.badge.bad,.badge.neutral{background:transparent;color:var(--ink3);box-shadow:inset 0 0 0 1px var(--line)}
.year-title{font-size:var(--fs-body);font-weight:600;margin:0 0 12px;line-height:1.5}
.year-title small{font-weight:400;color:var(--ink3);font-size:var(--fs-body);margin-left:6px}
section p{margin:0 0 16px;font-size:var(--fs-body);line-height:1.8;color:var(--ink2)}
section p:last-child{margin-bottom:0}
.chips{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 10px;font-size:var(--fs-cap)}
.chips b{color:var(--ink3);font-weight:400;font-size:var(--fs-cap);margin-right:4px}
.chip{padding:4px 12px;border-radius:999px;background:var(--chip);color:var(--chip-ink);font-size:var(--fs-cap);font-weight:400;line-height:1.5}
.chip.ghost{background:transparent;color:var(--ink2);box-shadow:inset 0 0 0 1px var(--line)}
.counts{color:var(--ink2);font-size:var(--fs-body);margin:0 0 14px}
tr.current td{background:var(--accent-soft)}
footer{color:var(--ink3);font-size:var(--fs-cap);text-align:center;padding:18px 0 0}
@media (max-width:480px){section{padding:20px 16px}th,td{padding:8px 4px}}
`;

export function renderReportHtml({ name, gender, solarDate, birthplace, currentCity, chart, plain }) {
  const badgeCls = (s) => (/偏吉/.test(s) ? '' : /参半|波动/.test(s) ? 'mixed' : /偏凶/.test(s) ? 'bad' : 'neutral');

  const pillarHead = chart.pillars.map((p) => `<th>${esc(p.name)}</th>`).join('');
  const ganRow = chart.pillars.map((p) => `<td><b>${esc(p.gan)}</b> ${esc(p.ganShiShen)}</td>`).join('');
  const zhiRow = chart.pillars.map((p) => `<td><b>${esc(p.zhi)}</b> ${esc(p.zhiWuxing)}</td>`).join('');
  const cangRow = chart.pillars.map((p) => `<td>${p.cang.map((x) => esc(x.gan) + esc(x.wuxing)).join(' ')}</td>`).join('');

  const dims = plain.dims.map((d) => `
    <section class="dim">
      <p class="label">${esc(d.title)}</p>
      <h3>${esc(d.headline)}</h3>
      <p class="lead">${esc(d.lead)}</p>
      ${d.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
      <p class="basis">命理依据：${esc(d.basis)}</p>
    </section>`).join('');

  const dayunRows = plain.dayunList.map((d) => `
      <tr${d.isCurrent ? ' class="current"' : ''}>
        <td class="mono">${esc(d.ganzhi)}${d.isCurrent ? ' 当前' : ''}</td>
        <td class="mono">${esc(d.age)}</td>
        <td class="mono">${esc(d.years)}</td>
        <td>${esc(d.shiShen)}</td>
        <td>${esc(d.plain)}</td>
      </tr>`).join('');

  const shenRows = chart.shensha.map((s) => `
      <tr><td>${esc(s.name)}</td><td>${esc(s.kind)}</td><td>${esc(s.pillars.join('、') || '-')}</td><td>${esc(s.note)}</td></tr>`).join('');

  const counts = ['木', '火', '土', '金', '水'].map((w) => `${w} ${chart.counts[w]}`).join('　·　');
  const metaLine = [gender, `公历 ${chart.stdTimeText}`, birthplace, currentCity ? `现居 ${currentCity}` : ''].filter(Boolean).join('　·　');

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>知命 · ${esc(name)}的命理白话解读</title>
<style>${REPORT_CSS}</style>
</head>
<body>
<div class="wrap">
  <header>
    <p class="brand">知命 · 命理白话解读</p>
    <h1>${esc(name)}</h1>
    <p class="meta">${esc(metaLine)}<br>真太阳时 ${esc(chart.usedTimeText)}（${esc(chart.shichen)}）${chart.lunarText ? `　·　农历 ${esc(chart.lunarText)}` : ''}</p>
  </header>

  <section>
    <h2>四柱</h2>
    <table>
      <thead><tr><th></th>${pillarHead}</tr></thead>
      <tbody>
        <tr><th>天干</th>${ganRow}</tr>
        <tr><th>地支</th>${zhiRow}</tr>
        <tr><th>藏干</th>${cangRow}</tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>一句话看懂</h2>
    <p class="summary">${esc(plain.summary.text)}</p>
  </section>

  ${dims}

  <section>
    <h2>今年运势</h2>
    <p class="year-title"><span class="badge ${badgeCls(plain.year.signal)}">${esc(plain.year.signal)}</span>${esc(plain.year.title)}${plain.year.dayun ? `<small>${esc(plain.year.dayun)}</small>` : ''}</p>
    ${plain.year.paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}
  </section>

  <section>
    <h2>五行与喜忌</h2>
    <p class="counts">${esc(counts)}</p>
    <div class="chips"><b>喜用</b>${chart.xi.map((w) => `<span class="chip">${esc(w)}</span>`).join('')}</div>
    <div class="chips"><b>忌用</b>${chart.ji.map((w) => `<span class="chip ghost">${esc(w)}</span>`).join('') || '<span class="chip ghost">无明显</span>'}</div>
    ${chart.tiaoHou ? `<p class="counts" style="margin:12px 0 0">调候取「${esc(chart.tiaoHou)}」：${esc(chart.season)}月生，先处理寒暖燥湿。</p>` : ''}
  </section>

  <section>
    <h2>大运一览</h2>
    <table>
      <thead><tr><th>大运</th><th>年龄</th><th>年份</th><th>十神</th><th>概述</th></tr></thead>
      <tbody>${dayunRows}</tbody>
    </table>
    ${chart.startYunText ? `<p class="basis">${esc(chart.startYunText)}</p>` : ''}
  </section>

  <section>
    <h2>神煞一览</h2>
    <table>
      <thead><tr><th>神煞</th><th>分类</th><th>落点</th><th>传统含义</th></tr></thead>
      <tbody>${shenRows}</tbody>
    </table>
  </section>

  <footer>知命 · 本机排盘　命盘由历法引擎按真太阳时排定，解读由本地规则生成</footer>
</div>
</body>
</html>`;
}
