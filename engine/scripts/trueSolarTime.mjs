// 真太阳时换算：把北京时间(或任意标准时)修正为真太阳时。
//
// 真太阳时 = 标准时 + 经度时差 + 均时差(EoT)
//   1) 经度时差 = (当地经度 - 标准时区经度) × 4 分钟   —— 地球自转 1° 需 4 分钟
//   2) 均时差 EoT：地球轨道偏心+黄赤交角导致的视太阳日长短变化，
//      用标准近似公式计算，精度约 ±0.5 分钟；一个时辰 = 120 分钟，
//      故该精度对「定时辰」绰绰有余。
//
// 注意：中国全境统一用北京时间(东八区, 标准经度 120°E)，
// 因此新疆/西藏等地出生者若不做此修正，时柱极易排错（可达 2 个时辰）。

import { resolveCityLongitude } from './cityLongitude.mjs';

export const DEFAULT_STANDARD_LONGITUDE = 120;

export function parseDateTime(input) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec((input ?? '').trim());
  if (!m) {
    throw new Error('时间格式无效。请传入 YYYY-MM-DD HH:mm（如 1990-05-20 14:30）。');
  }
  const [, y, mo, d, h, mi, s] = m;
  const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s ?? 0));
  if (Number.isNaN(date.getTime())) throw new Error('时间值无效，请确认是真实存在的日期时间。');
  return date;
}

export function formatDateTime(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 均时差（分钟） */
export function equationOfTimeMinutes(date) {
  const year = date.getFullYear();
  const start = Date.UTC(year, 0, 1);
  const dayOfYear =
    Math.floor((Date.UTC(year, date.getMonth(), date.getDate()) - start) / 86400000) + 1;
  const B = (2 * Math.PI * (dayOfYear - 81)) / 364;
  return 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
}

export function toTrueSolarTime(standardTime, longitude, standardLongitude = DEFAULT_STANDARD_LONGITUDE) {
  const longitudeMinutes = (longitude - standardLongitude) * 4;
  const eot = equationOfTimeMinutes(standardTime);
  const totalOffsetMinutes = longitudeMinutes + eot;
  return {
    trueSolarTime: new Date(standardTime.getTime() + totalOffsetMinutes * 60000),
    longitudeMinutes,
    equationOfTimeMinutes: eot,
    totalOffsetMinutes,
  };
}

/** 由真太阳时定时辰（地支序号 0=子, 1=丑, ... 11=亥） */
export function hourToZhiIndex(date) {
  const h = date.getHours();
  return Math.floor(((h + 1) % 24) / 2);
}

const ZHI = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];

export function hourToZhiName(date) {
  return ZHI[hourToZhiIndex(date)];
}

// ---- CLI ----
function isMain() {
  return process.argv[1] !== undefined && process.argv[1].endsWith('trueSolarTime.mjs');
}

if (isMain()) {
  const [, , timeArg, locationArg, standardArg] = process.argv;
  if (!timeArg || !locationArg) {
    console.error('用法：node scripts/trueSolarTime.mjs "<YYYY-MM-DD HH:mm>" <经度或城市名> [标准经度,默认120]');
    process.exit(1);
  }
  const longitude = resolveCityLongitude(locationArg);
  if (longitude === undefined) {
    console.error(`无法识别地点：${locationArg}。请传经度(如 114.17)或城市名(如 武汉)。`);
    process.exit(1);
  }
  const std = standardArg === undefined ? DEFAULT_STANDARD_LONGITUDE : Number.parseFloat(standardArg);
  const stdTime = parseDateTime(timeArg);
  const r = toTrueSolarTime(stdTime, longitude, std);

  console.log(`标准时（北京时间）：${formatDateTime(stdTime)}`);
  console.log(`当地经度：${longitude}°（标准经度 ${std}°）`);
  console.log(`经度时差：${r.longitudeMinutes >= 0 ? '+' : ''}${r.longitudeMinutes.toFixed(1)} 分钟`);
  console.log(`均时差EoT：${r.equationOfTimeMinutes >= 0 ? '+' : ''}${r.equationOfTimeMinutes.toFixed(1)} 分钟`);
  console.log(`合计修正：${r.totalOffsetMinutes >= 0 ? '+' : ''}${r.totalOffsetMinutes.toFixed(1)} 分钟`);
  console.log(`真太阳时：${formatDateTime(r.trueSolarTime)}（${hourToZhiName(r.trueSolarTime)}时）`);
}
