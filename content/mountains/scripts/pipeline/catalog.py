from sel import *
import datetime
TODAY='2026-12-25'
wp=json.load(open('wp.json'))
REG={'Luzon':['Ilocos','Cagayan Valley','Central Luzon','Calabarzon','Mimaropa','Bicol','Cordillera','Metro Manila'],'Visayas':['Western Visayas','Central Visayas','Eastern Visayas','Negros Island'],'Mindanao':['Zamboanga','Northern Mindanao','Davao','Soccsksargen','Caraga','Bangsamoro']}
def grp(r): return next((g for g,v in REG.items() if any(x.lower() in (r or '').lower() for x in v)),None)
# reported closures / hazards found 25 Dec 2026: name -> (status, note, url, as_of)
ST={'kanlaon':('closed','PHIVOLCS raised Kanlaon to Alert Level 3 on 22 December 2026 and called for evacuation within 6 km of the crater.','https://www.gmanetwork.com/news/topstories/regions/1013458/phivolcs-raises-kanlaon-volcano-alert-to-level-3/story/','2026-12-24'),
'mayon':('closed','Active volcano, reported at Alert Level 2 in December 2026. There is a permanent 6 km danger zone.','https://newsinfo.inquirer.net/2261603/4-active-volcanoes-remain-under-close-watch/amp','2026-12'),
'taal':('closed','Volcano Island is a permanent danger zone.','https://33science.com/2026/11/30/volcanoes-in-the-philippines/','2026-11-30'),
'bulusan':('unclear','Active volcano with a permanent 4 km danger zone. Current level not confirmed.','https://en.wikipedia.org/wiki/Mount_Bulusan',None),
'banahaw':('closed','DENR said in Holy Week 2026 that Banahaw and San Cristobal remain off-limits.','https://newsinfo.inquirer.net/2205660/holy-week-2026-illegal-entry-resurfaces-on-mt-banahaw','2026-04'),
'cristobal':('closed','DENR said in Holy Week 2026 that Banahaw and San Cristobal remain off-limits.','https://newsinfo.inquirer.net/2205660/holy-week-2026-illegal-entry-resurfaces-on-mt-banahaw','2026-04'),
'maculot':('closed','Reported closed to climbing while rehabilitation continues.','https://www.philippinescompass.com/mount-maculot-cuenca-2026-closure-guide-alternatives/','2026-08'),
'talinis':('closed','Valencia closed every trail within its borders from 1 November 2026, with no reopening date.','https://newsinfo.inquirer.net/2331261/negros-town-shuts-trails-to-protect-mt-talinis','2026-11'),
'pico de loro':('unclear','Closed from 21 August to 12 September 2026. No reopening report found.','https://www.manilatimes.net/2026/08/26/regions/mt-pico-de-loro-in-cavite-temporarily-closed-to-hikers/2411711','2026-08-26'),
'makiling':('unclear','A landslide closure was reported in late 2026. The Santo Tomas crossing is discouraged.','https://makiling.center/landslide-at-mt-makiling/','2026-09'),
'kabunian':('unclear','Bakun halted trekking after a forest fire in April 2026. No reopening report found.','https://www.philstar.com/nation/2026/04/06/2518967/forest-fire-shuts-trekking-benguet-mountain','2026-04-06'),
'matutum':('unclear','A past suspension was reported and no reopening notice was found.','https://www.pna.gov.ph/articles/1134581',None),
'mandalagan':('unclear','Trekking at nearby Tinagong Dagat closed on 16 February 2026, with no reopening date reported.','https://www.untvnews.com/news/denr-trekking-in-tinagong-dagat-is-available-until-feb-15-2026','2026-02')}
packs=json.load(open('packs.json'));pk_={p['osm_peak']:p for p in packs}
HAVE={'Mount Batulao':'batulao','Mount Pulag':'pulag','Mount Ulap Summit':'ulap'}
SP={};left=[]
for s in specs:
    if any(f in s['title'] for f in FOREIGN) or re.search('Falls|seven lakes',s['title']): continue
    m=sm(s)
    (SP.setdefault(m[0],[]) if m else left).append(s)
def num(v):
    m=re.match(r'\s*([\d,.]+)',v or '');
    try: return round(float(m[1].replace(',',''))) if m else None
    except ValueError: return None
C=[]
def pubf(s):
    t=s['time'] or '';h=re.search(r'(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*(?:hours|hrs|h\b)',t);d=re.search(r'(\d(?:\.\d)?(?:\s*-\s*\d)?)\s*days?\b',t)
    return dict(title=s['title'],url=s['url'],date=s['date'],hours_to_summit='-'.join(x for x in h.groups() if x) if h else None,days=d and re.sub(r'\s','',d[1]),difficulty_of_9=int(s['diff'][0]) if s['diff'] else None,jump_off_text=(s['jump'] or None) and s['jump'][:90])
def add(name,x,y,ele,src,alt=(),specs_=(),pid=None,prov=None):
    pl=place(x,y) if x else {}
    st=next((v for k,v in ST.items() if re.search(r'\b'+k+r'\b',norm(name))),None)
    if norm(name)=='banahaw de lucban': st=None
    pub=[pubf(s) for s in specs_]
    if st is None and any('[CLOSED]' in s['title'] for s in specs_): st=('unclear','Marked closed by Pinoy Mountaineer; the current status is not confirmed.',specs_[0]['url'],None)
    reg=pl.get('3');C.append(dict(name=name,alt_names=sorted(alt),latitude=y,longitude=x,elevation_m=ele,province=pl.get('4') or prov,municipality=pl.get('6') or pl.get('5'),region=reg,island_group=grp(reg),level='trail' if pid else 'facts' if pub else 'listed',destination_id=pid,status=st[0] if st else 'not_confirmed',status_note=st and st[1],status_source=st and st[2],status_as_of=st and st[3],published=pub,sources=src))
for i,(n,x,y,t) in PN.items():
    e=num(t.get('ele'));p=pk_.get(i);pid=p['id'] if p else HAVE.get(n) if i in SP and n in HAVE else None
    if not(pid or i in SP or i in pk or t.get('wikipedia') or e is None or e>=200): continue
    if place(x,y)=={}: continue
    if p: e=p['elevation_m']
    add(t.get('name:en') or n,x,y,e,[f'https://www.openstreetmap.org/node/{i}'],{v for k,v in t.items() if k in('name','alt_name','old_name','name:tl') for v in v.split(';')}-{t.get('name:en') or n},SP.get(i,()),pid)
g=defaultdict(list)
for c in C: g[(int(c['latitude']*10),int(c['longitude']*10))].append(c)
def near_(x,y,nm):
    b=None
    for a in range(-1,2):
        for q in range(-1,2):
            for c in g.get((int(y*10)+a,int(x*10)+q),()):
                d=dist((x,y),(c['longitude'],c['latitude']))
                if d<300 or (d<8000 and norm(nm) in {norm(z) for z in [c['name'],*c['alt_names']]}):
                    if b is None or d<b[0]: b=(d,c)
    return b and b[1]
nadd=0
for w in wp:
    if not w['name']: continue
    url='https://en.wikipedia.org/wiki/List_of_mountains_in_the_Philippines'
    ms=[s for s in left if norm(w['name']) in {norm(z) for z in re.split(r'[/:–]| via | in ',re.sub(r'\(.*?\)|\[.*?\]','',s['title']))} and (not w['prov'] or any(norm(q) in norm(s['title']+s['place']+(s['jump'] or '')) for q in re.split(r'[,/]',w['prov']) if norm(q)) or (s['ll'] and w['lat'] and dist((s['ll'][1],s['ll'][0]),(w['lon'],w['lat']))<15000))]
    c=near_(w['lon'],w['lat'],w['name']) if w['lat'] else None
    if c:
        c['sources'].append(url);c['elevation_m']=c['elevation_m'] or (w['ele'] and round(w['ele']))
        if ms and not c['published']: c['published']=[pubf(s) for s in ms];c['level']='facts' if c['level']=='listed' else c['level'];left=[s for s in left if s not in ms]
        continue
    if not w['lat'] and any(norm(w['name'])==norm(c['name']) and (c['province'] or '#') in (w['prov'] or '') for c in C): continue
    add(w['name'],w['lon'],w['lat'],w['ele'] and round(w['ele']),[url],(),ms,None,w['prov']);left=[s for s in left if s not in ms];nadd+=1
for s in left:
    nm=re.sub(r'\s*[\(\[].*|/.*| in .*| Traverse.*','',s['title']).strip()
    if any(norm(nm)==norm(c['name']) and c['published'] and dist((c['longitude'] or 0,c['latitude'] or 0),((s['ll'] or [0,0])[1],(s['ll'] or [0,0])[0]))<2e4 for c in C if c['latitude'] and s['ll']): continue
    ll=s['ll'];add(nm,ll and ll[1],ll and ll[0],s['ele'],[s['url']],(),[s],None,(s['place'].split(',')[-1].strip().split(' Major')[0].split(' Jump')[0].split(' Entry')[0])[:40])
seen=defaultdict(int);import unicodedata
def slug(s): return re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip('-') or 'peak'
for c in sorted(C,key=lambda c:({'trail':0,'facts':1,'listed':2}[c['level']],c['name'],c['latitude'] or 0)):
    k=slug(re.sub(r'^(Mount|Mt\.?) ','',c['name']));k2=k
    if k in seen: k2=f"{k}-{slug(c['province'] or '')}" if c['province'] else k+'-2'
    while k2 in seen: k2+='-x'
    seen[k]+=1;seen[k2]+=1;c['id']=k2
C.sort(key=lambda c:c['id']);C=[{'id':c.pop('id'),**c} for c in C];json.dump(C,open('catalog.json','w'),ensure_ascii=False,indent=1)
from collections import Counter
print(len(C),Counter(c['level'] for c in C),'status',Counter(c['status'] for c in C),'wp-only',nadd,'no coords',sum(not c['latitude'] for c in C),'no ele',sum(not c['elevation_m'] for c in C),'no prov',sum(not c['province'] for c in C))
print('islands',Counter(c['island_group'] for c in C),{c['region'] for c in C if not c['island_group']})
print([ (c['name'],c['status']) for c in C if c['status'] !='not_confirmed']);print('packs linked',sum(1 for c in C if c['destination_id']),'of',len(packs)+3)
print('no-coord facts',[c['name'] for c in C if c['published'] and not c['latitude']])
