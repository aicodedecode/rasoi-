// v3.6 screenshots at 390x844 (2x): docs/screenshots/v360-hindi.png (a recipe fully in Hindi, method in view) and
// docs/screenshots/v360-video.png (the recipe video sheet open after a tap, Hindi video loaded from youtube-nocookie.com).
//   php tools/build_static.php && chromium --headless --remote-debugging-port=9222 about:blank &
//   node tools/screenshots_v36.js [static-dir] [/rasoi-] [slug]
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, sleep } = require('../tests/lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
const SLUG = process.argv[4] || 'chole';
const OUT = path.join(__dirname, '..', 'docs', 'screenshots');
(async () => {
  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const p = await openPage('http://127.0.0.1:' + server.address().port);
  await p.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }, { name: 'pointer', value: 'coarse' }] });
  await p.send('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.setItem('rasoi.lang','hi')}catch(e){}` });
  const shot = async name => { const r = await p.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, name), Buffer.from(r.result.data, 'base64')); console.log('wrote docs/screenshots/' + name); };
  await p.go(PREFIX + '/recipe/' + SLUG + '/', 390, 844);
  await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(400);
  // ingredients and the start of the method in view
  await p.eval('document.querySelector(".ingredients").scrollIntoView({ block: "start" }); window.scrollBy(0, -8); 1'); await sleep(400);
  await shot('v360-hindi.png');
  await p.eval('window.scrollTo(0, 0); 1'); await sleep(200);
  await p.click('[data-video-open]');
  await sleep(8000);   // let the privacy-enhanced player draw its poster (the video streams only when play is pressed)
  await shot('v360-video.png');
  p.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
