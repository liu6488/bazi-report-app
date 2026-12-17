// GitHub Pages 静态版入口：与 server.mjs 的 /api/report 完全同源的浏览器端实现。
// 所有排盘计算都来自项目内已有的纯 ESM 模块，不联网、不落盘、不依赖 Node。

import './pages-polyfill.mjs';

import { Lunar } from './engine/vendor/lunar-typescript/dist/index.mjs';
import { buildChart } from './chart.mjs';
import { buildPlainReading } from './plain-reading.mjs';
import { resolvePlace } from './places.mjs';
import { buildMarkdown, renderReportHtml } from './report-doc.mjs';

const pad = (n) => String(n).padStart(2, '0');

function fail(msg) {
  throw new Error(msg);
}

function validate(body) {
  const { gender, calendarType, year, month, day, hour, minute } = body;
  if (!['男', '女'].includes(gender)) fail('性别须为男或女');
  if (!['solar', 'lunar'].includes(calendarType)) fail('历法须为阳历或农历');
  const y = Number(year), mo = Number(month), da = Number(day);
  const hh = Number(hour), mi = Number(minute || 0);
  if (![y, mo, da, hh, mi].every(Number.isFinite)) fail('日期时间须为数字');
  if (y < 1900 || y > 2100 || mo < 1 || mo > 12 || da < 1 || da > 31 || hh < 0 || hh > 23 || mi < 0 || mi > 59) {
    fail('日期时间超出范围');
  }
  return { y, mo, da, hh, mi };
}

// 服务端通过 spawn lunar.mjs 完成农历转公历，此处直接调用同一历法库的 Lunar 类，口径一致。
function lunarToSolar(y, mo, da) {
  const lu = Lunar.fromYmd(y, Math.abs(mo), da);
  return lu.getSolar().toYmd();
}

function blobUrl(text, type) {
  return URL.createObjectURL(new Blob([text], { type }));
}

/** 与 /api/report 返回结构保持一致，供 public/app.js 共用。 */
export function generateReport(body) {
  const { name, gender, calendarType, birthplace, currentCity } = body;
  const { y, mo, da, hh, mi } = validate(body);

  const geo = resolvePlace(birthplace);
  if (!geo.ok) fail(geo.reason);

  let solarDate = `${y}-${pad(mo)}-${pad(da)}`;
  if (calendarType === 'lunar') solarDate = lunarToSolar(y, mo, da);

  const time = `${solarDate} ${pad(hh)}:${pad(mi)}`;
  let chart;
  try {
    chart = buildChart({ time, gender, longitude: geo.longitude });
  } catch (err) {
    fail(`排盘失败：${String(err.message || err)}`);
  }
  const plain = buildPlainReading(chart);

  const displayName = String(name || '命主').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 20) || '命主';
  const docInput = {
    name: displayName,
    gender,
    solarDate,
    birthplace: geo.label,
    currentCity: String(currentCity || '').trim(),
    chart,
    plain,
  };
  const markdown = buildMarkdown(docInput);
  const html = renderReportHtml(docInput);

  return {
    name: displayName,
    gender,
    calendarType,
    inputDate: body.dateText || `${y}-${mo}-${da} ${hh}:${mi}`,
    solarDate,
    birthplace: geo.label,
    placeNote: geo.note || '',
    currentCity: docInput.currentCity,
    htmlUrl: blobUrl(html, 'text/html;charset=utf-8'),
    mdUrl: blobUrl(markdown, 'text/markdown;charset=utf-8'),
    markdown,
    chart: {
      stdTimeText: chart.stdTimeText,
      usedTimeText: chart.usedTimeText,
      shichen: chart.shichen,
      lunarText: chart.lunarText,
      correction: chart.correction,
      startYunText: chart.startYunText,
      pillars: chart.pillars,
      dayGan: chart.dayGan,
      dayZhi: chart.dayZhi,
      dayWuxing: chart.dayWuxing,
      strengthLabel: chart.strengthLabel,
      xi: chart.xi,
      ji: chart.ji,
      tiaoHou: chart.tiaoHou,
      season: chart.season,
      monthZhi: chart.monthZhi,
      geju: chart.geju,
      counts: chart.counts,
      shensha: chart.shensha,
      xunKong: chart.xunKong,
      xunKongHits: chart.xunKongHits,
      currentDayunIndex: chart.currentDayunIndex,
    },
    plain: {
      summary: plain.summary,
      dims: plain.dims,
      year: plain.year,
      dayunList: plain.dayunList,
    },
  };
}

globalThis.Zhiming = { generateReport };
