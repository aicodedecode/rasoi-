// v3.4.1 screenshots (390x844, static build): /ai/ settings with the neutral model names, and /scan/.
//   php tools/build_static.php && node tools/screenshots_v341.js [static-dir] [/rasoi-]
'use strict';
const fs = require('fs'), path = require('path');
const { staticServer, openPage, sleep } = require('../tests/lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
(async () => {
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const p = await openPage('http://127.0.0.1:' + server.address().port + PREFIX);
  const shot = async (name) => { const r = await p.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(r.result.data, 'base64')); console.log('wrote docs/screenshots/' + name); };
  await p.go('/ai/', 390, 844);
  for (let i = 0; i < 50 && !(await p.eval(`document.querySelectorAll('[data-ai-model] strong').length === 2`)); i++) await sleep(100);
  await sleep(400);
  await p.eval(`document.getElementById('ai-models-title').scrollIntoView({ block: 'start' }); window.scrollBy(0, -12)`);
  await sleep(300); await shot('v341-ai.png');
  await p.go('/scan/', 390, 844);
  for (let i = 0; i < 50 && await p.eval(`document.querySelector('[data-ai=scan]').hidden`); i++) await sleep(100);
  await sleep(400); await shot('v341-scan.png');
  p.close(); server.close();
})();
