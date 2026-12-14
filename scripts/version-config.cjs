'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(ROOT, name), 'utf8');

// Numeric semantic-version ordering, deliberately independent of Android versionCode.
function parseVersion(value) {
  assert.equal(typeof value, 'string', 'Version must be a string');
  assert.match(value, /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/, 'Invalid stable semantic version');
  const parts = value.split('.').map(Number);
  assert.equal(parts.join('.'), value, 'Version must be canonical');
  return parts;
}
function compareVersions(a, b) {
  const left = parseVersion(a), right = parseVersion(b);
  for (let i = 0; i < 3; i++) {
    if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  }
  return 0;
}
function validateConfig(c) {
  assert.equal(c.schemaVersion, 1);
  assert.equal(c.channel, 'maintenance-candidate');
  assert.equal(c.android.applicationId, 'com.compchemie.studio');
  const a = c.android, b = a.upgradeBaseline;
  assert.equal(b.versionName, '1.7.9');
  assert.equal(b.versionCode, 179);
  assert(compareVersions(a.versionName, b.versionName) > 0, 'Candidate semantic version must increase');
  assert(Number.isSafeInteger(a.versionCode) && a.versionCode > b.versionCode && a.versionCode <= 2100000000, 'Invalid/non-increasing Android versionCode');
  parseVersion(c.web.version);
  parseVersion(c.web.legacyDisplayVersion);
  assert.equal(c.web.status, 'planned', 'Web activation requires a separate reviewed phase');
  assert(Number.isSafeInteger(c.cache.shellRevision) && c.cache.shellRevision >= 15);
  assert(Number.isSafeInteger(c.cache.nextShellRevision) && c.cache.nextShellRevision > c.cache.shellRevision);
  assert.equal(c.cache.shellName, 'compchemie-shell-1.7.' + c.cache.shellRevision);
  assert.equal(c.cache.dataName, 'compchemie-data-v1', 'Do not change existing data cache identity');
  return c;
}
function loadConfig() { return validateConfig(JSON.parse(read('version.json'))); }
function validateRepository(c = loadConfig()) {
  validateConfig(c);
  const gradle = read('android/app/build.gradle');
  assert(gradle.includes("rootProject.file('../version.json')"), 'Gradle must read canonical configuration');
  assert(gradle.includes('versionCode (candidate.versionCode as int)'));
  assert(gradle.includes('versionName (candidate.versionName as String)'));
  assert(gradle.includes("applicationId '" + c.android.applicationId + "'"));
  // In this staged phase the active web code is intentionally unchanged.
  for (const file of ['sw.js', 'pwa-core.js', 'premium.js']) {
    const names = [...read(file).matchAll(/compchemie-shell-\d+(?:\.\d+)+/g)].map(m => m[0]);
    assert(names.length && names.every(n => n === c.cache.shellName), file + ': active cache mismatch');
  }
  assert(read('sw.js').includes(c.cache.dataName));
  assert(read('pwa-core.js').includes(c.cache.dataName));
  assert(read('index.html').includes('CompChemie · Premium Pro Max · ' + c.web.legacyDisplayVersion), 'Unexpected legacy footer; review web activation');
  return c;
}
module.exports = {parseVersion, compareVersions, validateConfig, loadConfig, validateRepository};
if (require.main === module) {
  const c = validateRepository();
  console.log('Version configuration PASS: Android ' + c.android.versionName + ' / ' + c.android.versionCode + '; planned web ' + c.web.version + '; active cache ' + c.cache.shellName + '; next cache revision ' + c.cache.nextShellRevision);
}
