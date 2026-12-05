// Smart Scan calibration: replays the crop vectors that `node tools/scan_quality.js static --dump <dir>` saved for the
// fixture photos against assets/data/scan-labels.json, and searches the decision settings (RasoiAI.SCAN_CAL) for the
// highest recall whose pre-ticked precision stays >= the target. Pure Node, no browser, runs in seconds, so the
// vocabulary (tools/scan_vocab.json -> tools/scan_labels.js) and the settings can be tuned without re-running the model.
//   node tools/scan_calibrate.js <dump-dir> [--target 0.8] [--views full,g2,g3] [--show]
// It prints the best settings and a leave-one-photo-out estimate (settings chosen without the photo they are scored
// on), which is the honest number for photos the calibration has never seen. Like the worker, it skips the 3x3 crops
// when the coarse views already agree (RasoiAI.scanCoarseEnough); --no-adaptive scores every crop.
'use strict';
const fs = require('fs'), path = require('path');
const A = require('../assets/js/ai-core.js');
const args = process.argv.slice(2), opt = n => { const i = args.indexOf(n); return i === -1 ? null : args[i + 1]; };
const DIR = args[0];
const TARGET = Number(opt('--target') || 0.8), KINDS = (opt('--views') || 'full,g2,g3').split(','), SHOW = args.includes('--show'), ADAPTIVE = !args.includes('--no-adaptive');
const T = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'tests', 'fixtures', 'scan', 'truth.json'), 'utf8'));
const truthOf = Object.assign({}, T.photos, T.local);
const L = A.scanLabels(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'assets', 'data', 'scan-labels.json'), 'utf8')));
const photos = fs.readdirSync(DIR).filter(f => f.endsWith('.json')).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')))
  .filter(d => truthOf[d.file]).map(d => {
    const dim = L.dim, views = [];
    d.kinds.forEach((k, i) => { if (KINDS.includes(k)) views.push({ kind: k, emb: Float32Array.from(d.embeds.slice(i * dim, (i + 1) * dim)) }); });
    return { file: d.file, views, spec: truthOf[d.file] };
  });
const pub = photos.filter(p => !p.file.startsWith('local/')), local = photos.filter(p => p.file.startsWith('local/'));

function score(list, cal) {
  let P = 0, R = 0, tick = 0, good = 0, tru = 0, hit = 0, chipR = 0;
  const rows = list.map(p => {
    const scale = cal.logitScale || 100, LL = Object.assign({}, L, { logitScale: scale });
    const views = p.cache && p.cache.scale === scale ? p.cache.views : (p.cache = { scale, views: p.views.map(v => ({ kind: v.kind, probs: A.scanProbs(v.emb, LL) })) }).views;
    let vv = views;
    if (ADAPTIVE) { const coarse = views.filter(v => v.kind !== 'g3'); if (A.scanCoarseEnough(coarse, L)) { vv = coarse; p.skipped = true; } }
    const r = A.scanDecide(vv, L, cal), ticked = r.ticked.map(x => x.key), chips = r.chips.map(x => x.key);
    const s = p.spec, ok = s.ok || [];
    const g = ticked.filter(k => s.truth.includes(k) || ok.includes(k)).length, h = ticked.filter(k => s.truth.includes(k)).length;
    const pr = ticked.length ? g / ticked.length : 0, rc = h / s.truth.length;
    P += pr; R += rc; tick += ticked.length; good += g; tru += s.truth.length; hit += h;
    chipR += s.truth.filter(k => ticked.includes(k) || chips.includes(k)).length / s.truth.length;
    return { file: p.file, ticked, chips, truth: s.truth, pr, rc, never: (s.never || []).filter(k => ticked.includes(k)) };
  });
  const n = list.length;
  return { P: P / n, R: R / n, microP: tick ? good / tick : 0, microR: tru ? hit / tru : 0, chipR: chipR / n, rows };
}
function grid() {
  const out = [];
  for (const logitScale of [50, 75, 100])
    for (const tick of [0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65, 0.7, 0.8])
      for (const tickFull of [0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.5, 0.6, 1.1])
        for (const votes of [1, 2, 3])
          for (const voteMin of [0.15, 0.25, 0.35])
            out.push(Object.assign({}, A.SCAN_CAL, { logitScale, tick, tickFull, votes, voteMin }));
  return out;
}
function best(list) {
  let top = null;
  for (const cal of grid()) {
    const s = score(list, cal);
    if (s.P < TARGET || s.microP < TARGET) continue;
    // Hard rule: the local regression photos (tests/fixtures/local/, the user's own) must tick nothing wrong.
    if (local.length && score(local, cal).rows.some(r => r.never.length || r.pr < 1 || r.rc < 1)) continue;
    const key = s.R + s.microR * 0.5 + s.chipR * 0.1;
    if (!top || key > top.key) top = { key, cal, s };
  }
  return top;
}
const b = best(pub);
if (!b) { console.log('no setting reaches precision', TARGET); process.exit(1); }
const pick = ({ logitScale, tick, tickFull, votes, voteMin }) => ({ logitScale, tick, tickFull, votes, voteMin });
console.log('views', KINDS.join('+'), '· photos', pub.length, '· best', JSON.stringify(pick(b.cal)));
console.log(`in-sample: mean P ${(b.s.P * 100).toFixed(0)}% R ${(b.s.R * 100).toFixed(0)}% · micro P ${(b.s.microP * 100).toFixed(0)}% R ${(b.s.microR * 100).toFixed(0)}% · ticked-or-chip R ${(b.s.chipR * 100).toFixed(0)}%`);
const all = score(photos, b.cal);
console.log('3x3 crops skipped on', photos.filter(p => p.skipped).map(p => p.file).join(', ') || 'none');
all.rows.forEach(r => SHOW && console.log(`  ${r.file}: ticked [${r.ticked}] chips [${r.chips}] truth [${r.truth}]${r.never.length ? ' NEVER ' + r.never : ''}`));
// leave one photo out
if (args.includes('--no-loo')) process.exit(0);
let lP = 0, lR = 0;
for (const p of pub) { const bb = best(pub.filter(x => x !== p)); const s = score([p], bb ? bb.cal : b.cal); lP += s.P; lR += s.R; }
console.log(`leave-one-out: mean P ${(lP / pub.length * 100).toFixed(0)}% R ${(lR / pub.length * 100).toFixed(0)}%`);
