# Fetch YouTube search results for every recipe (cached in search_cache.json). Run repeatedly until done.
import json, os, time, re
from concurrent.futures import ThreadPoolExecutor
import yt
import os as _os
REPO=_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))
C='search_cache.json'
cache=json.load(open(C)) if os.path.exists(C) else {}
rs=json.load(open(REPO+'/tools/recipes.json'))['recipes']
def core(t): return re.sub(r'\s*\(.*?\)','',t).strip()
qs=[]
for r in rs:
    qs.append(core(r['title'])+' recipe in hindi')
    qs.append(core(r['title'])+' recipe')
todo=[q for q in dict.fromkeys(qs) if q not in cache]
print('todo',len(todo))
t0=time.time()
def one(q):
    if time.time()-t0>95: return q,None
    try: return q,yt.search(q)
    except Exception as e: return q,None
with ThreadPoolExecutor(8) as ex:
    for q,res in ex.map(one,todo):
        if res: cache[q]=res
json.dump(cache,open(C,'w'),ensure_ascii=False)
print('cached',len(cache),'of',len(set(qs)))
