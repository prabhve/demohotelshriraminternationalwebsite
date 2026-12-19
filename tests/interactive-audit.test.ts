import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');

function collectFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(fullPath, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      results.push(fullPath);
    }
  }
  return results;
}

test('No placeholder href="#", empty onClick handlers, alert/confirm/prompt, or console.log exist in src/', () => {
  const files = collectFiles(SRC_DIR, ['.ts', '.tsx']);
  for (const f of files) {
    const rel = path.relative(ROOT_DIR, f);
    const content = fs.readFileSync(f, 'utf8');
    assert.equal(/href=["'](#|javascript:)["']/.test(content), false, `Placeholder href in ${rel}`);
    assert.equal(/onClick=\{\(\)\s*=>\s*\{\s*\}\}/.test(content), false, `Empty onClick in ${rel}`);
    assert.equal(/\bwindow\.(alert|confirm|prompt)\(/.test(content), false, `Blocking browser dialog in ${rel}`);
    assert.equal(/\bconsole\.log\(/.test(content), false, `console.log left in ${rel}`);
  }
});

test('All <button> elements explicitly declare type= and all target="_blank" links include noopener', () => {
  const tsxFiles = collectFiles(SRC_DIR, ['.tsx']);
  for (const f of tsxFiles) {
    const rel = path.relative(ROOT_DIR, f);
    const content = fs.readFileSync(f, 'utf8');
    for (const m of content.matchAll(/<button\b([\s\S]*?)>/g)) {
      assert.equal(/\btype=/.test(m[1]), true, `Button missing type= in ${rel}`);
    }
    for (const m of content.matchAll(/<a\b([\s\S]*?)>/g)) {
      if (/target=["']_blank["']/.test(m[1])) {
        assert.equal(/noopener/.test(m[1]), true, `target="_blank" missing noopener in ${rel}`);
      }
    }
  }
});

test('All internal hash anchor targets exist across the app', () => {
  const tsxFiles = collectFiles(SRC_DIR, ['.tsx']);
  const ids = new Set<string>();
  for (const f of tsxFiles) {
    const content = fs.readFileSync(f, 'utf8');
    for (const m of content.matchAll(/\bid=["']([^"']+)["']/g)) {
      ids.add(m[1]);
    }
  }
  for (const target of [
    'main-content',
    'event-enquiry',
    'banquet-enquiry',
    'dining-enquiry',
    'enquiry-desk',
  ]) {
    assert.equal(ids.has(target), true, `Missing hash anchor target #${target}`);
  }
});

test('All static <Link to="..."> routes match declared AppRoutes paths', () => {
  const routesSource = fs.readFileSync(path.join(SRC_DIR, 'routes/AppRoutes.tsx'), 'utf8');
  const declaredRoutes = new Set<string>();
  for (const m of routesSource.matchAll(/<Route\s+path=["']([^"']+)["']/g)) {
    declaredRoutes.add(m[1]);
  }
  const tsxFiles = collectFiles(SRC_DIR, ['.tsx']);
  for (const f of tsxFiles) {
    const rel = path.relative(ROOT_DIR, f);
    const content = fs.readFileSync(f, 'utf8');
    for (const m of content.matchAll(/<(?:Link|NavLink)\b[^>]*\bto=["']([^"']+)["']/g)) {
      const dest = m[1].split('?')[0].split('#')[0];
      const matches =
        declaredRoutes.has(dest) ||
        dest.startsWith('/admin') ||
        (dest.startsWith('/events/') && declaredRoutes.has('/events/:slug'));
      assert.equal(matches, true, `Broken static link "${m[1]}" in ${rel}`);
    }
  }
});

test('Enquiry WhatsApp link targets guest mobile number, and PMS Folio print & hold/cancel guards are wired', () => {
  const enquiriesSource = fs.readFileSync(
    path.join(SRC_DIR, 'components/admin/EnquiriesInboxTab.tsx'),
    'utf8'
  );
  assert.match(enquiriesSource, /normalizeGuestWhatsAppDigits\(selectedEnquiry\.mobileNumber\)/);
  assert.match(enquiriesSource, /buildWhatsAppUrl\(/);
  assert.match(enquiriesSource, /WhatsApp Guest/);
  assert.match(enquiriesSource, /WhatsApp Unavailable/);

  const pmsSource = fs.readFileSync(path.join(SRC_DIR, 'components/admin/PmsTab.tsx'), 'utf8');
  assert.match(pmsSource, /sri-print-folio-overlay/);
  assert.match(pmsSource, /aria-label="Close printable folio receipt"/);
  assert.match(pmsSource, /aria-label="Close guest folio drawer"/);
  assert.match(pmsSource, /aria-label="Print or download guest folio"/);
  assert.match(pmsSource, /\{folioBusy \? 'Cancelling\.\.\.' : 'Confirm Cancellation'\}/);
  assert.match(pmsSource, /\{folioBusy \? 'Releasing\.\.\.' : 'Release Rooms'\}/);

  const cssSource = fs.readFileSync(path.join(SRC_DIR, 'index.css'), 'utf8');
  assert.match(cssSource, /@media print/);
  assert.match(cssSource, /\.sri-print-folio-overlay/);
  assert.match(cssSource, /\.sri-sidebar-scroll/);
});

test('Admin sidebar places Operations & PMS before Website & Content and keeps dropdowns closed until arrow toggle', () => {
  const adminSource = fs.readFileSync(path.join(SRC_DIR, 'pages/AdminPage.tsx'), 'utf8');
  const opsGroupIdx = adminSource.indexOf("'Operations & PMS',");
  const webGroupIdx = adminSource.indexOf("'Website & Content',");
  assert.equal(opsGroupIdx > 0 && webGroupIdx > 0 && opsGroupIdx < webGroupIdx, true);

  const pmsTabIdx = adminSource.indexOf("key: 'pms'");
  const enquiriesTabIdx = adminSource.indexOf("key: 'enquiries'");
  const cmsTabIdx = adminSource.indexOf("key: 'cms'");
  assert.equal(pmsTabIdx < enquiriesTabIdx && enquiriesTabIdx < cmsTabIdx, true);

  assert.match(adminSource, /useState\(false\);[\s\S]{0,80}useState\(false\);/);
  assert.match(adminSource, /aria-expanded=\{isExpanded\}/);
});
