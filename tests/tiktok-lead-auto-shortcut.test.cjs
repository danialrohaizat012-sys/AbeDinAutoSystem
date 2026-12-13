const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const wa = fs.readFileSync('js/tiktok-wa.js','utf8');
const page = fs.readFileSync('js/tiktok-leads-page.js','utf8');
const html = fs.readFileSync('tiktok-leads.html','utf8');
test('owner shortcut stays available when WAHA main switch is off',()=>{ const block=wa.slice(wa.indexOf('function renderTools()'),wa.indexOf('async function sendOne')); assert.ok(block.indexOf("me?.role !== 'owner'") < block.indexOf("host.append(shortcut)")); assert.ok(block.indexOf("host.append(shortcut)") < block.indexOf("if (!wahaReady())")); });
test('shortcut navigates to existing settings without saving or sending',()=>{assert.match(wa,/shortcut.onclick = \(\) => hooks.openAuto\?\.\(\)/);assert.match(page,/openAuto: \(\) => \{ showView\('wa'\)/);assert.match(wa,/card.id = 'wa-auto-settings'/);assert.match(html,/tiktok-leads-page.js\?v=\d+/);});
