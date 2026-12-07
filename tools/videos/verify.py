import json, os, time, re, urllib.request
from concurrent.futures import ThreadPoolExecutor
import yt
V='verify_cache.json'
cache=json.load(open(V)) if os.path.exists(V) else {}
picks=json.load(open('picks.json'))
ids=[x['id'] for o in picks.values() for x in o]
todo=[i for i in dict.fromkeys(ids) if i not in cache]
print('todo',len(todo))
t0=time.time()
def one(vid):
    if time.time()-t0>95: return vid,None
    oe=yt.oembed(vid)
    emb=None
    try:
        h=yt.get('https://www.youtube-nocookie.com/embed/'+vid,20)
        m=re.search(r'"playabilityStatus":\{"status":"([A-Z_]+)"',h)
        emb={'status':m.group(1) if m else 'UNKNOWN','blocked':bool(re.search(r'"status":"(?:UNPLAYABLE|ERROR|LOGIN_REQUIRED)"',h))}
    except Exception as e: emb={'status':'FETCH_ERROR:'+str(e)[:40],'blocked':None}
    return vid,{'oembed':{'title':oe.get('title'),'author':oe.get('author_name')} if oe else None,'embed':emb,'at':time.strftime('%Y-%m-%d')}
with ThreadPoolExecutor(8) as ex:
    for vid,res in ex.map(one,todo):
        if res: cache[vid]=res
json.dump(cache,open(V,'w'),ensure_ascii=False)
print('verified',len(cache),'of',len(set(ids)))
