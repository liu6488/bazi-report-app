// 历法换算与节气：公历 ↔ 农历互转、某年二十四节气精确时刻（精确到秒）。
//
// 一律走 lunar-typescript 算法引擎，禁止 LLM 凭记忆推算农历/闰月/节气。

import { Solar, Lunar } from '../vendor/lunar-typescript/dist/index.mjs';
import { parseKvArgs, pad2 } from './common.mjs';

/** 收集某公历年内的二十四节气（含精确时刻）。
 *  注：库的 getJieQiTable 键名会随内部 i18n 状态在中英文间漂移，不能直接按名取，
 *  故改为取每个节气时刻的日期后，用 getJieQi() 反查中文节气名。 */
function jieQiListOf(year) {
  const seen = new Map();
  for (const baseY of [year - 1, year, year + 1]) {
    const table = Solar.fromYmd(baseY, 6, 1).getLunar().getJieQiTable();
    for (const sol of Object.values(table)) {
      if (sol.getYear() !== year) continue;
      const probe = Solar.fromYmd(sol.getYear(), sol.getMonth(), sol.getDay());
      const name = probe.getLunar().getJieQi();
      if (!name) continue;
      const key = `${sol.getYear()}-${sol.getMonth()}-${sol.getDay()}`;
      if (!seen.has(key)) seen.set(key, { name, solar: sol });
    }
  }
  return [...seen.values()].sort((a, b) => a.solar.toYmdHms().localeCompare(b.solar.toYmdHms()));
}

function solarToLunar(y, m, d, h = 12, mi = 0) {
  const solar = Solar.fromYmdHms(y, m, d, h, mi, 0);
  const lu = solar.getLunar();
  const ec = lu.getEightChar();
  const lines = [];
  lines.push('## 公历 → 农历');
  lines.push('');
  lines.push(`- 公历：${solar.toYmd()}`);
  lines.push(`- 农历：**${lu.getYearInChinese()}年${lu.getMonthInChinese()}月${lu.getDayInChinese()}**${lu.getMonth() < 0 ? '（闰月）' : ''}`);
  lines.push(`- 农历数字：${lu.getYear()}年 ${Math.abs(lu.getMonth())}月${lu.getMonth() < 0 ? '(闰)' : ''} ${lu.getDay()}日`);
  lines.push(`- 生肖：${lu.getYearShengXiao()}　年柱：${ec.getYear()}`);
  lines.push(`- 月柱：${ec.getMonth()}　日柱：${ec.getDay()}`);
  lines.push(`- 干支纪日：${lu.getDayInGanZhi()}`);
  const jq = lu.getJieQi();
  if (jq) lines.push(`- 当日节气：**${jq}**`);
  const festivals = [...lu.getFestivals(), ...solar.getFestivals()];
  if (festivals.length) lines.push(`- 节日：${festivals.join('、')}`);
  const shuJiu = lu.getShuJiu();
  if (shuJiu) lines.push(`- 数九：${shuJiu}`);
  const fu = lu.getFu();
  if (fu) lines.push(`- 三伏：${fu}`);
  return lines.join('\n');
}

function lunarToSolar(y, m, d, leap) {
  const month = leap ? -Math.abs(m) : Math.abs(m);
  const lu = Lunar.fromYmd(y, month, d);
  const solar = lu.getSolar();
  const ec = lu.getEightChar();
  const lines = [];
  lines.push('## 农历 → 公历');
  lines.push('');
  lines.push(`- 农历：${lu.getYearInChinese()}年${lu.getMonthInChinese()}月${lu.getDayInChinese()}（${leap ? '闰' : '平'}年${Math.abs(m)}月${d}日）`);
  lines.push(`- 公历：**${solar.toYmd()}**`);
  lines.push(`- 生肖：${lu.getYearShengXiao()}　年柱：${ec.getYear()}`);
  lines.push(`- 月柱：${ec.getMonth()}　日柱：${ec.getDay()}`);
  return lines.join('\n');
}

function jieQiTable(year) {
  const list = jieQiListOf(year);
  const lines = [];
  lines.push(`## ${year} 年二十四节气（精确时刻，北京时间）`);
  lines.push('');
  lines.push('| 序号 | 节气 | 交节时刻 | 公历日期 |');
  lines.push('|---|---|---|---|');
  list.forEach((x, i) => {
    lines.push(`| ${i + 1} | ${x.name} | ${x.solar.toYmdHms()} | ${x.solar.toYmd()} |`);
  });
  return lines.join('\n');
}

function main() {
  const map = parseKvArgs(process.argv, []);

  if (map.solar) {
    const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\s+(\d{1,2}):(\d{1,2}))?$/.exec(String(map.solar).trim());
    if (!m) throw new Error(`--solar 格式应为 YYYY-MM-DD，收到：${map.solar}`);
    console.log(solarToLunar(+m[1], +m[2], +m[3], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0));
    return;
  }
  if (map.lunar) {
    // 支持 "2026-8-6" 或 "2026-8-6-闰"；也可用 --leap 标记闰月
    const raw = String(map.lunar).trim();
    const leap = raw.includes('闰') || map.leap === 'true' || map.leap === '1';
    const m = /^(\d{4})[-/\s]+(\d{1,2})[-/\s]+(\d{1,2})/.exec(raw);
    if (!m) throw new Error(`--lunar 格式应为 "YYYY-M-D" 或 "YYYY-M-D 闰"，收到：${raw}`);
    console.log(lunarToSolar(+m[1], +m[2], +m[3], leap));
    return;
  }
  if (map.jieqi) {
    const y = Number.parseInt(String(map.jieqi), 10);
    if (!Number.isFinite(y)) throw new Error(`--jieqi 应为年份，收到：${map.jieqi}`);
    console.log(jieQiTable(y));
    return;
  }

  // 无参数：输出当年当月概览
  const now = new Date();
  console.log(solarToLunar(now.getFullYear(), now.getMonth() + 1, now.getDate()));
}

main();
