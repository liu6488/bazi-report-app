// 构建 GitHub Pages 静态版：把浏览器端排盘入口打成单文件，并同步生成仓库根 index.html。
// 用法：npm install && npm run build:pages

import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

await build({
  entryPoints: [path.join(root, 'pages-entry.mjs')],
  outfile: path.join(root, 'pages-bundle.js'),
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  charset: 'utf8',
  legalComments: 'none',
  logLevel: 'info',
});

// 页面结构以 public/index.html 为唯一来源，只替换静态版需要的资源路径。
let html = await readFile(path.join(root, 'public/index.html'), 'utf8');
html = html
  .replace('<link rel="stylesheet"', '<link rel="icon" href="data:,">\n<link rel="stylesheet"')
  .replace('href="/styles.css"', 'href="./public/styles.css"')
  .replace('src="/vendor/vue.global.prod.js"', 'src="./public/vendor/vue.global.prod.js"')
  .replace(
    '<script src="/app.js"></script>',
    '<script src="./pages-bundle.js"></script>\n<script src="./public/app.js"></script>',
  );

await writeFile(path.join(root, 'index.html'), html, 'utf8');
console.log('已生成 index.html 与 pages-bundle.js');
