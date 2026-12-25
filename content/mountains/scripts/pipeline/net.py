import pickle,math,heapq,json,re
from collections import defaultdict
peaks,pois,rels,ways=pickle.load(open('osm.pkl','rb'))
WALK={'path','footway','track','steps','bridleway'}
def dist(a,b):
    k=math.cos(math.radians((a[1]+b[1])/2));return 111195*math.hypot((a[0]-b[0])*k,a[1]-b[1])
relw=defaultdict(list)
for i,t,m,ts in rels:
    for ty,ref,ro in m:
        if ty=='w': relw[ref].append(i)
xy={};adj=defaultdict(list);road=set()
for w,(h,t,p,ts) in ways.items():
    walk=h in WALK or (w in relw)
    if t.get('access') in('private','no') and w not in relw: continue
    if h=='footway' and t.get('footway') in('sidewalk','crossing'): continue
    if h and h not in WALK and h!='service':
        road.update(n for n,_,_ in p)
    if walk:
        for n,x,y in p: xy[n]=(x,y)
        for a,b in zip(p,p[1:]):
            d=dist(a[1:],b[1:]);adj[a[0]].append((b[0],d,w));adj[b[0]].append((a[0],d,w))
grid=defaultdict(list)
for n,(x,y) in xy.items(): grid[(int(x*200),int(y*200))].append(n)
def near(x,y,r):
    c=(int(x*200),int(y*200));k=int(r/500)+1;o=[]
    for i in range(-k,k+1):
        for j in range(-k,k+1):
            for n in grid.get((c[0]+i,c[1]+j),()):
                d=dist((x,y),xy[n])
                if d<=r:o.append((d,n))
    return sorted(o)
def dij(src,limit=40000):
    D={src:0};P={};q=[(0,src)]
    while q:
        d,n=heapq.heappop(q)
        if d>D[n]: continue
        if d>limit: break
        for m,l,w in adj[n]:
            if d+l<D.get(m,1e12): D[m]=d+l;P[m]=(n,w);heapq.heappush(q,(d+l,m))
    return D,P
heads={i:(x,y,t) for i,x,y,t,ts in pois if t.get('highway')=='trailhead'}
