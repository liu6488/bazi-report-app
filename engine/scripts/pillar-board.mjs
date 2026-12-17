// 四柱表的共用数据：Markdown 与 HTML 按同一列顺序展示。
import { LunarUtil } from '../vendor/lunar-typescript/dist/index.mjs';

export const GAN_WUXING = { 甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土', 己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水' };
export const ZHI_WUXING = { 子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火', 午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水' };
const STEMS = '甲乙丙丁戊己庚辛壬癸';
const BRANCHES = '子丑寅卯辰巳午未申酉戌亥';

// 沿用 bundled lunar-typescript 的十二长生表与阴阳顺逆，按每柱自身天干求“自坐”。
export function selfSeat(ganzhi) {
  const ganIndex = STEMS.indexOf(ganzhi?.[0]);
  const zhiIndex = BRANCHES.indexOf(ganzhi?.[1]);
  if (ganIndex < 0 || zhiIndex < 0) return '—';
  const offset = LunarUtil.CHANG_SHENG_OFFSET[ganzhi[0]];
  return LunarUtil.CHANG_SHENG[(offset + (ganIndex % 2 === 0 ? zhiIndex : -zhiIndex) + 12) % 12];
}

export function buildPillarBoard(pillars, stars = [], gender = '男') {
  const dayGan = pillars[2]?.ganzhi?.[0];
  return pillars.map((pillar, index) => {
    const hidden = pillar.hideGan || LunarUtil.ZHI_HIDE_GAN[pillar.ganzhi[1]] || [];
    const ownStars = stars.filter((star) => (star.hits || []).some((hit) =>
      hit.pillar === pillar.name || (!hit.pillar && String(hit.text || '').startsWith(`${pillar.name}·`))));
    return {
      ...pillar,
      mainStar: index === 2 ? (gender === '女' || gender === 0 ? '元女' : '元男')
        : pillar.shiShenGan || LunarUtil.SHI_SHEN[dayGan + pillar.ganzhi[0]] || '—',
      hidden: hidden.map((gan) => ({ gan, wuxing: GAN_WUXING[gan], tenGod: LunarUtil.SHI_SHEN[dayGan + gan] || '—' })),
      starLuck: pillar.diShi || '—',
      selfSeat: selfSeat(pillar.ganzhi),
      stars: [...new Set(ownStars.map((star) => star.name))],
    };
  });
}

export function pillarRows(board) {
  const list = (values) => values.length ? values.join('\n') : '—';
  return [
    ['主星', (pillar) => pillar.mainStar],
    ['天干', (pillar) => pillar.ganzhi[0]],
    ['地支', (pillar) => pillar.ganzhi[1]],
    ['藏干', (pillar) => list(pillar.hidden.map((item) => item.gan + item.wuxing))],
    ['副星', (pillar) => list(pillar.hidden.map((item) => item.tenGod))],
    ['纳音', (pillar) => pillar.naYin || '—'],
    ['星运', (pillar) => pillar.starLuck],
    ['自坐', (pillar) => pillar.selfSeat],
    ['空亡', (pillar) => pillar.xunKong || '—'],
    ['神煞', (pillar) => list(pillar.stars)],
  ].map(([label, value]) => ({ label, values: board.map(value) }));
}
