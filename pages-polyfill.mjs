// 必须作为 pages-entry.mjs 的第一个 import：被引模块会先于入口体执行，
// 所以 process 替身要放在独立模块里，确保 trueSolarTime.mjs 初始化时已存在。
if (typeof globalThis.process === 'undefined') {
  globalThis.process = { argv: [], env: {}, versions: {}, platform: 'browser', exit() {} };
}
