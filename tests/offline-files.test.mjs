// The offline helper (sw.js) is network first: it must not depend on a list of files or a
// version number (an update then reaches people the next time they open the app), and it
// must leave the Android install file to the network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const sw = readFileSync(join(root, 'sw.js'), 'utf8');

test('network first, with the kept copy only when offline', () => {
  assert.match(sw, /fetch\(req, \{ cache: 'no-cache' \}\)/);
  assert.match(sw, /\.catch\(\(\) => \(nav \? caches\.match\('\.\/'\) : caches\.match\(req\)\)/);
});
test('no file list or version to keep up to date', () => {
  assert.doesNotMatch(sw, /VERSION|const FILES/);
});
test('the install file is never served from the copy', () => {
  assert.match(sw, /endsWith\('\.apk'\)\) return;/);
});
