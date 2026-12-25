from match import *
br=[(n,shapely.from_wkb(w)) for l,n,t,w in pickle.load(open('brgy.pkl','rb')) if l=='10'];bt=shapely.STRtree([g for _,g in br])
def brgy(x,y):
    r=[br[i][0] for i in bt.query(shapely.Point(x,y),predicate='intersects')];return r[0] if r else None
specs=json.load(open('specs.json'));cand=json.load(open('cand.json'))
FOREIGN=('Fuji','Kinabalu','Nantai')
pk={}
for o in cand: pk.setdefault(o['peak'],[]).append(o)
PN={i:(t['name'],x,y,t) for i,x,y,t,ts in peaks}
def alts(t): return {norm(v) for k,v in t.items() if k in('name','name:en','alt_name','old_name','loc_name','name:tl','name:fil','name:ceb') for v in v.split(';')}
ALIAS=[('Madjaas','Mount Madja-as'),('Malipunyo','Mount Malepunyo'),('Manabu Peak','Mount Manabu'),('Mayapay','Mount Mayapay'),('Kalawitan','Mount Kalawitan'),('Kapugan','Mount Kappugan'),('Tarak Ridge','Tarak Peak'),('Cristobal','Mount San Cristobal'),('Sicapoo','Mount Sicapoo')]
_n={}
for i,(n,x,y,t) in PN.items(): _n.setdefault(norm(n),[]).append(i)
def sm(s):   # OSM peaks for a published hike
    for a,n in ALIAS:
        if a in s['title']: return [i for i,v in PN.items() if v[0]==n][:1]
    if 'Batolusong' in s['title']: return []
    r=sm_(s)
    if not r and not s['ll']:            # one peak in the whole country has this name
        k=_n.get(norm(re.split('[/,–]| in |Traverse',re.sub(r'\(.*?\)|\[.*?\]','',s['title']))[0]),[])
        if len(k)==1 and len(norm(s['title']))>4: return k
    return r
def sm_(s):
    if any(f in s['title'] for f in FOREIGN): return []
    ns={norm(x) for x in re.split(r'[/:–]| via | and | in |\bTraverse\b',re.sub(r'\(.*?\)|\[.*?\]','',s['title']))}-{''}
    r=[]
    for i,(n,x,y,t) in PN.items():
        if alts(t)&ns:
            d=dist((x,y),(s['ll'][1],s['ll'][0])) if s['ll'] else None
            pl=place(x,y);txt=norm(s['title']+' '+s['place']+' '+(s['jump'] or ''))
            okp=any(norm(v or '#') and norm(v or '#') in txt for v in pl.values())
            if (d is not None and d<15000) or okp: r.append((d if d is not None else 9e4,i))
    return [i for _,i in sorted(r)]
if __name__=='__main__':
    M={};un=[]
    for s in specs:
        m=sm(s)
        if m: M.setdefault(m[0],[]).append(s)
        else: un.append(s['title'])
    print('specs matched',sum(map(len,M.values())),'peaks',len(M));print('UNMATCHED',un)
    g=lambda o:sum(o['ev'].get(k,0) for k in('rel','name','sac'))
    for i,ss in sorted(M.items(),key=lambda k:PN[k[0]][0]):
        js=norm(' '.join((s['jump'] or '') for s in ss))
        print('#',PN[i][0],PN[i][3].get('ele'),'PM',ss[0]['ele'],[ (s['time'] or '-')[-24:] for s in ss],'JUMP',js[:60])
        for o in pk.get(i,[]):
            e=o['nodes'][0];b=brgy(*xy[e]);o['b']=b
            print('    ',o['len'],round(g(o),2),o['head'],o['names'][:2],b,'** JUMP MATCH' if b and norm(b) and norm(b) in js else '','seg',o['maxseg'])
