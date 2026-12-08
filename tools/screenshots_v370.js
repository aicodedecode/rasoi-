// v3.7 screenshots at 390x844 (touch, coarse pointer) from a fresh static build:
//   docs/screenshots/v370-planner.png (a filled week), v370-picker.png (the dish picker sheet), v370-home.png (home above the fold)
//   php tools/build_static.php && node tools/screenshots_v370.js [static-dir] [/rasoi-]
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, sleep } = require('../tests/lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
(async () => {
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;
  const shot = async (p, name) => { const s = await p.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(s.result.data, 'base64')); console.log('wrote docs/screenshots/' + name); };
  const page = async () => {
    const p = await openPage(BASE);
    await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }, { name: 'hover', value: 'none' }] });
    return p;
  };
  let p = await page();
  await p.go(PREFIX + '/', 390, 844); await sleep(600);
  await shot(p, 'v370-home.png');
  p.close();
  p = await page();
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: 'try{localStorage.setItem("rasoi.profile.v1", JSON.stringify({ diet: "veg", servings: 3 }))}catch(e){}' });
  await p.go(PREFIX + '/planner/', 390, 844);
  for (let i = 0; i < 50 && await p.eval('document.querySelector("[data-plan-fill]").disabled'); i++) await sleep(100);
  await p.eval('Math.random = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })(); document.querySelector("[data-plan-fill]").click()');
  await sleep(400);
  await sleep(7000);   // the Undo snackbar times out
  await p.eval('scrollTo(0, 0)'); await sleep(200);
  await shot(p, 'v370-planner.png');
  await p.eval('scrollTo(0, 0); document.querySelectorAll(".meal-pick")[1].click()'); await sleep(300);
  await p.send('Input.insertText', { text: 'paneer' }); await sleep(400);
  await shot(p, 'v370-picker.png');
  p.close();
  server.close();
})().catch(e => { console.error(e); process.exit(1); });
