// 神煞：按传统口诀查表列出名称、分类与落点；不推断现实，不提供建议或化解方案。
// 用法：node shensa.mjs --time "1990-05-20 14:30" --gender 男 --longitude 北京 [--year 2026]
//   --year 另出该年流年十二神（太岁/青龙/丧门/…/病符）

import { Solar } from '../vendor/lunar-typescript/dist/index.mjs';
import { parseDateTime, formatDateTime, toTrueSolarTime } from './trueSolarTime.mjs';
import { resolveCityLongitude } from './cityLongitude.mjs';
import { shenSha, buildCtx, liuNianShen } from './mingli.mjs';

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
  let longitude;
  if (map.longitude) {
    longitude = resolveCityLongitude(map.longitude);
    if (longitude === undefined) throw new Error(`无法识别地点：${map.longitude}`);
  }
  return {
    time: map.time,
    gender: map.gender === '女' || map.gender === '0' ? 0 : 1,
    sect: map.sect === '1' ? 1 : 2,
    longitude,
    year: map.year ? Number.parseInt(map.year, 10) : null,
  };
}

function main() {
  const args = parseArgs(process.argv);
  const stdTime = parseDateTime(args.time);
  let used = stdTime;
  let note = '未做真太阳时校正（未提供出生地，按钟表时间排盘）';
  if (args.longitude !== undefined) {
    const r = toTrueSolarTime(stdTime, args.longitude);
    used = r.trueSolarTime;
    note = `已按经度 ${args.longitude}° 校正，合计 ${r.totalOffsetMinutes.toFixed(1)} 分`;
  }

  const solar = Solar.fromYmdHms(
    used.getFullYear(), used.getMonth() + 1, used.getDate(),
    used.getHours(), used.getMinutes(), used.getSeconds()
  );
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();

  const pillars = [
    { name: '年柱', ganzhi: ec.getYear() },
    { name: '月柱', ganzhi: ec.getMonth() },
    { name: '日柱', ganzhi: ec.getDay() },
    { name: '时柱', ganzhi: ec.getTime() },
  ];
  const ctx = buildCtx(pillars, ec.getYearNaYin(), ec.getDayXunKong(), args.gender);
  const all = shenSha(ctx);

  const L = [];
  L.push('## 神煞（全量）');
  L.push('');
  L.push(`- 排盘时间：${formatDateTime(used)}（${args.gender === 1 ? '男' : '女'}）`);
  L.push(`- ${note}`);
  L.push(`- 四柱：${pillars.map((p) => `${p.name} ${p.ganzhi}`).join('　|　')}`);
  L.push(`- 年柱纳音：${ec.getYearNaYin()}　·　日柱旬空：${ec.getDayXunKong()}`);
  L.push(`- 共查得 **${all.length}** 项`);
  L.push('');

  const groups = [
    ['吉', all.filter((x) => x.kind === '吉')],
    ['中性', all.filter((x) => x.kind === '中性')],
    ['凶', all.filter((x) => x.kind === '凶')],
  ];
  for (const [gname, arr] of groups) {
    if (!arr.length) continue;
    L.push(`### ${gname}星（${arr.length} 项）`);
    L.push('');
    L.push('| 神煞 | 落点 | 传统名称说明 |');
    L.push('|---|---|---|');
    for (const s of arr) {
      const where = s.hits.map((h) => h.text).join('、');
      L.push(`| **${s.name}** | ${where} | ${s.traditionalNote || '传统口诀中的名称标签，不据此推断个人性格、健康、关系、财务、职业或具体事件'} |`);
    }
    L.push('');
  }

  // 流年十二神
  if (args.year) {
    // 流年干支以立春分界（与排盘同一口径）
    const lg = Solar.fromYmd(args.year, 6, 1).getLunar();
    const lgz = lg.getYearInGanZhiByLiChun();
    const s = liuNianShen(ctx.yearZhi, lgz[1]);
    L.push(`### ${args.year} 年流年神煞（${lgz}）`);
    L.push('');
    L.push(`- **${s.name}**（${s.kind}）：${s.traditionalNote || '传统流年十二神名称标签'}（年支 ${ctx.yearZhi} → 流年支 ${lgz[1]}）。该标签只作传统分类，不用于推断现实事件或安排行动。`);
    L.push('');
  }

  L.push('---');
  L.push('');
  L.push('**说白了**：神煞是按出生盘中的传统符号查出的名称标签，就像分类目录里的条目；它只告诉你按哪套口诀查到了什么，不说明一个人的性格、健康、关系、财务、职业或未来会怎样，也不提供破解方法。');
  L.push('');
  L.push('> 以上按通行口诀由干支查表得出，属民俗文化范畴，仅供娱乐参考。');

  console.log(L.join('\n'));
}

main();
