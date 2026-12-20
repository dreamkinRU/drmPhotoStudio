import {readFileSync, writeFileSync} from 'node:fs';
import {Script} from 'node:vm';

const flags = process.argv.slice(2);
if (flags.length > 1 || (flags.length && flags[0] !== '--check')) {
  throw new Error('Usage: node algorithmic-v2/build/build.mjs [--check]');
}

// Keep classic script scope: the existing worker serializes functions with toString().
const files = [
  'segmentation/classic.js',
  'segmentation/contours.js',
  'segmentation/manual.js',
  'background/cleanup.js',
  'segmentation/fusion.js',
  'anatomy/geometry.js',
  'anatomy/crown.js',
  'anatomy/rgb-head.js',
  'anatomy/shoulders.js',
  'pipeline/run.js',
  'editor/app.js',
];
const read = file => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
const parts = read('ui/shell.html').split('/* INLINE_APPLICATION */\n');
if (parts.length !== 2) throw new Error('Expected one application marker in shell.html');
const planning = read('runtime/planning.mjs').replace(/^export /gm, '');
const js = [planning, ...files.map(read)].join('\n');
if (/<\/script\b/i.test(js)) throw new Error('Unexpected script terminator');
new Script(js, {filename: 'inline-app.js'});
const html = Buffer.from(parts[0] + js + parts[1]);
const target = new URL('../index.html', import.meta.url);
if (flags[0] === '--check') {
  if (!html.equals(readFileSync(target))) {
    throw new Error('Stale index.html. Run node algorithmic-v2/build/build.mjs');
  }
} else {
  writeFileSync(target, html);
}
