#!/usr/bin/env bash
set -euo pipefail
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
git archive HEAD | tar -x -C "$tmp"
cd "$tmp"
node - <<'NODE'
const fs=require('node:fs'),vm=require('node:vm');const c=vm.createContext({});vm.runInContext(fs.readFileSync('offline-files.js','utf8'),c);
for(const n of Object.keys(c.CC_OFFLINE_FILES)){if(!/^[a-z0-9.-]+$/.test(n))throw Error('Unexpected path');fs.rmSync(n,{force:true})}
for(const n of fs.readdirSync('.').filter(n=>/^CompChemie_PYQ_.*\.(html|json)$/.test(n)||n==='CompChemie_Phase5_Android_Project.zip'))fs.rmSync(n,{force:true});
NODE
CC_EXPECT_SHELL=yes node scripts/check-bank-layout.cjs
CC_BANK_LAYOUT=shell node tests/pwa-check.cjs
node tests/release-check.cjs
node tests/private-reader.cjs
node tests/mandatory-private-source.cjs
node tests/bank-bootstrap-source.cjs
node scripts/build-public-shell.cjs
echo 'Sanitized disposable checkout passed: original working tree untouched.'
