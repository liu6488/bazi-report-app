// 白话解读层：把命盘里的十神、喜忌、格局、神煞、大运、流年，翻译成普通人能读懂的话。
// 全部由规则生成，不发网络请求、不依赖模型；每段末尾保留「命理依据」方便复核。

const WX_DIR = { 木: '东', 火: '南', 土: '中（本地）', 金: '西', 水: '北' };
const WX_DIR_LONG = {
  木: '东方、华东一带（上海、杭州、苏州、南京、宁波）',
  火: '南方、华南一带（广州、深圳、佛山、东莞、长沙、南昌、福州、厦门）',
  土: '中部或本地（郑州、武汉、太原，或就在出生地周边发展）',
  金: '西方、西南一带（成都、重庆、西安、昆明、兰州）',
  水: '北方、京津冀与东北（北京、天津、济南、青岛、沈阳、哈尔滨）',
};
const WX_INDUSTRY = {
  木: '文教出版、设计文案、农林园艺、中医药',
  火: '传媒、互联网、能源电力、餐饮、演艺',
  土: '地产建筑、建材、酒店仓储、农业、珠宝',
  金: '金融、法律、机械金属、精密制造、军警',
  水: '物流贸易、航运、旅游、咨询、科研',
};
const SEASON_WORD = { 春: '春天', 夏: '夏天', 秋: '秋天', 冬: '冬天' };

const GEJU_BRIEF = {
  正官: '在有规矩、有层级的地方一步步攒位置，比野路子闯更顺',
  七杀: '能扛压、敢拍板，适合节奏快、要结果的岗位',
  正印: '靠学历、资质和专业口碑立身，越往后越稳',
  偏印: '适合钻一门偏门专业或独门手艺，靠专业说话',
  食神: '靠手艺、内容和口碑吃饭，慢工出细活',
  伤官: '脑子快、点子多，靠本事输出，别在人情规矩上硬碰',
  正财: '对钱和资源敏感，适合做踏实经营的事',
  偏财: '眼光活、路子多，适合跟机会和市场打交道',
  建禄: '自立、能扛事，适合自己挑大梁',
  阳刃: '劲头足、敢冲锋，适合开疆拓土的活',
};
const GEJU_FALLBACK = '不设限，跟着大运走，哪十年走在喜用上，哪十年就是你的主场';

const CAREER_HEAD = {
  正官: '在“有规矩的地方”攒位置，比野路子闯更顺',
  七杀: '能扛压、敢拍板，越有挑战的岗位越出彩',
  正印: '靠资质和口碑立身，越往后越稳',
  偏印: '钻一门专业，靠别人替代不了的手艺吃饭',
  食神: '靠手艺和内容吃饭，慢一点但走得远',
  伤官: '靠脑子和本事输出，别在规矩上硬碰',
  正财: '跟钱和经营打交道，实打实做出结果',
  偏财: '眼光活、路子多，适合跟市场打交道',
  建禄: '自立能扛，适合自己挑大梁',
  阳刃: '劲头足、敢冲锋，适合开疆拓土的活',
};
const CAREER_LEAD = {
  正官: '规则、责任、职位，这三样是你绕不开也最吃劲的东西。',
  七杀: '压力越大你越来劲，但别把自己逼太紧。',
  正印: '学历、资质、专业口碑，是你最省力的台阶。',
  偏印: '安静钻进去的领域，最容易出你的好东西。',
  食神: '手艺、作品和口碑，是你的立身之本。',
  伤官: '写、讲、做内容、练技术，是你的输出口。',
  正财: '看得见的收益和结果，是你干活的动力。',
  偏财: '机会和人情往来里，藏着你的财路。',
  建禄: '靠自己也能站住，有平台可借时别硬撑。',
  阳刃: '敢冲敢拼是长处，学会收力更重要。',
};
const CAREER_MEANING = {
  正官: '你对规则、名分、责任这类东西天生敏感，适合在有明确制度、有职级、有资质门槛的地方一步步往上走，比如体制内、大公司、专业机构，比“自己开个摊儿闯”更贴你的路子。',
  七杀: '你抗压能力强，遇到硬仗不躲，适合节奏快、要扛指标、要拍板的岗位。这类盘也容易把自己逼得太紧，学会分权和求助比硬扛更重要。',
  正印: '你适合走“靠资质和信任吃饭”的路：读书、考证、进有门槛的行业，或者在一个讲究专业口碑的平台长期做下去，越往后越吃香。',
  偏印: '你不太爱凑热闹，适合钻一门有门槛的专业或冷门手艺，靠别人替代不了的那部分吃饭。人际上不必勉强自己圆滑，作品会替你说话。',
  食神: '你适合靠一门手艺、作品和口碑慢慢做起来，急功近利的路子反而走不顺，慢工出细活是你的节奏。',
  伤官: '你脑子快、点子多、表达欲强，适合靠技术、内容、创意输出。要留心的是别在规矩和人情上硬顶，同样一句话换个说法，往往就能成。',
  正财: '你对数字和资源敏感，适合稳稳当当赚“看得见的钱”：经营、财务、销售、实业都行，细水长流比一夜暴富适合你。',
  偏财: '你对机会敏感、路子活，适合跟市场、客户、流动的资源打交道。要防的是摊子铺太大、收不回来，先立住主业再扩展。',
  建禄: '你靠自己也能站住，适合独当一面或者自己带一摊事。有平台可借的时候别硬撑，借力不丢人。',
  阳刃: '你劲头足、不服输，适合需要冲劲和决断的事。顺的时候别硬碰硬，留一分余地，路会宽很多。',
};
const CAREER_FALLBACK = '你的结构不那么典型，方向主要由大运来定，哪十年走在喜用上，哪十年就是你的主场。';

const SHISHEN_WORK = {
  正官: '正官运里，职位、责任、考核这类事会被推到面前。',
  七杀: '七杀运里，压力和机会一起加码，扛过去就是台阶。',
  正印: '正印运里，适合进修、考证、往专业里扎，也容易遇到愿意带你的长辈。',
  偏印: '偏印运里，适合沉下心做专业、做研究，别被人际琐事分神。',
  食神: '食神运里，靠作品、手艺、口碑说话，节奏慢但扎实。',
  伤官: '伤官运里，表达欲和技术输出都旺，注意说话的分寸。',
  正财: '正财运里，收入和结果更被看重，踏实做事就有回报。',
  偏财: '偏财运里，机会和人情往来变多，眼光要准、手要稳。',
  比肩: '比肩运里，同辈、合作、竞争的事变多，抱团能成事，也要把分账讲清。',
  劫财: '劫财运里，机会与分利并存，合作前先小人后君子。',
};

function strengthLine(c) {
  if (c.strengthLabel === '偏弱') return '底子偏轻，自己硬扛不如借力，往能帮你的人、平台和方向上靠，会省很多劲';
  if (c.strengthLabel === '偏强') return '底子厚、劲头足，能量比一般人多，得给它找个出口用出去，闲着反而难受';
  return '底子不轻不重，自己站得稳，关键在方向选得对不对';
}

function climateLine(c) {
  const season = SEASON_WORD[c.season] || '';
  if (c.tiaoHou === '火') return `生在${season}，整张盘偏冷，要紧的不是“够不够强”，而是往「暖」的地方靠`;
  if (c.tiaoHou === '水') return `生在${season}，整张盘偏燥，要紧的不是“够不够强”，而是往「润」的地方靠`;
  return `生在${season}，寒暖还算适中，重点在把强弱调平`;
}

function unique(list) {
  return [...new Set(list.filter(Boolean))];
}

function xiTone(c, wx) {
  if (c.xi.includes(wx)) return '喜用';
  if (c.ji.includes(wx)) return '忌用';
  return '中性';
}

// ---------- 一句话看懂 ----------
function buildSummary(c) {
  return {
    text: `你是「${c.dayGan}${c.dayWuxing}」命，${strengthLine(c)}。${climateLine(c)}。喜用是${c.xi.join('、')}，忌用是${c.ji.join('、') || '无明显'}；方位上偏${c.xi.map((w) => WX_DIR[w]).join('、')}。做事的路子，${GEJU_BRIEF[c.geju.name] || GEJU_FALLBACK}。`,
  };
}

// ---------- 财运 ----------
function buildWealth(c) {
  const cai = c.byCategory['财'];
  const caiNames = unique(cai.items.map((i) => i.shiShen)).join('、');
  const visPillars = unique(cai.items.filter((i) => i.visible).map((i) => i.pillar));
  const hidPillars = unique(cai.items.filter((i) => !i.visible).map((i) => i.pillar));

  let headline;
  if (cai.count === 0) headline = '财星不显，钱是靠一门实在本事慢慢挣的';
  else if (cai.visible > 0) headline = c.strengthLabel === '偏弱' ? '财星露在明面，机会看得见，关键是接不接得住' : '财星露在明面，赚钱的路子看得见';
  else headline = '财藏在地支里，是攒出来、不是一口吃胖的';

  const lead = {
    偏弱: '先把底盘打厚，再谈挣多少。',
    中和: '底子稳，财来了你接得住、担得起。',
    偏强: '劲头足，钱是主动干出来的。',
  }[c.strengthLabel];

  const paragraphs = [];
  if (cai.count === 0) {
    paragraphs.push('你命里管“钱”的那颗星（财星）在盘面上没有直接露面。这类盘的钱通常不靠“撞大运”，而是靠一门能反复变现的本事、一个稳定的平台，或者一份做得比别人久的生意。');
  } else if (cai.visible === 0) {
    let s = `你命里管“钱”的那颗星（${caiNames}）只藏在地支里，没露到明面上${cai.count >= 3 ? '，不过暗财不止一处' : '，数量也不算多'}。传统上讲“财藏”，意思是钱是攒出来、靠时间熬出来的，不是年轻时一口吃胖的。`;
    const early = hidPillars.some((p) => p === '年柱' || p === '月柱');
    const late = hidPillars.some((p) => p === '日柱' || p === '时柱');
    if (early && late) s += '它在年月和日时都有落点：早年就会接触到钱和资源，真正攒下来要靠后面的年头，属于越往后越宽的财。';
    else if (early) s += '它落在年月两柱，说明早年就会接触到钱和资源，但真正攒下来要靠后面的年头。';
    else s += '它落在日时两柱，传统上主“往后方、往晚处得财”，重在后半程发力。';
    paragraphs.push(s);
  } else {
    let s = `你命里管“钱”的那颗星（${caiNames}）露在天干上，落在${visPillars.join('、')}，机会不难碰到，赚钱的路子看得见。`;
    if (visPillars.includes('时柱') && !visPillars.includes('年柱')) s += '落在时柱，传统上主“往晚处得财”，属于越往后越宽的财，别急着跟人比早。';
    else if (visPillars.some((p) => p === '年柱' || p === '月柱')) s += '落在年月，接触钱和资源的时间偏早，年轻时就有机会练手。';
    paragraphs.push(s);
  }

  if (cai.count >= 3) {
    paragraphs.push(c.strengthLabel === '偏弱'
      ? '财星不止一处，机会不算少，但你身偏弱，财多反而是考验：别贪多，一次只做一件最有把握的事，留好后手、找对搭档更稳。'
      : '财星不止一处，机会不算少，你担得住，多线并进也不容易乱，关键是把主业立稳再扩展。');
  } else {
    paragraphs.push({
      偏弱: '你身偏弱，财来了要先看自己接不接得住。做法上宁可选稳一点的路：先借平台、借团队、借别人的资源把事情做成，再慢慢把摊子收到自己手里。',
      中和: '你身中和，日主自身有根，财来了接得住、担得起，属于“机会摆在面前也拿得动”的底子。',
      偏强: '你身偏强，劲头足，适合主动去争、去挣。坐在原地等，反而浪费了这股力气。',
    }[c.strengthLabel]);
  }

  // 大运与财
  const moneyParts = [];
  const d1 = c.currentDayun;
  if (d1) {
    const tone = xiTone(c, d1.ganWuxing);
    const isCai = d1.ganWuxing === c.caixingWuxing;
    let s = `你现在走的这十年（${d1.startAge} 到 ${d1.endAge} 岁，${d1.startYear} 到 ${d1.endYear} 年）是「${d1.ganzhi}」运，天干「${d1.gan}」是你的${d1.ganShiShen}，属${tone}。`;
    if (isCai) s += '这十年正好走在财星上，钱这件事会比别的阶段更靠前，值得把精力放在能直接产生结果的事情上。';
    else if (tone === '喜用') s += '运走在喜用上，做事顺手的程度会比平时高，挣钱的阻力小一些。';
    else if (tone === '忌用') s += '运走在忌用上，钱上别冒进，守住基本盘、把开销管住更要紧。';
    else s += '不偏不倚，算平运，钱靠本业一点点积累。';
    moneyParts.push(s);
  }
  const d2 = c.nextDayun;
  if (d2) {
    const isCai = d2.ganWuxing === c.caixingWuxing;
    const tone = xiTone(c, d2.ganWuxing);
    let s = `再往后一步（${d2.startAge} 到 ${d2.endAge} 岁，${d2.startYear} 到 ${d2.endYear} 年）是「${d2.ganzhi}」运，天干是${d2.ganShiShen}`;
    if (isCai) s += '，还是财星；连着两步走在财上，传统上叫“财在路上”，重在后半程发力。';
    else if (tone === '喜用') s += '，属喜用，接得上力。';
    else if (tone === '忌用') s += '，落在忌用，那十年要收着点，别把摊子铺太大。';
    else s += '，算平运。';
    moneyParts.push(s);
  }
  if (d1 && d2 && !moneyParts.join('').includes('财星')) {
    moneyParts.push('大运里没有直接走到财星上，钱更多靠本业一点点攒，别指望某一年突然翻身。');
  }
  paragraphs.push(moneyParts.join(''));

  if (c.xunKongHits.some((p) => p === '年柱' || p === '时柱')) {
    paragraphs.push(`另外你${c.xunKongHits.join('、')}带一个“空亡”，传统上对应的事容易虚、容易变。落到现实就一句话：别人说的、纸上写的，落到白纸黑字再算数。`);
  }

  const basis = [
    `日主${c.dayGan}${c.dayWuxing}，财星为${c.caixingWuxing}`,
    `财星${cai.count ? `见 ${cai.count} 处（${unique(cai.items.map((i) => i.pillar + i.place)).join('、')}）` : '未显'}`,
    `身${c.strengthLabel}`,
    d1 ? `当前大运${d1.ganzhi}（天干${d1.ganShiShen}，五行${d1.ganWuxing}${xiTone(c, d1.ganWuxing)}）` : '',
    d2 ? `下一步${d2.ganzhi}（${d2.ganShiShen}）` : '',
    c.xunKongHits.length ? `日柱旬空${c.xunKong}，落${c.xunKongHits.join('、')}` : '',
  ].filter(Boolean).join('；');

  return { key: 'wealth', title: '财运', headline, lead, paragraphs, basis };
}

// ---------- 事业 ----------
function buildCareer(c) {
  const name = c.geju.name;
  const headline = CAREER_HEAD[name] || '方向不设限，跟着大运走';
  const lead = CAREER_LEAD[name] || '先把手上这门活练到别人替代不了。';
  const paragraphs = [];

  paragraphs.push(`你这张盘的主格是「${c.geju.primary.replace('（未透）', '')}」，翻成人话：${CAREER_MEANING[name] || CAREER_FALLBACK}`);

  const signals = [];
  const yin = c.byCategory['印'];
  const shi = c.byCategory['食伤'];
  const guan = c.byCategory['官杀'];
  const bi = c.byCategory['比劫'];
  if (yin.count) signals.push(`盘里有「印」（${yin.visible ? '露在天干上' : '藏在地支里'}），读书、考证、拿资质、找靠山这类事，是你花同样力气、回报更高的路。`);
  if (shi.count) signals.push(`盘里有「食伤」（${shi.visible ? '露在天干上' : '藏在地支里'}），写、讲、做方案、练技术这类“把本事拿出手”的事，是你的顺风路。`);
  if (guan.count) signals.push(`盘里有「官杀」（${guan.visible ? '露在天干上' : '藏在地支里'}），责任和职位会来找你，也意味着压力来得比别人早一些。`);
  if (guan.count && yin.count) signals.push('官印相生，传统上叫“有印护官”，意思是往上走的时候有人扶、有台阶。');
  if (bi.count >= 3) signals.push('比劫不算少，同辈、朋友、对手对你影响大，合伙做事要先把分工和分账讲清楚。');
  if (!guan.count && !yin.count && !shi.count) signals.push('盘里官星、印星、食伤都不显，说明你的路不是被安排出来的，是自己在做事里摸出来的。');

  const shen = new Set(c.shensha.map((s) => s.name));
  const shenLines = {
    文昌贵人: '你还带文昌贵人，靠笔头和脑子吃饭比靠嘴和关系省力，考证、写材料、做专业输出都算加分。',
    将星: '带将星，能扛事、能带队，担子压上来你扛得住。',
    国印贵人: '带国印贵人，跟文书、印章、正式流程打交道的事容易得心应手。',
    天乙贵人: '带天乙贵人，关键时候容易遇到愿意拉你一把的人。',
    驿马: '带驿马，工作多半有变动，出差、外派、换城市都算正常节奏，动中反而有机会。',
    华盖: '带华盖，适合研究、艺术、专精一点的领域，安静下来最能出活。',
    羊刃: '带羊刃，劲头足、不服输，顺的时候别硬碰硬，蓄力比发力划算。',
  };
  for (const key of ['文昌贵人', '将星', '国印贵人', '天乙贵人', '驿马', '华盖', '羊刃']) {
    if (shen.has(key) && signals.length < 6) signals.push(shenLines[key]);
  }
  paragraphs.push(signals.join(''));

  const d = c.currentDayun;
  if (d) {
    const tone = xiTone(c, d.ganWuxing);
    let s = `你现在这十年（${d.startAge} 到 ${d.endAge} 岁）运走「${d.ganzhi}」，天干是${d.ganShiShen}，属${tone}。`;
    s += SHISHEN_WORK[d.ganShiShen] || '';
    if (tone === '喜用') s += '运在喜用上，做事更容易借到力。';
    else if (tone === '忌用') s += '运在忌用上，别硬冲，把基本功练厚就是赚。';
    paragraphs.push(s);
  }

  const basis = [
    c.geju.basis,
    c.geju.combos.length ? `组合：${c.geju.combos.join('、')}` : '',
    `官杀 ${guan.count} 处、印 ${yin.count} 处、食伤 ${shi.count} 处、比劫 ${bi.count} 处`,
    d ? `当前大运${d.ganzhi}（${d.ganShiShen}）` : '',
    shen.size ? `神煞见${[...shen].slice(0, 8).join('、')}` : '',
  ].filter(Boolean).join('；');

  return { key: 'career', title: '事业', headline, lead, paragraphs, basis };
}

// ---------- 工作地点 ----------
function buildPlace(c) {
  const xi = c.xi;
  const ji = c.ji;
  const headline = c.tiaoHou
    ? `老话指的方向是${WX_DIR[c.tiaoHou]}，往${c.tiaoHou === '火' ? '暖' : '润'}的地方走`
    : `老话指的方向是${xi.map((w) => WX_DIR[w]).join('、')}，往喜用的方位走`;
  const lead = `${xi.map((w) => `${w}属${WX_DIR[w]}`).join('、')}为喜${ji.length ? `，${ji.map((w) => `${w}属${WX_DIR[w]}`).join('、')}为忌` : ''}。`;

  const paragraphs = [];
  let p1 = `按传统五行配方位，你的喜用是${xi.join('、')}，对应${xi.map((w) => WX_DIR[w]).join('、')}`;
  if (c.tiaoHou) p1 += `；其中「${c.tiaoHou}」是用来调候的，排第一顺位`;
  p1 += `。忌用是${ji.join('、') || '无明显'}${ji.length ? `，对应${ji.map((w) => WX_DIR[w]).join('、')}` : ''}。`;
  paragraphs.push(p1);

  paragraphs.push(`照这套老对应指过去，方便落脚的地方大概是：${xi.map((w) => WX_DIR_LONG[w]).join('；')}。${c.tiaoHou ? `你生在${SEASON_WORD[c.season]}，第一优先是「${c.tiaoHou}」这一格。` : ''}`);

  if (ji.length) {
    const jiDirs = ji.map((w) => (w === '土' ? '本地' : `${WX_DIR[w]}（${w}）`)).join('、');
    paragraphs.push(`${jiDirs}这些方位传统上算“逆风”，不是说不能去，而是同样的努力在那里会更费力一点。其余方位在你盘里没被列入喜忌，算中性，不加分也不减分。`);
  } else {
    paragraphs.push('其余方位在你盘里没被列入喜忌，算中性，不加分也不减分。');
  }

  paragraphs.push(`如果还在挑行当，传统把${xi.join('、')}对应到${xi.map((w) => WX_INDUSTRY[w]).join('、')}，可以当成一个看机会的角度。`);

  paragraphs.push('最后说句老实话：这是老黄历式的对应，不是“搬到那边就顺”。一座城市能不能待，看的是行业在不在这里、机会够不够、家里人方不方便、钱够不够花。方位只是其中一层参考，最后拍板的还是你自己。');

  const basis = `喜用序 ${xi.map((w, i) => `${i + 1}. ${w}（${WX_DIR[w]}）`).join('、')}${ji.length ? `；忌用 ${ji.join('、')}` : ''}${c.tiaoHou ? `；调候取${c.tiaoHou}` : ''}；月支${c.monthZhi}（${c.season}）`;

  return { key: 'place', title: '工作地点', headline, lead, paragraphs, basis };
}

// ---------- 感情 ----------
function buildLove(c) {
  const isMale = c.genderNum === 1;
  const cat = c.spouseStarCategory;
  const star = c.byCategory[cat];
  const starNames = unique(star.items.map((i) => i.shiShen)).join('、');
  const visPillars = unique(star.items.filter((i) => i.visible).map((i) => i.pillar));
  const hidPillars = unique(star.items.filter((i) => !i.visible).map((i) => i.pillar));
  const rels = c.dayZhiRelations;
  const chong = rels.filter((r) => r.marks.some((m) => m.includes('冲')));
  const he = rels.filter((r) => r.marks.some((m) => m.includes('合')));
  const xinghai = rels.filter((r) => r.marks.some((m) => m.includes('刑') || m.includes('害')));
  const shen = new Set(c.shensha.map((s) => s.name));
  const pick = (...names) => names.filter((n) => shen.has(n));

  let headline;
  if (star.count === 0) headline = '缘分来得晚一点，先把自己过明白';
  else if (star.visible > 0) headline = chong.length ? '感情机会不缺，难的是稳下来' : '另一半的星露在明面，缘分来得不算慢';
  else headline = '慢热型，最怕的是“让人猜”';

  const lead = star.visible > 0
    ? '不缺认识人的机会，难的是挑对人、稳下来。'
    : star.count === 0
      ? '缘分这件事，你更适合先把自己的日子过顺。'
      : '走的不是一见钟情那一路，晚一点、稳一点，反而选得准。';

  const roleLine = isMale ? '男命看感情，传统上以“财星”代表另一半。' : '女命看感情，传统上以“官杀”代表另一半。';
  const paragraphs = [];
  if (star.count === 0) {
    paragraphs.push(`${roleLine}你盘面上没有直接露出${isMale ? '财星' : '官杀'}，这不代表没有缘分，只是说感情不是靠“等着被安排”，多半发生在你专心做事的路上。`);
  } else if (star.visible === 0) {
    paragraphs.push(`${roleLine}你的${starNames}藏在地支里（落在${hidPillars.join('、')}），没有透到天干上。所以多半不是一眼就定、轰轰烈烈的路子，更像慢慢遇、慢慢处。`);
  } else {
    let s = `${roleLine}你的${starNames}露在天干上（落在${visPillars.join('、')}），说明你身边不缺认识人的机会，缘分也来得比较直接。`;
    if (visPillars.includes('时柱') && !visPillars.some((p) => p === '年柱' || p === '月柱')) s += '落在时柱，传统上对应“偏晚一点、选得更准”的节奏，不用被催。';
    else if (visPillars.some((p) => p === '年柱' || p === '月柱')) s += '落在年月，缘分来得偏早，年轻时不缺人喜欢，反倒是“定下来”这件事要慢一点。';
    paragraphs.push(s);
  }

  if (chong.length) {
    paragraphs.push(`你的夫妻宫（日支${c.dayZhi}）和${chong.map((r) => r.pillar).join('、')}相冲，传统上认为这一块起伏会多一些。落到现实，多半不是大是大非，而是聚少离多、节奏不同步，需要刻意给彼此留出相处的时间。`);
  } else if (he.length) {
    paragraphs.push(`你的夫妻宫（日支${c.dayZhi}）和${he.map((r) => r.pillar).join('、')}相合，感情黏度高，容易处得近。要留心的是界限别糊，该说清楚的早说。`);
  } else if (xinghai.length) {
    paragraphs.push(`你的夫妻宫（日支${c.dayZhi}）带了点刑害，日常小事上容易别扭、爱较真，别把话憋着，当天的事当天说开。`);
  } else {
    paragraphs.push(`你的夫妻宫（日支${c.dayZhi}）没被明显冲合，感情节奏相对平稳，属于“慢慢处就能处出来”的类型。`);
  }

  const bullets = [];
  const charm = pick('红艳', '桃花', '天喜', '红鸾');
  if (charm.length) bullets.push(`你带${charm.join('、')}，人缘这块偏旺，不缺认识人的机会。`);
  const friction = pick('阴阳差错', '孤鸾煞');
  if (friction.length) bullets.push(`日柱带了${friction.join('、')}，传统上主感情里容易生误会、节奏偏慢。但这讲的是“倾向”和“节奏”，不是判决。`);
  if (shen.has('羊刃')) bullets.push('带羊刃，脾气上来时容易硬碰硬，先降温再讲道理。');
  if (c.strengthLabel === '偏弱') bullets.push('你身偏弱，在关系里容易先顾着对方的感受，记得也说说自己的需要。');
  else if (c.strengthLabel === '偏强') bullets.push('你身偏强，主见足，关系里别急着替对方做决定，多问一句更好。');
  if (isMale && c.byCategory['比劫'].count >= 3) bullets.push('比劫不少，感情里竞争感或者自尊心会强一点，别不肯先低头。');
  if (!isMale && c.byCategory['食伤'].count >= 3) bullets.push('食伤旺，说话直、其实心软，重要的话留三分余地。');
  if (bullets.length) paragraphs.push(bullets.join(''));

  paragraphs.push('把话说清楚，别让对方猜。这类盘最容易吃的亏，就是心里有想法憋着、自己反复琢磨，然后误会越滚越大。这一关过了，反而比谁都稳。');

  const basis = [
    `日主${c.dayGan}${c.dayWuxing}`,
    isMale ? `男命以财为妻星，财星见 ${star.count} 处${star.visible ? '（透干）' : star.count ? '（藏支）' : ''}` : `女命以官杀为夫星，官杀见 ${star.count} 处${star.visible ? '（透干）' : star.count ? '（藏支）' : ''}`,
    rels.length ? `日支${c.dayZhi}与${rels.map((r) => `${r.pillar}${r.zhi}（${r.marks.join('、')}）`).join('、')}` : `日支${c.dayZhi}未见冲合刑害`,
    c.dayGanHe.length ? `日干与${c.dayGanHe.map((r) => `${r.pillar}${r.gan}（${r.marks.join('、')}）`).join('、')}` : '',
    `神煞见${charm.concat(friction, shen.has('羊刃') ? ['羊刃'] : []).join('、') || '无明显婚恋类神煞'}`,
  ].filter(Boolean).join('；');

  return { key: 'love', title: '感情', headline, lead, paragraphs, basis };
}

// ---------- 今年 ----------
const YEAR_TONE = {
  偏吉: '今年整体是顺风年，想推进的事可以主动一点，别客气。',
  偏吉有波折: '今年大方向有利，但过程会有反复，计划留好缓冲，别指望一步到位。',
  偏凶: '今年阻力偏多，不宜大开大合，守成和蓄力比冒进更要紧。',
  偏凶有波动: '今年阻力偏多，变化也多，别被节奏带着跑，重要决定多放几天再定。',
  吉凶参半: '今年顺与阻同时在场，机会有，代价也有，挑最重要的一两件事去做。',
  平稳: '今年整体平稳，没有明显的大风大浪，适合按部就班把该做的做完。',
  有波动: '今年主要是一个“变”字，安排容易调整，留点余地反而从容。',
};

function buildYear(c) {
  const a = c.currentYear.analysis;
  const paragraphs = [YEAR_TONE[a.signal] || '今年按部就班即可。'];
  const d = c.currentDayun;
  if (d) {
    const tone = xiTone(c, d.ganWuxing);
    paragraphs.push(`放到大环境里看，你现在走的是「${d.ganzhi}」大运（${d.startYear} 到 ${d.endYear} 年），天干是${d.ganShiShen}，属${tone}。今年的起伏要放在这十年里看，不必被一年的好坏放得太重。`);
  }
  const details = String(a.reading || '').split('\n').slice(1).filter(Boolean).slice(0, 2);
  if (details.length) paragraphs.push(details.join(''));

  return {
    title: `${c.currentYear.year}年 ${c.currentYear.ganzhi}`,
    dayun: d ? `${d.ganzhi}大运` : '',
    signal: a.signal,
    paragraphs,
  };
}

// ---------- 大运一览 ----------
const SIGNAL_PLAIN = {
  偏吉: '顺', 偏吉有波折: '顺中有反复', 吉凶参半: '顺逆并存',
  偏凶: '阻力偏多', 偏凶有波动: '阻力与变化并存', 平稳: '平稳', 有波动: '多有变动',
};

function buildDayunList(c) {
  return c.dayun.slice(0, 8).map((d) => ({
    ganzhi: d.ganzhi,
    age: `${d.startAge} 到 ${d.endAge} 岁`,
    years: `${d.startYear} 到 ${d.endYear}`,
    isCurrent: d.isCurrent,
    signal: d.analysis?.signal || '平稳',
    shiShen: d.ganShiShen,
    tone: xiTone(c, d.ganWuxing),
    plain: `运走${d.ganShiShen}（天干${d.gan}属${d.ganWuxing}，${xiTone(c, d.ganWuxing)}），整体${SIGNAL_PLAIN[d.analysis?.signal] || '平稳'}。`,
  }));
}

export function buildPlainReading(c) {
  return {
    summary: buildSummary(c),
    dims: [buildWealth(c), buildCareer(c), buildPlace(c), buildLove(c)],
    year: buildYear(c),
    dayunList: buildDayunList(c),
  };
}
