// 流年 / 流月 / 流日 / 流时：在四柱命盘基础上，排出指定流年的十二个流月区间（按节气分界），
// 并可下钻到某流月的逐日干支（流日）与某日的十二时辰干支（流时）。
//
// 一律走 lunar-typescript 算法引擎，禁止 LLM 凭记忆推算干支/节气。

import { Solar } from '../vendor/lunar-typescript/dist/index.mjs';
import { parseDateTime, formatDateTime, toTrueSolarTime, hourToZhiName } from './trueSolarTime.mjs';
import { resolveCityLongitude } from './cityLongitude.mjs';
import {
  zhiRelation, ganRelation, hourGanZhi, shiShen, GAN_WUXING, parseKvArgs, pad2,
} from './common.mjs';

const SHI_CHEN = ['子(23-01)', '丑(01-03)', '寅(03-05)', '卯(05-07)', '辰(07-09)', '巳(09-11)',
  '午(11-13)', '未(13-15)', '申(15-17)', '酉(17-19)', '戌(19-21)', '亥(21-23)'];
const YUE_NAME = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '冬月', '腊月'];

function fmt(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

/** 构造指定公历日期的 Solar。
 *  取当日正午 12:00 为归属代表时刻：交节在正午前的当天算新节气，正午后的顺延一日——
 *  这是不引入精确交节时刻时的最公允折中，边界误差最多半天。 */
function solarOf(d) {
  return Solar.fromYmdHms(d.getFullYear(), d.getMonth() + 1, d.getDate(), 12, 0, 0);
}

/** 在 [from, to] 内找到某柱干支的连续区间（用于定位流年立春分界） */
function rangeOfGanZhi(from, to, ganZhi, picker) {
  let start = null, end = null;
  for (let d = new Date(from); d <= to; d = addDays(d, 1)) {
    if (picker(solarOf(d)) === ganZhi) {
      if (!start) start = new Date(d);
      end = new Date(d);
    }
  }
  return { start, end };
}

function main() {
  const argv = process.argv;
  const map = parseKvArgs(argv, ['time']);
  const stdTime = parseDateTime(map.time);
  const g = map.gender ?? '男';
  const gender = g === '女' || g === '0' || String(g).toLowerCase() === 'female' ? 0 : 1;
  const sect = map.sect === '1' ? 1 : 2;
  const year = map.year ? Number.parseInt(map.year, 10) : new Date().getFullYear();
  const monthNo = map.month ? Number.parseInt(map.month, 10) : null;
  const dayStr = map.day || null;

  let longitude;
  if (map.longitude) {
    longitude = resolveCityLongitude(map.longitude);
    if (longitude === undefined) throw new Error(`无法识别地点：${map.longitude}`);
  }
  const used = longitude !== undefined ? toTrueSolarTime(stdTime, longitude).trueSolarTime : stdTime;

  const solar = Solar.fromYmdHms(
    used.getFullYear(), used.getMonth() + 1, used.getDate(),
    used.getHours(), used.getMinutes(), used.getSeconds()
  );
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();

  const pillars = {
    年柱: ec.getYear(), 月柱: ec.getMonth(), 日柱: ec.getDay(), 时柱: ec.getTime(),
  };
  const dayGan = ec.getDayGan();

  // ---- 定位流年与其所在大运 ----
  const yun = ec.getYun(gender, sect);
  const daYunList = yun.getDaYun(12);
  let curDaYun = null, liuNianObj = null;
  for (const dy of daYunList) {
    const ln = dy.getLiuNian(12).find((n) => n.getYear() === year);
    if (ln) { curDaYun = dy; liuNianObj = ln; break; }
  }
  if (!liuNianObj) throw new Error(`未排到 ${year} 年的流年，请扩大 --count 或换一个年份`);

  const yearGanZhi = liuNianObj.getGanZhi();

  // ---- 流年起止（按立春分界，逐日扫描定位） ----
  const scanFrom = new Date(year, 0, 1);
  const scanTo = new Date(year + 1, 2, 1);
  const yr = rangeOfGanZhi(scanFrom, scanTo, yearGanZhi, (s) => s.getLunar().getEightChar().getYear());

  // ---- 流月区间：在流年内逐日扫描月柱变化 ----
  const liuYue = liuNianObj.getLiuYue();
  const monthRanges = [];
  if (yr.start && yr.end) {
    let cur = null;
    for (let d = new Date(yr.start); d <= yr.end; d = addDays(d, 1)) {
      const mgz = solarOf(d).getLunar().getEightChar().getMonth();
      if (!cur || cur.ganZhi !== mgz) {
        cur = { ganZhi: mgz, start: new Date(d), end: new Date(d) };
        monthRanges.push(cur);
      } else {
        cur.end = new Date(d);
      }
    }
  }

  const lines = [];
  lines.push('## 流年 · 流月 · 流日 · 流时');
  lines.push('');
  lines.push(`- 出生：${formatDateTime(used)}（${gender === 1 ? '男' : '女'}）${map.longitude ? `，经度 ${longitude}° 已校正` : '（未做真太阳时校正）'}`);
  lines.push(`- 命盘：年 ${pillars.年柱} / 月 ${pillars.月柱} / 日 ${pillars.日柱} / 时 ${pillars.时柱}　日主 **${dayGan}**（${GAN_WUXING[dayGan] ?? '?'}）`);
  lines.push(`- 目标流年：**${year} ${yearGanZhi}**　所在大运：**${curDaYun.getGanZhi() || '未入运'}**（${curDaYun.getStartYear()} → ${curDaYun.getEndYear()}）`);
  lines.push(`- 流年天干十神：${yearGanZhi[0]} 对日主 ${dayGan} 为 **${shiShen(dayGan, yearGanZhi[0])}**`);
  if (yr.start && yr.end) lines.push(`- 流年区间（立春分界）：${fmt(yr.start)} ~ ${fmt(yr.end)}`);

  // 流年与命局的干支关系
  const rels = [];
  for (const [name, gz] of Object.entries(pillars)) {
    const all = [
      ...zhiRelation(gz[1], yearGanZhi[1]),
      ...ganRelation(gz[0], yearGanZhi[0]).filter((x) => !x.includes('相比')),
    ];
    if (all.length) rels.push(`　- 与${name}（${gz}）：${all.join('、')}`);
  }
  if (rels.length) {
    lines.push('- 流年与命局：');
    rels.forEach((r) => lines.push(r));
  }

  lines.push('');

  // ---- 流月表 ----
  lines.push('### 流月（按节气分界）');
  lines.push('');
  lines.push('| 流月 | 干支 | 公历区间 | 与命局 |');
  lines.push('|---|---|---|---|');
  monthRanges.forEach((m, i) => {
    const rel = [];
    for (const [name, gz] of Object.entries(pillars)) {
      const r = zhiRelation(gz[1], m.ganZhi[1]);
      r.forEach((x) => rel.push(`${name}：${x}`));
    }
    lines.push(`| ${YUE_NAME[i] ?? `第${i + 1}月`} | ${m.ganZhi} | ${fmt(m.start)} ~ ${fmt(m.end)} | ${rel.length ? rel.join('；') : '—'} |`);
  });

  // ---- 下钻：流日 ----
  if (monthNo !== null && monthNo >= 1 && monthNo <= monthRanges.length) {
    const m = monthRanges[monthNo - 1];
    lines.push('');
    lines.push(`### 流日：${YUE_NAME[monthNo - 1]}（${m.ganZhi}）${fmt(m.start)} ~ ${fmt(m.end)}`);
    lines.push('');
    lines.push('| 公历 | 日干支 | 农历 | 与命局 |');
    lines.push('|---|---|---|---|');
    for (let d = new Date(m.start); d <= m.end; d = addDays(d, 1)) {
      const s = solarOf(d);
      const lu = s.getLunar();
      const dgz = lu.getEightChar().getDay();
      const rel = [];
      for (const [name, gz] of Object.entries(pillars)) {
        const r = zhiRelation(gz[1], dgz[1]);
        r.forEach((x) => rel.push(`${name}：${x}`));
      }
      lines.push(`| ${fmt(d)} | ${dgz} | ${lu.getMonthInChinese()}月${lu.getDayInChinese()} | ${rel.length ? rel.join('；') : '—'} |`);
    }
  }

  // ---- 下钻：流时 ----
  if (dayStr) {
    const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(dayStr.trim());
    if (!m) throw new Error(`--day 格式应为 YYYY-MM-DD，收到：${dayStr}`);
    const dd = new Date(+m[1], +m[2] - 1, +m[3]);
    const s = solarOf(dd);
    const dgz = s.getLunar().getEightChar().getDay();
    const dg = dgz[0];
    lines.push('');
    lines.push(`### 流时：${fmt(dd)}（日柱 ${dgz}）`);
    lines.push('');
    lines.push('| 时辰 | 干支 | 与命局 |');
    lines.push('|---|---|---|');
    for (let i = 0; i < 12; i++) {
      const gz = hourGanZhi(dg, i);
      const rel = [];
      for (const [name, pgz] of Object.entries(pillars)) {
        const r = zhiRelation(pgz[1], gz[1]);
        r.forEach((x) => rel.push(`${name}：${x}`));
      }
      lines.push(`| ${SHI_CHEN[i]} | ${gz} | ${rel.length ? rel.join('；') : '—'} |`);
    }
  }

  lines.push('');
  lines.push('> 本引擎只负责排盘计算，不判吉凶；解读须遵守非绝对化、不恐吓的原则。');

  console.log(lines.join('\n'));
}

main();
