// 静态产物冒烟检查：不启动服务器，不修改 dist。
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');
const failures = [];
const check = (condition, message) => {
  if (!condition) failures.push(message);
};
const requireFile = (relativePath) => {
  const absolute = resolve(dist, relativePath);
  check(
    absolute === dist || absolute.startsWith(`${dist}${sep}`),
    `路径越出 dist：${relativePath}`,
  );
  check(existsSync(absolute), `缺少产物：${relativePath}`);
  if (existsSync(absolute)) {
    check(statSync(absolute).isFile(), `不是文件：${relativePath}`);
    check(statSync(absolute).size > 0, `产物为空：${relativePath}`);
  }
  return absolute;
};

for (const relativePath of [
  'index.html',
  'sw.js',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
]) {
  requireFile(relativePath);
}

if (failures.length === 0) {
  const html = readFileSync(join(dist, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
  const externalRefs = refs.filter((ref) => /^(?:https?:)?\/\//i.test(ref));
  check(externalRefs.length === 0, `入口包含外部资源引用：${externalRefs.join(', ')}`);
  const localRefs = refs.filter((ref) => !/^(?:#|data:|mailto:)/i.test(ref));
  for (const ref of localRefs) {
    check(
      ref.startsWith('./'),
      `入口本地资源不是相对路径：${ref}（若为 /src 请在构建产物中检查）`,
    );
    requireFile(ref.replace(/^\.\//, '').split(/[?#]/)[0]);
  }
  const scripts = [...html.matchAll(/<script[^>]*type="module"[^>]*src="([^"]+)"/g)];
  check(scripts.length >= 1, '入口没有 module 脚本');
  check(
    refs.filter((ref) => ref.endsWith('.css')).length >= 1,
    '入口没有样式产物引用',
  );

  const worker = readFileSync(join(dist, 'sw.js'), 'utf8');
  const marker = 'const PRECACHE_URLS = ';
  const start = worker.indexOf(marker);
  check(start >= 0, 'sw.js 缺少 PRECACHE_URLS');
  if (start >= 0) {
    const from = start + marker.length;
    const end = worker.indexOf(';\n', from);
    const precache = JSON.parse(worker.slice(from, end));
    check(Array.isArray(precache) && precache.length >= 4, '预缓存列表过短');
    for (const url of precache) {
      check(typeof url === 'string' && url.startsWith('./'), `预缓存不是相对 URL：${String(url)}`);
      if (typeof url === 'string' && url.startsWith('./')) {
        requireFile(url.slice(2));
      }
    }
    check(precache.includes('./index.html'), '预缓存缺少 index.html');
    check(precache.includes('./sw.js') === false, 'sw.js 不应预缓存自身');
    console.log(`[verify:dist] 预缓存 ${precache.length} 项，全部存在且非空。`);
  }
  check(worker.includes("request.mode === 'navigate'"), 'sw.js 缺少导航回退逻辑');

  const manifest = JSON.parse(
    readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'),
  );
  check(manifest.start_url === './' && manifest.scope === './', 'manifest 的 start_url/scope 应为相对路径 ./');
  check(manifest.display === 'standalone', 'manifest 未声明 standalone 显示模式');
  for (const icon of manifest.icons ?? []) {
    if (typeof icon.src === 'string' && icon.src.startsWith('./')) {
      requireFile(icon.src.slice(2));
    }
  }
  const assetFiles = [...html.matchAll(/\.\/assets\/([^"']+\.js)/g)].map((match) => match[1]);
  check(assetFiles.length >= 1, '入口没有发现带哈希的 JS 产物');
  for (const file of assetFiles) {
    const source = readFileSync(join(dist, 'assets', file), 'utf8');
    check(source.includes('serviceWorker'), '入口脚本缺少 Service Worker 注册逻辑');
    // React 生产构建会内嵌 XML 命名空间和错误文档地址作为字符串常量，它们不是资源引用。
    // 只豁免这两类已知的惰性常量，其余外部 URL 字面量仍视为需要人工审阅的发布阻断项。
    const externalLiterals = [
      ...new Set(
        [...source.matchAll(/https?:\/\/[^\s"'`<>)]+/g)].map((match) => match[0]),
      ),
    ];
    const unexpectedLiterals = externalLiterals.filter(
      (url) =>
        url !== 'https://react.dev/errors/' &&
        !url.startsWith('http://www.w3.org/'),
    );
    check(
      unexpectedLiterals.length === 0,
      `入口脚本包含未登记的外部 URL 字面量：${unexpectedLiterals.join(', ')}`,
    );
  }
  for (const file of readdirSync(join(dist, 'assets')).filter((name) => name.endsWith('.css'))) {
    const css = readFileSync(join(dist, 'assets', file), 'utf8');
    check(
      !/(?:url\(\s*['"]?|@import\s+['"]?)(?:https?:)?\/\//i.test(css),
      `样式产物包含外部资源引用：assets/${file}`,
    );
  }
  console.log(`[verify:dist] 入口引用 ${localRefs.length} 个同源相对资源；未发现外部脚本、样式或图标。`);
}

for (const failure of failures) console.error(`[verify:dist] FAIL ${failure}`);
if (failures.length > 0) process.exit(1);
console.log('[verify:dist] OK');
