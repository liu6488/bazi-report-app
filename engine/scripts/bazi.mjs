// 四柱八字排盘：四柱基础命盘（含每柱神煞）与简版岁运报告。
//
// 排盘一律走 lunar-typescript 算法引擎，禁止 LLM 凭记忆推算干支/节气。

// 依赖内置于 vendor/，用相对路径引用，安装后无需 npm install。
import { Solar } from '../vendor/lunar-typescript/dist/index.mjs';
import { parseDateTime, formatDateTime, toTrueSolarTime, hourToZhiName } from './trueSolarTime.mjs';
import { resolveCityLongitude } from './cityLongitude.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { renderHtml } from './bazih.mjs';
import { strengthBalance, xiYong, geJu, shenSha, buildCtx } from './mingli.mjs';
import { analyzePhase } from './report-reading.mjs';
import { FIXED_DISCLAIMER } from './shared-scope.mjs';
import { buildPillarBoard, pillarRows } from './pillar-board.mjs';

function parseArgs(argv) {
  const map = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        map[key] = next;
        i++;
      } else {
        map[key] = 'true';
      }
    }
  }
  if (!map.time) throw new Error('缺少参数 --time "YYYY-MM-DD HH:mm"');

  const g = String(map.gender ?? '男').trim();
  const genderKey = g.toLowerCase();
  const genderValues = new Map([
    ['男', 1], ['女', 0], ['1', 1], ['0', 0], ['male', 1], ['female', 0],
  ]);
  if (!genderValues.has(genderKey)) {
    throw new Error(`非法参数 --gender：${g}。仅支持 男、女、1、0、male、female`);
  }
  const gender = genderValues.get(genderKey);
  const sectValue = String(map.sect ?? '2').trim();
  if (!['1', '2'].includes(sectValue)) {
    throw new Error(`非法参数 --sect：${sectValue}。仅支持 1 或 2`);
  }
  const sect = Number(sectValue);

  let longitude;
  if (map.longitude) {
    longitude = resolveCityLongitude(map.longitude);
    if (longitude === undefined) throw new Error(`无法识别地点：${map.longitude}`);
  }

  return { time: map.time, gender, sect, longitude, html: map.html, name: map.name };
}

function escMd(value) {
  return String(value ?? '').replace(/\\/g, '\\\\').replace(/([|`*_])/g, '\\$1');
}

// 单元格渲染：在转义基础上把源串中的换行转成 <br>，使长解释在表格/段落中按逻辑断行
function mdCell(value) {
  return escMd(value).replace(/\n/g, '<br>');
}

function rankText(items) {
  return items.length ? items.map((x) => `${x.rank}. ${x.wuxing}（${x.reason}）`).join('；') : '—';
}

function unique(list) {
  return [...new Set((list || []).filter(Boolean))];
}

const WUXING_TAGS = {
  木: { colors: ['青色', '绿色'], numbers: ['3', '8'], directions: ['东'], industries: ['文教出版', '农林园艺', '中医药', '设计', '文案'] },
  火: { colors: ['赤色', '红色', '紫色'], numbers: ['2', '7'], directions: ['南'], industries: ['传媒传播', '互联网', '能源电力', '餐饮', '演艺'] },
  土: { colors: ['黄色', '棕色'], numbers: ['5', '10（0）'], directions: ['中（本地、中央）'], industries: ['地产建筑', '建材', '酒店仓储', '农业', '珠宝'] },
  金: { colors: ['白色', '金色', '银色'], numbers: ['4', '9'], directions: ['西'], industries: ['金融', '法律', '机械金属', '军警', '精密制造'] },
  水: { colors: ['黑色', '蓝色'], numbers: ['1', '6'], directions: ['北'], industries: ['物流贸易', '航运', '旅游', '咨询', '科研'] },
};

function buildQuickTags(xy) {
  const ranked = unique((xy.xiRank || []).map((item) => item.wuxing).filter((w) => WUXING_TAGS[w]));
  const rankedText = ranked.map((w, i) => `${w}（第${i + 1}顺位）`);
  const rankedRows = (key) => ranked.map((w) => `${w}：${(WUXING_TAGS[w][key] || []).join('、')}`);
  const noRank = ['本盘暂无可用信息，不作推断'];
  return [
    { title: '喜用五行（本报告排序）', values: rankedText.length ? rankedText : noRank, note: '按喜用顺序排列。' },
    { title: '传统对应方位', values: rankedRows('directions').length ? rankedRows('directions') : noRank, note: '传统五行象意参考，不是搬家或选择方向的建议。' },
    { title: '传统对应颜色', values: rankedRows('colors').length ? rankedRows('colors') : noRank, note: '传统五行象意参考，不代表穿戴能改变运势。' },
    { title: '传统对应数字', values: rankedRows('numbers').length ? rankedRows('numbers') : noRank, note: '传统数字象意参考，不代表数字能带来现实结果。' },
    { title: '行业象意', values: rankedRows('industries').length ? rankedRows('industries') : noRank, note: '按传统五行对应整理，不是职业推荐或择业结论。' },
  ];
}

function phaseAnalysis(ganzhi, pillars, xy, subject) {
  const analysis = analyzePhase(ganzhi, pillars, xy);
  return analysis ? { ...analysis, subject } : null;
}

// 每月取公历15日的节气月柱作参照；不把整个公历月当成同一节气月。
function buildFlowTables(now, pillars, xy) {
  const year = now.getFullYear();
  const flowMonth = [];
  for (let month = 1; month <= 12; month++) {
    const solar = Solar.fromYmdHms(year, month, 15, 12, 0, 0);
    flowMonth.push(phaseAnalysis(solar.getLunar().getEightChar().getMonth(), pillars, xy, `${month}月`));
  }
  return { year, flowMonth };
}

function main() {
  const args = parseArgs(process.argv);
  const stdTime = parseDateTime(args.time);

  let usedTime = stdTime;
  let correctionNote = '未做真太阳时校正（未提供出生地，按钟表时间排盘）';
  if (args.longitude !== undefined) {
    const r = toTrueSolarTime(stdTime, args.longitude);
    usedTime = r.trueSolarTime;
    correctionNote =
      `已按经度 ${args.longitude}° 校正：经度时差 ${r.longitudeMinutes.toFixed(1)} 分、` +
      `均时差 ${r.equationOfTimeMinutes.toFixed(1)} 分，合计 ${r.totalOffsetMinutes.toFixed(1)} 分`;
  }

  const solar = Solar.fromYmdHms(
    usedTime.getFullYear(),
    usedTime.getMonth() + 1,
    usedTime.getDate(),
    usedTime.getHours(),
    usedTime.getMinutes(),
    usedTime.getSeconds()
  );
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();

  const pillars = [
    {
      name: '年柱', ganzhi: ec.getYear(), hideGan: ec.getYearHideGan(),
      shiShenGan: ec.getYearShiShenGan(), naYin: ec.getYearNaYin(),
      xunKong: ec.getYearXunKong(), diShi: ec.getYearDiShi(),
    },
    {
      name: '月柱', ganzhi: ec.getMonth(), hideGan: ec.getMonthHideGan(),
      shiShenGan: ec.getMonthShiShenGan(), naYin: ec.getMonthNaYin(),
      xunKong: ec.getMonthXunKong(), diShi: ec.getMonthDiShi(),
    },
    {
      name: '日柱', ganzhi: ec.getDay(), hideGan: ec.getDayHideGan(),
      shiShenGan: '日主', naYin: ec.getDayNaYin(),
      xunKong: ec.getDayXunKong(), diShi: ec.getDayDiShi(),
    },
    {
      name: '时柱', ganzhi: ec.getTime(), hideGan: ec.getTimeHideGan(),
      shiShenGan: ec.getTimeShiShenGan(), naYin: ec.getTimeNaYin(),
      xunKong: ec.getTimeXunKong(), diShi: ec.getTimeDiShi(),
    },
  ];

  const dg = ec.getDayGan();
  // 详批只用既有扶抑分类取喜忌，不再运行自研承载力评分或双口径裁决。
  const strengthLabel = strengthBalance(pillars, dg).label;
  const xy = xiYong(dg, pillars[1].ganzhi[1], strengthLabel);
  const gj = geJu(pillars, dg);
  const ctx = buildCtx(pillars, ec.getYearNaYin(), ec.getDayXunKong(), args.gender);
  const shensha = shenSha(ctx);
  const now = new Date();
  const currentYear = now.getFullYear();
  const yun = ec.getYun(args.gender, args.sect);
  const daYunList = yun.getDaYun(14);
  let currentDayun = null;
  let currentLiuNian = null;
  for (const dy of daYunList) {
    if (currentYear < dy.getStartYear() || currentYear > dy.getEndYear()) continue;
    const ln = dy.getLiuNian(10).find((item) => item.getYear() === currentYear);
    if (ln) {
      currentDayun = dy;
      currentLiuNian = ln;
      break;
    }
  }
  const currentYearGz = currentLiuNian?.getGanZhi() || Solar.fromYmdHms(currentYear, now.getMonth() + 1, now.getDate(), 12, 0, 0).getLunar().getEightChar().getYear();
  const currentYearMeta = phaseAnalysis(currentYearGz, pillars, xy, '当前流年');
  const yearAdvice = {
    title: `${currentYear}年${currentYearGz} · ${currentDayun?.getGanZhi() || '未入运'}`,
    reading: currentYearMeta.reading,
  };
  const dayun = daYunList.filter((dy) => dy.getGanZhi()).map((dy, index) => {
    const ganzhi = dy.getGanZhi();
    const analysis = phaseAnalysis(ganzhi, pillars, xy, `第${index + 1}步大运`);
    return {
      label: `第${index + 1}步`,
      ganzhi,
      age: `${dy.getStartAge()} → ${dy.getEndAge()} 岁`,
      year: `${dy.getStartYear()} → ${dy.getEndYear()}`,
      startYear: dy.getStartYear(),
      endYear: dy.getEndYear(),
      analysis,
      liunian: dy.getLiuNian(10).map((ln) => {
        const gz = ln.getGanZhi();
        const meta = phaseAnalysis(gz, pillars, xy, `${ln.getYear()}年流年`);
        return { year: ln.getYear(), ganzhi: gz, meta };
      }),
    };
  });
  const board = buildPillarBoard(pillars, shensha, args.gender);
  const quickTags = buildQuickTags(xy);
  const flow = buildFlowTables(now, pillars, xy);
  const xiJiText = `喜用${xy.xi.join('、') || '未定'}；忌用${xy.ji.join('、') || '未定'}。`;
  const lines = [
    '## 一分钟总览', '',
    `- **今年吉凶**：${currentYearMeta.signal}。${currentYearMeta.summary}`,
    `- **命理喜忌**：${xiJiText}`,
    `- **当前大运**：${currentDayun?.getGanZhi() || '未入运'}。`, '',
    '## 四柱命盘', '',
    `出生时间：${formatDateTime(stdTime)}（${args.gender === 1 ? '男' : '女'}）`, '',
    '| **日期** | 年柱 | 月柱 | 日柱 | 时柱 |',
    '|---|---|---|---|---|',
  ];
  for (const row of pillarRows(board)) lines.push(`| **${row.label}** | ${row.values.map(mdCell).join(' | ')} |`);
  lines.push('');
  if (args.longitude !== undefined) lines.push(`排盘用时间：${formatDateTime(usedTime)}（已校正真太阳时）`, '');
  lines.push('## 关键词标签速览', '');
  for (const tag of quickTags) lines.push(`- **【${tag.title}】** ${tag.values.join('；')}`);
  lines.push('', '## 格局解释', '', `格局：**${gj.primary}**。${gj.primaryPlain}。`, '');
  if (gj.combinations.length) lines.push(`组合：${gj.combinations.map((x) => `${x.name}（${x.plain}）`).join('；')}。`, '');
  lines.push('## 五行喜用与忌用排序', '', `**喜用**：${rankText(xy.xiRank)}。`, '', `**忌用**：${rankText(xy.jiRank)}。`, '');
  lines.push('## 神煞逐颗解释', '', '| 神煞 | 传统分类 | 落点 | 传统象义 |', '|---|---|---|---|');
  for (const item of shensha) {
    lines.push(`| ${escMd(item.name)} | ${escMd(item.kind || '中性')} | ${escMd((item.hits || []).map((hit) => hit.text).join('、') || '—')} | ${escMd(item.traditionalNote || '传统口诀中的辅助象')} |`);
  }
  lines.push('', '## 大运十年阶段', '', '| 大运 | 年龄 | 年份 | 吉凶 | 说明 |', '|---|---|---|---|---|');
  for (const item of dayun) lines.push(`| ${item.ganzhi} | ${item.age} | ${item.year} | ${item.analysis.signal} | ${mdCell(item.analysis.reading)} |`);
  lines.push('', `## 当下流年解读（${yearAdvice.title}）`, '', `**${currentYearMeta.signal}**：${mdCell(yearAdvice.reading)}`, '');
  lines.push(`## 当年流月对照表（${flow.year}年）`, '', '以每月15日所在的节气月作参照；交节前后月柱会变化。', '', '| 流月 | 月柱 | 吉凶 | 说明 |', '|---|---|---|---|');
  for (const item of flow.flowMonth) lines.push(`| ${item.subject} | ${item.ganzhi} | ${item.signal} | ${mdCell(item.reading)} |`);
  lines.push('', '## 流年逐年解释', '', '| 年份 | 流年 | 所属大运 | 吉凶 | 说明 |', '|---|---|---|---|---|');
  for (const item of dayun) {
    for (const year of item.liunian) lines.push(`| ${year.year} | ${year.ganzhi} | ${item.ganzhi} | ${year.meta.signal} | ${mdCell(year.meta.reading)} |`);
  }
  lines.push('', `> ${FIXED_DISCLAIMER}`);
  console.log(lines.join('\n'));

  if (args.html) {
    const hv = String(args.html).trim();
    const outPath = (hv === 'true' || hv === '1')
      ? `四柱八字盘-${usedTime.getFullYear()}${String(usedTime.getMonth() + 1).padStart(2, '0')}${String(usedTime.getDate()).padStart(2, '0')}.html`
      : hv;
    const html = renderHtml({
      name: args.name ? String(args.name) : '四柱八字',
      gender: args.gender === 1 ? '男' : '女',
      stdText: formatDateTime(stdTime),
      usedText: `${formatDateTime(usedTime)}（${hourToZhiName(usedTime)}时）`,
      corrected: args.longitude !== undefined,
      correctionNote,
      pillars,
      geJu: gj,
      xiYong: xy,
      shensha,
      dayun,
      currentDayun: currentDayun ? { ganzhi: currentDayun.getGanZhi(), startYear: currentDayun.getStartYear(), endYear: currentDayun.getEndYear() } : null,
      currentYearMeta,
      yearAdvice,
      board,
      quickTags,
      flow,
    });
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, html, 'utf8');
    console.error(`\n[HTML] 已生成：${outPath}`);
  }
}

main();
