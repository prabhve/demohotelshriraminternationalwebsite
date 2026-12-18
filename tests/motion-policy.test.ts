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

test('Root App configures single MotionConfig using dev=never / prod=user policy', () => {
  const appSource = fs.readFileSync(path.join(SRC_DIR, 'App.tsx'), 'utf8');
  const helperSource = fs.readFileSync(
    path.join(SRC_DIR, 'hooks/useEffectiveReducedMotion.ts'),
    'utf8'
  );

  assert.match(helperSource, /import\.meta\.env\.DEV \? 'never' : 'user'/);
  assert.match(appSource, /const motionPolicy = getMotionPolicy\(\);/);
  assert.match(appSource, /<MotionConfig reducedMotion=\{motionPolicy\}>/);
  assert.match(appSource, /document\.documentElement\.dataset\.motionPolicy = motionPolicy;/);

  // Confirm there are no nested <MotionConfig> providers anywhere else in src/
  const tsxFiles = collectFiles(SRC_DIR, ['.tsx']);
  const filesWithMotionConfig = tsxFiles.filter((filePath) => {
    const content = fs.readFileSync(filePath, 'utf8');
    return /<MotionConfig\b/.test(content);
  });
  assert.deepEqual(
    filesWithMotionConfig.map((f) => path.relative(ROOT_DIR, f)),
    ['src/App.tsx']
  );
});

test('Zero un-scoped motion useReducedMotion calls exist in src/', () => {
  const tsxFiles = collectFiles(SRC_DIR, ['.ts', '.tsx']);
  for (const filePath of tsxFiles) {
    const content = fs.readFileSync(filePath, 'utf8');
    const rel = path.relative(ROOT_DIR, filePath);
    // Allow comment reference inside useEffectiveReducedMotion.ts docblock, disallow actual import/calls
    const importedFromMotion = /import\s*\{[^}]*\buseReducedMotion\b[^}]*\}\s*from\s*['"](?:motion\/react|framer-motion)['"]/.test(
      content
    );
    assert.equal(importedFromMotion, false, `Unexpected useReducedMotion import in ${rel}`);
  }
});

test('Custom scroll, parallax, tilt, splash, and video components respect useEffectiveReducedMotion', () => {
  const requiredConsumers = [
    'src/components/hero/HomeHero.tsx',
    'src/components/ui/PageHeader.tsx',
    'src/components/motion/ParallaxFrame.tsx',
    'src/components/motion/SmoothScrollProvider.tsx',
    'src/components/interactions/TiltCard.tsx',
    'src/components/motion/IntroCurtain.tsx',
    'src/components/gallery/GalleryLightbox.tsx',
  ];

  for (const rel of requiredConsumers) {
    const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    assert.match(
      content,
      /useEffectiveReducedMotion/,
      `${rel} must check useEffectiveReducedMotion`
    );
  }
});

test('CSS prefers-reduced-motion rules are scoped to html[data-motion-policy="user"]', () => {
  const cssSource = fs.readFileSync(path.join(SRC_DIR, 'index.css'), 'utf8');
  assert.match(cssSource, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(cssSource, /html\[data-motion-policy="user"\]/);
  assert.match(cssSource, /scroll-behavior:\s*auto/);
  assert.match(cssSource, /html\[data-motion-policy="user"\] \.sri-ambient-ring/);
  assert.match(cssSource, /html\[data-motion-policy="user"\] \.animate-pulse/);
});
