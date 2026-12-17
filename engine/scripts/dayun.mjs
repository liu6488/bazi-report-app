// 大运与流年：排出起运时间、各步大运干支及对应流年，用于「当前大运 / 今年流年」判断。

// 依赖内置于 vendor/，用相对路径引用，安装后无需 npm install。
import { Solar } from '../vendor/lunar-typescript/dist/index.mjs';
import { parseDateTime, formatDateTime, toTrueSolarTime } from './trueSolarTime.mjs';
import { resolveCityLongitude } from './cityLongitude.mjs';

function parseArgs(argv) {
  const map = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) { map[key] = next; i++; }
      else map[key] = 'true';
    }
  }
  if (!map.time) throw new Error('缺少参数 --time "YYYY-MM-DD HH:mm"');
  const g = map.gender ?? '男';
  const gender = g === '女' || g === '0' ? 0 : 1;
  let longitude;
  if (map.longitude) {
    longitude = resolveCityLongitude(map.longitude);
    if (longitude === undefined) throw new Error(`无法识别地点：${map.longitude}`);
  }
  return {
    time: map.time,
    gender,
    sect: map.sect === '1' ? 1 : 2,
    longitude,
    dayunCount: map.count ? Number.parseInt(map.count, 10) : 8,
    liunianCount: map.liunian ? Number.parseInt(map.liunian, 10) : 10,
  };
}

function main() {
  const args = parseArgs(process.argv);
  const stdTime = parseDateTime(args.time);
  const used = args.longitude !== undefined
    ? toTrueSolarTime(stdTime, args.longitude).trueSolarTime
    : stdTime;

  const solar = Solar.fromYmdHms(
    used.getFullYear(), used.getMonth() + 1, used.getDate(),
    used.getHours(), used.getMinutes(), used.getSeconds()
  );
  const ec = solar.getLunar().getEightChar();
  const yun = ec.getYun(args.gender, args.sect);

  const lines = [];
  lines.push('## 大运与流年');
  lines.push('');
  lines.push(`- 排盘时间：${formatDateTime(used)}（${args.gender === 1 ? '男' : '女'}）`);
  lines.push(
    `- 起运：约 ${yun.getStartYear()} 年 ${yun.getStartMonth()} 个月 ${yun.getStartDay()} 天后起运`
  );
  lines.push(`- 交运时间：${yun.getStartSolar().toYmdHms()}`);
  lines.push('');
  lines.push('| 大运 | 干支 | 起运年龄 | 对应年份 | 流年干支 |');
  lines.push('|---|---|---|---|---|');

  const daYunList = yun.getDaYun(args.dayunCount);
  daYunList.forEach((dy, idx) => {
    const ganzhi = dy.getGanZhi();
    // 未交运前的「童限」阶段，库返回空干支，不能直接打成空白让用户误读
    const label = ganzhi ? `第${idx + 1}步` : '童限';
    const ganzhiText = ganzhi || '未入运';
    const liunian = dy.getLiuNian(args.liunianCount)
      .map((ln) => `${ln.getYear()}(${ln.getGanZhi()})`)
      .join(' ');
    lines.push(
      `| ${label} | ${ganzhiText} | ${dy.getStartAge()} → ${dy.getEndAge()} 岁 | ` +
      `${dy.getStartYear()} → ${dy.getEndYear()} | ${liunian || '—'} |`
    );
  });

  console.log(lines.join('\n'));
}

main();
