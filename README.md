# 知命 · 本地排盘

一个零依赖的本地网页应用：填出生信息，生成一份看得懂的白话命理解读，同时输出完整报告（Markdown 与 HTML）。

## 启动

```bash
node server.mjs
```

打开 `http://localhost:3788`。换端口用 `PORT=4000 node server.mjs`。

无需 `npm install`：排盘引擎（`engine/`）与历法依赖均已内置，纯 JavaScript，Node 14+ 即可。

**启动报 `EADDRINUSE`**：说明 3788 已被另一个进程占用（常见情况是之前启动的服务还在跑）。关掉它：

```powershell
Get-NetTCPConnection -LocalPort 3788 | Select-Object OwningProcess
Stop-Process -Id <查到的PID>
```

或直接换端口启动：`PORT=4000 node server.mjs`（Windows cmd 用 `set PORT=4000 && node server.mjs`）。服务遇到端口占用时也会直接给出这两条提示。

## 使用

表单字段：称呼、性别、阳历/农历、出生年月日与时分、出生地（城市名或经度）、现居城市（仅记录，不参与计算）。

- 出生时精确到分钟，不确定可填大概时间。
- 出生地用于真太阳时校正：内置全国省市县区经纬度表（约 2560 条，覆盖 34 个省级行政区），「广东省深圳市南山区」「深圳南山」「南山区」这类写法都能识别；也可直接填经度数字（如 `114.06`）。表单下方有常见省市快捷胶囊，点击即填入。
- 没单独收录的区县会自动回退到所属市（或直辖市）的经度并在结果页注明；重名地点（如「朝阳区」）会提示带上省市。
- 农历由引擎换算为公历后排盘。

生成结果：

- 页面内三段式状态：填写资料 → 分阶段加载动画 → 结果展示。
- 结果以白话为主：一句话看懂 + 财运 / 事业 / 工作地点 / 感情四张解读卡（每张卡片可展开「命理依据」）+ 今年运势 + 五行喜忌。
- 「打开完整报告」新页打开 HTML 白话报告；「下载 .md」纯文本；「复制全文」复制到剪贴板。
- 文件存于 `outputs/`，文件名含称呼与时间戳，不会互相覆盖。

## 架构

| 文件 | 职责 |
|---|---|
| `server.mjs` | 零依赖 HTTP 服务：表单校验、出生地解析、农历换算、写文件、静态资源 |
| `places.mjs` | 出生地解析：全国省市县区名称归一化、层级匹配、重名提示、未收录区县回退到市 |
| `engine/scripts/chinaDivisions.mjs` | 内置全国省市县区经纬度表（和风天气城市列表，2560 条，仅用于经度时差修正） |
| `chart.mjs` | 命盘数据层：真太阳时、四柱、十神、身强弱、喜忌、格局、神煞、大运、流年、夫妻宫关系 |
| `plain-reading.mjs` | 白话解读层：把命盘翻译成一句话看懂与四维白话文案，全部规则生成、离线可用 |
| `report-doc.mjs` | 报告输出层：渲染白话 Markdown 与独立 HTML 报告 |
| `engine/` | 内置排盘引擎（`lunar-typescript` + `mingli.mjs` 等），项目自包含 |
| `public/` | 前端：`index.html`、`styles.css`、`app.js`、`vendor/vue.global.prod.js` |

白话解读的写法：先用一句话给结论，再用两三段大白话解释，最后附一行「命理依据」把用到的十神、格局、神煞、大运列清楚，方便复核。术语只在依据里出现，正文不堆专业名词。

## 界面

单页应用，只有一条流程：表单 → 加载 → 结果。Vue 3 全局构建放在 `public/vendor/`，零构建、离线可用，手机与桌面都是同一套居中的单列界面。

**执行规范**：按用户级前端设计规范（`project-creator/references/08-frontend-design.md`）与 `apple-design`（WWDC 流体交互）制作。Design Read：面向手机的单列排盘工具，安静、克制、有仪式感，中性近黑 / 浅灰基底加单一强调蓝，毛玻璃材质与带阻尼的弹簧动效。三旋钮 `VARIANCE 6 / MOTION 8 / DENSITY 3`，设计系统为原生 CSS token（零构建项目，诚实标注不装组件库）。

- **配色**：单一强调蓝（暗 `#2997ff`，亮 `#0066cc`），中性近黑 `#08090b` / 浅灰 `#f5f5f7` 基底，颜色一致性锁定；亮暗双主题由 `prefers-color-scheme` 决定，整页一套 token 不中途翻转；背景常驻一层固定环境光，让毛玻璃有可透出的层次。
- **形状**：文档化混合尺度 —— 卡片 24px、控件 16px、分段滑块 13px、徽章胶囊。
- **排版**：一套字体、六档字阶、两档字重。字体栈中文字族优先（Windows：微软雅黑，Mac/iOS：苹方），句中中英数同一套字形；字阶 13 眉标与元信息 / 16 正文·导语·输入·按钮·标签 / 18 一句话看懂与卡片导语 / 21 卡片标题 / 28 称呼 / `clamp` 主标题，相邻两档至少差 2px；字重只用 400 与 600（微软雅黑只有 Regular / Bold，500 会被静默回退）；行高正文 1.8、导语 1.65–1.7、标题 1.4。完整报告 HTML（`report-doc.mjs`）与页面共用同一套字号与字族 token。
- **Apple 流体交互**：按钮与分段控件按下 90ms 内压下、松开用弹簧回弹；分段控件的选中滑块用弹簧位移；默认 UI 弹簧为阻尼比 1.0 / 响应 0.4s（无过冲），结果揭示与 toast 用 0.8 / 0.3s（轻微过冲）。支持 `linear()` 的浏览器用采样出的真实弹簧曲线，其余回落到 cubic-bezier 近似。
- **材质**：顶栏、结果卡片、分段控件、toast 均为 `backdrop-filter: blur + saturate` 的毛玻璃，`prefers-reduced-transparency` 下换回实色表面。
- **加载动画**：三段反向旋转的 conic 弧形光环 + 刻度环 + 玻璃球体中心脉冲 + 扫描线，四个解读阶段按真实顺序点亮并驱动进度条；动机为叙事、反馈与状态过渡。仅动画 `transform` / `opacity`，`prefers-reduced-motion` 下折叠为静态，计时器在阶段结束与卸载时严格清理。
- **结果**：四柱卡片、一句话看懂、四张白话解读卡、今年运势、五行与喜忌、导出操作，共 10 组交错揭示。
- **状态**：字段内联错误、请求失败内联提示、加载态、复制结果 toast 齐全；触控目标均不小于 44px，表单 16px 字号防止 iOS 聚焦缩放。

## 报告内容

白话报告包含：四柱表（天干十神、地支五行、藏干）、一句话看懂、财运 / 事业 / 工作地点 / 感情四维解读（各带命理依据）、今年运势、五行计数与喜用忌用、大运一览（八步）、神煞一览。

命盘计算核心来自 `lunar-typescript`（MIT License，见 `engine/vendor/lunar-typescript/LICENSE`）。

## 部署到 GitHub Pages

线上地址：**https://liu6488.github.io/bazi-report-app/**（仓库 `git@github.com:liu6488/bazi-report-app.git`，Pages 源为 `main` 分支根目录）。

GitHub Pages 只托管静态文件，不运行 `server.mjs`。因此仓库根目录的 `index.html` 是静态版入口：

- 计算在浏览器里完成：`pages-entry.mjs` 复用同一套排盘 / 白话 / 报告模块，`pages-bundle.js` 由 esbuild 打成单文件（含历法库），农历转换直接调用 `Lunar.fromYmd()`，与服务端 `lunar.mjs` 口径一致。
- `public/app.js` 自动判断环境：有 `window.Zhiming` 就本地计算（Pages），否则请求 `/api/report`（本地服务）。
- 报告不落盘到服务器：页面上的「打开完整报告 / 下载 .md」在静态版是浏览器 Blob URL，复制全文照常可用。
- 本地开发版不受影响：`npm start` 仍走 `http://localhost:3788` 的服务端计算与 `outputs/` 落盘。

**改了页面结构（`public/index.html`）或前端样式后，必须重新生成静态入口并推送：**

```bash
npm install
npm run build:pages
git add index.html pages-bundle.js public/ && git commit -m "update pages" && git push
```

`build-pages.mjs` 从 `public/index.html` 同步页面结构、只替换资源路径，因此页面结构以 `public/index.html` 为唯一来源。`.gitignore` 已排除 `outputs/`（含个人报告）与 `node_modules/`，不会推到公开仓库。
