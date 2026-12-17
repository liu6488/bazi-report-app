// 命理核心库：藏干、身强身弱、喜用神、神煞（全量）、财运旺衰打分。
// 身强弱、喜忌、格局、神煞等排盘规则，供 chart.mjs 与 report-reading.mjs 使用。
// 口径原则：
//  - 一切可由干支查表推出的，一律由代码算，禁止 LLM 凭记忆口算。
//  - 神煞一律排，不设「不排」清单；口诀有版本分歧的，取通行版并在口诀里注明。
//  - 神煞只输出传统标签、查表落点与限制，不提供现实行为处方或化解方案。
//  - 财运打分是本包自撰的「可解释加权模型」，非古籍定论，输出须带娱乐声明。

import { GAN, ZHI, GAN_WUXING, ZHI_WUXING, shiShen } from './common.mjs';

export { GAN, ZHI, GAN_WUXING, ZHI_WUXING, shiShen };

// ---------- 五行生克 ----------
export const SHENG = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
export const KE = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };

/** 生我者（印） */
export function shengWo(w) {
  return Object.keys(SHENG).find((x) => SHENG[x] === w) || '';
}
/** 克我者（官杀） */
export function keWo(w) {
  return Object.keys(KE).find((x) => KE[x] === w) || '';
}

// ---------- 藏干（含本气 / 中气 / 余气权重） ----------
export const CANG_GAN = {
  子: ['癸'],
  丑: ['己', '癸', '辛'],
  寅: ['甲', '丙', '戊'],
  卯: ['乙'],
  辰: ['戊', '乙', '癸'],
  巳: ['丙', '戊', '庚'],
  午: ['丁', '己'],
  未: ['己', '丁', '乙'],
  申: ['庚', '壬', '戊'],
  酉: ['辛'],
  戌: ['戊', '辛', '丁'],
  亥: ['壬', '甲'],
};

const LEVEL_NAME = ['本气', '中气', '余气'];
const LEVEL_W = [1.0, 0.6, 0.3];

/** 地支藏干，带本/中/余气与权重（权重用于身强弱与打分） */
export function cangGan(zhi) {
  return (CANG_GAN[zhi] || []).map((g, i) => ({
    gan: g,
    level: LEVEL_NAME[i] || '余气',
    weight: LEVEL_W[i] ?? 0.3,
  }));
}

/** 地支本气天干 */
export function benQi(zhi) {
  const c = CANG_GAN[zhi];
  return c ? c[0] : '';
}

// ---------- 身强身弱 ----------
const STRENGTH_BUDGET = { deLing: 4, deDi: 3, deSheng: 1.5, deZhu: 1.5 };
const STRENGTH_RAW_CAP = { deLing: 2, deDi: 4.2, deSheng: 2.85, deZhu: 2.85 };

function normalizedPart(raw, cap, budget) {
  return Math.min(budget, Math.max(0, raw) / cap * budget);
}

/** 旺相休囚死：日主相对月令的状态 */
export function wangXiang(monthZhi, dayGan) {
  const dw = GAN_WUXING[dayGan];
  const mw = ZHI_WUXING[monthZhi];
  if (!dw || !mw) return { label: '?', score: 0 };
  if (mw === dw) return { label: '旺', score: 2.0 };
  if (SHENG[mw] === dw) return { label: '相', score: 1.5 };
  if (SHENG[dw] === mw) return { label: '休', score: 1.0 };
  if (KE[mw] === dw) return { label: '囚', score: 0.5 };
  return { label: '死', score: 0.5 };
}

/**
 * 身强身弱四维评分（得令 / 得地 / 得生 / 得助）。
 * 每一维先按既有原始权重累计，再按固定上限归一到预算：总分范围 0-10，避免
 * 藏干重复累计让四柱数量直接决定分数。原始分仍保留在 partsRaw，便于解释和复核。
 * pillars: [{ name:'年柱', ganzhi:'甲子' }, ...] 顺序 年/月/日/时
 */
export function strength(pillars, dayGan) {
  const dw = GAN_WUXING[dayGan];
  const monthZhi = pillars[1].ganzhi[1];
  const wx = wangXiang(monthZhi, dayGan);

  let deDi = 0;
  pillars.forEach((p, i) => {
    const isDay = i === 2; // 日支为「得地」最重的一支
    for (const c of cangGan(p.ganzhi[1])) {
      if (GAN_WUXING[c.gan] === dw) deDi += c.weight * (isDay ? 1.2 : 1);
    }
  });

  let deSheng = 0;
  let deZhu = 0;
  pillars.forEach((p, i) => {
    if (i === 2) return; // 日柱天干即日主自身，不计
    const gw = GAN_WUXING[p.ganzhi[0]];
    if (SHENG[gw] === dw) deSheng += 0.7;
    else if (gw === dw) deZhu += 0.7;
    for (const c of cangGan(p.ganzhi[1])) {
      const cw = GAN_WUXING[c.gan];
      if (SHENG[cw] === dw) deSheng += 0.25 * c.weight;
      else if (cw === dw) deZhu += 0.25 * c.weight;
    }
  });

  const partsRaw = {
    deLing: wx.score,
    deDi,
    deSheng,
    deZhu,
  };
  const parts = {
    deLing: normalizedPart(partsRaw.deLing, STRENGTH_RAW_CAP.deLing, STRENGTH_BUDGET.deLing),
    deDi: normalizedPart(partsRaw.deDi, STRENGTH_RAW_CAP.deDi, STRENGTH_BUDGET.deDi),
    deSheng: normalizedPart(partsRaw.deSheng, STRENGTH_RAW_CAP.deSheng, STRENGTH_BUDGET.deSheng),
    deZhu: normalizedPart(partsRaw.deZhu, STRENGTH_RAW_CAP.deZhu, STRENGTH_BUDGET.deZhu),
  };
  const total = Object.values(parts).reduce((sum, value) => sum + value, 0);
  const label = total >= 6.2 ? '偏强' : total <= 3.8 ? '偏弱' : '中和';
  return {
    deLing: +parts.deLing.toFixed(2),
    deLingLabel: wx.label,
    deDi: +parts.deDi.toFixed(2),
    deSheng: +parts.deSheng.toFixed(2),
    deZhu: +parts.deZhu.toFixed(2),
    total: +total.toFixed(2),
    label,
    scale: '0-10',
    partsRaw: Object.fromEntries(Object.entries(partsRaw).map(([key, value]) => [key, +value.toFixed(2)])),
  };
}

// ============ 身强弱双口径 ============
// 口径A（自研·承载力预算模型）：只累计生扶力量，四维各自归一化到预算，总分 0-10。
//   回答的问题是「我自己能调动多少力量」——承载力视角。
// 口径B（传统·扶抑对抗模型）：生扶与克泄耗双向计分，按生扶占比判强弱。
//   回答的问题是「我和环境对抗下来谁占上风」——对抗视角。
// 两口径不一致是正常现象：A 高 B 低＝根气足但消耗大；A 低 B 高＝底子薄但环境不压。

// 藏干力量系数（透干为 1.0，藏干本/中/余递减）
const TRANS_LEVEL_W = [0.6, 0.35, 0.2];
// 月令状态：旺相记生扶，休囚死记泄耗（休为泄气、囚为受克、死为耗气）。
// 得令（旺/相）是子平强弱的第一权重项：日主当令（旺）最重，印星当令生我（相）次之，均显著高于失令。
const TRANS_MONTH_HELP = { 旺: 2.5, 相: 2.0, 休: 0, 囚: 0, 死: 0 };
const TRANS_MONTH_WEAK = { 旺: 0, 相: 0, 休: 0.5, 囚: 1.0, 死: 0.8 };

const SS_HELP = ['比肩', '劫财', '正印', '偏印'];
const SS_KILL = ['正官', '七杀'];

// 比劫/印 透干帮身权重：透干紧贴日主、作用力显，高于藏干本气，故取 1.2（原 1.0 低估了比劫重重透干）。
const GAN_HELP_W = 1.2;
// 日主得令（旺/相）时，克泄耗藏干减力系数：得令则克泄之物失势（如冬水当令，木虽众而"水多木漂"泄不动）。
const DE_LING_DAMP = 0.75;

function helpWeight(shiShenName) {
  if (SS_HELP.includes(shiShenName)) return 1;
  return SS_KILL.includes(shiShenName) ? 1.0 : 0.8;
}

/**
 * 口径B：传统扶抑对抗模型。
 * 生扶（比劫、印）与克泄耗（官杀、财、食伤）双向计分，以生扶占比判强弱。
 * 占比 ≥0.58 偏强，≤0.42 偏弱，之间为中和。
 * 关键修正（相对旧版）：得令权重上调、比劫透干加权、日主得令时泄耗藏干减力——
 * 使「得令 + 比劫透干 + 有根」的盘正确读出偏强，而非被多颗食伤藏干压成中和。
 */
export function strengthBalance(pillars, dayGan) {
  const monthZhi = pillars[1].ganzhi[1];
  const wx = wangXiang(monthZhi, dayGan);
  const deLing = wx.label === '旺' || wx.label === '相';
  let help = TRANS_MONTH_HELP[wx.label] || 0;
  let weak = TRANS_MONTH_WEAK[wx.label] || 0;
  const detail = [];

  const addZhi = (zhi, boost, label) => {
    cangGan(zhi).forEach((c, idx) => {
      let w = (TRANS_LEVEL_W[idx] ?? 0.2) * boost;
      const ss = shiShen(dayGan, c.gan);
      if (SS_HELP.includes(ss)) { help += w; detail.push(`${label}藏${c.gan}（${ss}） 生扶 +${w.toFixed(2)}`); }
      else {
        if (deLing) w *= DE_LING_DAMP;
        const v = w * helpWeight(ss);
        weak += v;
        detail.push(`${label}藏${c.gan}（${ss}） 泄耗 +${v.toFixed(2)}${deLing ? '（得令减力）' : ''}`);
      }
    });
  };

  pillars.forEach((p, i) => {
    if (i === 2) return; // 日干即日主自身，不计
    const gan = p.ganzhi[0];
    const ss = shiShen(dayGan, gan);
    if (SS_HELP.includes(ss)) { help += GAN_HELP_W; detail.push(`${p.name}干${gan}（${ss}） 生扶 +${GAN_HELP_W.toFixed(2)}`); }
    else { const v = helpWeight(ss); weak += v; detail.push(`${p.name}干${gan}（${ss}） 泄耗 +${v.toFixed(2)}`); }
    addZhi(p.ganzhi[1], 1, p.name);
  });
  // 日支为根气所在，权重加成 1.2
  addZhi(pillars[2].ganzhi[1], 1.2, '日支');
  if (help > 0) detail.unshift(`月令${monthZhi}（${wx.label}） 生扶 +${(TRANS_MONTH_HELP[wx.label] || 0).toFixed(2)}`);
  else if (weak > 0) detail.unshift(`月令${monthZhi}（${wx.label}） 泄耗 +${(TRANS_MONTH_WEAK[wx.label] || 0).toFixed(2)}`);

  const sum = help + weak;
  const ratio = sum > 0 ? help / sum : 0.5;
  const label = ratio >= 0.58 ? '偏强' : ratio <= 0.42 ? '偏弱' : '中和';
  return {
    help: +help.toFixed(2),
    weak: +weak.toFixed(2),
    ratio: +(ratio * 100).toFixed(1),
    label,
    monthLabel: wx.label,
    scale: '生扶占比 %',
    detail,
    threshold: '≥58% 偏强 / ≤42% 偏弱 / 之间中和',
  };
}

const LABEL_RANK = { 偏弱: 0, 中和: 1, 偏强: 2 };

// 裁决用的客观事实：是否得令、是否有根、克泄耗是否成势
function judgeFacts(pillars, dayGan, b) {
  const dw = GAN_WUXING[dayGan];
  const monthZhi = pillars[1].ganzhi[1];
  const wx = wangXiang(monthZhi, dayGan);
  const deLing = wx.label === '旺' || wx.label === '相';
  const roots = [];
  for (const p of pillars) {
    for (const c of cangGan(p.ganzhi[1])) {
      if (GAN_WUXING[c.gan] === dw && c.weight >= 0.35) {
        roots.push(`${p.name}·${p.ganzhi[1]}（${c.level}${c.gan}）`);
      }
    }
  }
  const youGen = roots.length > 0;
  const killGan = pillars.filter((p, i) => i !== 2 && SS_KILL.includes(shiShen(dayGan, p.ganzhi[0]))).length;
  const chengShi = b.weak > b.help * 1.3 || killGan >= 2;
  return {
    deLing,
    deLingLabel: wx.label,
    youGen,
    roots,
    chengShi,
    killGan,
    factText: `${deLing ? '得令' : '失令'}（月令${monthZhi}·${wx.label}）｜` +
      `${youGen ? `有根：${roots.join('、')}` : '无根（四支无同类本气／中气）'}｜` +
      `克泄耗${chengShi ? '成势' : '未成势'}`,
  };
}

// 裁决优先级：① 两口径一致直接采信；② 相差一档以根气裁决（有根从强、无根从弱、得令无根取中）；
// ③ 两口径相反取中值并标明倾向。任何情况都给出单一结论，不把选择权丢给读者。
function arbitrate(a, b, f) {
  const diff = Math.abs((LABEL_RANK[a.label] ?? 1) - (LABEL_RANK[b.label] ?? 1));
  const strong = (LABEL_RANK[a.label] ?? 1) >= (LABEL_RANK[b.label] ?? 1) ? a.label : b.label;
  const weak = (LABEL_RANK[a.label] ?? 1) <= (LABEL_RANK[b.label] ?? 1) ? a.label : b.label;
  const pair = `A 判${a.label}、B 判${b.label}`;

  if (diff === 0) {
    return {
      label: a.label, lean: '', alignment: '一致',
      robustness: '结论稳健（两口径一致）',
      reason: `两套口径同判${a.label}，无需裁决。`,
    };
  }
  if (diff === 1) {
    if (f.youGen) {
      return {
        label: strong, lean: '', alignment: '相差一档',
        robustness: '结论可用（两口径相差一档）',
        reason: `${pair}，相差一档。裁决依据：日主在地支有同类根气（${f.roots.join('、')}），按「有根从强」取两档中更有力的${strong}——有根才担得住财官，力量算得数。`,
      };
    }
    if (f.deLing) {
      return {
        label: '中和', lean: '', alignment: '相差一档',
        robustness: '结论可用（两口径相差一档）',
        reason: `${pair}，相差一档。裁决依据：${f.deLingLabel}得令但四支无同类本气／中气根，属「得时而无根」的虚旺，不作强论，取中和。`,
      };
    }
    return {
      label: weak, lean: '', alignment: '相差一档',
      robustness: '结论可用（两口径相差一档）',
      reason: `${pair}，相差一档。裁决依据：失令且无根，按「无根从弱」取两档中更保守的${weak}——不得时又无根，力量落不到实处。`,
    };
  }
  const lean = a.label === '偏强' ? '偏强一侧' : '偏弱一侧';
  return {
    label: '中和', lean, alignment: '相反',
    robustness: '结论取中值（两口径相反）',
    reason: `${pair}，结论相反。这类盘的强弱高度依赖岁运，强行定强或定弱都会失真，故取中值并标明倾向：${lean}。`,
  };
}

const USE_HINT = {
  偏强: '本模型按传统扶抑口径把食伤、财星、官杀列入泄耗或制衡类别；这只是规则分类',
  偏弱: '本模型按传统扶抑口径把印星、比劫列入生扶类别；这只是规则分类',
  中和: '本模型按传统扶抑口径记录为不偏向单一生扶或泄耗类别；这只是规则分类',
};

/**
 * 双口径合并：返回 A、B 两套判定 + 按模型规则合并的分类。
 * 输出合并档位（finalLabel）与可复核依据；不生成个人行动建议。
 * 喜用神按 finalLabel 生成，保证分类与取值口径一致。
 */
export function strengthDual(pillars, dayGan) {
  const a = strength(pillars, dayGan);
  const b = strengthBalance(pillars, dayGan);
  const f = judgeFacts(pillars, dayGan, b);
  const d = arbitrate(a, b, f);
  const diff = Math.abs((LABEL_RANK[a.label] ?? 1) - (LABEL_RANK[b.label] ?? 1));

  let structure;
  if (diff === 0) {
    structure = '自身承载力与命局对抗关系指向同一方向。';
  } else if (a.label === '偏强' && b.label === '偏弱') {
    structure = '自身根气与生扶并不弱（承载力在），但命局里克泄耗的力量更集中，外部环境持续消耗；特点是「扛得住但费劲」。';
  } else if (a.label === '偏弱' && b.label === '偏强') {
    structure = '自身根气偏薄（承载力有限），但命局中克泄耗也不多，环境并不压制；特点是「底子不厚但没人跟你抢」，借势比硬扛更有效。';
  } else if ((a.label === '偏强' && b.label === '中和') || (a.label === '中和' && b.label === '偏强')) {
    structure = '一套模型停在边界（中和）、另一套明确归为偏强；裁决依据为盘面有无同类根气及月令状态。';
  } else if ((a.label === '偏弱' && b.label === '中和') || (a.label === '中和' && b.label === '偏弱')) {
    structure = '一套模型停在边界（中和）、另一套明确归为偏弱；裁决依据为盘面有无同类根气及月令状态。';
  } else {
    structure = '一套模型判在边界、另一套判得明确，按预设规则取中和分类并记录模型侧重。';
  }

  const useHint = USE_HINT[d.label] || USE_HINT.中和;
  const advice = d.lean
    ? `${useHint}。两种口径相反，合并结果取中和并记录${d.lean}这一侧的模型标签；不外推为现实建议。`
    : `${useHint}。不外推为现实建议。`;

  return {
    a: { label: a.label, value: `${a.total}/10`, name: '承载力预算模型（自研）', ...a },
    b: { label: b.label, value: `生扶占比 ${b.ratio}%`, name: '扶抑对抗模型（传统）', ...b },
    agreement: d.alignment,
    robustness: d.robustness,
    finalLabel: d.label,
    finalLean: d.lean,
    finalReason: d.reason,
    finalAdvice: advice,
    structure,
    facts: f.factText,
    summary: `推荐结论：身${d.label}${d.lean ? `（倾向${d.lean}）` : ''}。${d.reason}${advice}`,
    basis: `喜用排序按推荐结论（${d.label}）生成，与本节推荐一致；两口径原始判定 A ${a.label}、B ${b.label} 均已在下方明细中列出，可自行复核。`,
  };
}

/**
 * 喜用 / 忌神：先调候，再扶抑。
 * 返回 { xi:[], ji:[], tiaoHou, note }
 */
export function xiYong(dayGan, monthZhi, strengthLabel) {
  const dw = GAN_WUXING[dayGan];
  const xi = [];
  let tiaoHou = null;
  if (['亥', '子', '丑'].includes(monthZhi)) { tiaoHou = '火'; xi.push('火'); }
  else if (['巳', '午', '未'].includes(monthZhi)) { tiaoHou = '水'; xi.push('水'); }

  if (strengthLabel === '偏强') {
    xi.push(SHENG[dw]);  // 食伤泄秀
    xi.push(KE[dw]);     // 财耗身
    xi.push(keWo(dw));   // 官杀制身
  } else if (strengthLabel === '偏弱') {
    xi.push(shengWo(dw)); // 印生身
    xi.push(dw);          // 比劫帮身
  } else {
    xi.push(dw);
  }

  const xiU = [...new Set(xi.filter(Boolean))];
  const ji = [...new Set([
    ...xiU.map((w) => keWo(w)),
    ...(strengthLabel === '偏弱' ? [SHENG[dw], KE[dw], keWo(dw)] : []),
    ...(strengthLabel === '偏强' ? [shengWo(dw), dw] : []),
  ].filter(Boolean))].filter((w) => !xiU.includes(w));

  const xiReasons = xiU.map((w, i) => {
    if (w === tiaoHou) return `第${i + 1}顺位：调候，先处理${monthZhi}月的寒暖燥湿`;
    if (strengthLabel === '偏强') {
      if (w === SHENG[dw]) return `第${i + 1}顺位：食伤泄秀，把日主过旺的力量转成输出`;
      if (w === KE[dw]) return `第${i + 1}顺位：财星耗身，让过剩的力量落到资源与成果`;
      if (w === keWo(dw)) return `第${i + 1}顺位：官杀制身，用规则、责任与边界收束力量`;
    }
    if (strengthLabel === '偏弱') {
      if (w === shengWo(dw)) return `第${i + 1}顺位：印星生身，补充日主的承载力`;
      if (w === dw) return `第${i + 1}顺位：比劫帮身，增加日主的根气与行动力`;
    }
    return `第${i + 1}顺位：与日主形成相对平衡，具体力度仍看大运流年`;
  });
  const jiReasons = ji.map((w, i) => {
    if (strengthLabel === '偏弱' && [SHENG[dw], KE[dw], keWo(dw)].includes(w)) {
      return `第${i + 1}顺位：日主偏弱时，${w}对应的泄耗或约束会增加负担`;
    }
    if (strengthLabel === '偏强' && [shengWo(dw), dw].includes(w)) {
      return `第${i + 1}顺位：日主偏强时，${w}会继续生扶或叠加同类力量`;
    }
    return `第${i + 1}顺位：与当前整体平衡方向相反，需结合具体岁运核对`;
  });
  return {
    xi: xiU,
    ji,
    tiaoHou,
    note: tiaoHou ? `调候优先：${tiaoHou}` : '无极端寒暖，以扶抑为主',
    xiRank: xiU.map((w, i) => ({ rank: i + 1, wuxing: w, reason: xiReasons[i] })),
    jiRank: ji.map((w, i) => ({ rank: i + 1, wuxing: w, reason: jiReasons[i] })),
  };
}

// ============ 格局与五行排序（供详批报告复用） ============
const GEJU_NAMES = new Set(['正官', '七杀', '正财', '偏财', '正印', '偏印', '食神', '伤官']);
const GEJU_PLAIN = {
  正官: '传统分类名称，指月令透出的正官十神结构；不据此推断能力、职业或现实结果',
  七杀: '传统分类名称，指月令透出的七杀十神结构；不据此推断压力、竞争或现实事件',
  正财: '传统分类名称，指月令透出的正财十神结构；不据此推断收入、资源或个人秉性',
  偏财: '传统分类名称，指月令透出的偏财十神结构；不据此推断财富、机会或个人秉性',
  正印: '传统分类名称，指月令透出的正印十神结构；不据此推断学业、资质或支持情况',
  偏印: '传统分类名称，指月令透出的偏印十神结构；不据此推断学习能力、个性或现实路径',
  食神: '传统分类名称，指月令透出的食神十神结构；不据此推断才华、表达或现实成就',
  伤官: '传统分类名称，指月令透出的伤官十神结构；不据此推断性格、表达或现实关系',
  建禄: '传统上以月支为日干禄位的结构标签；只描述盘面规则',
  阳刃: '传统上以月支为日干刃位的结构标签；只描述盘面规则',
};

/**
 * 按月令藏干透出、禄刃顺序给出可复核的格局标签。
 * 这是传统规则的程序化摘要，不试图自动判定复杂从格、化气格。
 */
export function geJu(pillars, dayGan) {
  const monthZhi = pillars?.[1]?.ganzhi?.[1] || '';
  const monthHidden = cangGan(monthZhi);
  const visibleGans = new Set((pillars || []).map((p) => p.ganzhi?.[0]).filter(Boolean));
  const candidates = monthHidden.map((c) => ({
    ...c,
    shiShen: shiShen(dayGan, c.gan),
    touGan: visibleGans.has(c.gan),
  }));
  const main = candidates[0] || { gan: '', level: '', shiShen: '?', touGan: false };
  const transparent = candidates.find((c) => c.touGan && GEJU_NAMES.has(c.shiShen));
  const lu = LU_SHEN[dayGan];
  const ren = YANG_REN[dayGan];
  let primary;
  let basis;
  if (transparent) {
    primary = `${transparent.shiShen}格`;
    basis = `月支${monthZhi}藏${transparent.gan}（${transparent.level}），且${transparent.gan}透于四柱天干；按月令透干取${transparent.shiShen}格`;
  } else if (monthZhi === lu) {
    primary = '建禄格';
    basis = `月支${monthZhi}为日主${dayGan}的禄位，月令比劫根气明显；未见更优先的月令透干正格`;
  } else if (monthZhi === ren) {
    primary = '阳刃格';
    basis = `月支${monthZhi}为日主${dayGan}的刃位，月令比劫力量集中；未见更优先的月令透干正格`;
  } else if (GEJU_NAMES.has(main.shiShen)) {
    primary = `${main.shiShen}格（未透）`;
    basis = `月支${monthZhi}以${main.gan}为本气，所对应十神为${main.shiShen}，但本气未透干，故标注为未透格`;
  } else {
    primary = `月令${main.shiShen}（待结合全局）`;
    basis = `月支${monthZhi}本气为${main.gan || '—'}，对应${main.shiShen}；月令未形成可直接归类的透干正格`;
  }

  const allShiShen = [];
  for (const p of pillars || []) {
    const gan = p.ganzhi?.[0];
    if (gan && p !== pillars[2]) allShiShen.push(shiShen(dayGan, gan));
    for (const c of cangGan(p.ganzhi?.[1] || '')) allShiShen.push(shiShen(dayGan, c.gan));
  }
  const has = (...names) => names.some((n) => allShiShen.includes(n));
  const combinations = [];
  if (has('食神') && has('正财', '偏财')) combinations.push({ name: '食神生财', plain: '传统上描述食神与财星之间的生助关系；不据此推断收入或现实收益' });
  if (has('伤官') && has('正财', '偏财')) combinations.push({ name: '伤官生财', plain: '传统上描述伤官与财星之间的生助关系；不据此推断职业或财富结果' });
  if (has('伤官') && has('正印', '偏印')) combinations.push({ name: '伤官配印', plain: '传统上描述伤官与印星并见的结构关系；不据此推断个性或能力' });
  if (has('食神') && has('七杀')) combinations.push({ name: '食神制杀', plain: '传统上描述食神与七杀之间的制约关系；不据此推断现实压力或成就' });
  if (has('正财', '偏财') && has('正官', '七杀')) combinations.push({ name: '财官相生', plain: '传统上描述财星与官星之间的生助关系；不据此推断职位或发展结果' });
  if (has('正官', '七杀') && has('正印', '偏印')) combinations.push({ name: '官印相生', plain: '传统上描述官星与印星之间的生助关系；不据此推断资质、支持或现实结果' });
  return {
    primary,
    primaryName: primary.replace(/格.*$/, ''),
    primaryPlain: GEJU_PLAIN[primary.replace(/格.*$/, '')] || '需要把月令、日主强弱和全局组合放在一起理解',
    basis,
    monthZhi,
    monthHidden: candidates,
    combinations,
    limitation: '程序只做月令透干、禄刃和常见组合的结构摘要；复杂从格、化气格与多派争议不自动定论。',
  };
}

// ============ 神煞（全量） ============
function triGroup(zhi) {
  if (['寅', '午', '戌'].includes(zhi)) return '寅午戌';
  if (['申', '子', '辰'].includes(zhi)) return '申子辰';
  if (['巳', '酉', '丑'].includes(zhi)) return '巳酉丑';
  return '亥卯未';
}
function seasonGroup(zhi) {
  if (['亥', '子', '丑'].includes(zhi)) return '亥子丑';
  if (['寅', '卯', '辰'].includes(zhi)) return '寅卯辰';
  if (['巳', '午', '未'].includes(zhi)) return '巳午未';
  return '申酉戌';
}
/** 季节（按月支）：春=寅卯辰，夏=巳午未，秋=申酉戌，冬=亥子丑 */
export function seasonOf(monthZhi) { return seasonGroup(monthZhi); }

/** 三合局神煞：华盖 / 驿马 / 桃花 / 将星 / 劫煞 / 亡神 */
const TRI = {
  寅午戌: { 华盖: '戌', 驿马: '申', 桃花: '卯', 将星: '午', 劫煞: '亥', 亡神: '巳' },
  申子辰: { 华盖: '辰', 驿马: '寅', 桃花: '酉', 将星: '子', 劫煞: '巳', 亡神: '亥' },
  巳酉丑: { 华盖: '丑', 驿马: '亥', 桃花: '午', 将星: '酉', 劫煞: '寅', 亡神: '申' },
  亥卯未: { 华盖: '未', 驿马: '巳', 桃花: '子', 将星: '卯', 劫煞: '申', 亡神: '寅' },
};

/** 孤辰 / 寡宿（按年支四季局） */
const GUGUA = {
  亥子丑: { 孤辰: '寅', 寡宿: '戌' },
  寅卯辰: { 孤辰: '巳', 寡宿: '丑' },
  巳午未: { 孤辰: '申', 寡宿: '辰' },
  申酉戌: { 孤辰: '亥', 寡宿: '未' },
};

// 以天干查支
const TIAN_YI = { // 甲戊兼牛羊，乙己鼠猴乡，丙丁猪鸡位，壬癸兔蛇藏，庚辛逢马虎
  甲: ['丑', '未'], 戊: ['丑', '未'],
  乙: ['子', '申'], 己: ['子', '申'],
  丙: ['亥', '酉'], 丁: ['亥', '酉'],
  庚: ['寅', '午'], 辛: ['寅', '午'],
  壬: ['卯', '巳'], 癸: ['卯', '巳'],
};
// 太极贵人：甲乙子午中，丙丁鸡兔定，戊己四季土，庚辛寅亥位，壬癸巳申求
const TAI_JI = {
  甲: ['子', '午'], 乙: ['子', '午'],
  丙: ['卯', '酉'], 丁: ['卯', '酉'],
  戊: ['辰', '戌', '丑', '未'], 己: ['辰', '戌', '丑', '未'],
  庚: ['寅', '亥'], 辛: ['寅', '亥'],
  壬: ['巳', '申'], 癸: ['巳', '申'],
};
// 福星贵人：甲丙相邀入虎乡，更游鼠穴最高强；戊猴己未丁宜亥，乙癸逢牛卯禄昌；庚赶马头辛到巳，壬骑龙背喜非常
const FU_XING = {
  甲: ['寅', '子'], 丙: ['寅', '子'],
  乙: ['丑', '卯'], 癸: ['丑', '卯'],
  丁: ['亥'], 戊: ['申'], 己: ['未'], 庚: ['午'], 辛: ['巳'], 壬: ['辰'],
};
const WEN_CHANG = { 甲: '巳', 乙: '午', 丙: '申', 丁: '酉', 戊: '申', 己: '酉', 庚: '亥', 辛: '子', 壬: '寅', 癸: '卯' };
const GUO_YIN = { 甲: '戌', 乙: '亥', 丙: '丑', 丁: '寅', 戊: '丑', 己: '寅', 庚: '辰', 辛: '巳', 壬: '未', 癸: '申' };
const LU_SHEN = { 甲: '寅', 乙: '卯', 丙: '巳', 丁: '午', 戊: '巳', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' };
const YANG_REN = { 甲: '卯', 乙: '寅', 丙: '午', 丁: '巳', 戊: '午', 己: '巳', 庚: '酉', 辛: '申', 壬: '子', 癸: '亥' };
const JIN_YU = { 甲: '辰', 乙: '巳', 丙: '未', 丁: '申', 戊: '未', 己: '申', 庚: '戌', 辛: '亥', 壬: '丑', 癸: '寅' };
const HONG_YAN = { 甲: '午', 乙: '午', 丙: '寅', 丁: '未', 戊: '辰', 己: '辰', 庚: '戌', 辛: '酉', 壬: '子', 癸: '申' };

// 以月支查天干
const TIAN_DE = { 寅: '丁', 卯: '申', 辰: '壬', 巳: '辛', 午: '亥', 未: '甲', 申: '癸', 酉: '寅', 戌: '丙', 亥: '乙', 子: '巳', 丑: '庚' };
const YUE_DE = { 寅午戌: '丙', 申子辰: '壬', 亥卯未: '甲', 巳酉丑: '庚' };
const YUE_DE_HE = { 丙: '辛', 壬: '丁', 甲: '己', 庚: '乙' }; // 月德合

// 红鸾（按年支）→ 天喜为红鸾对冲
const HONG_LUAN = { 子: '卯', 丑: '寅', 寅: '丑', 卯: '子', 辰: '亥', 巳: '戌', 午: '酉', 未: '申', 申: '未', 酉: '午', 戌: '巳', 亥: '辰' };

// 日柱 / 时柱组合
const KUI_GANG = ['庚辰', '庚戌', '壬辰', '戊戌'];
const SHI_LING = ['甲辰', '乙亥', '丙辰', '丁酉', '戊午', '庚戌', '庚寅', '辛亥', '壬寅', '癸未'];
const YINYANG_CHACUO = ['丙子', '丁丑', '戊寅', '辛卯', '壬辰', '癸巳', '丙午', '丁未', '戊申', '辛酉', '壬戌', '癸亥'];
const JIN_SHEN = ['乙丑', '己巳', '癸酉'];
const SHI_E_DABAI = ['甲辰', '乙巳', '丙申', '丁亥', '戊戌', '己丑', '庚辰', '辛巳', '壬申', '癸亥'];
const GU_LUAN = ['甲寅', '乙巳', '丙午', '丁巳', '戊午', '戊申', '辛亥', '壬子'];
const BA_ZHUAN = ['甲寅', '乙卯', '丁未', '己未', '庚申', '辛酉', '癸丑'];
const JIU_CHOU = ['丁酉', '戊子', '戊午', '己卯', '己酉', '辛卯', '辛酉', '壬子', '壬午'];
// 四废日：春庚申辛酉，夏壬子癸亥，秋甲寅乙卯，冬丙午丁巳
const SI_FEI = { 寅卯辰: ['庚申', '辛酉'], 巳午未: ['壬子', '癸亥'], 申酉戌: ['甲寅', '乙卯'], 亥子丑: ['丙午', '丁巳'] };
// 天赦日：春戊寅，夏甲午，秋戊申，冬甲子
const TIAN_SHE = { 寅卯辰: '戊寅', 巳午未: '甲午', 申酉戌: '戊申', 亥子丑: '甲子' };
// 三奇贵人：天上三奇乙丙丁，地上三奇甲戊庚，人中三奇壬癸辛（四柱天干凑齐任一组）
const SAN_QI = [['乙', '丙', '丁'], ['甲', '戊', '庚'], ['壬', '癸', '辛']];
// 六秀日
const LIU_XIU = ['丙午', '丁未', '戊子', '戊午', '己丑', '己未'];
// 日贵格：丁酉、丁亥、癸巳、癸卯
const RI_GUI = ['丁酉', '丁亥', '癸巳', '癸卯'];
// 进神 / 退神
const JIN_SHEN_RI = ['甲子', '甲午', '己卯', '己酉'];
const TUI_SHEN = ['丁丑', '丁未', '壬辰', '壬戌'];
// 天元坐禄：日干自坐其禄（甲寅、乙卯、庚申、辛酉）
const ZUO_LU = { 甲: '寅', 乙: '卯', 庚: '申', 辛: '酉' };

/** 财库：日主所克者为财，财星之墓库即财库。辰为水土库，戌为火库，丑为金库，未为木库。 */
export const CAI_KU = { 木: '未', 火: '戌', 土: '辰', 金: '丑', 水: '辰' };

/**
 * 神煞释义：传统名称白话 + 性质 + 适用边界；不提供现实行为处方或化解方案。
 * kind: 吉 / 凶 / 中性
 */
export const SHENSHA_INFO = (() => {
  const SCOPE = '仅记录传统符号分类与查表落点，不据此推断个人性格、健康、关系、财务、职业或具体事件，也不提供建议或化解方法。';
  // 传统象义：仅描述该名称在传统命理中的一般含义，不预测、不处方、不评价现实。
  const NOTE = {
    '天乙贵人': '传统视为逢危有救、易得长辈或外人相助的吉神。',
    '太极贵人': '传统视为沉静好学、近思辩之气的吉神。',
    '文昌贵人': '传统视为利文书、学业与才艺表达的吉神。',
    '国印贵人': '传统视为掌文书印信、稳重可靠的吉神。',
    '福星贵人': '传统视为一生多安、衣食平顺的吉神。',
    '禄神': '传统视为本气得地、主俸禄安稳的吉神。',
    '金舆': '传统视为利车马舟舆、安稳出行的吉神。',
    '天德贵人': '传统视为最利解厄、逢凶化吉的吉神。',
    '月德贵人': '传统视为主人缘和顺、减灾的吉神。',
    '月德合': '传统视为与月德同气、增益人和的吉神。',
    '天医': '传统视为与医卜相关、主康宁的吉神（不作健康诊断）。',
    '天喜': '传统视为喜庆、人和的吉神。',
    '红鸾': '传统视为主姻缘喜庆的吉神。',
    '将星': '传统视为掌权柄、利统御的吉神。',
    '十灵日': '传统视为灵秀聪慧、悟性高的吉日柱。',
    '天赦日': '传统视为百事可恕、减灾的吉日柱。',
    '三奇贵人': '传统视为异禀、逢难得助的吉神。',
    '六秀日': '传统视为聪秀、利文章的吉日柱。',
    '日贵格': '传统视为日柱坐贵、主得助的吉格。',
    '天元坐禄': '传统视为日干坐本禄、主自立的吉格。',
    '财库': '传统视为财有归宿、聚财之象（不作财务预测）。',
    '华盖': '传统视为孤高好玄学艺术、近僧道的中性神。',
    '驿马': '传统视为主变动、出行、迁转的中性神。',
    '桃花': '传统视为主异性缘与人缘的中性神（不作道德评价）。',
    '红艳': '传统视为主风情、异性缘的中性神。',
    '魁罡': '传统视为性刚果决、掌权的中性神。',
    '金神': '传统视为刚毅、遇火炼成器的中性神。',
    '进神': '传统视为进取向前、气运渐盛的中性神。',
    '退神': '传统视为退守收敛、气运渐缓的中性神。',
    '八专': '传统视为专气、主专注或偏执的中性神。',
    '空亡': '传统视为力量落空、事多虚浮的中性神。',
    '羊刃': '传统视为刚烈、过刚易折的凶神。',
    '飞刃': '传统视为羊刃对冲、主突发伤害的凶神。',
    '劫煞': '传统视为主破耗、突发损失的凶神。',
    '亡神': '传统视为主暗耗、心思浮动的中性偏凶神。',
    '孤辰': '传统视为主孤僻、少伴的凶神。',
    '寡宿': '传统视为主孤寂、少合的凶神。',
    '元辰': '传统视为主乖舛、是非的凶神。',
    '阴阳差错': '传统视为主婚恋波折的凶神。',
    '孤鸾煞': '传统视为主夫妻缘薄、克偶的凶神。',
    '十恶大败': '传统视为主破财、行事无成的凶神。',
    '四废日': '传统视为精力休囚、百事难成的凶日柱。',
    '九丑': '传统视为主桃花带煞、声名损的凶神。',
    '天罗地网': '传统视为主困滞、束缚的凶神。',
    '童子': '传统视为清孤、近宗教的凶神（民间说法，不作健康判断）。',
  };
  const LIST = [
    ['天乙贵人', '吉'], ['太极贵人', '吉'], ['文昌贵人', '吉'], ['国印贵人', '吉'],
    ['福星贵人', '吉'], ['禄神', '吉'], ['金舆', '吉'], ['天德贵人', '吉'],
    ['月德贵人', '吉'], ['月德合', '吉'], ['天医', '吉'], ['天喜', '吉'],
    ['红鸾', '吉'], ['将星', '吉'], ['十灵日', '吉'], ['天赦日', '吉'],
    ['三奇贵人', '吉'], ['六秀日', '吉'], ['日贵格', '吉'], ['天元坐禄', '吉'],
    ['财库', '吉'], ['华盖', '中性'], ['驿马', '中性'], ['桃花', '中性'],
    ['红艳', '中性'], ['魁罡', '中性'], ['金神', '中性'], ['进神', '中性'],
    ['退神', '中性'], ['八专', '中性'], ['空亡', '中性'], ['羊刃', '凶'],
    ['飞刃', '凶'], ['劫煞', '凶'], ['亡神', '凶'], ['孤辰', '凶'],
    ['寡宿', '凶'], ['元辰', '凶'], ['阴阳差错', '凶'], ['孤鸾煞', '凶'],
    ['十恶大败', '凶'], ['四废日', '凶'], ['九丑', '凶'], ['天罗地网', '凶'],
    ['童子', '凶'],
  ];
  return Object.fromEntries(LIST.map(([name, kind]) => [name, {
    kind,
    traditionalNote: NOTE[name] || '按传统口诀查得的名称标签；流派解释可能不同。',
    scopeNote: SCOPE,
  }]));
})();

/** 元辰（大耗）：阳男阴女取年支顺行七位，阴男阳女取顺行五位 */
function yuanChen(yearZhi, gender) {
  const i = ZHI.indexOf(yearZhi);
  // gender: 1=男 0=女（命理以"年干阴阳"定阳男阴女，此处以出生性别近似）
  const step = gender === 1 ? 7 : 5;
  return ZHI[(i + step) % 12];
}

/**
 * 查命局全部神煞。
 * ctx: { pillars:[{name,ganzhi}], yearGan, yearZhi, monthZhi, dayGan, dayZhi,
 *        dayPillar, timePillar, naYinYear, xunKongDay, gender }
 */
export function shenSha(ctx) {
  const { monthZhi, dayGan, dayPillar, timePillar, naYinYear, gender } = ctx;
  const pillars = ctx.pillars;
  const result = [];
  const push = (name, hits) => { if (hits && hits.length) result.push({ name, hits }); };

  const findZhi = (z) => pillars.filter((p) => p.ganzhi[1] === z)
    .map((p) => ({ pillar: p.name, text: `${p.name}·${p.ganzhi[1]}` }));
  const findGan = (g) => pillars.filter((p) => p.ganzhi[0] === g)
    .map((p) => ({ pillar: p.name, text: `${p.name}·${p.ganzhi[0]}` }));

  // 三合局神煞：年支、日支各查一次
  for (const key of ['yearZhi', 'dayZhi']) {
    const base = ctx[key];
    if (!base) continue;
    for (const [name, zhi] of Object.entries(TRI[triGroup(base)])) push(name, findZhi(zhi));
    if (key === 'yearZhi') {
      for (const [name, zhi] of Object.entries(GUGUA[seasonGroup(base)])) push(name, findZhi(zhi));
      const hl = HONG_LUAN[base];
      if (hl) {
        push('红鸾', findZhi(hl));
        push('天喜', findZhi(ZHI[(ZHI.indexOf(hl) + 6) % 12]));
      }
      push('元辰', findZhi(yuanChen(base, gender ?? 1)));
    }
  }

  // 以天干查支：年干、日干各查一次
  for (const gk of ['yearGan', 'dayGan']) {
    const gan = ctx[gk];
    if (!gan) continue;
    for (const z of TIAN_YI[gan] || []) push('天乙贵人', findZhi(z));
    for (const z of TAI_JI[gan] || []) push('太极贵人', findZhi(z));
    for (const z of FU_XING[gan] || []) push('福星贵人', findZhi(z));
    push('文昌贵人', findZhi(WEN_CHANG[gan]));
    push('国印贵人', findZhi(GUO_YIN[gan]));
    push('禄神', findZhi(LU_SHEN[gan]));
    push('羊刃', findZhi(YANG_REN[gan]));
    push('飞刃', findZhi(ZHI[(ZHI.indexOf(YANG_REN[gan]) + 6) % 12]));
    push('金舆', findZhi(JIN_YU[gan]));
    push('红艳', findZhi(HONG_YAN[gan]));
  }

  // 以月支查天干
  const td = TIAN_DE[monthZhi];
  if (td) push('天德贵人', findGan(td));
  const yd = YUE_DE[triGroup(monthZhi)];
  if (yd) {
    push('月德贵人', findGan(yd));
    if (YUE_DE_HE[yd]) push('月德合', findGan(YUE_DE_HE[yd]));
  }
  push('天医', findZhi(ZHI[(ZHI.indexOf(monthZhi) + 11) % 12]));

  // 日柱 / 时柱组合
  if (KUI_GANG.includes(dayPillar)) push('魁罡', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (SHI_LING.includes(dayPillar)) push('十灵日', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (YINYANG_CHACUO.includes(dayPillar)) push('阴阳差错', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (GU_LUAN.includes(dayPillar)) push('孤鸾煞', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (BA_ZHUAN.includes(dayPillar)) push('八专', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (JIU_CHOU.includes(dayPillar)) push('九丑', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (SHI_E_DABAI.includes(dayPillar)) push('十恶大败', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (JIN_SHEN.includes(dayPillar)) push('金神', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (JIN_SHEN.includes(timePillar)) push('金神', [{ pillar: '时柱', text: `时柱·${timePillar}` }]);
  const sf = SI_FEI[seasonGroup(monthZhi)];
  if (sf && sf.includes(dayPillar)) push('四废日', [{ pillar: '日柱', text: `日柱·${dayPillar}（${seasonGroup(monthZhi)}月）` }]);
  const ts = TIAN_SHE[seasonGroup(monthZhi)];
  if (ts === dayPillar) push('天赦日', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (LIU_XIU.includes(dayPillar)) push('六秀日', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (RI_GUI.includes(dayPillar)) push('日贵格', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (JIN_SHEN_RI.includes(dayPillar)) push('进神', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (TUI_SHEN.includes(dayPillar)) push('退神', [{ pillar: '日柱', text: `日柱·${dayPillar}` }]);
  if (ZUO_LU[dayGan] && dayPillar[1] === ZUO_LU[dayGan]) {
    push('天元坐禄', [{ pillar: '日柱', text: `日柱·${dayPillar}（${dayGan}坐${ZUO_LU[dayGan]}禄）` }]);
  }
  const ganSet = new Set(pillars.map((p) => p.ganzhi[0]));
  for (const grp of SAN_QI) {
    if (grp.every((g) => ganSet.has(g))) {
      push('三奇贵人', grp.map((g) => {
        const p = pillars.find((x) => x.ganzhi[0] === g);
        return { pillar: p.name, text: `${p.name}·${g}` };
      }));
    }
  }

  // 天罗地网：年支或日支见戌亥为天罗，见辰巳为地网
  for (const p of pillars) {
    const z = p.ganzhi[1];
    if (z === '戌' || z === '亥') push('天罗地网', [{ pillar: p.name, text: `${p.name}·${z}（天罗）` }]);
    if (z === '辰' || z === '巳') push('天罗地网', [{ pillar: p.name, text: `${p.name}·${z}（地网）` }]);
  }

  // 童子（民间口诀，流派多，取通行版）
  const tz = [];
  const chunQiu = ['寅', '卯', '辰', '申', '酉', '戌'].includes(monthZhi);
  const dongXia = ['亥', '子', '丑', '巳', '午', '未'].includes(monthZhi);
  for (const p of pillars) {
    const z = p.ganzhi[1];
    if (chunQiu && ['寅', '子'].includes(z)) tz.push({ pillar: p.name, text: `${p.name}·${z}（春秋寅子贵）` });
    if (dongXia && ['卯', '未', '辰'].includes(z)) tz.push({ pillar: p.name, text: `${p.name}·${z}（冬夏卯未辰）` });
  }
  const nyWx = ['金', '木', '水', '火', '土'].find((w) => (naYinYear || '').includes(w));
  const naMap = { 金: ['午', '卯'], 木: ['午', '卯'], 水: ['酉', '戌'], 火: ['酉', '戌'], 土: ['辰', '巳'] };
  for (const z of naMap[nyWx] || []) {
    tz.push(...findZhi(z).map((h) => ({ ...h, text: `${h.text}（纳音${nyWx}见${z}）` })));
  }
  push('童子', tz);

  // 财库
  const caiWx = KE[GAN_WUXING[dayGan]];
  const ku = CAI_KU[caiWx];
  if (ku) push('财库', findZhi(ku).map((h) => ({ ...h, text: `${h.text}（${caiWx}之库）` })));

  // 日柱旬空（空亡）
  if (ctx.xunKongDay) {
    const xk = String(ctx.xunKongDay).split('').filter((c) => ZHI.includes(c));
    for (const z of xk) push('空亡', findZhi(z).map((h) => ({ ...h, text: `${h.text}（日柱旬空）` })));
  }

  // 合并去重
  const merged = new Map();
  for (const r of result) {
    if (!merged.has(r.name)) {
      merged.set(r.name, { name: r.name, hits: [], ...(SHENSHA_INFO[r.name] || {}) });
    }
    const m = merged.get(r.name);
    for (const h of r.hits) if (!m.hits.some((x) => x.text === h.text)) m.hits.push(h);
  }
  const RANK = { 吉: 0, 中性: 1, 凶: 2 };
  for (const item of merged.values()) {
    item.traditionalNote ||= '按传统口诀查得的名称标签；流派解释可能不同。';
    item.scopeNote ||= '仅记录符号分类与查表落点，不据此推断个人性格、健康、关系、财务、职业或具体事件，也不提供建议或化解方法。';
  }
  return [...merged.values()].sort((a, b) => {
    const d = (RANK[a.kind] ?? 3) - (RANK[b.kind] ?? 3);
    return d !== 0 ? d : a.name.localeCompare(b.name, 'zh');
  });
}

// ---------- 流年十二神（按流年支相对年支的位移） ----------
export const LIUNIAN_SHEN = ['太岁', '青龙', '丧门', '六合', '官符', '小耗', '大耗', '朱雀', '白虎', '贵神', '吊客', '病符'];
export const LIUNIAN_INFO = {
  太岁: { kind: '中性' }, 青龙: { kind: '吉' }, 丧门: { kind: '凶' }, 六合: { kind: '吉' },
  官符: { kind: '凶' }, 小耗: { kind: '凶' }, 大耗: { kind: '凶' }, 朱雀: { kind: '凶' },
  白虎: { kind: '凶' }, 贵神: { kind: '吉' }, 吊客: { kind: '凶' }, 病符: { kind: '凶' },
};

/** 查某年流年十二神 */
export function liuNianShen(yearZhi, liunianZhi) {
  const yearIndex = ZHI.indexOf(yearZhi);
  const liunianIndex = ZHI.indexOf(liunianZhi);
  if (yearIndex < 0 || liunianIndex < 0) return null;
  const i = (liunianIndex - yearIndex + 12) % 12;
  const name = LIUNIAN_SHEN[i];
  return {
    name,
    ...(LIUNIAN_INFO[name] || {}),
    traditionalNote: '按年支与流年支的传统对应查得的名称标签。',
    scopeNote: '仅记录传统符号分类，不据此推断现实事件或个人行动方向。',
  };
}

// ============ 财运旺衰打分 ============
const CHONG_PAIRS = [['子', '午'], ['丑', '未'], ['寅', '申'], ['卯', '酉'], ['辰', '戌'], ['巳', '亥']];
export function isChong(a, b) {
  return CHONG_PAIRS.some(([x, y]) => (x === a && y === b) || (x === b && y === a));
}

/** 命局中藏有财星的地支（财星之根，供冲克判断） */
export function caiRootZhi(pillars, dayGan) {
  const out = [];
  for (const p of pillars) {
    if (cangGan(p.ganzhi[1]).some((c) => ['正财', '偏财'].includes(shiShen(dayGan, c.gan)))) {
      out.push(p.ganzhi[1]);
    }
  }
  return [...new Set(out)];
}

/**
 * 财运分（0-100）：可解释加权模型。
 * ctx: { dayGan, xi, ji, strengthLabel, caiRootZhi }
 */
export function caiScore(ctx, ganzhi) {
  const { dayGan, xi, ji, strengthLabel } = ctx;
  const gan = ganzhi[0];
  const zhi = ganzhi[1];
  const ssGan = shiShen(dayGan, gan);
  const cg = cangGan(zhi);
  const parts = [];
  let s = 50;

  if (ssGan === '正财' || ssGan === '偏财') { s += 10; parts.push(`干透${ssGan} +10`); }
  cg.forEach((c, i) => {
    const ss = shiShen(dayGan, c.gan);
    if ((ss === '正财' || ss === '偏财') && i < 2) {
      const add = i === 0 ? 10 : 5;
      s += add;
      parts.push(`支藏${ss}（${c.level}） +${add}`);
    }
  });
  if (ssGan === '食神' || ssGan === '伤官') { s += 6; parts.push(`干透${ssGan}（生财之源） +6`); }
  if (cg[0] && ['食神', '伤官'].includes(shiShen(dayGan, cg[0].gan))) { s += 5; parts.push('支藏食伤（本气） +5'); }

  const gw = GAN_WUXING[gan];
  const zw = ZHI_WUXING[zhi];
  if (xi.includes(gw)) { s += 6; parts.push(`干属喜用${gw} +6`); }
  else if (ji.includes(gw)) { s -= 6; parts.push(`干属忌神${gw} -6`); }
  if (xi.includes(zw)) { s += 6; parts.push(`支属喜用${zw} +6`); }
  else if (ji.includes(zw)) { s -= 6; parts.push(`支属忌神${zw} -6`); }

  const caiXian = (ssGan === '正财' || ssGan === '偏财') ||
    cg.some((c) => ['正财', '偏财'].includes(shiShen(dayGan, c.gan)));
  if (strengthLabel === '偏强' && caiXian) { s += 5; parts.push('身强能担财 +5'); }
  else if (strengthLabel === '偏弱' && caiXian) { s -= 6; parts.push('身弱财旺（担不住） -6'); }
  if (['比肩', '劫财'].includes(ssGan) && strengthLabel === '偏强') { s -= 3; parts.push('比劫夺财 -3'); }
  if ((ctx.caiRootZhi || []).some((z) => isChong(z, zhi))) { s -= 5; parts.push('冲财星之根 -5'); }

  s = Math.max(0, Math.min(100, Math.round(s)));
  return { score: s, level: scoreLevel(s), parts };
}

export function scoreLevel(s) {
  if (s >= 70) return '旺';
  if (s >= 58) return '偏旺';
  if (s >= 45) return '平';
  if (s >= 33) return '偏弱';
  return '弱';
}

/** 由四柱 pillars 组装神煞 ctx */
export function buildCtx(pillars, naYinYear, xunKongDay, gender) {
  const [y, m, d, t] = pillars;
  return {
    pillars,
    yearGan: y.ganzhi[0], yearZhi: y.ganzhi[1],
    monthGan: m.ganzhi[0], monthZhi: m.ganzhi[1],
    dayGan: d.ganzhi[0], dayZhi: d.ganzhi[1],
    timeGan: t.ganzhi[0], timeZhi: t.ganzhi[1],
    dayPillar: d.ganzhi, timePillar: t.ganzhi,
    naYinYear: naYinYear || '',
    xunKongDay: xunKongDay || '',
    gender,
  };
}
