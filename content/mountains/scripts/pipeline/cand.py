from match import *
RN={i:(t,m) for i,t,m,ts in rels if t.get('name')}
specs=json.load(open('specs.json'))
def tagev(w):
    h,t,p,ts=ways[w];n=(t.get('name') or '')
    if any(r in RN for r in relw.get(w,())): return 'rel'
    if re.search(r'trail|traverse|mt\.?|mount|bundok|camp|summit|peak',n,re.I): return 'name'
    if t.get('sac_scale') or t.get('trail_visibility'): return 'sac'
    return h=='track' and 'track' or 'path'
W={'rel':1,'name':1,'sac':1.05,'path':1.4,'track':1.5}
EV={w:tagev(w) for w in {w for v in adj.values() for _,_,w in v}}
def dw(src,limit=30000,only=None):
    D={src:0};P={};L={src:0};q=[(0,src)]
    while q:
        d,n=heapq.heappop(q)
        if d>D[n]: continue
        if L[n]>limit: continue
        if (n in road or n in heads) and n!=src and L[n]>300 and only is None: continue
        for m,l,w in adj[n]:
            if only and w not in only: continue
            c=d+l*W[EV[w]]
            if c<D.get(m,1e12): D[m]=c;L[m]=L[n]+l;P[m]=(n,w);heapq.heappush(q,(c,m))
    return D,P,L
def path(P,src,e):
    r=[e];ws=[]
    while r[-1]!=src: n,w=P[r[-1]];r.append(n);ws.append(w)
    return r,ws
out=[]
for i,x,y,t,ts in peaks:
    c=near(x,y,100)
    if not c: continue
    src=c[0][1];D,P,L=dw(src)
    ends=sorted((D[k]*(0.8 if k in heads else 1),k) for k in D if (k in road or k in heads) and k!=src and L[k]>300)
    if not ends: continue
    seen=[]
    for s,k in ends[:40]:
        r,ws=path(P,src,k);le=L[k];S=set(zip(r,r[1:]))
        ev=defaultdict(float)
        for a,b,w in zip(r,r[1:],ws): ev[EV[w]]+=dist(xy[a],xy[b])
        # keep a further trail only if at least half of it is new
        if any(sum(dist(xy[a],xy[b]) for a,b in S-q)<.5*le for q in seen): continue
        if len(seen)>=4: break
        seen.append(S)
        names=defaultdict(float)
        for a,b,w in zip(r,r[1:],ws):
            l=dist(xy[a],xy[b])
            n=ways[w][1].get('name')
            if n: names[n]+=l
            for q in relw.get(w,()):
                if q in RN: names['R:'+RN[q][0]['name']]+=l
        out.append(dict(peak=i,name=t['name'],ele=t.get('ele'),lon=x,lat=y,off=round(c[0][0]),len=round(le),end=k,head=(heads.get(k) or (0,0,{}))[2].get('name') or (k in heads and 'trailhead') or None,ev={a:round(b/le,2) for a,b in ev.items()},names=sorted(((round(v/le,2),n) for n,v in names.items()),reverse=True)[:4],nodes=r[::-1],ways=list(dict.fromkeys(ws[::-1])),place=place(*xy[k]),maxseg=round(max(dist(xy[a],xy[b]) for a,b in zip(r,r[1:])))))
json.dump(out,open('cand.json','w'),ensure_ascii=False)
P=defaultdict(list)
for o in out:P[o['peak']].append(o)
print(len(P),'peaks',len(out),'trails')
g=lambda o:sum(o['ev'].get(k,0) for k in('rel','name','sac'))
print('marked>=.5',len({o['peak'] for o in out if g(o)>=.5 and o['len']>=500}))
pn={norm(s['title']) for s in specs}
for v in sorted(P.values(),key=lambda v:v[0]['name']):
    for o in v:
        if g(o)>=.5 or o['head']: print(o['name'][:26],'|',o['len'],'|',round(g(o),2),'|',(o['head'] or '')[:22],'|',o['names'][:2],'|',o['place'].get('6') or o['place'].get('5'),',',o['place'].get('4'),'| off',o['off'],'seg',o['maxseg'])
