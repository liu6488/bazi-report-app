// 八字合婚：排双方四柱，逐项比对双方身强、喜用、日柱与夫妻宫、四柱刑冲合害、
// 纳音与五行分布，并附桃花 / 红鸾 / 天喜、双方大运并列时间轴与关系结构 HTML。
//
// 只做**客观比对与罗列**，不下「能不能成」「该不该结」「会不会离婚」的结论，不给化解方术。

import { writeFileSync } from 'node:fs';
import { Solar } from '../vendor/lunar-typescript/dist/index.mjs';
import { parseDateTime, formatDateTime, toTrueSolarTime } from './trueSolarTime.mjs';
import { resolveCityLongitude } from './cityLongitude.mjs';
import {
  zhiRelation, ganRelation, shiShen, wuXingRelation,
  GAN_WUXING, ZHI_WUXING, parseKvArgs,
} from './common.mjs';
import { strength, xiYong } from './mingli.mjs';

const PILLAR_NAMES = ['年柱', '月柱', '日柱', '时柱'];
const SUPPORT_TEN_GODS = new Set(['正印', '偏印', '比肩', '劫财']);
const PRESSURE_TEN_GODS = new Set(['正官', '七杀']);

function buildChart(prefix, map) {
  const time = map[`time${prefix}`];
  if (!time) throw new Error(`缺少参数 --time${prefix}`);
  const stdTime = parseDateTime(time);
  const g = map[`gender${prefix}`] ?? '男';
  const gender = g === '女' || g === '0' || String(g).toLowerCase() === 'female' ? 0 : 1;
  const sect = map[`sect${prefix}`] === '1' ? 1 : 2;
  let longitude;
  if (map[`longitude${prefix}`]) {
    longitude = resolveCityLongitude(map[`longitude${prefix}`]);
    if (longitude === undefined) throw new Error(`无法识别地点：${map[`longitude${prefix}`]}`);
  }
  const used = longitude !== undefined ? toTrueSolarTime(stdTime, longitude).trueSolarTime : stdTime;
  const solar = Solar.fromYmdHms(
    used.getFullYear(), used.getMonth() + 1, used.getDate(),
    used.getHours(), used.getMinutes(), used.getSeconds()
  );
  const lu = solar.getLunar();
  const ec = lu.getEightChar();
  const pillars = {
    年柱: ec.getYear(), 月柱: ec.getMonth(), 日柱: ec.getDay(), 时柱: ec.getTime(),
  };
  const pillarList = Object.entries(pillars).map(([name, ganzhi]) => ({ name, ganzhi }));
  const dayGan = ec.getDayGan();
  const strengthResult = strength(pillarList, dayGan);
  const xiYongResult = xiYong(dayGan, pillars.月柱[1], strengthResult.label);
  return {
    prefix,
    label: gender === 1 ? '男方' : '女方',
    stdTime, used, gender, sect, longitude, ec,
    pillars,
    naYin: {
      年柱: ec.getYearNaYin(), 月柱: ec.getMonthNaYin(), 日柱: ec.getDayNaYin(), 时柱: ec.getTimeNaYin(),
    },
    hideGan: {
      年柱: ec.getYearHideGan(), 月柱: ec.getMonthHideGan(),
      日柱: ec.getDayHideGan(), 时柱: ec.getTimeHideGan(),
    },
    dayGan,
    strength: strengthResult,
    xiYong: xiYongResult,
    shengXiao: lu.getYearShengXiao(),
  };
}

/** 五行统计（含藏干） */
function wuXingCount(chart) {
  const c = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  for (const [name, gz] of Object.entries(chart.pillars)) {
    if (GAN_WUXING[gz[0]]) c[GAN_WUXING[gz[0]]]++;
    if (ZHI_WUXING[gz[1]]) c[ZHI_WUXING[gz[1]]]++;
    for (const hg of chart.hideGan[name] || []) {
      if (GAN_WUXING[hg]) c[GAN_WUXING[hg]]++;
    }
  }
  return c;
}

/** 桃花：申子辰见酉，寅午戌见卯，亥卯未见子，巳酉丑见午 */
function taoHua(zhi) {
  const map = {
    申: '酉', 子: '酉', 辰: '酉',
    寅: '卯', 午: '卯', 戌: '卯',
    亥: '子', 卯: '子', 未: '子',
    巳: '午', 酉: '午', 丑: '午',
  };
  return map[zhi];
}

/** 红鸾 / 天喜：以年支起 */
function hongLuanTianXi(zhi) {
  const zhiList = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
  const luan = ['卯', '寅', '丑', '子', '亥', '戌', '酉', '申', '未', '午', '巳', '辰'];
  const i = zhiList.indexOf(zhi);
  if (i < 0) return null;
  return { hongLuan: luan[i], tianXi: zhiList[(zhiList.indexOf(luan[i]) + 6) % 12] };
}

function renderChart(c) {
  const lines = [];
  lines.push(`- ${c.label}：${formatDateTime(c.used)}（${c.gender === 1 ? '男' : '女'}）${c.longitude !== undefined ? `，经度 ${c.longitude}° 已校正` : '（未校正）'}`);
  lines.push(`- ${c.label}四柱：年 ${c.pillars.年柱} / 月 ${c.pillars.月柱} / 日 ${c.pillars.日柱} / 时 ${c.pillars.时柱}　日主 ${c.dayGan}（${GAN_WUXING[c.dayGan] ?? '?'}）　生肖 ${c.shengXiao}`);
  lines.push(`- ${c.label}身强：${c.strength.label}（${c.strength.total}/10；得令 ${c.strength.deLing}、得地 ${c.strength.deDi}、得生 ${c.strength.deSheng}、得助 ${c.strength.deZhu}）　喜用 ${c.xiYong.xi.join('、') || '—'}　忌 ${c.xiYong.ji.join('、') || '—'}`);
  return lines;
}

function dayunOf(chart, count) {
  const yun = chart.ec.getYun(chart.gender, chart.sect);
  const phases = yun.getDaYun(count).map((dy, idx) => {
    const ganzhi = dy.getGanZhi();
    return {
      index: idx,
      label: ganzhi ? `第${idx + 1}步` : '童限',
      ganzhi: ganzhi || '',
      displayGanzhi: ganzhi || '未入运',
      startAge: dy.getStartAge(),
      endAge: dy.getEndAge(),
      startYear: dy.getStartYear(),
      endYear: dy.getEndYear(),
    };
  });
  return {
    startOffset: `${yun.getStartYear()}年${yun.getStartMonth()}个月${yun.getStartDay()}天`,
    startSolar: yun.getStartSolar().toYmdHms(),
    phases,
  };
}

function phaseEvidence(chart, phase) {
  if (!phase?.ganzhi) {
    return {
      support: 0, pressure: 0, status: '童限 / 未入正式大运',
      evidence: ['该阶段无大运干支，仅记录为童限，不作支持或压力标注'],
    };
  }
  const [gan, zhi] = phase.ganzhi;
  const ganWx = GAN_WUXING[gan];
  const zhiWx = ZHI_WUXING[zhi];
  const tenGod = shiShen(chart.dayGan, gan);
  let support = 0;
  let pressure = 0;
  const evidence = [];

  for (const [part, wx] of [['运干', ganWx], ['运支', zhiWx]]) {
    if (chart.xiYong.xi.includes(wx)) {
      support += 2;
      evidence.push(`${part}${wx}属于本人喜用（支持 +2）`);
    }
    if (chart.xiYong.ji.includes(wx)) {
      pressure += 2;
      evidence.push(`${part}${wx}属于本人所忌（压力 +2）`);
    }
  }
  if (SUPPORT_TEN_GODS.has(tenGod)) {
    support += 1;
    evidence.push(`运干${gan}对日主为${tenGod}（扶助类信号 +1）`);
  } else if (PRESSURE_TEN_GODS.has(tenGod)) {
    pressure += 1;
    evidence.push(`运干${gan}对日主为${tenGod}（约束 / 压力类信号 +1）`);
  } else {
    evidence.push(`运干${gan}对日主为${tenGod}（仅记录十神，不单独加减）`);
  }

  for (const name of PILLAR_NAMES) {
    const natal = chart.pillars[name];
    for (const rel of zhiRelation(zhi, natal[1])) {
      if (rel.includes('合')) {
        support += 1;
        evidence.push(`运支${zhi}与${name}${natal[1]}：${rel}（连接信号 +1）`);
      } else if (/(冲|害|刑)/.test(rel)) {
        pressure += 1;
        evidence.push(`运支${zhi}与${name}${natal[1]}：${rel}（变动 / 压力信号 +1）`);
      } else {
        evidence.push(`运支${zhi}与${name}${natal[1]}：${rel}（重复信号）`);
      }
    }
  }

  let status = '未见明显支持或压力信号';
  if (support > pressure) status = '支持信号较多';
  else if (pressure > support) status = '压力信号较多';
  else if (support > 0) status = '支持与压力信号并见';
  evidence.unshift(`量化计数：支持 ${support}，压力 ${pressure}`);
  return { support, pressure, status, evidence };
}

function phaseAt(phases, year) {
  return phases.find((p) => year >= p.startYear && year <= p.endYear) || null;
}

function pairPhaseEvidence(aPhase, bPhase) {
  if (!aPhase?.ganzhi || !bPhase?.ganzhi) return ['至少一方处于童限，双方运干支关系不比较'];
  const [ag, az] = aPhase.ganzhi;
  const [bg, bz] = bPhase.ganzhi;
  const evidence = [];
  const gr = ganRelation(ag, bg);
  const zr = zhiRelation(az, bz);
  evidence.push(`双方运干：${ag} ↔ ${bg}，${gr.join('、') || '无合克或同干'}`);
  evidence.push(`双方运支：${az} ↔ ${bz}，${zr.join('、') || '无特殊刑冲合害'}`);
  evidence.push(`运干五行：${GAN_WUXING[ag]} ↔ ${GAN_WUXING[bg]}，${wuXingRelation(GAN_WUXING[ag], GAN_WUXING[bg]) || '无直接生克比和描述'}`);
  evidence.push(`运支五行：${ZHI_WUXING[az]} ↔ ${ZHI_WUXING[bz]}，${wuXingRelation(ZHI_WUXING[az], ZHI_WUXING[bz]) || '无直接生克比和描述'}`);
  return evidence;
}

function jointStatus(aEval, bEval) {
  const aSupport = aEval.support > aEval.pressure;
  const bSupport = bEval.support > bEval.pressure;
  const aPressure = aEval.pressure > aEval.support;
  const bPressure = bEval.pressure > bEval.support;
  if (aSupport && bSupport) return '双方支持信号同步';
  if (aPressure && bPressure) return '双方压力信号同步';
  if ((aSupport && bPressure) || (aPressure && bSupport)) return '一方支持、一方压力';
  if (aSupport || bSupport) return '一方支持较多，另一方信号混合或中性';
  if (aPressure || bPressure) return '一方压力较多，另一方信号混合或中性';
  return '双方均未见单一主导信号';
}

function buildTimeline(a, b, map) {
  const count = Math.max(2, Math.min(14, Number.parseInt(map.dayunCount ?? map.count ?? '10', 10) || 10));
  const aYun = dayunOf(a, count);
  const bYun = dayunOf(b, count);
  const all = [...aYun.phases, ...bYun.phases];
  const naturalFrom = Math.min(...all.map((x) => x.startYear));
  const naturalTo = Math.max(...all.map((x) => x.endYear));
  const from = map.from ? Number.parseInt(map.from, 10) : naturalFrom;
  const to = map.to ? Number.parseInt(map.to, 10) : naturalTo;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from > to) {
    throw new Error('--from / --to 必须是有效年份，且 from 不得晚于 to');
  }
  const boundaries = new Set([from, to + 1]);
  for (const p of all) {
    const start = Math.max(from, p.startYear);
    const end = Math.min(to, p.endYear);
    if (start <= end) {
      boundaries.add(start);
      boundaries.add(end + 1);
    }
  }
  const sorted = [...boundaries].sort((x, y) => x - y);
  const rows = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const startYear = sorted[i];
    const endYear = sorted[i + 1] - 1;
    if (startYear > endYear) continue;
    const aPhase = phaseAt(aYun.phases, startYear);
    const bPhase = phaseAt(bYun.phases, startYear);
    if (!aPhase && !bPhase) continue;
    const aEval = aPhase ? phaseEvidence(a, aPhase) : { support: 0, pressure: 0, status: '超出所列大运范围', evidence: ['无数据'] };
    const bEval = bPhase ? phaseEvidence(b, bPhase) : { support: 0, pressure: 0, status: '超出所列大运范围', evidence: ['无数据'] };
    rows.push({
      startYear, endYear, aPhase, bPhase, aEval, bEval,
      joint: jointStatus(aEval, bEval),
      pairEvidence: pairPhaseEvidence(aPhase, bPhase),
    });
  }
  return { count, from, to, aYun, bYun, rows };
}

function shortEvidence(ev) {
  return ev.evidence.slice(0, 3).join('；');
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[ch]);
}

function relationSnapshot(a, b) {
  const dayA = a.pillars.日柱;
  const dayB = b.pillars.日柱;
  const dayGan = ganRelation(dayA[0], dayB[0]);
  const dayZhi = zhiRelation(dayA[1], dayB[1]);
  const sharedXi = a.xiYong.xi.filter((w) => b.xiYong.xi.includes(w));
  const conflicts = [
    ...a.xiYong.xi.filter((w) => b.xiYong.ji.includes(w)).map((w) => `${a.label}喜${w} / ${b.label}忌${w}`),
    ...b.xiYong.xi.filter((w) => a.xiYong.ji.includes(w)).map((w) => `${b.label}喜${w} / ${a.label}忌${w}`),
  ];
  return [
    { type: 'neutral', title: '日干关系', value: dayGan.join('、') || '无合无克' },
    { type: dayZhi.some((x) => /(冲|害|刑)/.test(x)) ? 'pressure' : dayZhi.some((x) => x.includes('合')) ? 'support' : 'neutral', title: '夫妻宫关系', value: dayZhi.join('、') || '无刑冲合害' },
    { type: sharedXi.length ? 'support' : 'neutral', title: '共同喜用', value: sharedXi.join('、') || '无明显交集' },
    { type: conflicts.length ? 'pressure' : 'neutral', title: '喜忌交叉', value: conflicts.join('；') || '未见明显交叉' },
  ];
}

function renderHtml(a, b, timeline) {
  const cards = relationSnapshot(a, b).map((x) => `
    <article class="evidence ${x.type}"><span>${esc(x.title)}</span><strong>${esc(x.value)}</strong></article>`).join('');
  const rows = timeline.rows.map((r) => {
    const aGz = r.aPhase?.displayGanzhi || '—';
    const bGz = r.bPhase?.displayGanzhi || '—';
    const details = [
      `${a.label}：${r.aEval.evidence.join('；')}`,
      `${b.label}：${r.bEval.evidence.join('；')}`,
      `双方阶段关系：${r.pairEvidence.join('；')}`,
    ].join('\n');
    const cls = r.joint.includes('压力信号同步') ? 'pressure' : r.joint.includes('支持信号同步') ? 'support' : 'mixed';
    return `<tr>
      <td class="years">${r.startYear}${r.startYear === r.endYear ? '' : `–${r.endYear}`}</td>
      <td><b>${esc(aGz)}</b><small>${esc(r.aEval.status)} · 支${r.aEval.support}/压${r.aEval.pressure}</small></td>
      <td><b>${esc(bGz)}</b><small>${esc(r.bEval.status)} · 支${r.bEval.support}/压${r.bEval.pressure}</small></td>
      <td><span class="badge ${cls}">${esc(r.joint)}</span><details><summary>查看客观证据</summary><pre>${esc(details)}</pre></details></td>
    </tr>`;
  }).join('');
  return `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>八字关系结构与大运并列时间轴</title>
<style>
:root{--bg:#f5f1e8;--paper:#fffdf8;--ink:#292722;--muted:#716b60;--line:#d8cfbf;--support:#2f7555;--support-bg:#e4f2e9;--pressure:#a34b45;--pressure-bg:#f7e6e3;--mixed:#866c2f;--mixed-bg:#f3ecd5}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.65 system-ui,-apple-system,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif}.wrap{max-width:1180px;margin:auto;padding:36px 22px 60px}header{background:linear-gradient(135deg,#2d443a,#735e38);color:#fff;border-radius:20px;padding:28px 30px;box-shadow:0 12px 28px #493b2726}h1{margin:0 0 8px;font:700 30px/1.25 Georgia,"Noto Serif SC",serif}header p{margin:0;color:#eee7da}.people{display:grid;grid-template-columns:1fr auto 1fr;gap:18px;align-items:center;margin:22px 0}.person,.evidence,.panel{background:var(--paper);border:1px solid var(--line);border-radius:16px}.person{padding:20px}.person h2{margin:0 0 6px;font-size:21px}.person p{margin:4px 0;color:var(--muted)}.bridge{font-size:28px;color:#806d48}.snapshot{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0 24px}.evidence{padding:14px;border-top:4px solid #938b7e}.evidence.support{border-top-color:var(--support)}.evidence.pressure{border-top-color:var(--pressure)}.evidence span{display:block;color:var(--muted);font-size:13px}.evidence strong{display:block;margin-top:5px}.panel{padding:20px;overflow:hidden}.panel h2{margin:0 0 6px}.note{color:var(--muted);margin:0 0 16px}.legend{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:14px}.badge{display:inline-block;padding:3px 9px;border-radius:999px;font-size:12px;background:#eee}.badge.support{color:var(--support);background:var(--support-bg)}.badge.pressure{color:var(--pressure);background:var(--pressure-bg)}.badge.mixed{color:var(--mixed);background:var(--mixed-bg)}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse;min-width:850px}th,td{padding:12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}th{position:sticky;top:0;background:#eee8dc;z-index:1}.years{white-space:nowrap;font-weight:700}td small{display:block;color:var(--muted);margin-top:4px}details{margin-top:7px}summary{cursor:pointer;color:#65583d}pre{white-space:pre-wrap;font:12px/1.55 ui-monospace,SFMono-Regular,Consolas,monospace;background:#f3efe7;padding:10px;border-radius:9px}.method{margin-top:18px;padding:16px 18px;border-left:4px solid #8d7b57;background:#eee8dc;border-radius:4px 12px 12px 4px}.method ul{margin:6px 0 0;padding-left:20px}@media(max-width:800px){.people{grid-template-columns:1fr}.bridge{text-align:center;transform:rotate(90deg)}.snapshot{grid-template-columns:1fr 1fr}}@media(max-width:520px){.snapshot{grid-template-columns:1fr}.wrap{padding:18px 10px}h1{font-size:24px}}
</style></head><body><main class="wrap">
<header><h1>八字关系结构与大运并列时间轴</h1><p>仅展示传统规则下可复核的结构与阶段信号；不划分婚配等级，不作离婚或婚姻成败断言。</p></header>
<section class="people"><article class="person"><h2>${esc(a.label)} · ${esc(a.pillars.日柱)}日</h2><p>四柱：${esc(Object.values(a.pillars).join(' / '))}</p><p>身强：${esc(a.strength.label)}（${a.strength.total}/10） · 喜用：${esc(a.xiYong.xi.join('、') || '—')}</p><p>起运：${esc(timeline.aYun.startSolar)}</p></article><div class="bridge">⇄</div><article class="person"><h2>${esc(b.label)} · ${esc(b.pillars.日柱)}日</h2><p>四柱：${esc(Object.values(b.pillars).join(' / '))}</p><p>身强：${esc(b.strength.label)}（${b.strength.total}/10） · 喜用：${esc(b.xiYong.xi.join('、') || '—')}</p><p>起运：${esc(timeline.bYun.startSolar)}</p></article></section>
<section class="snapshot">${cards}</section>
<section class="panel"><h2>${timeline.from}–${timeline.to} 大运并列时间轴</h2><p class="note">每行按双方大运交界自动切段。“支持 / 压力”是规则信号计数，不等于现实关系好坏。</p><div class="legend"><span class="badge support">双方支持信号同步</span><span class="badge pressure">双方压力信号同步</span><span class="badge mixed">错位、混合或中性</span></div><div class="table-wrap"><table><thead><tr><th>年份</th><th>${esc(a.label)}大运</th><th>${esc(b.label)}大运</th><th>同阶段状态与证据</th></tr></thead><tbody>${rows}</tbody></table></div></section>
<section class="method"><strong>证据口径</strong><ul><li>运干、运支落入本人喜用：各记支持 2；落入本人所忌：各记压力 2。</li><li>运干为印比类：记扶助信号 1；为官杀类：记约束 / 压力信号 1。</li><li>运支与命局地支六合：记连接信号 1；六冲、六害、子卯刑、自刑：记变动 / 压力信号 1。</li><li>所有判据均在“查看客观证据”中展开；未使用婚配等级，也不从时间轴推断具体事件。</li></ul></section>
</main></body></html>`;
}

function main() {
  const map = parseKvArgs(process.argv, []);
  const a = buildChart('1', map);
  const b = buildChart('2', map);
  const [A, B] = a.label === '男方' ? [a, b] : [b, a];
  const timeline = buildTimeline(A, B, map);

  const lines = [];
  lines.push('## 八字合婚比对');
  lines.push('');
  lines.push('> 以下为传统合婚判据的**客观罗列**，不构成婚姻建议。合与不合由当事人相处决定，与命理标注无关；不据此判断离婚、分手或婚姻成败。');
  lines.push('');
  lines.push('### 一、双方命盘');
  lines.push('');
  renderChart(A).forEach((l) => lines.push(l));
  renderChart(B).forEach((l) => lines.push(l));
  lines.push('');

  const yearZhiA = A.pillars.年柱[1];
  const yearZhiB = B.pillars.年柱[1];
  lines.push('### 二、年支生肖关系');
  lines.push('');
  lines.push(`- ${A.shengXiao}（${yearZhiA}） ↔ ${B.shengXiao}（${yearZhiB}）：${zhiRelation(yearZhiA, yearZhiB).join('、') || '无特殊刑冲合害'}`);
  lines.push('');

  lines.push('### 三、四柱逐一比对');
  lines.push('');
  lines.push('| 柱 | 男方 | 女方 | 地支关系 | 天干关系 |');
  lines.push('|---|---|---|---|---|');
  for (const name of PILLAR_NAMES) {
    const pa = A.pillars[name];
    const pb = B.pillars[name];
    lines.push(`| ${name} | ${pa} | ${pb} | ${zhiRelation(pa[1], pb[1]).join('、') || '—'} | ${ganRelation(pa[0], pb[0]).join('、') || '—'} |`);
  }
  lines.push('');

  const da = A.pillars.日柱;
  const db = B.pillars.日柱;
  const dayZhi = zhiRelation(da[1], db[1]);
  const dayGanRel = ganRelation(da[0], db[0]);
  lines.push('### 四、日柱与夫妻宫关系');
  lines.push('');
  lines.push(`- 男方日柱 ${da}　女方日柱 ${db}`);
  lines.push(`- 日干关系：${dayGanRel.join('、') || '无合无克'}`);
  lines.push(`- 夫妻宫（日支）关系：${dayZhi.join('、') || '无刑冲合害'}`);
  lines.push(`- 天干有合：${dayGanRel.some((x) => x.includes('合')) ? '是' : '否'}；夫妻宫有合：${dayZhi.some((x) => x.includes('合')) ? '是' : '否'}。仅记录关系，不据此划分婚配等级。`);
  lines.push(`- 日干十神互看：${A.dayGan}见${db[0]}为${shiShen(A.dayGan, db[0])}；${B.dayGan}见${da[0]}为${shiShen(B.dayGan, da[0])}`);
  lines.push('');

  lines.push('### 五、纳音关系');
  lines.push('');
  lines.push('| 柱 | 男方纳音 | 女方纳音 |');
  lines.push('|---|---|---|');
  for (const name of PILLAR_NAMES) lines.push(`| ${name} | ${A.naYin[name]} | ${B.naYin[name]} |`);
  lines.push('');

  const ca = wuXingCount(A);
  const cb = wuXingCount(B);
  lines.push('### 六、身强、喜用与五行分布');
  lines.push('');
  lines.push('| 项目 | 男方 | 女方 |');
  lines.push('|---|---|---|');
  lines.push(`| 身强 | ${A.strength.label}（${A.strength.total}/10） | ${B.strength.label}（${B.strength.total}/10） |`);
  lines.push(`| 喜用 | ${A.xiYong.xi.join('、') || '—'} | ${B.xiYong.xi.join('、') || '—'} |`);
  lines.push(`| 忌神 | ${A.xiYong.ji.join('、') || '—'} | ${B.xiYong.ji.join('、') || '—'} |`);
  for (const k of ['木', '火', '土', '金', '水']) lines.push(`| ${k}（含藏干计数） | ${ca[k]} | ${cb[k]} |`);
  const sharedXi = A.xiYong.xi.filter((w) => B.xiYong.xi.includes(w));
  const aXiBJi = A.xiYong.xi.filter((w) => B.xiYong.ji.includes(w));
  const bXiAJi = B.xiYong.xi.filter((w) => A.xiYong.ji.includes(w));
  lines.push('');
  lines.push(`- 共同喜用：${sharedXi.join('、') || '无明显交集'}`);
  lines.push(`- 喜忌交叉：${aXiBJi.length || bXiAJi.length ? [
    aXiBJi.length ? `男方喜用 ${aXiBJi.join('、')} 同时为女方所忌` : '',
    bXiAJi.length ? `女方喜用 ${bXiAJi.join('、')} 同时为男方所忌` : '',
  ].filter(Boolean).join('；') : '未见明显交叉'}`);
  lines.push('- 五行计数只作分布证据；不以“一方缺、另一方旺”直接判为互补。');
  lines.push('');

  lines.push('### 七、桃花与红鸾天喜');
  lines.push('');
  for (const [c, other] of [[A, B], [B, A]]) {
    const yz = c.pillars.年柱[1];
    const dz = c.pillars.日柱[1];
    const th1 = taoHua(yz);
    const th2 = taoHua(dz);
    const hltx = hongLuanTianXi(yz);
    const marks = [`年支桃花 ${th1 ?? '—'}`, `日支桃花 ${th2 ?? '—'}`, `红鸾 ${hltx?.hongLuan ?? '—'}`, `天喜 ${hltx?.tianXi ?? '—'}`];
    const hit = [];
    if (th1 && other.pillars.日柱[1] === th1) hit.push('对方日支恰为本人年支桃花');
    if (th2 && other.pillars.日柱[1] === th2) hit.push('对方日支恰为本人日支桃花');
    if (hltx && other.pillars.日柱[1] === hltx.hongLuan) hit.push('对方日支恰为本人红鸾');
    if (hltx && other.pillars.日柱[1] === hltx.tianXi) hit.push('对方日支恰为本人天喜');
    lines.push(`- ${c.label}（年支${yz}）：${marks.join('　')}${hit.length ? '　→ ' + hit.join('；') : ''}`);
  }
  lines.push('');

  lines.push('### 八、双方大运并列时间轴');
  lines.push('');
  lines.push(`- 男方交运：${timeline.aYun.startSolar}（约出生后 ${timeline.aYun.startOffset}）`);
  lines.push(`- 女方交运：${timeline.bYun.startSolar}（约出生后 ${timeline.bYun.startOffset}）`);
  lines.push(`- 比对范围：${timeline.from}—${timeline.to}；每逢任一方换运即切分新阶段。`);
  lines.push('');
  lines.push('| 年份 | 男方大运与状态 | 女方大运与状态 | 同阶段关系状态 |');
  lines.push('|---|---|---|---|');
  for (const r of timeline.rows) {
    const years = r.startYear === r.endYear ? `${r.startYear}` : `${r.startYear}–${r.endYear}`;
    const aText = `${r.aPhase?.displayGanzhi || '—'}；${r.aEval.status}（支${r.aEval.support}/压${r.aEval.pressure}）`;
    const bText = `${r.bPhase?.displayGanzhi || '—'}；${r.bEval.status}（支${r.bEval.support}/压${r.bEval.pressure}）`;
    lines.push(`| ${years} | ${aText} | ${bText} | ${r.joint} |`);
  }
  lines.push('');

  lines.push('### 九、时间轴客观证据');
  lines.push('');
  timeline.rows.forEach((r) => {
    const years = r.startYear === r.endYear ? `${r.startYear}` : `${r.startYear}–${r.endYear}`;
    lines.push(`#### ${years}：${r.joint}`);
    lines.push(`- 男方 ${r.aPhase?.displayGanzhi || '—'}：${shortEvidence(r.aEval)}`);
    lines.push(`- 女方 ${r.bPhase?.displayGanzhi || '—'}：${shortEvidence(r.bEval)}`);
    lines.push(`- 双方阶段关系：${r.pairEvidence.join('；')}`);
    lines.push('');
  });
  lines.push('> 支持 / 压力状态来自上列固定计数规则，只表示传统命理元素在同一时期的分布，不等于感情质量，更不能用于推断离婚、分手或具体事件。');

  if (map.html) {
    writeFileSync(String(map.html), renderHtml(A, B, timeline), 'utf8');
    lines.push('');
    lines.push(`- HTML 关系结构页：${map.html}`);
  }
  lines.push('');
  lines.push('> 本引擎只负责比对计算，不判吉凶、不给婚姻结论。');

  console.log(lines.join('\n'));
}

main();
