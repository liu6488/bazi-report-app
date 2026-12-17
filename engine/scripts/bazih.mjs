// 四柱八字盘 HTML 渲染
//
import { FIXED_DISCLAIMER } from './shared-scope.mjs';
import { buildPillarBoard, pillarRows, GAN_WUXING, ZHI_WUXING } from './pillar-board.mjs';

// 参照用户基础命盘截图：浅色五列表，黑色竖向干支胶囊，神煞按实际落柱展示。
// 同一五行保持相同色相；浅底用深色、黑底用亮色，避免字与背景混在一起。
const WX_COLOR = { 木: '#287c3b', 火: '#c9303a', 土: '#8c5b34', 金: '#967000', 水: '#3866c7' };
const WX_CAPSULE_COLOR = { 木: '#43ab56', 火: '#f05259', 土: '#c79461', 金: '#f0cc62', 水: '#80a5ff' };

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function elementIcon(wuxing) {
  const paths = {
    木: '<path d="M7 1a3 3 0 0 0-3 3A3.5 3.5 0 0 0 4 11h2v3h2v-3h2a3.5 3.5 0 0 0 0-7 3 3 0 0 0-3-3Z"/>',
    火: '<path d="M8 0c1 4-3 5-2 8 1-1 2-2 2-4 4 3 5 6 3 9-3 4-8 1-8-3 0-3 3-5 5-10Z"/>',
    水: '<path d="M5 1C4 4 1 6 1 9a4 4 0 0 0 8 0C9 6 7 4 5 1Zm6 0c0 2-1 3-1 4a2 2 0 0 0 4 0c0-2-1-3-3-4Z"/>',
    金: '<path d="m7 1 6 6-6 6-6-6Z"/>',
    土: '<path d="m7 2 7 11H0Z"/>',
  };
  return `<svg class="element-icon" aria-hidden="true" viewBox="0 0 14 15" fill="currentColor">${paths[wuxing] || ''}</svg>`;
}

function renderBoard(board) {
  const rows = pillarRows(board);
  const cells = (values, style = '') => values.map((value, index) => `<td${index === 2 ? ' class="day-column"' : ''}${style}>${value}</td>`).join('');
  const textLines = (text) => esc(text).replace(/\n/g, '<br>');
  const ordinary = (row) => `<tr data-row="${row.label}"><th scope="row">${row.label}</th>${cells(row.values.map(textLines))}</tr>`;
  const ganZhi = `<tr class="gan-row" data-row="天干"><th scope="row">天干</th>${cells(board.map((pillar) => {
    const gan = pillar.ganzhi[0];
    const zhi = pillar.ganzhi[1];
    return `<div class="ganzhi-capsule"><div class="stem" data-wuxing="${GAN_WUXING[gan]}" style="color:${WX_CAPSULE_COLOR[GAN_WUXING[gan]]}"><span>${esc(gan)}</span>${elementIcon(GAN_WUXING[gan])}</div><div class="branch" data-wuxing="${ZHI_WUXING[zhi]}" style="color:${WX_CAPSULE_COLOR[ZHI_WUXING[zhi]]}"><span>${esc(zhi)}</span>${elementIcon(ZHI_WUXING[zhi])}</div></div>`;
  }), ' rowspan="2"')}</tr><tr class="zhi-row" data-row="地支"><th scope="row">地支</th></tr>`;
  const hidden = `<tr data-row="藏干"><th scope="row">藏干</th>${cells(board.map((pillar) => pillar.hidden.map((item) => `<span class="hidden-stem" data-wuxing="${item.wuxing}" style="color:${WX_COLOR[item.wuxing]}">${esc(item.gan + item.wuxing)}</span>`).join('') || '—'))}</tr>`;
  const stars = `<tr data-row="神煞" class="pillar-stars"><th scope="row">神煞</th>${cells(board.map((pillar) => pillar.stars.map((name) => `<span>${esc(name)}</span>`).join('') || '—'))}</tr>`;
  return `<table class="four-pillar-table"><colgroup><col class="row-label">${board.map(() => '<col>').join('')}</colgroup><thead><tr><th scope="col">日期</th>${board.map((pillar) => `<th scope="col">${esc(pillar.name)}</th>`).join('')}</tr></thead><tbody>${ordinary(rows[0])}${ganZhi}${hidden}${rows.slice(4, 9).map(ordinary).join('')}${stars}</tbody></table>`;
}

function safe(value, fallback = '—') {
  return value === undefined || value === null || value === '' ? fallback : String(value);
}

function joinText(items, separator = '、', fallback = '—') {
  const values = (items || []).filter((x) => x !== undefined && x !== null && x !== '');
  return values.length ? values.map((x) => safe(x)).join(separator) : fallback;
}

export function renderHtml(r) {
  const boardHtml = renderBoard(r.board || buildPillarBoard(r.pillars, r.shensha, r.gender));

  const geJu = r.geJu || {};
  const xiYong = r.xiYong || {};
  const shensha = Array.isArray(r.shensha) ? r.shensha : [];
  const dayun = Array.isArray(r.dayun) ? r.dayun : [];
  const currentYearMeta = r.currentYearMeta || {};
  const yearAdvice = r.yearAdvice || {};
  const quickTags = Array.isArray(r.quickTags) ? r.quickTags : [];
  const quickTagsHtml = quickTags.length ? `<div class="card tag-overview">
    <h2>关键词标签速览</h2>
    <div class="tag-grid">${quickTags.map((tag) => `<div class="tag-card">
      <div class="tag-title">${esc(safe(tag.title))}</div>
      <div class="tag-values">${(tag.values || []).map((value) => `<span class="quick-tag">${esc(safe(value))}</span>`).join('') || '<span class="quick-tag">本盘暂无可用信息</span>'}</div>
    </div>`).join('')}</div>
  </div>` : '';

  const metric = (label, value, note = '') => `<div class="metric">
    <div class="metric-label">${esc(label)}</div>
    <div class="metric-value">${esc(safe(value))}</div>
    ${note ? `<div class="metric-note">${esc(note)}</div>` : ''}
  </div>`;

  const overviewHtml = `<div class="card overview">
    <h2>一分钟总览</h2>
    <div class="metric-grid">
      ${metric('今年吉凶', safe(currentYearMeta.signal, '未定'))}
      ${metric('喜用五行', joinText((xiYong.xiRank || []).map((item) => item.wuxing)))}
      ${metric('忌用五行', joinText((xiYong.jiRank || []).map((item) => item.wuxing)))}
      ${metric('当前大运', safe(r.currentDayun?.ganzhi, '未入运'))}
    </div>
    <div class="plain-note">${esc(safe(currentYearMeta.summary, '当前年份尚无法解读。'))}</div>
  </div>`;
  const flow = r.flow || null;

  const combinationText = joinText(
    (geJu.combinations || []).map((x) => `${x.name}：${x.plain}`),
    '；',
    '暂未命中程序内置的常见组合'
  );
  const geJuHtml = `<div class="card"><h2>格局解释</h2>
    <div class="plain-note">${esc(safe(geJu.primary))}：${esc(safe(geJu.primaryPlain, '传统命理中的结构分类'))}</div>
    ${(geJu.combinations || []).length ? `<div class="meta">${esc(combinationText)}</div>` : ''}
  </div>`;

  const rankRows = (items) => (items || []).map((item) => `<tr>
    <td>${esc(safe(item.rank))}</td><td class="wx-pill">${esc(safe(item.wuxing))}</td><td>${esc(safe(item.reason))}</td>
  </tr>`).join('') || '<tr><td colspan="3">暂无排序数据</td></tr>';
  const xiYongHtml = `<div class="card">
    <h2>五行喜用与忌用排序</h2>
    <div class="rank-grid">
      <div><h3>喜用排序</h3><div class="table-wrap"><table><thead><tr><th>顺位</th><th>五行</th><th>理由</th></tr></thead><tbody>${rankRows(xiYong.xiRank)}</tbody></table></div></div>
      <div><h3>忌用排序</h3><div class="table-wrap"><table><thead><tr><th>顺位</th><th>五行</th><th>理由</th></tr></thead><tbody>${rankRows(xiYong.jiRank)}</tbody></table></div></div>
    </div>
  </div>`;

  const shenshaRows = shensha.map((item) => `<tr>
    <td><span class="tag">${esc(safe(item.name))}</span></td>
    <td>${esc(safe(item.kind, '中性'))}</td>
    <td>${esc(joinText((item.hits || []).map((h) => h.text || h.pillar)))}</td>
    <td>${esc(safe(item.traditionalNote, '传统口诀中的名称标签，流派解释可能不同'))}</td>
  </tr>`).join('') || '<tr><td colspan="4">未查得神煞明细</td></tr>';
  const shenshaHtml = `<div class="card">
    <h2>神煞逐颗解释</h2>
    <div class="table-wrap"><table class="wide"><thead><tr><th>神煞</th><th>传统分类</th><th>落点</th><th>传统象义</th></tr></thead><tbody>${shenshaRows}</tbody></table></div>
  </div>`;

  const dayunRows = dayun.map((item) => {
    const a = item.analysis || {};
    return `<tr><td>${esc(safe(item.ganzhi))}</td><td>${esc(safe(item.age))}</td><td>${esc(safe(item.year))}</td><td><span class="signal">${esc(safe(a.signal))}</span></td><td>${esc(safe(a.reading)).replace(/\n/g, '<br>')}</td></tr>`;
  }).join('') || '<tr><td colspan="5">未生成大运阶段数据</td></tr>';
  const dayunHtml = `<div class="card">
    <h2>大运十年阶段</h2>
    <div class="table-wrap"><table class="wide"><thead><tr><th>大运</th><th>年龄</th><th>年份</th><th>吉凶</th><th>说明</th></tr></thead><tbody>${dayunRows}</tbody></table></div>
  </div>`;

  const liunianRows = [];
  for (const item of dayun) {
    for (const year of (item.liunian || [])) {
      const a = year.meta || {};
      liunianRows.push(`<tr><td>${esc(safe(year.year))}</td><td>${esc(safe(year.ganzhi))}</td><td>${esc(safe(item.ganzhi))}</td><td><span class="signal">${esc(safe(a.signal))}</span></td><td>${esc(safe(a.reading)).replace(/\n/g, '<br>')}</td></tr>`);
    }
  }
  const liunianHtml = `<div class="card">
    <h2>流年逐年解释</h2>
    <div class="table-wrap"><table class="wide"><thead><tr><th>年份</th><th>流年</th><th>所属大运</th><th>吉凶</th><th>说明</th></tr></thead><tbody>${liunianRows.join('') || '<tr><td colspan="5">未生成流年数据</td></tr>'}</tbody></table></div>
  </div>`;

  const adviceHtml = `<div class="card insight">
    <h2>当下流年解读（${esc(safe(yearAdvice.title))}）</h2>
    <div class="plain-note"><b>${esc(safe(currentYearMeta.signal))}：</b>${esc(safe(yearAdvice.reading)).replace(/\n/g, '<br>')}</div>
  </div>`;

  const flowMonthRows = flow ? flow.flowMonth.map((r) =>
    `<tr><td>${esc(safe(r.subject))}</td><td>${esc(safe(r.ganzhi))}</td>` +
    `<td><span class="signal">${esc(safe(r.signal))}</span></td><td>${esc(safe(r.reading)).replace(/\n/g, '<br>')}</td></tr>`).join('') : '';
  const flowHtml = flow ? `<div class="card">
    <h2>当年流月对照表（${esc(safe(flow.year))}年）</h2>
    <div class="table-wrap"><table>
      <thead><tr><th>流月</th><th>月柱</th><th>吉凶</th><th>说明</th></tr></thead>
      <tbody>${flowMonthRows}</tbody>
    </table></div>
    <div class="meta">以每月15日所在的节气月作参照；交节前后月柱会变化。</div>
  </div>` : '';

  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(r.name || '四柱八字')} · 四柱八字盘</title>
<style>
:root{--bg:#0e0b08;--panel:#181209;--gold:#d4af6e;--gold-b:#f3d99c;--ink:#ece4d3;--dim:#a89f8d;--line:#3a2f1f;}
*{box-sizing:border-box}
body{margin:0;padding:24px;background:var(--bg);color:var(--ink);
 font-family:"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",system-ui,sans-serif;}
.wrap{max-width:900px;margin:0 auto}
h1{font-size:20px;color:var(--gold-b);margin:0 0 4px;letter-spacing:2px}
.sub{color:var(--dim);font-size:12.5px;margin-bottom:18px;line-height:1.8}
.card{background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:18px;margin-bottom:16px}
.pillar-board-card{padding:0;overflow:hidden;background:#fff;color:#171717;border-color:#ddd}
.card.pillar-board-card h2{padding:16px 18px;margin:0;color:#171717;background:#fff}
.four-pillar-table{width:100%;min-width:0;table-layout:fixed;border-collapse:collapse;font-size:18px;line-height:1.8;color:#171717}
.four-pillar-table col.row-label{width:18%}
.four-pillar-table th,.four-pillar-table td{text-align:center;border:0;padding:12px 4px;color:#171717;font-weight:400;vertical-align:middle;white-space:normal;overflow-wrap:anywhere}
.four-pillar-table thead th{background:#eee;color:#111;font-size:20px;padding:14px 4px}
.four-pillar-table tbody tr:nth-child(odd){background:#f8f7f4}
.four-pillar-table tbody tr:nth-child(even){background:#fff}
.four-pillar-table tbody th{background:transparent;color:#171717}
.four-pillar-table .gan-row,.four-pillar-table .zhi-row{background:#fff}
.four-pillar-table .gan-row td{padding:8px 4px}
.four-pillar-table .gan-row th,.four-pillar-table .zhi-row th{height:82px}
.ganzhi-capsule{display:flex;flex-direction:column;align-items:center;justify-content:space-around;gap:4px;background:#111;border-radius:24px;width:94px;max-width:90%;height:162px;margin:auto;padding:10px 2px}
.ganzhi-capsule .stem,.ganzhi-capsule .branch{display:flex;flex-direction:column;align-items:center;font-size:46px;font-weight:600;line-height:1.1}
.element-icon{width:14px;height:15px;margin-top:2px}
.hidden-stem,.pillar-stars td span{display:block}
.four-pillar-table .pillar-stars{background:#f8f7f4}
.four-pillar-table .pillar-stars td{color:#a56b30;vertical-align:top;padding-top:14px;padding-bottom:18px}
.four-pillar-table .pillar-stars td span{line-height:1.9}
@media(max-width:760px){
  .pillar-board-card h2{padding:12px 14px}
  .four-pillar-table{font-size:12px}
  .four-pillar-table thead th{font-size:14px;padding:11px 2px}
  .four-pillar-table th,.four-pillar-table td{padding:9px 2px}
  .four-pillar-table .gan-row th,.four-pillar-table .zhi-row th{height:50px}
  .ganzhi-capsule{width:50px;height:96px;border-radius:17px;padding:6px 2px}
  .ganzhi-capsule .stem,.ganzhi-capsule .branch{font-size:26px}
  .element-icon{width:9px;height:10px;margin-top:0}
}
.meta{font-size:12.5px;line-height:1.9;color:var(--dim)}
.meta b{color:var(--ink);font-weight:600}
.eyebrow{color:var(--gold);font-size:11px;letter-spacing:1px;text-transform:none;margin-bottom:6px}
.card h2,.dimension-section>h2{color:var(--gold-b);font-size:15px;margin:0 0 12px;letter-spacing:1px;font-weight:600}
.card h3{color:var(--gold);font-size:13px;margin:12px 0 8px}
.pro{color:#d8cfbd;font-size:12.5px;line-height:1.9;margin:4px 0 12px}
.pro b,.plain-note b{color:var(--gold);font-weight:600}
.plain-note{background:#141009;border-left:3px solid var(--gold);border-radius:4px;padding:10px 12px;color:#cfc7b4;font-size:12.5px;line-height:1.85}
.metric-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0}
.metric{background:#120e09;border:1px solid var(--line);border-radius:7px;padding:10px}
.metric-label{color:var(--dim);font-size:11px;margin-bottom:4px}
.metric-value{color:var(--gold-b);font-size:16px;font-weight:600;line-height:1.35;word-break:break-word}
.metric-note{color:var(--dim);font-size:10.5px;line-height:1.55;margin-top:4px}
.tag-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
.tag-card{background:#120e09;border:1px solid var(--line);border-radius:7px;padding:10px}
.tag-title{color:var(--gold);font-size:12px;font-weight:600;margin-bottom:7px}
.tag-values{display:flex;flex-wrap:wrap;gap:5px}
.quick-tag{display:inline-block;border:1px solid #685331;border-radius:12px;padding:3px 8px;color:var(--gold-b);font-size:11.5px;line-height:1.45}
.tag-note{color:var(--dim);font-size:10.5px;line-height:1.55;margin-top:7px}
.rank-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-top:10px}
.table-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:7px}
table{width:100%;border-collapse:collapse;font-size:11.5px;line-height:1.7;min-width:360px}
th,td{border-bottom:1px solid var(--line);padding:7px 8px;text-align:left;vertical-align:top}
th{color:var(--gold);font-weight:600;background:#120e09;white-space:nowrap}
tbody tr:last-child td{border-bottom:0}
td{color:#cfc7b4}
td:first-child{white-space:nowrap;color:var(--gold-b)}
.wide{min-width:680px}
.wx-pill,.tag{color:var(--gold-b);font-weight:600}
.tag{display:inline-block;border:1px solid var(--line);border-radius:4px;padding:1px 5px}
.signal{display:inline-block;color:var(--gold-b);border:1px solid #685331;border-radius:4px;padding:1px 5px;white-space:nowrap}
.final-call{background:#1a140c;border:1px solid var(--gold);border-radius:7px;padding:12px 14px;margin:12px 0;color:var(--gold-b);font-size:15px;font-weight:600;letter-spacing:1px}
.advice-list{margin:12px 0 0;padding-left:20px}
.advice-list li{margin:6px 0;color:#cfc7b4;font-size:12.5px;line-height:1.8}
.card.plain{background:#141009}
.plain h2{color:var(--gold-b);font-size:14px;margin:0 0 10px;letter-spacing:1px;font-weight:600}
.plain ul{margin:0;padding-left:20px}
.plain li{margin:7px 0;font-size:12.5px;line-height:1.85;color:#cfc7b4}
.plain li b{color:var(--gold);font-weight:600}
.dimension-section>h2{margin-top:22px}
@media(max-width:760px){.metric-grid{grid-template-columns:repeat(2,1fr)}.tag-grid{grid-template-columns:1fr}.rank-grid{grid-template-columns:minmax(0,1fr)}}
.foot{color:#7d7566;font-size:11.5px;line-height:1.8;border-top:1px solid var(--line);padding-top:12px}
</style></head><body><div class="wrap">
<h1>四柱八字盘 · ${esc(r.name || '')}</h1>
<div class="sub">${esc(r.stdText)}（${esc(safe(r.gender))}）${r.corrected ? `<br>排盘用时间：${esc(r.usedText)}（已校正真太阳时）` : ''}</div>
${overviewHtml}
<div class="card pillar-board-card"><h2>四柱命盘</h2>${boardHtml}</div>
${quickTagsHtml}
${geJuHtml}
${xiYongHtml}
${shenshaHtml}
${dayunHtml}
${adviceHtml}
${flowHtml}
${liunianHtml}

<div class="foot">
${esc(FIXED_DISCLAIMER)}
</div>
</div></body></html>`;
}

