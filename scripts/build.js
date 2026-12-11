#!/usr/bin/env node

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'dist');
const assetDirs = ['Images', 'assets', 'Audio', 'Intake', 'constellations', 'tools', 'diagnostic', 'research'];
const rootFiles = fs.readdirSync(root).filter(file => {
    const ext = path.extname(file);
    return file === '_redirects' || ['.html', '.txt', '.xml'].includes(ext);
});
const scriptFiles = [];

const HEADER_LOGO_LOCKUP_CSS = `
/* Subtle editorial scroll-progress hairline */
#sonexial-scroll-progress {
  position: fixed;
  top: 0;
  left: 0;
  height: 2px;
  width: 0;
  background: var(--accent);
  z-index: 1200;
  pointer-events: none;
}

/* Light editorial page-level section polish */
.constellations-hero {
  background-color: var(--bg-hero);
  background-image:
    radial-gradient(ellipse 80% 70% at 85% 15%, rgba(255, 255, 255, 0.72) 0%, rgba(232, 244, 253, 0) 65%),
    radial-gradient(circle, rgba(29, 78, 216, 0.09) 1px, transparent 1px),
    url("data:image/svg+xml,%3Csvg viewBox='0 0 240 240' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)' opacity='0.035'/%3E%3C/svg%3E");
  background-size: 100% 100%, 24px 24px, 240px 240px;
  border-bottom: 1px solid rgba(24, 28, 32, 0.07);
}
`;

function removeDir(target) {
    fs.rmSync(target, { recursive: true, force: true });
}

function copyPath(from, to) {
    if (!fs.existsSync(from)) return;
    fs.cpSync(from, to, { recursive: true });
}

function contentHashBuffer(buf) {
    return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 10);
}

// Hashed filenames let Netlify serve CSS/JS with a one-year immutable cache without
// stranding visitors on a stale build.
function rewriteHtml(filePath, assets) {
    let html = fs.readFileSync(filePath, 'utf8');
    html = html.replace(/href="(?:\.\.\/|\/)?styles\.css"/g, `href="/${assets.css}"`);
    html = html.replace(/src="(?:\.\.\/|\/)?script\.js"/g, `src="/${assets.js}"`);
    if (!html.includes('family=Newsreader')) {
        html = html.replace(
            '</head>',
            '  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&display=swap">\n</head>'
        );
    }
    html = html.replace(
        '"sameAs": ["https://brianplescher.com", "https://www.linkedin.com/in/brianplescher"]',
        '"sameAs": ["https://brianplescher.com", "https://www.linkedin.com/in/brianplescher", "https://www.facebook.com/profile.php?id=100064212331497"]'
    );
    fs.writeFileSync(filePath, html);
}

function getAllHtmlFiles(dir) {
    let results = [];
    if (!fs.existsSync(dir)) return results;
    const list = fs.readdirSync(dir);
    for (const file of list) {
        const fullPath = path.join(dir, file);
        const stat = fs.statSync(fullPath);
        if (stat.isDirectory()) {
            results = results.concat(getAllHtmlFiles(fullPath));
        } else if (file.endsWith('.html')) {
            results.push(fullPath);
        }
    }
    return results;
}

removeDir(dist);
fs.mkdirSync(dist, { recursive: true });

for (const file of rootFiles) {
    copyPath(path.join(root, file), path.join(dist, file));
}

for (const dir of assetDirs) {
    copyPath(path.join(root, dir), path.join(dist, dir));
}

// Output /scan/index.html as a first-class directory so query params (?url=...&teardown=1) survive Netlify pretty_urls normalization
fs.mkdirSync(path.join(dist, 'scan'), { recursive: true });
copyPath(path.join(root, 'tools', 'author-geo-audit', 'index.html'), path.join(dist, 'scan', 'index.html'));

fs.mkdirSync(path.join(dist, 'scripts'), { recursive: true });
for (const file of scriptFiles) {
    copyPath(path.join(root, 'scripts', file), path.join(dist, 'scripts', file));
}

// Hashed bundles live under /static/ so Netlify can cache that one prefix immutably.
fs.mkdirSync(path.join(dist, 'static'), { recursive: true });
const rawCss = fs.readFileSync(path.join(root, 'styles.css'), 'utf8') + '\n' + HEADER_LOGO_LOCKUP_CSS;
const rawJs = fs.readFileSync(path.join(root, 'script.js'));

const assets = {
    css: `static/styles.${contentHashBuffer(Buffer.from(rawCss, 'utf8'))}.css`,
    js: `static/script.${contentHashBuffer(rawJs)}.js`
};

fs.writeFileSync(path.join(dist, assets.css), rawCss, 'utf8');
fs.writeFileSync(path.join(dist, assets.js), rawJs);

const htmlFiles = getAllHtmlFiles(dist);
for (const htmlPath of htmlFiles) {
    rewriteHtml(htmlPath, assets);
}

console.log(`Built ${dist} (${assets.css}, ${assets.js})`);
