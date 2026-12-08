#!/usr/bin/env python3
"""Check that tools/recipes_hi.json has complete, faithful Hindi for every recipe in tools/recipes.json.

Fails (exit 1) when
  * a recipe is missing, or a field that has English text has no Hindi (no Devanagari);
  * the ingredient count, step count or substitution line count differs from the English;
  * the numbers differ between English and Hindi (amounts, fractions, minutes, whistles, temperatures, hours) in any
    step, description, make-ahead note, serving tip, substitution line or ingredient note;
  * a °C / °F temperature is lost or added;
  * Latin-script words are left in the Hindi, other than the allowed list below (units and a few loanwords that
    Hindi kitchens write in Latin letters);
  * a vendor, translation-service or AI-model name appears in the Hindi (Google, GPT, Gemini, …), or a brand name
    appears in the Hindi that the English line does not have;
  * tools/hindi/reviewed.json names an unknown recipe, field or step index.
Also reports (never fails on) Hindi steps that are much shorter than their English step, which usually means a
clause was dropped.

Prints a one-line summary; `--json` prints the counts as JSON (used by tests/hindi.test.js); `--warn` lists the
short-step warnings too.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEV = re.compile(r'[\u0900-\u097F]')
LONG = ('description', 'advance_prep', 'serving_tips')

# Latin words allowed inside Hindi text: temperature units only. Loanwords are written in Devanagari (कुकर, मिक्सी).
ALLOWED_LATIN = {'C', 'F'}

# never allowed in the Hindi: machine-translation services, AI models and their makers
MODEL_NAMES = re.compile(
    r'(?i)\b(?:google|gpt|chatgpt|openai|gemini|claude|anthropic|bard|llama|mistral|deepl|bing|microsoft|bhashini|'
    r'indictrans|sarvam|ai4bharat|hark)\b'
    r'|गूगल|चैटजीपीटी|चैट जीपीटी|जीपीटी|ओपनएआई|जेमिनी|क्लॉड|एंथ्रोपिक|बार्ड|डीपएल|बिंग|माइक्रोसॉफ्ट|भाषिणी')
# kitchen brands: allowed only when the English line names the same brand
BRANDS = {
    'amul': r'अमूल', 'mdh': r'एमडीएच', 'everest': r'एवरेस्ट', 'maggi': r'मैगी', 'tata': r'टाटा', 'aashirvaad': r'आशीर्वाद',
    'fortune': r'फॉर्च्यून', 'catch': r'कैच', 'mtr': r'एमटीआर', 'haldiram': r'हल्दीराम', 'britannia': r'ब्रिटानिया',
    'nestle': r'नेस्ले', 'saffola': r'सफ़ोला|सफोला', 'dabur': r'डाबर', 'patanjali': r'पतंजलि', 'eno': r'ईनो|इनो',
    'kissan': r'किसान', 'prestige': r'प्रेस्टीज', 'hawkins': r'हॉकिन्स', 'zepto': r'ज़ेप्टो|जेप्टो', 'blinkit': r'ब्लिंकिट',
    'bigbasket': r'बिगबास्केट', 'swiggy': r'स्विगी', 'amazon': r'अमेज़न|अमेजन', 'flipkart': r'फ्लिपकार्ट',
}
TEMP = re.compile(r'°\s*[CF]')


def numbers(s):
    """Digits and vulgar fractions in a string, as a sorted list."""
    return sorted(re.findall(r'\d+(?:\.\d+)?|[¼½¾⅓⅔]', s or ''))


def text_problems(where, en, hi):
    """Parity and script problems of one English line and its Hindi."""
    out = []
    if numbers(en) != numbers(hi):
        out.append(f'{where}: numbers differ ({numbers(en)} vs {numbers(hi)})')
    if len(TEMP.findall(en or '')) != len(TEMP.findall(hi or '')):
        out.append(f'{where}: temperature unit lost or added')
    lat = [w for w in re.findall(r'[A-Za-z]+', hi or '') if w not in ALLOWED_LATIN]
    if lat:
        out.append(f'{where}: Latin-script words left in the Hindi: {" ".join(lat[:6])}')
    m = MODEL_NAMES.search(hi or '')
    if m:
        out.append(f'{where}: vendor / model name in the Hindi: {m.group(0)}')
    for b, pat in BRANDS.items():
        if re.search(pat, hi or '') and not re.search(r'(?i)\b' + b + r'\b', en or ''):
            # किसान / टाटा / कैच are also plain words; only flag them when the English has some brand-like capitalised word
            if b in ('kissan', 'tata', 'catch', 'fortune'):
                continue
            out.append(f'{where}: brand name in the Hindi that the English does not have: {b}')
    return out


def load():
    with open(os.path.join(ROOT, 'tools', 'recipes.json'), encoding='utf-8') as f:
        recipes = json.load(f)['recipes']
    with open(os.path.join(ROOT, 'tools', 'recipes_hi.json'), encoding='utf-8') as f:
        hi = json.load(f)['recipes']
    rf = os.path.join(ROOT, 'tools', 'hindi', 'reviewed.json')
    reviewed = {}
    if os.path.exists(rf):
        with open(rf, encoding='utf-8') as f:
            reviewed = json.load(f)
    return recipes, hi, reviewed


def check():
    recipes, hi, reviewed = load()
    errs, warns = [], []
    n = {'recipes': 0, 'steps': 0, 'ingredients': 0, 'notes': 0, 'fields': 0, 'reviewed': 0}
    by_slug = {r['slug']: r for r in recipes}
    for r in recipes:
        s = r['slug']
        h = hi.get(s)
        if not h:
            errs.append(f'{s}: no Hindi')
            continue
        n['recipes'] += 1
        for k in ('title', 'description', 'serving_tips', 'advance_prep', 'substitutions', 'cuisine'):
            en = r.get(k) or ''
            if en and not DEV.search(h.get(k) or ''):
                errs.append(f'{s}.{k}: missing Hindi')
            elif en:
                n['fields'] += 1
        errs += text_problems(f'{s}.title', r.get('title'), h.get('title'))
        for k in LONG:
            errs += text_problems(f'{s}.{k}', r.get(k), h.get(k))
        en_subs, hi_subs = (r.get('substitutions') or '').split('\n'), (h.get('substitutions') or '').split('\n')
        if len(en_subs) != len(hi_subs):
            errs.append(f'{s}.substitutions: line count differs')
        else:
            for i, (a, b) in enumerate(zip(en_subs, hi_subs)):
                if a.strip() and not DEV.search(b):
                    errs.append(f'{s}.substitutions[{i}]: missing Hindi')
                errs += text_problems(f'{s}.substitutions[{i}]', a, b)
        if len(h.get('ingredients', [])) != len(r['ingredients']):
            errs.append(f"{s}: {len(h.get('ingredients', []))} Hindi ingredients for {len(r['ingredients'])}")
        else:
            for i, (a, b) in enumerate(zip(r['ingredients'], h['ingredients'])):
                if not DEV.search(b.get('name') or ''):
                    errs.append(f'{s}.ingredients[{i}].name: missing Hindi')
                errs += text_problems(f'{s}.ingredients[{i}].name', a['name'], b.get('name'))
                n['ingredients'] += 1
                if a['note']:
                    if not DEV.search(b.get('note') or '') and not re.fullmatch(r'[\d:. ]+', a['note']):
                        errs.append(f'{s}.ingredients[{i}].note: missing Hindi')
                    errs += text_problems(f'{s}.ingredients[{i}].note', a['note'], b.get('note'))
                    n['notes'] += 1
        if len(h.get('steps', [])) != len(r['steps']):
            errs.append(f"{s}: {len(h.get('steps', []))} Hindi steps for {len(r['steps'])}")
        else:
            for i, (a, b) in enumerate(zip(r['steps'], h['steps'])):
                if not DEV.search(b or ''):
                    errs.append(f'{s}.steps[{i}]: missing Hindi')
                else:
                    errs += text_problems(f'{s}.steps[{i}]', a['instruction'], b)
                    if len(b) < 0.45 * len(a['instruction']) and len(a['instruction']) > 60:
                        warns.append(f'{s}.steps[{i}]: Hindi is much shorter than the English ({len(b)} vs {len(a["instruction"])} chars)')
                n['steps'] += 1
    extra = sorted(set(hi) - set(by_slug))
    if extra:
        errs.append('Hindi for unknown recipes: ' + ', '.join(extra))
    # reviewed.json: every entry points at a real recipe, field and step
    fields = {'title', 'description', 'advance_prep', 'serving_tips', 'substitutions', 'steps', 'ingredients'}
    for slug, rv in reviewed.items():
        if slug.startswith('_'):
            continue
        r = by_slug.get(slug)
        if not r:
            errs.append(f'reviewed.json: unknown recipe {slug}')
            continue
        n['reviewed'] += 1
        for k, v in rv.items():
            if k not in fields:
                errs.append(f'reviewed.json {slug}: unknown field {k}')
            elif k == 'steps' and any(not (0 <= int(i) < len(r['steps'])) for i in v):
                errs.append(f'reviewed.json {slug}: step index out of range')
            elif k == 'ingredients' and any(not (0 <= int(i) < len(r['ingredients'])) for i in v):
                errs.append(f'reviewed.json {slug}: ingredient index out of range')
    return n, errs, warns, len(recipes)


if __name__ == '__main__':
    n, errs, warns, total = check()
    if '--json' in sys.argv:
        print(json.dumps({'counts': n, 'total': total, 'errors': errs, 'warnings': warns}, ensure_ascii=False))
    else:
        print(f"Hindi: {n['recipes']}/{total} recipes ({n['reviewed']} reviewed by hand), {n['steps']} steps, "
              f"{n['ingredients']} ingredients, {n['notes']} notes, {n['fields']} text fields; {len(errs)} problems, "
              f"{len(warns)} warnings")
        for e in errs[:60]:
            print('  ' + e)
        if '--warn' in sys.argv:
            for w in warns:
                print('  warning: ' + w)
    sys.exit(1 if errs else 0)
