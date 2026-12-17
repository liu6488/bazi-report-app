// 黄历宜忌查询：输出指定日期（可连续多日）的传统黄历标注——干支、生肖冲煞、彭祖百忌、
// 喜/财/福神方位、值神、吉神、日九星、宜忌事项、当日节气。
//
// 本脚本只做**客观展示**传统黄历的既有标注，不做择日建议、不判吉凶、不给化解方术。

import { Solar } from '../vendor/lunar-typescript/dist/index.mjs';
import { parseKvArgs, pad2 } from './common.mjs';

const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function fmt(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

function joinOrDash(arr) {
  return Array.isArray(arr) && arr.length ? arr.join('、') : '—';
}

function renderDay(d) {
  const solar = Solar.fromYmdHms(d.getFullYear(), d.getMonth() + 1, d.getDate(), 12, 0, 0);
  const lu = solar.getLunar();
  const ec = lu.getEightChar();
  const lines = [];

  lines.push(`### ${fmt(d)}（${WEEK[d.getDay()]}）`);
  lines.push('');
  lines.push(`- **农历**：${lu.getYearInChinese()}年${lu.getMonthInChinese()}月${lu.getDayInChinese()}　（生肖属${lu.getYearShengXiao()}）`);
  lines.push(`- **干支**：${ec.getYear()}年 ${ec.getMonth()}月 ${ec.getDay()}日`);
  const jq = lu.getJieQi();
  if (jq) lines.push(`- **节气**：${jq}`);
  lines.push(`- **冲煞**：冲${lu.getDayChongDesc()}　煞${lu.getDaySha()}`);
  lines.push(`- **彭祖百忌**：${lu.getPengZuGan()}；${lu.getPengZuZhi()}`);
  lines.push(`- **值神**：${lu.getDayTianShen()}`);
  lines.push(`- **吉神宜趋**：${joinOrDash(lu.getDayJiShen())}`);
  const star = lu.getDayNineStar();
  if (star) lines.push(`- **日九星**：${star}`);
  lines.push(`- **方位**：喜神${lu.getDayPositionXiDesc()}　财神${lu.getDayPositionCaiDesc()}　福神${lu.getDayPositionFuDesc()}`);
  lines.push(`- **宜**：${joinOrDash(lu.getDayYi())}`);
  lines.push(`- **忌**：${joinOrDash(lu.getDayJi())}`);

  // lunar-typescript 提供当日 13 段时辰（子时拆为 00:00 与 23:00）的历书宜忌，直接展示原始口径。
  const times = typeof lu.getTimes === 'function' ? lu.getTimes() : [];
  if (times.length) {
    lines.push('- **时辰宜忌**：');
    for (const t of times) {
      lines.push(`  - ${t.getMinHm()}–${t.getMaxHm()} ${t.getGanZhi()}：宜 ${joinOrDash(t.getYi())}；忌 ${joinOrDash(t.getJi())}`);
    }
  }
  lines.push('');
  return lines.join('\n');
}

function main() {
  const map = parseKvArgs(process.argv, []);
  let start;
  if (map.date) {
    const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(String(map.date).trim());
    if (!m) throw new Error(`--date 格式应为 YYYY-MM-DD，收到：${map.date}`);
    start = new Date(+m[1], +m[2] - 1, +m[3]);
  } else {
    const now = new Date();
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  let days = map.days ? Number.parseInt(map.days, 10) : 1;
  if (!Number.isFinite(days) || days < 1) days = 1;
  if (days > 31) days = 31;

  const out = [];
  out.push('## 黄历宜忌');
  out.push('');
  out.push(`> 以下为传统黄历的既有标注，**客观罗列，不构成择日建议，也不判吉凶**。传统历书版本不同，宜忌条目会有出入。`);
  out.push('');
  for (let i = 0; i < days; i++) {
    out.push(renderDay(addDays(start, i)));
  }
  console.log(out.join('\n'));
}

main();
