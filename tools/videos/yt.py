import urllib.request, urllib.parse, json, re
UA={'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36','Accept-Language':'en-IN,en;q=0.9'}
def get(url,timeout=25):
    with urllib.request.urlopen(urllib.request.Request(url,headers=UA),timeout=timeout) as r: return r.read().decode('utf-8','replace')
def dur(s):
    if not s: return 0
    p=[int(x) for x in s.split(':')]; t=0
    for x in p: t=t*60+x
    return t
def search(q):
    html=get('https://www.youtube.com/results?search_query='+urllib.parse.quote(q)+'&sp=EgIQAQ%253D%253D')  # videos only
    m=re.search(r'var ytInitialData = (\{.*?\});</script>',html,re.S)
    if not m: return []
    d=json.loads(m.group(1)); out=[]
    def walk(o):
        if isinstance(o,dict):
            if 'videoRenderer' in o:
                v=o['videoRenderer']
                out.append({'id':v.get('videoId'),'title':''.join(r.get('text','') for r in v.get('title',{}).get('runs',[])),
                  'channel':''.join(r.get('text','') for r in v.get('ownerText',{}).get('runs',[])),
                  'secs':dur(v.get('lengthText',{}).get('simpleText')),
                  'views':v.get('viewCountText',{}).get('simpleText','')})
                return
            for x in o.values(): walk(x)
        elif isinstance(o,list):
            for x in o: walk(x)
    walk(d); return out
def oembed(vid):
    try: return json.loads(get('https://www.youtube.com/oembed?format=json&url='+urllib.parse.quote('https://www.youtube.com/watch?v='+vid),15))
    except Exception as e: return None
if __name__=='__main__':
    import sys
    for v in search(sys.argv[1])[:8]: print(v)
    print(oembed(search(sys.argv[1])[0]['id']))
