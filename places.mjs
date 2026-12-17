// 出生地解析：把「广东省深圳市南山区」「深圳 南山」「南山区」「114.06」等写法解析成经度。
// 数据为内置的全国省市县区表（约 2560 条，覆盖 34 个省级行政区），离线可用。

import { DIVISIONS } from './engine/scripts/chinaDivisions.mjs';

// 数据表里缺漏或后来更名的少数地点（经度取城区中心），作为补充
const SUPPLEMENT = [
  ['北京', '北京', '东城', 116.416],
  ['北京', '北京', '西城', 116.366],
  ['天津', '天津', '蓟州', 117.408],
  ['河北', '保定', '竞秀', 115.458],
  ['河北', '保定', '莲池', 115.501],
  ['河北', '保定', '雄安新区', 115.95],
  ['海南', '三沙', '三沙', 112.338],
  ['新疆', '乌鲁木齐', '天山', 87.632],
  ['新疆', '乌鲁木齐', '沙依巴克', 87.581],
  ['新疆', '乌鲁木齐', '水磨沟', 87.642],
];

const MUNICIPALITIES = new Set(['北京', '上海', '天津', '重庆']);

const SUFFIX_ONE = /(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|自治州|自治县|自治旗|新区|林区|矿区|地区|省|市|县|区|旗|盟)$/u;
const CITY_TAIL = /^(自治州|地区|盟|市)/;

/** 生成一个地名的若干可匹配写法（原名 + 逐层去掉行政后缀） */
function variantsOf(name) {
  const set = new Set([name]);
  let cur = name;
  for (let i = 0; i < 3; i++) {
    const next = cur.replace(SUFFIX_ONE, '');
    if (next === cur || next.length < 2) break;
    set.add(next);
    cur = next;
  }
  return [...set];
}

function stripOneSuffix(s) {
  const base = s.replace(SUFFIX_ONE, '');
  return base.length >= 1 ? base : s;
}

const ALL = [...DIVISIONS, ...SUPPLEMENT].map(([prov, leader, name, lon]) => ({
  prov, leader, name, lon, variants: variantsOf(name),
}));

const PROVINCES = [...new Set(ALL.map((e) => e.prov))];
const PROV_ALIAS = new Map(PROVINCES.map((p) => [
  p,
  [...new Set([
    `${p}维吾尔自治区`, `${p}壮族自治区`, `${p}回族自治区`, `${p}特别行政区`,
    `${p}自治区`, `${p}省`, `${p}市`, p,
  ])].sort((a, b) => b.length - a.length),
]));

const BY_PROV = new Map(PROVINCES.map((p) => [p, ALL.filter((e) => e.prov === p)]));
const LEADERS = [...new Set(ALL.map((e) => e.leader))].sort((a, b) => b.length - a.length);

function pathLabel(e) {
  if (e.prov === e.leader && e.leader === e.name) return e.prov;
  const parts = [e.prov];
  if (e.leader !== e.prov) parts.push(e.leader);
  if (e.name !== e.leader) parts.push(e.name);
  return parts.join('');
}

/** 在给定列表里按「原名精确 → 去后缀精确 → 变体匹配」查找 */
function lookup(entries, input) {
  let hits = entries.filter((e) => e.name === input);
  if (hits.length) return hits;
  const base = stripOneSuffix(input);
  if (base !== input) {
    hits = entries.filter((e) => e.name === base);
    if (hits.length) return hits;
  }
  const iv = variantsOf(base);
  hits = entries.filter((e) => e.variants.some((v) => iv.includes(v)));
  return hits;
}

function splitProvince(s) {
  for (const p of PROVINCES) {
    for (const alias of PROV_ALIAS.get(p)) {
      if (s.startsWith(alias)) return { prov: p, rest: s.slice(alias.length) };
    }
  }
  return null;
}

function splitLeader(entries, rest) {
  const leaders = [...new Set(entries.map((e) => e.leader))].sort((a, b) => b.length - a.length);
  for (const leader of leaders) {
    if (!rest.startsWith(leader)) continue;
    const tail = rest.slice(leader.length).replace(CITY_TAIL, '');
    return { leader, rest: tail };
  }
  return null;
}

function findLeaderName(leader, prov) {
  const pool = prov ? (BY_PROV.get(prov) || []) : ALL;
  const inCity = pool.filter((e) => e.leader === leader);
  return inCity.find((e) => e.name === leader) || inCity[0] || null;
}

function ok(entry, level, note) {
  return {
    ok: true,
    longitude: entry.lon,
    label: pathLabel(entry),
    level,
    note: note || '',
  };
}

function ambiguous(input, hits) {
  const names = [...new Set(hits.map(pathLabel))].slice(0, 6).join('、');
  const first = hits[0];
  return {
    ok: false,
    reason: `「${input}」在全国有多处（${names}），请带上省市，例如「${pathLabel(first)}」所在的完整写法。`,
  };
}

export function resolvePlace(rawInput) {
  const raw = String(rawInput ?? '').trim();
  if (!raw) return { ok: false, reason: '出生地不能为空' };

  // 直接填经度
  if (/^-?\d+(\.\d+)?$/.test(raw)) {
    const num = Number(raw);
    if (num < 60 || num > 140) {
      return { ok: false, reason: '经度看起来不在中国范围内（东经约 73 到 135），请检查，或直接填城市名。' };
    }
    return { ok: true, longitude: num, label: `经度 ${num}`, level: 'coords', note: '' };
  }

  const s = raw.replace(/[\s,，]/g, '').replace(/^中国/, '');
  if (!s) return { ok: false, reason: '出生地不能为空' };

  // 1) 带省级前缀
  const pv = splitProvince(s);
  if (pv) {
    const entries = BY_PROV.get(pv.prov) || [];
    if (!pv.rest) {
      const cap = findLeaderName([...new Set(entries.map((e) => e.leader))][0], pv.prov)
        || entries.find((e) => e.name === e.leader) || entries[0];
      return ok(cap, 'province', `只填了省份，已按省会「${cap.name}」的经度计算`);
    }

    // 省内整段匹配
    let hits = lookup(entries, pv.rest);
    if (hits.length === 1) return ok(hits[0], 'county');
    if (hits.length > 1) {
      // 例如「承德」同时对应承德市与承德县：若能拆出市名再试
      const lp = splitLeader(entries, pv.rest);
      if (lp) {
        const inCity = entries.filter((e) => e.leader === lp.leader);
        if (!lp.rest) {
          const c = findLeaderName(lp.leader, pv.prov);
          if (c) return ok(c, 'city');
        } else {
          const sub = lookup(inCity, lp.rest);
          if (sub.length === 1) return ok(sub[0], 'county');
        }
      }
      return ambiguous(pv.rest, hits);
    }

    // 省 + 市 [+ 县区]，县区没收录时回退到市
    const lp = splitLeader(entries, pv.rest);
    if (lp) {
      const city = findLeaderName(lp.leader, pv.prov);
      if (!lp.rest) return ok(city, 'city');
      const inCity = entries.filter((e) => e.leader === lp.leader);
      const sub = lookup(inCity, lp.rest);
      if (sub.length === 1) return ok(sub[0], 'county');
      if (sub.length > 1) return ambiguous(lp.rest, sub);
      return ok(city, 'city', `没有单独收录「${lp.rest}」，已按${pathLabel(city)}的经度计算`);
    }

    // 直辖市：区县未单独收录时按直辖市整体计算，误差在 1 分钟以内
    if (MUNICIPALITIES.has(pv.prov)) {
      const cap = findLeaderName(pv.prov, pv.prov);
      return ok(cap, 'city', `没有单独收录「${pv.rest}」，已按${pv.prov}的经度计算`);
    }

    return {
      ok: false,
      reason: `没有在${pv.prov}找到「${pv.rest}」。可以填「省+市+县」（如 广东省深圳市南山区），或只填市名，或直接填经度数字（如 114.06）。`,
    };
  }

  // 2) 不带省名：先整段查全国
  let hits = lookup(ALL, s);
  if (hits.length === 1) return ok(hits[0], 'county');
  if (hits.length > 1) return ambiguous(s, hits);

  // 3) 市 + 县区 写法（如 深圳市南山区、深圳南山）
  for (const leader of LEADERS) {
    if (!s.startsWith(leader)) continue;
    const tail = s.slice(leader.length).replace(CITY_TAIL, '');
    const city = findLeaderName(leader);
    if (!city) continue;
    if (!tail) return ok(city, 'city');
    const inCity = ALL.filter((e) => e.leader === leader);
    const sub = lookup(inCity, tail);
    if (sub.length === 1) return ok(sub[0], 'county');
    if (sub.length > 1) return ambiguous(tail, sub);
    return ok(city, 'city', `没有单独收录「${tail}」，已按${pathLabel(city)}的经度计算`);
  }

  return {
    ok: false,
    reason: `未收录地点「${raw}」。可以填「省+市+县」（如 广东省深圳市南山区）或「市+县」（如 深圳市南山区），也可以只填市名或经度数字（如 114.06）。`,
  };
}

export function placeStats() {
  return {
    provinces: PROVINCES.length,
    places: ALL.length,
  };
}
