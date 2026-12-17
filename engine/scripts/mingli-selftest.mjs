import assert from 'node:assert/strict';
import { strength } from './mingli.mjs';

function pillars(year, month, day, time) {
  return [
    { name: '年柱', ganzhi: year },
    { name: '月柱', ganzhi: month },
    { name: '日柱', ganzhi: day },
    { name: '时柱', ganzhi: time },
  ];
}

const cases = [
  {
    name: '同类根气集中时封顶但不越界',
    chart: pillars('甲寅', '乙卯', '甲寅', '乙卯'),
    expected: '偏强',
  },
  {
    name: '失令且少生助时保持偏弱',
    chart: pillars('庚申', '辛酉', '甲午', '丙戌'),
    expected: '偏弱',
  },
  {
    name: '生助与泄耗并见时落在中和区间',
    chart: pillars('壬子', '丙午', '甲辰', '癸亥'),
    expected: '中和',
  },
];

for (const c of cases) {
  const result = strength(c.chart, c.chart[2].ganzhi[0]);
  assert.equal(result.label, c.expected, c.name);
  assert.ok(result.total >= 0 && result.total <= 10, `${c.name}：总分应在 0-10`);
  assert.ok(result.deLing >= 0 && result.deLing <= 4, `${c.name}：得令应在 0-4`);
  assert.ok(result.deDi >= 0 && result.deDi <= 3, `${c.name}：得地应在 0-3`);
  assert.ok(result.deSheng >= 0 && result.deSheng <= 1.5, `${c.name}：得生应在 0-1.5`);
  assert.ok(result.deZhu >= 0 && result.deZhu <= 1.5, `${c.name}：得助应在 0-1.5`);
  assert.equal(result.scale, '0-10');
  assert.ok(result.partsRaw && typeof result.partsRaw === 'object', '应保留原始分项供解释');
  console.log(`通过：${c.name} -> ${result.label} ${result.total}/10`);
}

const capped = strength(pillars('甲寅', '甲寅', '甲寅', '甲寅'), '甲');
assert.equal(capped.deDi, 3, '得地在理论最大根气下应封顶为 3');
assert.ok(capped.total <= 10, '极端同类命局仍不得超过 10 分');
console.log('通过：极端累计边界已归一化');
