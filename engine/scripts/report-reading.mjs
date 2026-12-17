// 详批共用解读：所有时间表使用同一份喜忌结论与说明，不重复专业/白话两列。
import { ganRelation, zhiRelation } from './common.mjs';

const GAN_WUXING = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
const ZHI_WUXING = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const THEMES = { 年柱: '家庭和外部往来', 月柱: '工作与学习安排', 日柱: '亲近关系和日常生活', 时柱: '后续计划' };
const unique = (items) => [...new Set(items)];

export function analyzePhase(ganzhi, pillars, xy) {
  if (!ganzhi || !GAN_WUXING[ganzhi[0]] || !ZHI_WUXING[ganzhi[1]]) return null;
  const parts = [
    { char: ganzhi[0], wuxing: GAN_WUXING[ganzhi[0]] },
    { char: ganzhi[1], wuxing: ZHI_WUXING[ganzhi[1]] },
  ];
  const xi = xy.xi || (xy.xiRank || []).map((item) => item.wuxing);
  const ji = xy.ji || (xy.jiRank || []).map((item) => item.wuxing);
  const xiParts = parts.filter((part) => xi.includes(part.wuxing));
  const jiParts = parts.filter((part) => ji.includes(part.wuxing));
  const relations = pillars.map((pillar) => ({
    pillar: pillar.name,
    marks: [...zhiRelation(pillar.ganzhi[1], ganzhi[1]), ...ganRelation(pillar.ganzhi[0], ganzhi[0]).filter((mark) => !mark.includes('相比'))],
  })).filter((item) => item.marks.length);
  const unstable = relations.some((item) => item.marks.some((mark) => /冲|刑|害/.test(mark)));
  // 喜用与忌用并见时不按出现次数硬判吉凶；冲刑害单独说明，避免掩盖波折。
  const signal = xiParts.length && jiParts.length ? '吉凶参半'
    : xiParts.length ? (unstable ? '偏吉有波折' : '偏吉')
      : jiParts.length ? (unstable ? '偏凶有波动' : '偏凶')
        : unstable ? '有波动' : '平稳';
  const describe = (items) => items.map((part) => `${part.char}${part.wuxing}`).join('、');
  const xiText = describe(xiParts);
  const jiText = describe(jiParts);
  const summary = xiParts.length && jiParts.length ? `喜${xiText}、忌${jiText}同时到来，顺与阻并存。`
    : xiParts.length ? `${xiText}${xiParts.length > 1 ? '均为' : '为'}喜用，命理上助力较多${unstable ? '，但过程有反复' : '、推进较顺'}。`
      : jiParts.length ? `${jiText}${jiParts.length > 1 ? '均为' : '为'}忌用，命理上阻力较多${unstable ? '，变化与反复也较明显' : '、推进较费力'}。`
        : `这组五行未明显触及喜忌，${unstable ? '主要表现为安排有变化' : '整体平稳'}。`;
  const grouped = new Map();
  const kinds = [
    [/冲/, '冲', '安排容易变化、原计划可能调整'],
    [/刑/, '刑', '同一件事容易卡住或反复'],
    [/害/, '害', '沟通配合容易有误会或牵制'],
    [/伏吟/, '伏吟', '旧事或相同主题容易再次出现'],
    [/合/, '合', '联系与牵连增加，结果仍要看喜忌'],
  ];
  for (const [pattern, name, meaning] of kinds) {
    const hit = relations.filter((item) => item.marks.some((mark) => pattern.test(mark)));
    if (!hit.length) continue;
    const themes = unique(hit.map((item) => THEMES[item.pillar] || item.pillar));
    grouped.set(name, `${themes.join('、')}遇${name}：${meaning}。`);
  }
  // 同类关系合并；只保留最影响阅读的两类，避免一行堆四柱逐条复述。
  const details = [...grouped.values()].slice(0, 2);
  return {
    ganzhi, signal, summary,
    xiMatch: unique(xiParts.map((part) => part.wuxing)),
    jiMatch: unique(jiParts.map((part) => part.wuxing)),
    relations,
    reading: [summary, ...details].join('\n'),
  };
}
