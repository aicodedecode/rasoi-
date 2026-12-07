import json, re, collections, random
import pick  # re-runs picking; gives BAD, matches, rs
REPO=pick.REPO
picks=json.load(open('picks.json')); ver=json.load(open('verify_cache.json'))
BAD2=re.compile(r'\b\d+\s+\w+\s+recipes\b|की \d+ रेसिपी|street food|food tour|vlog|police bazar',re.I)
rmap={r['slug']:r for r in pick.rs}
out={}; drop=collections.Counter()
for slug,lst in picks.items():
    keep=[]
    for x in lst:
        v=ver.get(x['id'])
        if not v or not v['oembed']: drop['no-oembed']+=1; continue
        if v['embed'].get('blocked'): drop['blocked']+=1; continue
        t=v['oembed']['title']; a=v['oembed']['author'].strip()
        if a!=x['channel']: drop['author-mismatch']+=1; continue
        if pick.BAD.search(t) or BAD2.search(t): drop['bad-title']+=1; continue
        if not pick.matches(rmap[slug],{'title':t,'channel':a}): drop['dish-mismatch']+=1; continue
        keep.append({'id':x['id'],'lang':x['lang'],'channel':a,'title':t,'secs':x['secs'],'verified_at':v['at']})
    order={'hi':0,'en':1}
    keep.sort(key=lambda k: order.get(k['lang'],2))
    out[slug]=keep
doc={'_doc':'One Hindi and one English recipe video per dish where a good one exists (tools/videos.json, see docs/VIDEOS.md). '
            'Picked from YouTube search results, every id checked with YouTube oEmbed (title + channel) on verified_at. '
            'lang: hi / en, or a regional code (bn, ta, te, mr, gu, kn, or) when only a regional-language video was found.',
     'videos':out}
json.dump(doc,open(REPO+'/tools/videos.json','w'),ensure_ascii=False,indent=1)
c=collections.Counter()
for s,o in out.items():
    ls={x['lang'] for x in o}
    c['hi']+= 'hi' in ls; c['en']+= 'en' in ls; c['none']+= not o; c['regional_only']+= bool(o) and not (ls & {'hi','en'})
print('dropped',dict(drop)); print('coverage',dict(c),'of',len(out))
random.seed(7)
for s in random.sample(list(out),14): print(s,'|',[(x['lang'],x['channel'],x['title'][:55]) for x in out[s]])
