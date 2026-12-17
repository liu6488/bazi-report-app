// 共享常量与基础算法：干支、五行、合冲刑害、五虎遁（年上起月）、五鼠遁（日上起时）。
// 供 liuyue / huangli / lunar / hehun 等脚本复用，避免各脚本重复实现导致口径不一致。

import { Solar, Lunar } from '../vendor/lunar-typescript/dist/index.mjs';

export { Solar, Lunar };

export const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
export const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
export const SHENGXIAO = ['鼠', '牛', '虎', '兔', '龙', '蛇', '马', '羊', '猴', '鸡', '狗', '猪'];

export const GAN_WUXING = {
  甲: '木', 乙: '木', 丙: '火', 丁: '火', 戊: '土',
  己: '土', 庚: '金', 辛: '金', 壬: '水', 癸: '水',
};
export const ZHI_WUXING = {
  子: '水', 丑: '土', 寅: '木', 卯: '木', 辰: '土', 巳: '火',
  午: '火', 未: '土', 申: '金', 酉: '金', 戌: '土', 亥: '水',
};

/** 五虎遁：年上起月。寅月（正月）天干由年干定，其后顺行。 */
export const HU_DUN = {
  甲: '丙', 己: '丙', 乙: '戊', 庚: '戊', 丙: '庚',
  辛: '庚', 丁: '壬', 壬: '壬', 戊: '甲', 癸: '甲',
};

/** 五鼠遁：日上起时。子时天干由日干定，其后顺行。 */
export const SHU_DUN = {
  甲: '甲', 己: '甲', 乙: '丙', 庚: '丙', 丙: '戊',
  辛: '戊', 丁: '庚', 壬: '庚', 戊: '壬', 癸: '壬',
};

/** 天干五合 → 合化五行 */
export const GAN_HE = [
  { pair: ['甲', '己'], wuXing: '土' },
  { pair: ['乙', '庚'], wuXing: '金' },
  { pair: ['丙', '辛'], wuXing: '水' },
  { pair: ['丁', '壬'], wuXing: '木' },
  { pair: ['戊', '癸'], wuXing: '火' },
];

/** 地支六合 → 合化五行 */
export const ZHI_HE = [
  { pair: ['子', '丑'], wuXing: '土', name: '子丑合土' },
  { pair: ['寅', '亥'], wuXing: '木', name: '寅亥合木' },
  { pair: ['卯', '戌'], wuXing: '火', name: '卯戌合火' },
  { pair: ['辰', '酉'], wuXing: '金', name: '辰酉合金' },
  { pair: ['巳', '申'], wuXing: '水', name: '巳申合水' },
  { pair: ['午', '未'], wuXing: '土', name: '午未合' },
];

/** 地支三合局 */
export const ZHI_SANHE = [
  { trio: ['申', '子', '辰'], wuXing: '水', name: '申子辰合水局' },
  { trio: ['亥', '卯', '未'], wuXing: '木', name: '亥卯未合木局' },
  { trio: ['寅', '午', '戌'], wuXing: '火', name: '寅午戌合火局' },
  { trio: ['巳', '酉', '丑'], wuXing: '金', name: '巳酉丑合金局' },
];

/** 地支三会方 */
export const ZHI_SANHUI = [
  { trio: ['寅', '卯', '辰'], wuXing: '木', name: '寅卯辰会东方木' },
  { trio: ['巳', '午', '未'], wuXing: '火', name: '巳午未会南方火' },
  { trio: ['申', '酉', '戌'], wuXing: '金', name: '申酉戌会西方金' },
  { trio: ['亥', '子', '丑'], wuXing: '水', name: '亥子丑会北方水' },
];

/** 地支六冲 */
export const ZHI_CHONG = [
  { pair: ['子', '午'], name: '子午相冲' },
  { pair: ['丑', '未'], name: '丑未相冲' },
  { pair: ['寅', '申'], name: '寅申相冲' },
  { pair: ['卯', '酉'], name: '卯酉相冲' },
  { pair: ['辰', '戌'], name: '辰戌相冲' },
  { pair: ['巳', '亥'], name: '巳亥相冲' },
];

/** 地支六害（相穿） */
export const ZHI_HAI = [
  { pair: ['子', '未'], name: '子未相害' },
  { pair: ['丑', '午'], name: '丑午相害' },
  { pair: ['寅', '巳'], name: '寅巳相害' },
  { pair: ['卯', '辰'], name: '卯辰相害' },
  { pair: ['申', '亥'], name: '申亥相害' },
  { pair: ['酉', '戌'], name: '酉戌相害' },
];

/** 地支相刑 */
export const ZHI_XING = [
  { trio: ['寅', '巳', '申'], name: '寅巳申无恩之刑' },
  { trio: ['丑', '未', '戌'], name: '丑未戌恃势之刑' },
  { pair: ['子', '卯'], name: '子卯无礼之刑' },
  { self: ['辰', '午', '酉', '亥'], name: '自刑' },
];

/** 天干相克（同五行阴阳异则为克） */
export function ganWuxing(g) { return GAN_WUXING[g]; }
export function zhiWuxing(z) { return ZHI_WUXING[z]; }

export function ganIndex(g) { return GAN.indexOf(g); }
export function zhiIndex(z) { return ZHI.indexOf(z); }

/** 取模（结果恒为非负），避免负数取模得负值的经典坑 */
function mod(n, m) { return ((n % m) + m) % m; }

/** 天干顺推 n 位 */
export function ganAdd(g, n) { return GAN[mod(GAN.indexOf(g) + n, 10)]; }
/** 地支顺推 n 位 */
export function zhiAdd(z, n) { return ZHI[mod(ZHI.indexOf(z) + n, 12)]; }

/** 由年干求某月（1=寅月…12=丑月）的干支 */
export function monthGanZhi(yearGan, monthNo) {
  const start = HU_DUN[yearGan];
  if (!start) return '??';
  const gan = ganAdd(start, monthNo - 1);
  // 寅月为第 1 月，地支从寅顺推
  const zhi = zhiAdd('寅', monthNo - 1);
  return gan + zhi;
}

/** 由日干求某时辰（0=子时…11=亥时，23:00 后为晚子时另计）的干支 */
export function hourGanZhi(dayGan, hourIndex) {
  const start = SHU_DUN[dayGan];
  if (!start) return '??';
  const gan = ganAdd(start, hourIndex);
  const zhi = zhiAdd('子', hourIndex);
  return gan + zhi;
}

/** 两个地支之间的关系（合/冲/害/刑/伏吟）。
 *  注：三刑（寅巳申、丑未戌）须三支凑齐方成刑，两支只见其一不判为刑——
 *  否则「寅见巳」既出害又出刑，噪声大且不合传统用法。故此处只列六合、六冲、六害、子卯刑、自刑、伏吟。 */
export function zhiRelation(a, b) {
  const out = [];
  if (a === b) {
    out.push('同支（伏吟）');
    if (['辰', '午', '酉', '亥'].includes(a)) out.push(`并${a}自刑`);
  }
  for (const h of ZHI_HE) {
    if ((h.pair[0] === a && h.pair[1] === b) || (h.pair[0] === b && h.pair[1] === a)) {
      out.push(h.name);
    }
  }
  for (const h of ZHI_CHONG) {
    if ((h.pair[0] === a && h.pair[1] === b) || (h.pair[0] === b && h.pair[1] === a)) {
      out.push(h.name);
    }
  }
  for (const h of ZHI_HAI) {
    if ((h.pair[0] === a && h.pair[1] === b) || (h.pair[0] === b && h.pair[1] === a)) {
      out.push(h.name);
    }
  }
  for (const h of ZHI_XING) {
    if (h.pair && a !== b && ((h.pair[0] === a && h.pair[1] === b) || (h.pair[0] === b && h.pair[1] === a))) {
      out.push(h.name);
    }
  }
  return out;
}

/** 十神换算：以日干为「我」，求 target 天干的十神 */
export function shiShen(dayGan, target) {
  const YANG = ['甲', '丙', '戊', '庚', '壬'];
  const sheng = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
  const ke = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
  const w1 = GAN_WUXING[dayGan];
  const w2 = GAN_WUXING[target];
  if (!w1 || !w2) return '?';
  const samePolarity = YANG.includes(dayGan) === YANG.includes(target);
  if (w1 === w2) return samePolarity ? '比肩' : '劫财';
  if (sheng[w2] === w1) return samePolarity ? '偏印' : '正印';
  if (sheng[w1] === w2) return samePolarity ? '食神' : '伤官';
  if (ke[w2] === w1) return samePolarity ? '七杀' : '正官';
  if (ke[w1] === w2) return samePolarity ? '偏财' : '正财';
  return '?';
}

/** 两个天干之间的关系（合/克/无） */
export function ganRelation(a, b) {
  const out = [];
  for (const h of GAN_HE) {
    if ((h.pair[0] === a && h.pair[1] === b) || (h.pair[0] === b && h.pair[1] === a)) {
      out.push(`${a}${b}合${h.wuXing}`);
    }
  }
  if (a !== b) {
    const ke = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
    const w1 = GAN_WUXING[a];
    const w2 = GAN_WUXING[b];
    if (ke[w1] === w2) out.push(`${a}克${b}`);
    else if (ke[w2] === w1) out.push(`${b}克${a}`);
  }
  if (a === b) out.push(`${a}${a}相比`);
  return out;
}

/** 五行生克关系描述 */
export function wuXingRelation(a, b) {
  const sheng = { 木: '火', 火: '土', 土: '金', 金: '水', 水: '木' };
  const ke = { 木: '土', 土: '水', 水: '火', 火: '金', 金: '木' };
  if (sheng[a] === b) return `${a}生${b}`;
  if (sheng[b] === a) return `${b}生${a}`;
  if (ke[a] === b) return `${a}克${b}`;
  if (ke[b] === a) return `${b}克${a}`;
  if (a === b) return `${a}比和`;
  return '';
}

/** 通用参数解析：--key value / --key */
export function parseKvArgs(argv, required = []) {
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
    } else if (!map._) {
      map._ = a;
    }
  }
  for (const r of required) {
    if (map[r] === undefined) throw new Error(`缺少参数 --${r}`);
  }
  return map;
}

/** 解析 "YYYY-MM-DD" 或 "YYYY-MM-DD HH:mm" */
export function parseDate(str) {
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:\s+(\d{1,2}):(\d{1,2}))?$/.exec(String(str).trim());
  if (!m) throw new Error(`日期格式错误：${str}，应为 YYYY-MM-DD 或 YYYY-MM-DD HH:mm`);
  return {
    y: +m[1], mo: +m[2], d: +m[3],
    h: m[4] ? +m[4] : 12, mi: m[5] ? +m[5] : 0,
  };
}

export function pad2(n) { return String(n).padStart(2, '0'); }
export function fmtDate(dt) {
  return `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`;
}
export function fmtDateTime(dt) {
  return `${fmtDate(dt)} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;
}
