// 命盘数据层：把出生信息排成一份结构化的命盘，供白话解读与报告渲染使用。
// 所有干支、十神、强弱、喜忌、格局、神煞、大运、流年均来自内置引擎（lunar-typescript + mingli）。

import { Solar } from './engine/vendor/lunar-typescript/dist/index.mjs';
import { parseDateTime, formatDateTime, toTrueSolarTime, hourToZhiName } from './engine/scripts/trueSolarTime.mjs';
import { GAN_WUXING, ZHI_WUXING, shiShen, zhiRelation, ganRelation } from './engine/scripts/common.mjs';
import { strengthBalance, xiYong, geJu, shenSha, buildCtx, cangGan, KE, SHENG } from './engine/scripts/mingli.mjs';
import { analyzePhase } from './engine/scripts/report-reading.mjs';

export const WUXING = ['木', '火', '土', '金', '水'];
const PILLAR_NAMES = ['年柱', '月柱', '日柱', '时柱'];

// 十神归到五类，白话里按类说
const CATEGORY = {
  比肩: '比劫', 劫财: '比劫',
  食神: '食伤', 伤官: '食伤',
  正财: '财', 偏财: '财',
  正官: '官杀', 七杀: '官杀',
  正印: '印', 偏印: '印',
};

// 季节与调候的对应（月支 -> 季节）
function seasonOf(monthZhi) {
  if (['寅', '卯', '辰'].includes(monthZhi)) return '春';
  if (['巳', '午', '未'].includes(monthZhi)) return '夏';
  if (['申', '酉', '戌'].includes(monthZhi)) return '秋';
  return '冬';
}

export function seasonName(monthZhi) {
  const m = { 寅: '初春', 卯: '仲春', 辰: '暮春', 巳: '初夏', 午: '仲夏', 未: '暮夏', 申: '初秋', 酉: '仲秋', 戌: '暮秋', 亥: '初冬', 子: '仲冬', 丑: '暮冬' };
  return m[monthZhi] || '';
}

export function buildChart({ time, gender, longitude }) {
  const stdTime = parseDateTime(time);
  const genderNum = gender === '女' || gender === 0 || gender === '0' ? 0 : 1;
  const genderText = genderNum === 1 ? '男' : '女';

  let usedTime = stdTime;
  let correction = null;
  if (longitude !== undefined && longitude !== null && Number.isFinite(Number(longitude))) {
    const r = toTrueSolarTime(stdTime, Number(longitude));
    usedTime = r.trueSolarTime;
    correction = {
      longitude: Number(longitude),
      longitudeMinutes: +r.longitudeMinutes.toFixed(1),
      equationMinutes: +r.equationOfTimeMinutes.toFixed(1),
      totalMinutes: +r.totalOffsetMinutes.toFixed(1),
    };
  }

  const solar = Solar.fromYmdHms(
    usedTime.getFullYear(), usedTime.getMonth() + 1, usedTime.getDate(),
    usedTime.getHours(), usedTime.getMinutes(), usedTime.getSeconds()
  );
  const lunar = solar.getLunar();
  const ec = lunar.getEightChar();

  const rawPillars = [
    { name: '年柱', ganzhi: ec.getYear(), hideGan: ec.getYearHideGan(), shiShenGan: ec.getYearShiShenGan(), naYin: ec.getYearNaYin(), xunKong: ec.getYearXunKong(), diShi: ec.getYearDiShi() },
    { name: '月柱', ganzhi: ec.getMonth(), hideGan: ec.getMonthHideGan(), shiShenGan: ec.getMonthShiShenGan(), naYin: ec.getMonthNaYin(), xunKong: ec.getMonthXunKong(), diShi: ec.getMonthDiShi() },
    { name: '日柱', ganzhi: ec.getDay(), hideGan: ec.getDayHideGan(), shiShenGan: '日主', naYin: ec.getDayNaYin(), xunKong: ec.getDayXunKong(), diShi: ec.getDayDiShi() },
    { name: '时柱', ganzhi: ec.getTime(), hideGan: ec.getTimeHideGan(), shiShenGan: ec.getTimeShiShenGan(), naYin: ec.getTimeNaYin(), xunKong: ec.getTimeXunKong(), diShi: ec.getTimeDiShi() },
  ];

  const dayGan = ec.getDayGan();
  const dayZhi = ec.getDayZhi();
  const dayWuxing = GAN_WUXING[dayGan];

  const pillars = rawPillars.map((p, idx) => {
    const gan = p.ganzhi[0];
    const zhi = p.ganzhi[1];
    const isDay = idx === 2;
    return {
      name: p.name,
      ganzhi: p.ganzhi,
      gan,
      zhi,
      ganWuxing: GAN_WUXING[gan],
      zhiWuxing: ZHI_WUXING[zhi],
      ganShiShen: isDay ? '日主' : shiShen(dayGan, gan),
      cang: cangGan(zhi).map((c) => ({
        gan: c.gan,
        wuxing: GAN_WUXING[c.gan],
        level: c.level,
        weight: c.weight,
        shiShen: shiShen(dayGan, c.gan),
      })),
      naYin: p.naYin,
      diShi: p.diShi,
      xunKong: p.xunKong,
    };
  });

  const strength = strengthBalance(rawPillars.map((p) => ({ name: p.name, ganzhi: p.ganzhi })), dayGan);
  const xy = xiYong(dayGan, ec.getMonthZhi(), strength.label);
  const gj = geJu(rawPillars.map((p) => ({ name: p.name, ganzhi: p.ganzhi })), dayGan);
  const ctx = buildCtx(rawPillars.map((p) => ({ name: p.name, ganzhi: p.ganzhi })), ec.getYearNaYin(), ec.getDayXunKong(), genderNum);
  const shensha = shenSha(ctx).map((s) => ({
    name: s.name,
    kind: s.kind || '中性',
    pillars: [...new Set((s.hits || []).map((h) => h.pillar))],
    places: (s.hits || []).map((h) => h.text),
    note: s.traditionalNote || '',
  }));

  // ---------- 十神清单 ----------
  const tenGodList = [];
  for (const p of pillars) {
    if (p.name !== '日柱') {
      tenGodList.push({ shiShen: p.ganShiShen, category: CATEGORY[p.ganShiShen], wuxing: p.ganWuxing, pillar: p.name, place: '天干', visible: true });
    }
    for (const c of p.cang) {
      tenGodList.push({ shiShen: c.shiShen, category: CATEGORY[c.shiShen], wuxing: c.wuxing, pillar: p.name, place: `地支${c.level}`, visible: false, level: c.level });
    }
  }
  const byCategory = {};
  for (const cat of ['比劫', '食伤', '财', '官杀', '印']) {
    const items = tenGodList.filter((x) => x.category === cat);
    byCategory[cat] = {
      count: items.length,
      visible: items.filter((x) => x.visible).length,
      pillars: [...new Set(items.map((x) => x.pillar))],
      items,
    };
  }

  // ---------- 五行计数（天干 + 藏干出现的字数，页面条形图用） ----------
  const counts = { 木: 0, 火: 0, 土: 0, 金: 0, 水: 0 };
  for (const p of pillars) {
    counts[GAN_WUXING[p.gan]] += 1;
    for (const c of p.cang) counts[GAN_WUXING[c.gan]] += 1;
  }

  // ---------- 夫妻宫（日支）与其余三支的关系 ----------
  const dayZhiRelations = [];
  pillars.forEach((p, i) => {
    if (i === 2) return;
    const marks = zhiRelation(dayZhi, p.zhi);
    if (marks.length) dayZhiRelations.push({ pillar: p.name, zhi: p.zhi, marks });
  });
  const dayGanHe = [];
  pillars.forEach((p, i) => {
    if (i === 2) return;
    const rel = ganRelation(dayGan, p.gan).filter((m) => m.includes('合'));
    if (rel.length) dayGanHe.push({ pillar: p.name, gan: p.gan, marks: rel });
  });

  // ---------- 空亡落点 ----------
  const xunKongChars = String(ec.getDayXunKong() || '').split('').filter((ch) => ZHI_WUXING[ch]);
  const xunKongHits = pillars.filter((p) => xunKongChars.includes(p.zhi)).map((p) => p.name);

  // ---------- 大运 ----------
  const yun = ec.getYun(genderNum, 2);
  const currentYear = new Date().getFullYear();
  const daYunRaw = yun.getDaYun(14).filter((dy) => dy.getGanZhi());
  let currentDayunIndex = -1;
  const dayun = daYunRaw.map((dy, idx) => {
    const gz = dy.getGanZhi();
    const g = gz[0];
    const z = gz[1];
    const ganSs = shiShen(dayGan, g);
    const zhiSs = shiShen(dayGan, zhiCangMain(z));
    const startYear = dy.getStartYear();
    const endYear = dy.getEndYear();
    const isCurrent = currentYear >= startYear && currentYear <= endYear;
    if (isCurrent) currentDayunIndex = idx;
    return {
      idx,
      ganzhi: gz,
      gan: g,
      zhi: z,
      ganWuxing: GAN_WUXING[g],
      zhiWuxing: ZHI_WUXING[z],
      ganShiShen: ganSs,
      zhiShiShen: zhiSs,
      startAge: dy.getStartAge(),
      endAge: dy.getEndAge(),
      startYear,
      endYear,
      isCurrent,
      xiHit: [g, z].filter((ch) => xy.xi.includes(ch === g ? GAN_WUXING[g] : ZHI_WUXING[z])).length > 0,
      jiHit: [g, z].filter((ch) => xy.ji.includes(ch === g ? GAN_WUXING[g] : ZHI_WUXING[z])).length > 0,
      analysis: analyzePhase(gz, rawPillars.map((p) => ({ name: p.name, ganzhi: p.ganzhi })), xy),
    };
  }).map((d) => ({ ...d, isCurrent: d.idx === currentDayunIndex }));

  const currentDayun = currentDayunIndex >= 0 ? dayun[currentDayunIndex] : null;
  const nextDayun = currentDayunIndex >= 0 ? dayun[currentDayunIndex + 1] || null : dayun[0] || null;

  // ---------- 今年流年 ----------
  let currentLiuNian = null;
  if (currentDayun) {
    const dyRaw = daYunRaw[currentDayunIndex];
    const ln = dyRaw.getLiuNian(10).find((x) => x.getYear() === currentYear);
    if (ln) currentLiuNian = ln;
  }
  const currentYearGz = currentLiuNian?.getGanZhi()
    || Solar.fromYmdHms(currentYear, new Date().getMonth() + 1, new Date().getDate(), 12, 0, 0).getLunar().getEightChar().getYear();
  const currentYearAnalysis = analyzePhase(currentYearGz, rawPillars.map((p) => ({ name: p.name, ganzhi: p.ganzhi })), xy);

  // ---------- 起运 ----------
  let startYunText = '';
  try {
    startYunText = `出生后约 ${yun.getStartYear()} 年 ${yun.getStartMonth()} 个月 ${yun.getStartDay()} 天起运`;
  } catch { startYunText = ''; }

  // ---------- 农历 ----------
  let lunarText = '';
  try {
    lunarText = `${lunar.getYearInGanZhi()}年 ${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`;
  } catch { lunarText = ''; }

  return {
    gender: genderText,
    genderNum,
    stdTimeText: formatDateTime(stdTime),
    usedTimeText: formatDateTime(usedTime),
    shichen: `${hourToZhiName(usedTime)}时`,
    correction,
    lunarText,
    pillars,
    dayGan,
    dayZhi,
    dayWuxing,
    strengthLabel: strength.label,
    strengthRatio: strength.ratio,
    xi: xy.xi,
    ji: xy.ji,
    tiaoHou: xy.tiaoHou,
    season: seasonOf(ec.getMonthZhi()),
    monthZhi: ec.getMonthZhi(),
    geju: {
      primary: gj.primary,
      name: gj.primary.replace(/格.*$/, ''),
      basis: gj.basis,
      combos: (gj.combinations || []).map((c) => c.name),
    },
    shensha,
    tenGodList,
    byCategory,
    counts,
    dayZhiRelations,
    dayGanHe,
    xunKong: ec.getDayXunKong(),
    xunKongHits,
    startYunText,
    dayun,
    currentDayunIndex,
    currentDayun,
    nextDayun,
    currentYear: {
      year: currentYear,
      ganzhi: currentYearGz,
      dayunGanzhi: currentDayun?.ganzhi || '',
      analysis: currentYearAnalysis,
    },
    caixingWuxing: KE[dayWuxing],
    spouseStarCategory: genderNum === 1 ? '财' : '官杀',
  };
}

function zhiCangMain(zhi) {
  const c = cangGan(zhi);
  return c[0]?.gan || '';
}

export { SHENG, KE };
