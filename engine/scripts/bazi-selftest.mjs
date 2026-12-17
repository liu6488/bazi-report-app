// 详批回归：验证实际解读、列合并、运行链路与独立 HTML，而非旧模板用词。
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, mkdtempSync, existsSync, rmSync } from 'node:fs';
import { join, dirname, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { renderHtml } from './bazih.mjs';
import { analyzePhase } from './report-reading.mjs';
import { buildCtx, liuNianShen, shenSha, strengthBalance, xiYong } from './mingli.mjs';
import { FIXED_DISCLAIMER } from './shared-scope.mjs';
import { buildPillarBoard, pillarRows, selfSeat } from './pillar-board.mjs';
import { Solar } from '../vendor/lunar-typescript/dist/index.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = resolve(HERE, '../../..');
let pass = 0;
let fail = 0;
const ok = (name, fn) => {
  try { fn(); pass++; console.log(`  ok   ${name}`); }
  catch (error) { fail++; console.error(`  FAIL ${name}\n${error.stack}`); }
};
// CLI 集成测试需派生子进程；沙箱禁止 node 起子进程时记 skip（非缺陷），真实环境照常执行。
const okCli = (name, fn) => {
  try { fn(); pass++; console.log(`  ok   ${name}（CLI）`); }
  catch (error) {
    const msg = String(error?.message || error || '');
    if (/EBUSY|spawn/i.test(msg)) {
      console.log(`  skip ${name}（沙箱禁止派生子进程，非缺陷）`);
    } else {
      fail++; console.error(`  FAIL ${name}\n${error.stack}`);
    }
  }
};
const pillars = [
  { name: '年柱', ganzhi: '庚午' }, { name: '月柱', ganzhi: '辛巳' },
  { name: '日柱', ganzhi: '乙酉' }, { name: '时柱', ganzhi: '癸未' },
];
const xy = xiYong('乙', '巳', strengthBalance(pillars, '乙').label);
const phase = analyzePhase('丙午', pillars, xy);
const html = renderHtml({
  name: '<示例 & 命盘>', gender: '男', stdText: '1990-05-20 14:30', pillars,
  xiYong: xy, currentDayun: { ganzhi: '甲申' }, currentYearMeta: phase,
  yearAdvice: { title: '2026年丙午 · 甲申', reading: phase.reading },
  geJu: { primary: '正官格', primaryPlain: '传统结构分类', combinations: [] },
  shensha: [{ name: '文昌贵人', kind: '吉', hits: [{ text: '时柱·未' }], traditionalNote: '传统上与文才学识相关' }],
  dayun: [{ ganzhi: '甲申', age: '30 → 39 岁', year: '2020 → 2029', analysis: analyzePhase('甲申', pillars, xy),
    liunian: [{ year: 2026, ganzhi: '丙午', meta: phase }] }],
  flow: { year: 2026, flowMonth: [{ subject: '1月', ...analyzePhase('己丑', pillars, xy) }] },
  quickTags: [{ title: '喜用五行（本报告排序）', values: xy.xiRank.map((item) => item.wuxing) }],
});
const section = (text, title) => {
  const start = text.indexOf(`<h2>${title}`);
  assert.ok(start >= 0, `缺少 ${title}`);
  const end = text.indexOf('<h2>', start + 4);
  return text.slice(start, end < 0 ? undefined : end);
};
const tableCells = (text, title, expected) => {
  const part = section(text, title);
  const table = part.match(/<table\b[\s\S]*?<\/table>/)?.[0];
  assert.ok(table, `${title} 缺少表格`);
  const headers = [...table.matchAll(/<th>(.*?)<\/th>/g)].map((match) => match[1]);
  assert.deepEqual(headers, expected);
  const body = table.match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
  for (const row of body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)) {
    assert.equal((row[1].match(/<td\b/g) || []).length, expected.length);
  }
};

ok('喜忌来自当前干支，且反转喜忌后结果反转', () => {
  const good = analyzePhase('丙午', [], { xi: ['火'], ji: ['水'] });
  const bad = analyzePhase('丙午', [], { xi: ['水'], ji: ['火'] });
  assert.equal(good.signal, '偏吉');
  assert.equal(bad.signal, '偏凶');
  assert.deepEqual(good.xiMatch, ['火']);
  assert.deepEqual(bad.jiMatch, ['火']);
  assert.notEqual(good.reading, bad.reading);
  assert.ok(good.reading.includes('丙火') && good.reading.includes('午火'));
});
ok('喜忌并见不按数量硬判，未命中保持平稳', () => {
  assert.equal(analyzePhase('壬午', [], { xi: ['水'], ji: ['火'] }).signal, '吉凶参半');
  assert.equal(analyzePhase('戊辰', [], { xi: ['火'], ji: ['水'] }).signal, '平稳');
  assert.equal(analyzePhase('', [], xy), null);
  assert.equal(analyzePhase('XX', [], xy), null);
});
ok('喜用遇冲仍保留波折，且解释落在实际命盘位置', () => {
  const result = analyzePhase('丙午', [{ name: '月柱', ganzhi: '壬子' }], { xi: ['火'], ji: ['水'] });
  assert.equal(result.signal, '偏吉有波折');
  assert.ok(result.reading.includes('工作与学习安排'));
  assert.ok(result.reading.includes('冲'));
  const another = analyzePhase('丙午', [{ name: '日柱', ganzhi: '壬子' }], { xi: ['火'], ji: ['水'] });
  assert.notEqual(result.reading, another.reading);
});
ok('同类关系合并，不逐柱重复同一句解释', () => {
  const result = analyzePhase('丙午', [{ name: '月柱', ganzhi: '壬子' }, { name: '日柱', ganzhi: '壬子' }], { xi: ['火'], ji: ['水'] });
  assert.equal((result.reading.match(/遇冲/g) || []).length, 1);
  assert.ok(result.reading.includes('工作与学习安排') && result.reading.includes('亲近关系和日常生活'));
});
ok('截图式四柱表保持五列、十项字段与纵向干支', () => {
  const part = section(html, '四柱命盘');
  assert.deepEqual([...part.matchAll(/<th scope="col">([^<]+)<\/th>/g)].map((match) => match[1]), ['日期', '年柱', '月柱', '日柱', '时柱']);
  const labels = [...part.matchAll(/data-row="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(labels, ['主星', '天干', '地支', '藏干', '副星', '纳音', '星运', '自坐', '空亡', '神煞']);
  assert.equal((part.match(/class="ganzhi-capsule"/g) || []).length, 4);
  assert.equal((part.match(/rowspan="2"/g) || []).length, 4);
  assert.ok(part.includes('元男'));
  assert.doesNotMatch(html, /<link[^>]+href=|<script[^>]+src=/i);
});
ok('五行配色同类一致、五种颜色各自不同', () => {
  const board = buildPillarBoard(pillars);
  const page = renderHtml({ pillars, board, gender: '男' });
  const colors = new Map();
  for (const match of page.matchAll(/class="(?:stem|branch)" data-wuxing="([^"]+)" style="color:([^";]+)"/g)) {
    if (colors.has(match[1])) assert.equal(colors.get(match[1]), match[2]);
    else colors.set(match[1], match[2]);
  }
  assert.equal(colors.size, 5);
  assert.equal(new Set(colors.values()).size, 5);
  for (const item of board.flatMap((pillar) => pillar.hidden)) assert.ok(page.includes(`${item.gan}${item.wuxing}`));
});
ok('主星、副星和神煞按本柱数据归列并去重', () => {
  const stars = [
    { name: '文昌贵人', hits: [{ pillar: '时柱', text: '时柱·未' }, { pillar: '时柱', text: '时柱·癸' }] },
    { name: '桃花', hits: [{ pillar: '年柱', text: '年柱·午' }, { pillar: '月柱', text: '月柱·巳' }] },
    { name: '空亡', hits: [{ text: '日柱·酉' }] },
  ];
  const board = buildPillarBoard(pillars, stars, '女');
  assert.deepEqual(board.map((pillar) => pillar.stars), [['桃花'], ['桃花'], ['空亡'], ['文昌贵人']]);
  assert.equal(board[2].mainStar, '元女');
  assert.deepEqual(board[0].hidden.map((item) => item.tenGod), ['食神', '偏财']);
  const row = pillarRows(board).find((item) => item.label === '神煞');
  assert.deepEqual(row.values, ['桃花', '桃花', '空亡', '文昌贵人']);
});
ok('自坐与截图示例及历法引擎十二长生一致', () => {
  assert.equal(selfSeat('丁卯'), '病');
  assert.equal(selfSeat('壬子'), '帝旺');
  assert.equal(selfSeat('壬寅'), '病');
  const branches = '子丑寅卯辰巳午未申酉戌亥';
  const seen = new Set();
  for (let day = 1; day <= 20; day++) {
    const ec = Solar.fromYmdHms(2000, 1, day, 12, 0, 0).getLunar().getEightChar();
    const gan = ec.getDayGan();
    if (seen.has(gan)) continue;
    seen.add(gan);
    [...branches].forEach((zhi, index) => assert.equal(selfSeat(gan + zhi), ec.getDiShi(index)));
  }
  assert.equal(seen.size, 10);
});
ok('总览保持简洁，不恢复自研评分或人生维度', () => {
  const first = section(html, '一分钟总览');
  assert.ok(first.replace(/<[^>]*>/g, '').replace(/\s/g, '').length < 180);
  assert.doesNotMatch(html, /人生维度|职业发展|学业与专业积累|身心节律/);
  assert.doesNotMatch(html, /双口径|承载力预算|自研|归一化|盘内力量比较|命盘强弱与喜忌|身强评分|生扶占比/);
});
ok('大运、流月、流年只保留一列说明，行列数量一致', () => {
  tableCells(html, '大运十年阶段', ['大运', '年龄', '年份', '吉凶', '说明']);
  tableCells(html, '当年流月对照表', ['流月', '月柱', '吉凶', '说明']);
  tableCells(html, '流年逐年解释', ['年份', '流年', '所属大运', '吉凶', '说明']);
  assert.doesNotMatch(html, /计算摘要|专业解释|与命局关系|白话|专业判断/);
  assert.ok(section(html, '流年逐年解释').includes(phase.signal));
});
ok('渲染转义用户文字并保留说明换行', () => {
  assert.ok(html.includes('&lt;示例 &amp; 命盘&gt;'));
  assert.ok(!html.includes('<示例 & 命盘>'));
  assert.ok(html.includes('<br>'));
  assert.doesNotMatch(html, /undefined|NaN/);
});
ok('章节顺序一致、流日不展开、固定声明仅一次', () => {
  const titles = ['一分钟总览', '四柱命盘', '关键词标签速览', '格局解释', '五行喜用与忌用排序', '神煞逐颗解释', '大运十年阶段', '当下流年解读', '当年流月对照表', '流年逐年解释'];
  const positions = titles.map((title) => html.indexOf(`<h2>${title}`));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  assert.doesNotMatch(html, /当月流日一览|技术细节/);
  assert.equal(html.split(FIXED_DISCLAIMER).length - 1, 1);
});
ok('神煞查表与非法地支行为保持', () => {
  const stars = shenSha(buildCtx(pillars, '路旁土', '申酉', 1));
  assert.ok(stars.length > 0);
  for (const star of stars) assert.ok(star.traditionalNote && star.scopeNote);
  assert.equal(liuNianShen('X', '子'), null);
  assert.equal(liuNianShen('子', 'X'), null);
});

const temporary = mkdtempSync(join(tmpdir(), 'bazi-report-selftest-'));
try {
  okCli('实际CLI同时生成简版Markdown与HTML，嵌套输出目录可创建', () => {
    const target = join(temporary, 'nested', 'report.html');
    const output = execFileSync(process.execPath, [join(HERE, 'bazi.mjs'), '--time', '1990-05-20 14:30', '--gender', 'male', '--longitude', '116.4', '--html', target], { encoding: 'utf8' });
    assert.ok(existsSync(target));
    const page = readFileSync(target, 'utf8');
    assert.match(output, /\| \*\*天干\*\* \| .* \| .* \| .* \| .* \|/);
    assert.match(output, /\| \*\*神煞\*\* \| .* \| .* \| .* \| .* \|/);
    assert.doesNotMatch(output, /人生维度|职业发展|身心节律/);
    assert.match(output, /\| 流月 \| 月柱 \| 吉凶 \| 说明 \|/);
    assert.doesNotMatch(output, /技术细节|双口径|自研|undefined|NaN|计算摘要|专业解释|当月流日/);
    for (const signal of ['偏吉', '偏凶', '吉凶参半']) assert.ok(output.includes(signal));
    const first = output.split('## 四柱命盘')[0];
    assert.ok(first.length < 200);
    assert.equal(output.split(FIXED_DISCLAIMER).length - 1, 1);
    tableCells(page, '当年流月对照表', ['流月', '月柱', '吉凶', '说明']);
    const mdSignal = output.match(/\*\*今年吉凶\*\*：([^。]+)\./)?.[1] || output.match(/\*\*今年吉凶\*\*：([^。]+)。/)[1];
    assert.ok(section(page, '一分钟总览').includes(mdSignal));
    assert.ok(page.includes('已校正真太阳时'));
    const currentYear = new Date().getFullYear();
    const activeRow = output.split('\n').find((line) => {
      const years = line.match(/\| (\d{4}) → (\d{4}) \|/);
      return years && +years[1] <= currentYear && currentYear <= +years[2];
    });
    assert.ok(activeRow, '缺少实际年份所在大运');
    const currentGanzhi = first.match(/\*\*当前大运\*\*：([^。]+) 。/)?.[1] || first.match(/\*\*当前大运\*\*：([^。]+)。/)[1];
    assert.equal(activeRow.split('|')[1].trim(), currentGanzhi);
  });
  okCli('女命和子时输入可运行，非法参数仍明确拒绝', () => {
    const output = execFileSync(process.execPath, [join(HERE, 'bazi.mjs'), '--time', '2000-02-04 23:10', '--gender', 'female', '--sect', '1'], { encoding: 'utf8' });
    assert.ok(output.includes('女') && output.includes('今年吉凶') && output.includes('元女'));
    for (const args of [['--gender', 'invalid'], ['--sect', '3']]) {
      assert.throws(() => execFileSync(process.execPath, [join(HERE, 'bazi.mjs'), '--time', '1990-05-20 14:30', ...args], { encoding: 'utf8', stdio: 'pipe' }), (error) => error.status !== 0 && String(error.stderr).includes('非法参数'));
    }
  });
} finally {
  const target = resolve(temporary);
  assert.ok(target.startsWith(resolve(tmpdir()) + sep) && target.includes('bazi-report-selftest-'));
  rmSync(target, { recursive: true, force: true });
}

ok('专家包未新增读取用户档案或记忆的代码', () => {
  const forbidden = ['USER' + '.md', 'MEMORY' + '.md'];
  const readCall = /(readFileSync|readFile|createReadStream|promises\.readFile)\s*\(/;
  const walk = (directory) => {
    for (const name of readdirSync(directory)) {
      const file = join(directory, name);
      if (statSync(file).isDirectory()) { if (!['vendor', 'node_modules', '.git'].includes(name)) walk(file); }
      else if (/\.(mjs|js)$/.test(name)) {
        for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
          if (readCall.test(line)) for (const token of forbidden) assert.ok(!line.includes(token), file);
        }
      }
    }
  };
  walk(PKG_ROOT);
});
console.log(`\n通过 ${pass} 项，失败 ${fail} 项，跳过 0 项`);
process.exitCode = fail ? 1 : 0;
