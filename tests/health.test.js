// Health modes in the STATIC web app, in headless Chromium: the /health/ hub (goal cards, sorting, tips, disclaimer,
// protein calculator, Hindi), the catalogue's health-goal chips and filter, and the recipe page's nutrition panel
// (fibre, iron, sodium…, goal badges, the gym line, the diabetes/BP disclaimer).
//   php tools/build_static.php && node tests/health.test.js [static-dir] [/rasoi-]
'use strict';
const path = require('path'), fs = require('fs');
const { staticServer, openPage, sleep } = require('./lib/harness');
const DIR = path.resolve(process.argv[2] || path.join(__dirname, '..', 'static'));
const PREFIX = (process.argv[3] || '/rasoi-').replace(/\/$/, '');
let passed = 0, failed = 0;
const ok = (name, cond, extra) => { if (cond) passed++; else { failed++; console.error('FAIL:', name, extra === undefined ? '' : JSON.stringify(extra)); } };
const noScroll = 'document.documentElement.scrollWidth <= innerWidth';
const visible = '[...document.querySelectorAll("[data-grid] .rcard")].filter(c => !c.hidden && !c.closest("[hidden]"))';

(async () => {
  if (!fs.existsSync(path.join(DIR, 'health', 'index.html'))) { console.error('No /health/ in ' + DIR + ': run php tools/build_static.php first'); process.exit(2); }
  const data = JSON.parse(fs.readFileSync(path.join(DIR, 'data', 'recipes.json'), 'utf8')).recipes;
  const bySlug = Object.fromEntries(data.map(r => [r.slug, r]));
  ok('export: every recipe carries health_goals and extended nutrition', data.every(r => Array.isArray(r.health_goals) && 'fibre' in r.nutrition_per_serving && 'sodium' in r.nutrition_per_serving && 'iron' in r.nutrition_per_serving));
  const sw = fs.readFileSync(path.join(DIR, 'sw.js'), 'utf8');
  ok('service worker precaches /health/ and health.js', sw.includes('"/rasoi-/health/"') && /assets\/js\/health\.js\?v=/.test(sw));
  ok('sitemap lists /health/', fs.readFileSync(path.join(DIR, 'sitemap.xml'), 'utf8').includes('/rasoi-/health/</loc>'));

  const server = staticServer(DIR, PREFIX);
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const BASE = 'http://127.0.0.1:' + server.address().port;
  const p = await openPage(BASE);

  // ---- hub
  await p.go(PREFIX + '/health/');
  ok('hub renders', await p.eval('document.querySelector("h1").innerText.trim()') === 'Cook for a health goal');
  const ids = await p.eval('[...document.querySelectorAll(".hcard")].map(s => s.id)');
  ok('nine goal cards in order', JSON.stringify(ids) === JSON.stringify(['goal-gym', 'goal-weight', 'goal-fibre', 'goal-iron', 'goal-diabetes', 'goal-heart', 'goal-sick', 'goal-salad', 'goal-soup']), ids);
  ok('no horizontal scroll on hub (390px)', await p.eval(noScroll), await p.eval('document.documentElement.scrollWidth'));
  // sorted by the nutrient that matters
  const figs = sel => p.eval(`[...document.querySelectorAll("${sel} .hrow")].map(li => parseFloat(li.querySelector(".hfig b").textContent))`);
  const gym = await figs('#goal-gym');
  ok('gym card lists recipes, protein high to low', gym.length >= 5 && gym.every((v, i) => i === 0 || v <= gym[i - 1]), gym);
  ok('gym card: every one has ≥ 10 g protein', gym.every(v => v >= 10), gym);
  const iron = await figs('#goal-iron');
  ok('iron card: ≥ 4 mg, high to low', iron.length >= 3 && iron.every((v, i) => v >= 4 && (i === 0 || v <= iron[i - 1])), iron);
  const heart = await figs('#goal-heart');
  ok('BP card: sodium ≤ 600 mg, low to high', heart.length >= 2 && heart.every((v, i) => v <= 600 && (i === 0 || v >= heart[i - 1])), heart);
  ok('diabetes + BP cards carry the disclaimer', await p.eval('["#goal-diabetes", "#goal-heart"].every(s => /not medical advice; follow your doctor\\/dietitian/.test(document.querySelector(s + " .med-note").innerText))'));
  await p.eval('document.querySelectorAll("details.fold").forEach(d => { d.open = true; })');   // v3.8: tips and nutrition sit in collapsible sections; open them as a reader would
  ok('iron tip: vitamin C and tea/coffee timing', await p.eval('/vitamin C/.test(document.querySelector("#goal-iron .htip").innerText) && /tea and coffee/.test(document.querySelector("#goal-iron .htip").innerText)'));
  ok('gym tip: spread protein across meals', await p.eval('/Spread protein over the day/.test(document.querySelector("#goal-gym .htip").innerText)'));
  const rowHref = await p.eval('document.querySelector("#goal-gym .hrow a").getAttribute("href")');
  ok('hub rows link to recipe pages under the base', /^\/rasoi-\/recipe\/[a-z0-9-]+\/$/.test(rowHref), rowHref);
  // protein calculator
  ok('calculator default: 70 kg -> 112–154 g, 28 g a meal', /112–154 g protein a day, about 28 g/.test(await p.eval('document.querySelector("[data-protein-out]").innerText')));
  await p.eval(`(() => { const el = document.querySelector("#pc-kg"); el.value = "60"; el.dispatchEvent(new Event("input")); })()`);
  ok('calculator: 60 kg -> 96–132 g, 24 g a meal', /96–132 g protein a day, about 24 g/.test(await p.eval('document.querySelector("[data-protein-out]").innerText')), await p.eval('document.querySelector("[data-protein-out]").innerText'));
  await p.eval(`(() => { const el = document.querySelector("#pc-kg"); el.value = "5"; el.dispatchEvent(new Event("input")); })()`);
  ok('calculator: rejects 5 kg', await p.eval('document.querySelector("#pc-kg").getAttribute("aria-invalid") === "true"'));
  // Hindi
  await p.click('[data-lang-toggle]');
  await sleep(150);
  ok('Hindi: hub title and goal names', await p.eval('document.querySelector("h1").innerText.trim() === "सेहत के लक्ष्य के लिए पकाएँ" && document.querySelector("#goal-diabetes h2").innerText.trim() === "डायबिटीज़ के अनुकूल"'));
  ok('Hindi: disclaimer', await p.eval('/डॉक्टर\\/डायटीशियन/.test(document.querySelector("#goal-heart .med-note").innerText)'));
  await p.click('[data-lang-toggle]');
  await sleep(100);

  // ---- "see all" -> filtered catalogue
  const seeAll = await p.eval('document.querySelector("#goal-fibre .hcard-foot a").getAttribute("href")');
  ok('see-all link filters the catalogue', seeAll === PREFIX + '/?goal=high-fibre', seeAll);
  const nFibre = data.filter(r => r.health_goals.includes('high-fibre')).length;
  await p.go(seeAll);
  ok('catalogue ?goal=high-fibre shows exactly those recipes', await p.eval(visible + '.length') === nFibre, [await p.eval(visible + '.length'), nFibre]);
  ok('the goal shows as an active chip and the sheet follows', await p.eval('document.querySelector(".active-row .achip[data-k=goal]") !== null && document.querySelector("form.finder").elements.goal.value === "high-fibre"'));
  await p.click('#filters-sheet input[name=goal][value=high-protein]');
  await sleep(150);
  const nGym = data.filter(r => r.health_goals.includes('high-protein')).length;
  ok('goal option switches the filter (in the browser, URL updated)', await p.eval(visible + '.length') === nGym && await p.eval('location.search') === '?goal=high-protein', [await p.eval(visible + '.length'), nGym]);
  await p.go(PREFIX + '/?goal=diabetes&diet=veg');
  const nDv = data.filter(r => r.health_goals.includes('diabetes') && r.diet === 'veg').length;
  ok('goal combines with other filters', await p.eval(visible + '.length') === nDv, [await p.eval(visible + '.length'), nDv]);
  await p.go(PREFIX + '/?goal=bogus');
  await p.eval('window.Rasoi.showAllCards && window.Rasoi.showAllCards()');
  ok('unknown goal is ignored', await p.eval(visible + '.length') === data.length);
  ok('home links to the health hub', await p.eval('!!document.querySelector("[data-health-link]") && document.querySelector("[data-health-link]").getAttribute("href") === "/rasoi-/health/"'));

  // ---- recipe page panel
  const pick = data.find(r => r.health_goals.includes('diabetes')) || data[0];
  await p.go(PREFIX + '/recipe/' + pick.slug + '/');
  await p.eval('document.querySelectorAll("details.fold").forEach(d => { d.open = true; })');   // v3.8: tips and nutrition sit in collapsible sections; open them as a reader would
  const panel = await p.eval('document.querySelector("[data-nutrition]").innerText');
  ok('panel shows fibre, iron, calcium, sodium, saturated fat, added sugar', ['Fibre', 'Iron', 'Calcium', 'Sodium', 'Saturated fat', 'Added sugar'].every(w => panel.toLowerCase().includes(w.toLowerCase())), panel);
  ok('panel numbers match the export', panel.includes(String(pick.nutrition_per_serving.sodium)) && panel.includes(String(pick.nutrition_per_serving.calcium)));
  ok('badges for each goal, linking to the hub card', await p.eval('[...document.querySelectorAll("[data-health-badges] .hbadge")].map(a => a.dataset.goal).join()') === pick.health_goals.join() &&
    await p.eval('/\\/rasoi-\\/health\\/#goal-diabetes$/.test(document.querySelector(".hbadge-diabetes").getAttribute("href"))'));
  ok('diabetes badge comes with the disclaimer', /General guidance, not medical advice; follow your doctor\/dietitian\./.test(await p.eval('document.querySelector("[data-med-note]").innerText')));
  const gymRecipe = data.find(r => r.health_goals.includes('high-protein') && !r.health_goals.includes('diabetes') && !r.health_goals.includes('heart'));
  await p.go(PREFIX + '/recipe/' + gymRecipe.slug + '/');
  await p.eval('document.querySelectorAll("details.fold").forEach(d => { d.open = true; })');   // v3.8: tips and nutrition sit in collapsible sections; open them as a reader would
    ok('gym line: "For gym: X g protein per serving"', new RegExp('For gym: ' + gymRecipe.nutrition_per_serving.protein + ' g protein per serving').test(await p.eval('document.querySelector("[data-gym-line]").innerText')));
  ok('no disclaimer without a diabetes/BP badge', await p.eval('!document.querySelector("[data-med-note]")'));
  ok('JSON-LD carries fibre and sodium', await p.eval('(() => { const n = JSON.parse(document.querySelector(\'script[type="application/ld+json"]\').textContent).nutrition; return /g$/.test(n.fiberContent) && /mg$/.test(n.sodiumContent); })()'));
  ok('no horizontal scroll on recipe with badges (390px)', await p.eval(noScroll));
  const sweet = bySlug['besan-ladoo'];
  if (sweet) {
    await p.go(PREFIX + '/recipe/besan-ladoo/');
    ok('a sweet gets no gym line', await p.eval('!document.querySelector("[data-gym-line]")'));
  }
  await p.go(PREFIX + '/health/', 1280, 900);
  ok('no horizontal scroll on hub at 1280', await p.eval(noScroll));

  const errs = p.events.filter(e => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') ||
    (e.method === 'Log.entryAdded' && e.params.entry.level === 'error'));
  ok('no console errors or CSP violations', errs.length === 0, errs.slice(0, 3).map(e => e.params.entry ? e.params.entry.text : JSON.stringify(e.params).slice(0, 200)));
  p.close();
  server.close();
  console.log('health: ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
