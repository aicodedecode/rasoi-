#!/usr/bin/env python3
"""Build tools/recipes_hi.json: the Hindi text of every recipe, kept in step with tools/recipes.json.

    python3 tools/make_hindi.py --draft work/hindi/mt_cache.json   # one-time generation (v3.6.0)
    python3 tools/make_hindi.py                                    # re-apply glossaries + reviewed lines to the existing file
    python3 tools/check_hindi.py                                   # parity check (also run by tests/hindi.test.js)

Sources, in order of precedence (see docs/HINDI.md):
  1. tools/hindi/reviewed.json   lines read and rewritten by hand, keyed by slug -> field / step index
  2. tools/hindi/names.txt       every ingredient name (hand-written)
     tools/hindi/notes.txt       every ingredient note (hand-written)
     tools/hindi/cuisines.txt    cuisine names (hand-written)
  3. long text (description, steps, tips, substitutions, advance prep): a machine draft, then cooking post-edits
     (post_edit() below: everyday kitchen words, one spoon/cup vocabulary, Hindi full stops, "vegan" kept as वीगन).
Without --draft, long text already in tools/recipes_hi.json is kept as it is (hand edits there survive), and only
missing fields are reported.
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T = os.path.join(ROOT, 'tools')


def table(name):
    out = {}
    with open(os.path.join(T, 'hindi', name), encoding='utf-8') as f:
        for line in f:
            line = line.rstrip('\n')
            if not line or line.startswith('#') or '|' not in line:
                continue
            en, hi = line.split('|', 1)
            out[en] = hi
    return out


# ---------------------------------------------------------------- post-edits on machine-drafted long text
WORD = [  # (pattern, replacement): plain everyday kitchen Hindi instead of bookish or literal words
    (r'टेबल\s?स्पून', 'बड़ा चम्मच'), (r'टी\s?स्पून', 'छोटा चम्मच'), (r'छोटी चम्मच', 'छोटा चम्मच'), (r'बड़ी चम्मच', 'बड़ा चम्मच'),
    (r'मिनिट', 'मिनट'), (r'आंच', 'आँच'), (r'धनियां', 'धनिया'), (r'धनिए के पत्ते', 'हरा धनिया'), (r'धनिया पत्ती', 'हरा धनिया'),
    (r'हरी प्याज़?', 'हरा प्याज़'), (r'वसंत के प्याज़?', 'हरा प्याज़'), (r'सु[अ]र का मा[ँं]स', 'पोर्क'),
    (r'का प्रयोग करें', 'इस्तेमाल करें'), (r'का उपयोग करें', 'इस्तेमाल करें'), (r'प्रयोग करें', 'इस्तेमाल करें'), (r'उपयोग करें', 'इस्तेमाल करें'),
    (r'का प्रयोग', 'का इस्तेमाल'), (r'का उपयोग', 'का इस्तेमाल'),
    (r'प्रत्येक', 'हर'), (r'शैली', 'स्टाइल'), (r'निःशुल्क', 'मुफ़्त'), (r'शीतकालीन', 'सर्दियों का'),
    (r'किण्वित होने', 'फ़र्मेंट होने'), (r'किण्वन', 'ख़मीर उठना'), (r'किण्वित', 'फ़र्मेंटेड'),
    (r'त्याग दें', 'निकाल दें'), (r'त्यागें', 'निकाल दें'), (r'फेंक दें', 'निकाल दें'), (r'फेंको', 'निकाल दें'),
    (r'टॉस करें', 'उलट-पलटकर मिलाएँ'), (r'आराम करो', 'ढककर रख दें'), (r'(\d+\s*(?:मिनट|घंटे?))\s*आराम करें', r'\1 ढककर रखें'),
    (r'आराम करें', 'ढककर रखें'), (r'गेंदों', 'गोलों'), (r'गेंद', 'गोला'),
    (r'पूर्ण वसा वाल[ाेी]', 'फुल क्रीम'), (r'पूर्ण वसायुक्त', 'फुल क्रीम'), (r'पूर्ण वसा', 'फुल क्रीम'),
    (r'मैदान', 'पिसा हुआ'), (r'ऐश लौकी', 'पेठा'),
    # informal -िये / -ो imperatives -> the polite -ें form used everywhere else
    (r'लीजि(?:ये|ए)', 'लें'), (r'दीजि(?:ये|ए)', 'दें'), (r'कीजि(?:ये|ए)', 'करें'), (r'तड़काइ(?:ये|ए)', 'तड़काएँ'), (r'भूनि(?:ये|ए)', 'भूनें'),
    (r'डालि(?:ये|ए)', 'डालें'), (r'मिलाइ(?:ये|ए)', 'मिलाएँ'), (r'पकाइ(?:ये|ए)', 'पकाएँ'), (r'रखि(?:ये|ए)', 'रखें'), (r'निकालि(?:ये|ए)', 'निकालें'),
    (r'([\u0900-\u097F]+)ाइ(?:ये|ए)(?![\u0900-\u097F])', r'\1ाएँ'),
    (r'([\u0900-\u097F]+)ाओ(?![\u0900-\u097F])', r'\1ाएँ'),
    (r'ग्लूटेन[- ]मुक्त', 'ग्लूटेन-फ़्री'), (r'अधिकांश', 'ज़्यादातर'), (r'(?<![\u0900-\u097F])यदि(?![\u0900-\u097F])', 'अगर'),
    (r'के स्थान पर', 'की जगह'), (r'(?<![\u0900-\u097F])अधिक(?![\u0900-\u097F])', 'ज़्यादा'), (r'(?<![\u0900-\u097F])केवल(?![\u0900-\u097F])', 'सिर्फ़'),
    (r'(?<![\u0900-\u097F])करो(?![\u0900-\u097F])', 'करें'), (r'(?<![\u0900-\u097F])रखो(?![\u0900-\u097F])', 'रखें'),
    (r'(?<![\u0900-\u097F])डालो(?![\u0900-\u097F])', 'डालें'),
    # literal renderings of kitchen English
    (r'रद्द करना', 'अलग रख दें'), (r'(?<=। )दोहराना(?=।|$)', 'बाकी भी ऐसे ही बनाएँ'), (r'^दोहराना', 'बाकी भी ऐसे ही बनाएँ'), (r'दोहराना।', 'बाकी भी ऐसे ही बनाएँ।'),
    (r'संस्करण', 'वर्ज़न'), (r'फ़र्मेंटेड करें', 'ख़मीर उठने दें'), (r'फ़र्मेंटेड होने दें', 'ख़मीर उठने दें'), (r'फ़र्मेंट होने दें', 'ख़मीर उठने दें'),
    (r'([\u0900-\u097F]+(?: [\u0900-\u097F]+)?) (?:से|के साथ) समाप्त करें', r'आख़िर में \1 डालें'),
    (r'([\u0900-\u097F]+(?: [\u0900-\u097F]+)?) डालकर (?:ख़त्म|खत्म|समाप्त) करें', r'आख़िर में \1 डालें'),
    (r'के साथ समाप्त (?:हुआ|किया गया|किया जाता है)', 'डालकर तैयार'), (r'से समाप्त (?:हुआ|किया गया|किया जाता है)', 'डालकर तैयार'),
    (r'नमक की जा[ँं]च करें', 'नमक चख लें'), (r'समायोजित', 'ठीक'), (r'भाप लें', 'भाप में पकने दें'), (r'उदारतापूर्वक', 'खुलकर'),
    (r'क्रम्बल किया हुआ', 'मसला हुआ'), (r'को अच्छे से कोट करें', 'पर अच्छी तरह लगाएँ'), (r'कोट करें', 'लपेट दें'),
    (r'(धीमी आ[ँं]च पर) धीमी आ[ँं]च पर', r'\1'), (r'आराम दें', 'ढककर रख दें'), (r'(?<![\u0900-\u097F])हर को', 'हर एक को'),
    (r'हल्का जलने', 'हल्का काला होने'), (r'जल न जाएँ', 'जगह-जगह काले न पड़ जाएँ'), (r'फैंटा', 'फेंटा'),
    (r'(?:ढककर ){2,}', 'ढककर '), (r'सू[अ]र (?:का|के|की) मा[ँं]स', 'पोर्क'),
    (r'(?:सरसों के (?:दाने|बीज)|राई) (?:छिड़कें|फोड़ें|तड़काएँ|तड़काएं)', 'राई चटकाएँ'), (r'सरसों के (?:दाने|बीज)', 'राई'),
    (r'मत ([\u0900-\u097F]+)ाओ', r'न \1ाएँ'), (r'वाष्पित', 'सूख'),
    (r'(?:^|(?<=[।/] ))कोई ([^?:।]{1,30}?) नहीं([?:])', r'\1 नहीं है\2'),
]
END = r'(?=[\s।,;:!?)"”’]|$)'


def post_edit(en, hi):
    s = hi.strip()
    s = re.sub(r'^\s*-\s*', '', s)                 # stray leading dash
    s = re.sub(r'[.।]\s*-\s*', '। ', s)            # ". - " joiner the draft adds
    s = re.sub(r'(?<![\d/])1/2(?![\d/])', '½', s)
    s = re.sub(r'(?<![\d/])1/4(?![\d/])', '¼', s)
    s = re.sub(r'(?<![\d/])3/4(?![\d/])', '¾', s)
    s = s.replace('टेबल-स्पून', 'बड़ा चम्मच')
    for frac, word in (('½', 'आधा'), ('¼', 'चौथाई')):
        if frac + ' cup' in en:
            s = s.replace(word + ' कप', frac + ' कप')
    for a, b in WORD:
        s = re.sub(a, b, s)
    s = re.sub(r'एं' + END, 'एँ', s)               # one spelling: पकाएँ, मिलाएँ
    # sentence ends: Devanagari full stop, but keep decimals (2.5) and abbreviations in Latin text
    s = re.sub(r'(?<=[\u0900-\u097F)\]"”’])\s*\.(?=\s|$)', '।', s)
    s = re.sub(r'।\s*।', '।', s)
    s = re.sub(r'\s+([।,;:])', r'\1', s)
    s = re.sub(r'\s{2,}', ' ', s).strip()
    # chilli "heat" is तीखापन, not गर्मी (summer stays गर्मी)
    if re.search(r'\bheat\b', en) and not re.search(r'summer', en, re.I):
        s = re.sub(r'कम गर्मी', 'कम तीखा', s)
        s = re.sub(r'अत्यधिक गर्मी', 'ज़्यादा तीखेपन', s)
        s = re.sub(r'गर्मी (के|का|की|में|से)', r'तीखेपन \1', s)
    # a bare "N चम्मच" in a step that only measures in teaspoons is a छोटा चम्मच
    if re.search(r'\btsp\b', en) and not re.search(r'\btbsp\b', en):
        s = re.sub(r'(\d|[¼½¾⅓⅔])(\s)चम्मच', r'\1\2छोटा चम्मच', s)
    # cooker steps keep the cooker
    if re.search(r'pressure[- ]cook', en, re.I) and 'कुकर' not in s and 'प्रेशर कुक' not in s:
        s = re.sub(r'सीटी आने तक पकाएँ', 'सीटी आने तक कुकर में पकाएँ', s, count=1)
        if 'कुकर' not in s:
            s = re.sub(r'पकाएँ', 'कुकर में पकाएँ', s, count=1)
    # "vegan" is never शाकाहारी (that means vegetarian)
    if re.search(r'\bvegan\b', en, re.I) and 'वीगन' not in s:
        s = s.replace('शाकाहारी', 'वीगन')
    if s and en.rstrip().endswith('.') and not s.endswith(('।', '?', '!', ')', '"', '”')):
        s += '।'
    return s


def numbers(s):
    """Digits and vulgar fractions in a string, as a sorted list (the check compares English and Hindi)."""
    return sorted(re.findall(r'\d+(?:\.\d+)?|[¼½¾⅓⅔]', s))


def main():
    args = sys.argv[1:]
    draft = {}
    if '--draft' in args:
        with open(args[args.index('--draft') + 1], encoding='utf-8') as f:
            draft = json.load(f)
    with open(os.path.join(T, 'recipes.json'), encoding='utf-8') as f:
        recipes = json.load(f)['recipes']
    out_file = os.path.join(T, 'recipes_hi.json')
    old = {}
    if os.path.exists(out_file):
        with open(out_file, encoding='utf-8') as f:
            old = json.load(f).get('recipes', {})
    reviewed = {}
    rf = os.path.join(T, 'hindi', 'reviewed.json')
    if os.path.exists(rf):
        with open(rf, encoding='utf-8') as f:
            reviewed = json.load(f)
    names, notes, cuisines = table('names.txt'), table('notes.txt'), table('cuisines.txt')

    missing = []

    def long_text(slug, field, en, prev):
        if not en:
            return ''
        if en in draft:
            return post_edit(en, draft[en])
        if prev:
            return prev
        missing.append(f'{slug}.{field}')
        return ''

    res = {}
    for r in recipes:
        slug = r['slug']
        o = old.get(slug, {})
        rv = reviewed.get(slug, {})
        h = {'title': r['title_hi'], 'cuisine': cuisines.get(r['cuisine'], r['cuisine'])}
        for k in ('description', 'advance_prep', 'serving_tips'):
            h[k] = long_text(slug, k, r.get(k) or '', o.get(k))
        subs = [x for x in (r.get('substitutions') or '').split('\n')]
        osubs = (o.get('substitutions') or '').split('\n')
        h['substitutions'] = '\n'.join(long_text(slug, f'substitutions[{i}]', x, osubs[i] if i < len(osubs) else '') for i, x in enumerate(subs)) if any(subs) else ''
        h['ingredients'] = []
        for i in r['ingredients']:
            nm = names.get(i['name'])
            if nm is None:
                missing.append(f"{slug}.ingredient name '{i['name']}' (add it to tools/hindi/names.txt)")
            nt = notes.get(i['note'], '') if i['note'] else ''
            if i['note'] and not nt:
                missing.append(f"{slug}.ingredient note '{i['note']}' (add it to tools/hindi/notes.txt)")
            h['ingredients'].append({'name': nm or '', 'note': nt})
        osteps = o.get('steps', [])
        h['steps'] = [long_text(slug, f'steps[{n}]', s['instruction'], osteps[n] if n < len(osteps) else '') for n, s in enumerate(r['steps'])]
        # hand-reviewed lines win
        for k, v in rv.items():
            if k == 'steps':
                for n, t in v.items():
                    h['steps'][int(n)] = t
            elif k == 'ingredients':
                for n, t in v.items():
                    h['ingredients'][int(n)].update(t)
            else:
                h[k] = v
        res[slug] = h
    doc = {'_doc': 'Hindi text of every recipe, keyed by slug; ingredients and steps in the same order as tools/recipes.json. '
                   'Generated by tools/make_hindi.py, checked by tools/check_hindi.py. Hand edits here are kept on the next run without --draft.',
           'recipes': res}
    with open(out_file, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(f'wrote {out_file}: {len(res)} recipes')
    if missing:
        print(f'{len(missing)} missing:', *missing[:40], sep='\n  ')
        sys.exit(1)


if __name__ == '__main__':
    main()
