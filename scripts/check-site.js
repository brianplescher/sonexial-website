#!/usr/bin/env node
// Offline production integrity checks; no third-party services or network required.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { URL } = require('node:url');

const root = path.resolve(__dirname, '..');
const dist = path.join(root, 'dist');
function read(relative) { return fs.readFileSync(path.join(dist, relative), 'utf8'); }
function exists(relative) { return fs.existsSync(path.join(dist, relative)); }

assert.ok(exists('index.html'), 'Built homepage is missing');
assert.ok(exists('robots.txt'), 'robots.txt is not deployed');
assert.ok(exists('sitemap.xml'), 'sitemap.xml is not deployed');
assert.ok(exists('_redirects'), 'Netlify redirects are not deployed');
// Validate PNG chunk checksums as well as its signature. A valid header alone
// did not catch the broken logo files previously committed to the repository.
function assertValidPng(relative) {
  assert.ok(exists(relative), `Missing PNG: ${relative}`);
  const png = fs.readFileSync(path.join(dist, relative));
  assert.ok(png.length > 1000, `PNG file is unexpectedly short: ${relative}`);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `Invalid PNG signature: ${relative}`);

  let offset = 8;
  let seenData = false;
  let seenEnd = false;
  while (offset < png.length) {
    assert.ok(offset + 12 <= png.length, `Truncated PNG chunk header: ${relative}`);
    const length = png.readUInt32BE(offset);
    const type = png.toString('ascii', offset + 4, offset + 8);
    const end = offset + length + 12;
    assert.ok(end <= png.length, `Truncated PNG ${type} chunk: ${relative}`);

    let crc = 0xffffffff;
    for (let i = offset + 4; i < offset + length + 8; i++) {
      crc ^= png[i];
      for (let bit = 0; bit < 8; bit++) {
        crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      }
    }
    assert.equal((crc ^ 0xffffffff) >>> 0, png.readUInt32BE(offset + length + 8),
      `Corrupt PNG ${type} chunk checksum: ${relative}`);
    if (type === 'IDAT') seenData = true;
    if (type === 'IEND') {
      assert.equal(length, 0, `Invalid PNG ending: ${relative}`);
      seenEnd = true;
    }
    offset = end;
    if (seenEnd) break;
  }
  assert.ok(seenData && seenEnd && offset === png.length,
    `PNG missing image data, complete ending, or containing trailing data: ${relative}`);
}
assertValidPng('Images/sonexial_logo.png');

assert.ok(exists('constellations/index.html'), 'Constellations page is not in the production build');
assert.ok(!exists('constellations.html'), 'Duplicate constellations.html causes a Netlify pretty_urls redirect loop with constellations/index.html');
const artworkPath = 'Images/examples/Sonexial_Constellations_Optimized.webp';
assert.ok(exists(artworkPath), 'Constellations artwork was not copied into the production build');
const artwork = fs.readFileSync(path.join(dist, artworkPath));
assert.ok(artwork.byteLength > 5000, 'Constellations artwork is empty or incomplete');
assert.equal(artwork.subarray(0, 4).toString('ascii'), 'RIFF', 'Constellations artwork has an invalid WebP header');
assert.equal(artwork.subarray(8, 12).toString('ascii'), 'WEBP', 'Constellations artwork must be a valid WebP file');
assert.ok(!exists('blog/index.html'), 'Retired Content Vault was copied to the production build');
const constellations = read('constellations/index.html');
assert.match(constellations, /<h1 id="constellations-title">When Knowledge Becomes Accessible, What Becomes Possible\?<\/h1>/);
assert.match(constellations, /<p class="constellations-subtitle">Introducing Sonexial Constellations<\/p>/);
assert.match(constellations, /<p>This project began with a concern about books\.<\/p>/);
assert.doesNotMatch(constellations, /###/);
assert.match(constellations, /<link rel="canonical" href="https:\/\/sonexial\.com\/constellations\/"/);

const robots = read('robots.txt');
assert.match(robots, /Sitemap:\s*https:\/\/sonexial\.com\/sitemap\.xml/i);
assert.match(robots, /User-agent:\s*\*/i);

const redirects = read('_redirects');
const rewriteTargets = new Map();
for (const line of redirects.split(/\r?\n/)) {
  const m = line.trim().match(/^(\/\S+)\s+(\/\S+)\s+200!?$/);
  if (m) rewriteTargets.set(m[1], m[2].replace(/^\//, ''));
}

const sitemap = read('sitemap.xml');
const locs = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
assert.ok(locs.length >= 1, 'No sitemap URLs');
for (const loc of locs) {
  const url = new URL(loc);
  assert.equal(url.origin, 'https://sonexial.com', `Off-site sitemap entry: ${loc}`);
  const pathname = decodeURIComponent(url.pathname);
  assert.ok(!pathname.includes('..'), `Unsafe path in sitemap: ${loc}`);
  const candidates = pathname === '/' ? ['index.html'] : [
    pathname.replace(/^\//, '') + '.html',
    pathname.replace(/^\//, '').replace(/\/$/, '') + '/index.html',
    pathname.replace(/^\//, ''),
    rewriteTargets.get(pathname),
    rewriteTargets.get(pathname.replace(/\/$/, ''))
  ].filter(Boolean);
  assert.ok(candidates.some(exists), `No built file for sitemap URL ${loc}`);
}
const home = read('index.html');
const css = home.match(/href="\/(static\/styles\.[a-f0-9]+\.css)"/);
const js = home.match(/src="\/(static\/script\.[a-f0-9]+\.js)"/);
assert.ok(css && exists(css[1]), 'Hashed CSS missing or not referenced');
assert.ok(js && exists(js[1]), 'Hashed JavaScript missing or not referenced');

for (const oldRoute of ['/metadata-kit', '/bisac-kit', '/ad-copy-suite']) {
  assert.ok(redirects.split(/\r?\n/).some(line => line.startsWith(oldRoute + ' ') && / 301!?\s*$/.test(line)), `Retired route missing redirect: ${oldRoute}`);
}
console.log(`Site integrity passed: ${locs.length} sitemap URLs and production assets verified.`);

assert.match(constellations, /src="\/Images\/examples\/Sonexial_Constellations_Optimized\.webp"/);
assert.doesNotMatch(constellations, /src="\/Images\/Sonexial_Constellations_Optimized\.webp"/);
