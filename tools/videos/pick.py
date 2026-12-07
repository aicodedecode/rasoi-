import json, re, difflib, collections
import os as _os
REPO=_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))))
cache=json.load(open('search_cache.json'))
rs=json.load(open(REPO+'/tools/recipes.json'))['recipes']
HI={'NishaMadhulika':10,"Kabita's Kitchen":10,'Chef Ranveer Brar':10,'CookwithParul':10,'Your Food Lab':10,'Sanjeev Kapoor Khazana':9,'Kunal Kapur':9,
    'bharatzkitchen HINDI':8,'Hebbars Kitchen Hindi':9,'CookingShooking Hindi':8,'Masala Kitchen':8,'Ajay Chopra':7,'Shyam Rasoi':6,"Kanak's Kitchen Hindi":8,
    'Atanur Rannaghar Hindi':7,"Chef Bhupi's kitchen":6,'Bhargain ka Chef':6,"Sarita's Kitchen":6,'Kerala Flavor in Hindi':7,'Papa Mummy Kitchen - Marwadi':6,
    'Papa Mummy Kitchen - Specials':6,'Ruby Ka Kitchen':5,'Swaad Anusaar':6,"Shruti's Cooking channel":5,'Ashus Delicacies':5,'Sonia Barton':5,'Pihus Cookbook':5,
    'Chef Aman Bisaria':5,'MasterChef Pankaj Bhadouria':9,'Cook With Fem':5,'Yum Tadka Punjabi Cooking':5,'Cook at home with Nidhi Mehta':5,'Kashmiri Zaika':5}
EN={'Hebbars Kitchen':10,'Get Curried':9,'Bong Eats':10,'Rajshri Food':9,'Spice Eats':8,'Cookd':8,'HomeCookingShow':8,"Kanak's Kitchen":8,'Skinny Recipes':6,
    'CookingShooking':8,'Foods and Flavors':6,'Food with Chetna':6,'Archana\'s Kitchen':9,"Swasthi's Recipes":9,'Vahchef - VahRehVah':8,
    'Naga Kitchen':6,'Khasi Kitchen':6,'Authentic Kerala':6,"Sarita's Goan Recipes":6,'Florency Dias':6,'Smita Deo':5,'Madhura Recipe':7}
REG={'Vismai Food':'te','Atanur Rannaghar':'bn','Bristi Home Kitchen':'bn','Banglar Rannaghor':'bn','Madras Samayal':'ta',"Venkatesh Bhat's Idhayam Thotta Samayal":'ta',
     'Dindigul Food Court':'ta','Chef Deena’s Kitchen':'ta','Amma Chethi Vanta':'te','MadhurasRecipe Marathi':'mr','Ruchkar Mejwani':'mr',
     'Nehas Cook Book - Gujarati':'gu',"Sheetal's Kitchen - Gujarati":'gu','Rekha Aduge':'kn',"Lata's Odia kitchen":'or','Gujju Ben na Nasta':'gu'}
NO={'Food Fusion','Shaan Geo','Cook with Lubna','The Quint','EPIC TV','With Wendy and Shannon','Colour Talkies','BaBa Food RRC'}
STOP={'recipe','ki','ka','ke','di','da','with','and','the','nu','ni','wale','wali','style','a','of','in','no','na','ni'}
BAD=re.compile(r'#shorts|\bshorts\b|compilation|top \d+|\b\d+ (?:easy |best |quick )?recipes\b|mukbang|asmr|eating|challenge|vlog|review|tasting|reaction|street food|food tour|\bthali\b(?!.*recipe)',re.I)
DEV=re.compile(r'[\u0900-\u097F]')
def toks(s): return [w for w in re.findall(r'[a-z0-9]+',s.lower()) if w not in STOP]
def fuzzy_in(w,tt):
    for t in tt:
        if t==w: return True
        if len(w)>=4 and len(t)>=4 and difflib.SequenceMatcher(None,w,t).ratio()>=0.8: return True
    return False
MEAT={'beef':'beef','pork':'pork','chicken':'chicken','mutton':'mutton','fish':'fish','prawn':'prawn','prawns':'prawn','egg':'egg','eggs':'egg','keema':'mutton','gosht':'mutton','murgh':'chicken','machli':'fish','maach':'fish','jhinga':'prawn'}
def meats(s): return {MEAT[w] for w in re.findall(r'[a-z]+',s.lower()) if w in MEAT}
def matches(r,v):
    if re.search(r'[\u0400-\u04FF\u0600-\u06FF\u4E00-\u9FFF]',v['title']+v['channel']): return False   # Cyrillic, Arabic script, CJK titles: not our dish
    rtext=(r['title']+' '+r['slug']+' '+' '.join(i['name'] for i in r['ingredients'])).lower()
    vm=meats(v['title'])
    if 'beef' in vm or (vm - meats(rtext)) - ({'egg'} if 'egg' in rtext else set()): return False
    vt=toks(v['title'])
    ct0=toks(re.sub(r'\s*\(.*?\)','',r['title']))
    if len(ct0)==1 and len(ct0[0])<=4:   # "Zan", "Bai": only with the cuisine or region named too
        ctx=set(toks(r.get('cuisine') or ''))|{'mizo','mizoram','naga','nagaland','arunachal','arunachali','manipuri','manipur','sikkim','sikkimese','khasi','tripura','assam','assamese','meghalaya','bengali','kerala','tamil','goan','konkani'}
        if ct0[0] not in vt or not (ctx & set(vt)): return False
    core=re.sub(r'\s*\(.*?\)','',r['title']); alt=re.findall(r'\((.*?)\)',r['title'])
    ct=toks(core)
    if ct and sum(fuzzy_in(w,vt) for w in ct)/len(ct)>=0.67: return True
    for a in alt:
        at=toks(a)
        if at and all(fuzzy_in(w,vt) for w in at): return True
    hi=re.sub(r'\s*\(.*?\)','',r.get('title_hi') or '').strip()
    if hi and len(hi)>=3 and hi.replace('़','') in v['title'].replace('़',''): return True
    return False
def lang_of(v):
    ch=v['channel'].strip()
    if ch in NO: return None
    if ch in HI: return 'hi'
    if ch in EN: return 'en'
    if ch in REG: return REG[ch]
    if DEV.search(v['title']) or re.search(r'\bhindi\b',v['title'],re.I): return 'hi'
    return 'en?'
def score(v,rank,want):
    ch=v['channel'].strip(); l=lang_of(v)
    base={'hi':HI,'en':EN}.get(want,{}).get(ch)
    if base is None:
        if l==want: base=3
        elif want=='en' and l=='en?': base=1
        elif want=='reg' and l in REG.values(): base=4
        else: return None
    s=base-rank*0.4
    if re.search(r'recipe|how to make|बनाने|बनाएं|banane|विधि|recipe',v['title'],re.I): s+=1
    return s
def ok(v): return v.get('id') and 60<=v['secs']<=45*60 and not BAD.search(v['title'])
picks={}
for r in rs:
    core=re.sub(r'\s*\(.*?\)','',r['title']).strip()
    A=[v for v in cache.get(core+' recipe in hindi',[])][:12]; B=[v for v in cache.get(core+' recipe',[])][:12]
    out=[]
    for want,lists in (('hi',[A,B]),('en',[B,A])):
        best=None
        for li in lists:
            for rank,v in enumerate(li):
                if not ok(v) or not matches(r,v) or any(o['id']==v['id'] for o in out): continue
                s=score(v,rank,want)
                if s is not None and (best is None or s>best[0]): best=(s,v)
        if best: out.append({'id':best[1]['id'],'lang':want,'channel':best[1]['channel'].strip(),'title':best[1]['title'],'secs':best[1]['secs']})
    if not out:
        for li in (B,A):
            for rank,v in enumerate(li):
                if ok(v) and matches(r,v) and lang_of(v) in REG.values():
                    out.append({'id':v['id'],'lang':lang_of(v),'channel':v['channel'].strip(),'title':v['title'],'secs':v['secs']}); break
            if out: break
    picks[r['slug']]=out
json.dump(picks,open('picks.json','w'),ensure_ascii=False,indent=1)
c=collections.Counter()
for s,o in picks.items():
    ls={x['lang'] for x in o}; c['hi' if 'hi' in ls else 'nohi']+=1; c['en' if 'en' in ls else 'noen']+=1; c['none' if not o else 'some']+=1
print(c)
