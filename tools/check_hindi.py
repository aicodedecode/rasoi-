#!/usr/bin/env python3
"""Check that tools/recipes_hi.json has complete Hindi for every recipe in tools/recipes.json.

Fails (exit 1) when a recipe is missing, a field that has English text has no Hindi, the ingredient or step
count differs, a Hindi line has no Devanagari, or a step's numbers (amounts, minutes, whistles) differ from
the English step. Prints a one-line summary; `--json` prints the counts as JSON (used by tests/hindi.test.js).
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEV = re.compile(r'[\u0900-\u097F]')


def numbers(s):
    return sorted(re.findall(r'\d+(?:\.\d+)?|[¼½¾⅓⅔]', s or ''))


def check():
    with open(os.path.join(ROOT, 'tools', 'recipes.json'), encoding='utf-8') as f:
        recipes = json.load(f)['recipes']
    with open(os.path.join(ROOT, 'tools', 'recipes_hi.json'), encoding='utf-8') as f:
        hi = json.load(f)['recipes']
    errs, n = [], {'recipes': 0, 'steps': 0, 'ingredients': 0, 'notes': 0, 'fields': 0}
    for r in recipes:
        s = r['slug']
        h = hi.get(s)
        if not h:
            errs.append(f'{s}: no Hindi')
            continue
        n['recipes'] += 1
        for k in ('title', 'description', 'serving_tips', 'advance_prep', 'substitutions', 'cuisine'):
            en = r.get('title' if k == 'title' else k) or ''
            if en and not DEV.search(h.get(k) or ''):
                errs.append(f'{s}.{k}: missing Hindi')
            elif en:
                n['fields'] += 1
        if (r.get('substitutions') or '').count('\n') != (h.get('substitutions') or '').count('\n'):
            errs.append(f'{s}.substitutions: line count differs')
        if len(h.get('ingredients', [])) != len(r['ingredients']):
            errs.append(f"{s}: {len(h.get('ingredients', []))} Hindi ingredients for {len(r['ingredients'])}")
        else:
            for i, (a, b) in enumerate(zip(r['ingredients'], h['ingredients'])):
                if not DEV.search(b.get('name') or ''):
                    errs.append(f'{s}.ingredients[{i}].name: missing Hindi')
                n['ingredients'] += 1
                if a['note']:
                    if not DEV.search(b.get('note') or '') and not re.fullmatch(r'[\d:. ]+', a['note']):
                        errs.append(f'{s}.ingredients[{i}].note: missing Hindi')
                    n['notes'] += 1
        if len(h.get('steps', [])) != len(r['steps']):
            errs.append(f"{s}: {len(h.get('steps', []))} Hindi steps for {len(r['steps'])}")
        else:
            for i, (a, b) in enumerate(zip(r['steps'], h['steps'])):
                if not DEV.search(b or ''):
                    errs.append(f'{s}.steps[{i}]: missing Hindi')
                elif numbers(a['instruction']) != numbers(b):
                    errs.append(f'{s}.steps[{i}]: numbers differ ({numbers(a["instruction"])} vs {numbers(b)})')
                n['steps'] += 1
    extra = sorted(set(hi) - {r['slug'] for r in recipes})
    if extra:
        errs.append('Hindi for unknown recipes: ' + ', '.join(extra))
    return n, errs, len(recipes)


if __name__ == '__main__':
    n, errs, total = check()
    if '--json' in sys.argv:
        print(json.dumps({'counts': n, 'total': total, 'errors': errs}, ensure_ascii=False))
    else:
        print(f"Hindi: {n['recipes']}/{total} recipes, {n['steps']} steps, {n['ingredients']} ingredients, {n['notes']} notes, {n['fields']} text fields; {len(errs)} problems")
        for e in errs[:50]:
            print('  ' + e)
    sys.exit(1 if errs else 0)
