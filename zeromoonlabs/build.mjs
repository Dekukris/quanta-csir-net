// Puts every page in pages/ inside the shared header and footer, and writes the site to dist/. Needs only Node.
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apps, site } from './site.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, 'dist');
const nav = [['/#apps', 'Apps'], ['/#about', 'About'], ['/support', 'Support']];
const footer = [['/crayonpdf', 'CrayonPDF'], ['https://quanta.zeromoonlabs.in/', 'Quanta'], ['/crayonpdf-faq', 'Questions'], ['/support', 'Support'], ['/privacy-policy', 'Privacy Policy'], ['/terms', 'Terms and Conditions']];
// Browsers keep the stylesheet for hours, so its address changes when it does.
const version = createHash('sha256').update(readFileSync(join(here, 'public', 'style.css'))).digest('hex').slice(0, 10);
const links = (list, path) => list.map(([to, text]) => `<a href="${to}"${to === path ? ' aria-current="page"' : ''}>${text}</a>`).join('');

const layout = ({ path, title, description, look = '', body }) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
${path === '/404' ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${site.url}${path}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" content="${site.url}${path}">
<meta property="og:image" content="${site.url}/img/share.png">
<meta name="twitter:card" content="summary_large_image">`}
<meta name="theme-color" content="#ff8f6b">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="preload" href="/fonts/unbounded.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/style.css?${version}">
</head>
<body class="${look}">
<a class="skip" href="#main">Skip to content</a>
<header class="band"><a class="brand" href="/"><img src="/icon.svg" alt="" width="36" height="36">${site.name}</a><nav aria-label="Main">${links(nav, path)}</nav></header>
<main id="main" tabindex="-1">
${body}
</main>
<footer class="band"><div><p class="brand"><img src="/icon.svg" alt="" width="36" height="36">${site.name}</p><p><a href="mailto:${site.email}">${site.email}</a></p></div><nav aria-label="Footer">${links(footer, path)}</nav><p>© 2026 ${site.name}</p></footer>
</body>
</html>
`;

const values = { ...site, app: apps.find((a) => a.id === 'crayonpdf').url, apps: apps.map((a) => a.art ? `<li class="${a.id}"><div><h3>${a.name}</h3><p><strong>${a.tag}.</strong> ${a.about}</p><p class="go"><a class="button" href="${a.url}">Open ${a.name}</a></p></div>${readFileSync(join(here, a.art), 'utf8')}</li>` : `<li><img src="${a.icon}" alt="" width="88" height="88"><div><h3>${a.name}</h3><p><strong>${a.tag}.</strong> ${a.about}</p></div><p class="go"><a class="button" href="${a.url}">Open ${a.name}</a><a href="/${a.id}">See what it does</a></p></li>`).join('\n') };

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist);
cpSync(join(here, 'public'), dist, { recursive: true });
const paths = [];
for (const file of readdirSync(join(here, 'pages')).filter((f) => f.endsWith('.html'))) {
  const [, head, text] = /^<!--([\s\S]*?)-->([\s\S]*)$/.exec(readFileSync(join(here, 'pages', file), 'utf8'));
  const page = Object.fromEntries(head.trim().split('\n').map((line) => [line.slice(0, line.indexOf(':')).trim(), line.slice(line.indexOf(':') + 1).trim()]));
  const name = file.slice(0, -5);
  const path = name === 'index' ? '/' : `/${name}`;
  const body = text.trim().replace(/\{\{(\w+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`${file}: nothing is called ${key}`);
    return values[key];
  });
  writeFileSync(join(dist, file), layout({ ...page, path, body }));
  if (name !== '404') paths.push(path);
}
writeFileSync(join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${site.url}${p}</loc></url>`).join('')}</urlset>\n`);
console.log(`${paths.length + 1} pages`);
