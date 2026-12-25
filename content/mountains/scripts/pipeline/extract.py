"""One pass set over the PH extract -> osm.pkl: peaks, waypoint candidates, walkable + road ways near peaks, hiking relations, admin polygons."""
import osmium,pickle,math,sys
import osmium.geom
from collections import defaultdict
F='ph.osm.pbf'
peaks=[];pois=[];rels=[]
WALK={'path','footway','track','steps','bridleway','cycleway'}
ROAD={'motorway','trunk','primary','secondary','tertiary','unclassified','residential','service','living_street','road'}|{x+'_link' for x in('trunk','primary','secondary','tertiary')}
wkb=osmium.geom.WKBFactory()
class A(osmium.SimpleHandler):
    def node(s,n):
        t=n.tags
        if not len(t): return
        d=None
        if t.get('natural') in('peak','volcano','hill') and t.get('name'): peaks.append((n.id,n.location.lon,n.location.lat,dict(t),str(n.timestamp)))
        elif t.get('highway')=='trailhead' or t.get('tourism') in('camp_site','camp_pitch','information') or t.get('natural') in('spring','saddle') or t.get('amenity') in('drinking_water','ranger_station','townhall','water_point'):
            pois.append((n.id,n.location.lon,n.location.lat,dict(t),str(n.timestamp)))
    def relation(s,r):
        if r.tags.get('route') in('hiking','foot'): rels.append((r.id,dict(r.tags),[(m.type,m.ref,m.role) for m in r.members],str(r.timestamp)))
A().apply_file(F);print(len(peaks),len(pois),len(rels),flush=True)
cells=set()
for _,x,y,_,_ in peaks:
    for i in range(-10,11):
        for j in range(-10,11): cells.add((int(x*100)+i,int(y*100)+j))   # ~11 km box
relw={m[1] for r in rels for m in r[2] if m[0]=='w'}
ways={}
class B(osmium.SimpleHandler):
    def way(s,w):
        h=w.tags.get('highway')
        if not(h in WALK or h in ROAD or w.id in relw): return
        try: p=[(n.ref,round(n.lon,7),round(n.lat,7)) for n in w.nodes]
        except osmium.InvalidLocationError: return
        if w.id in relw or any((int(x*100),int(y*100)) in cells for _,x,y in p[::5]+p[-1:]): ways[w.id]=(h,dict(w.tags),p,str(w.timestamp))
B().apply_file(F,locations=True,idx='flex_mem');print('ways',len(ways),flush=True)
adm=[]
class C(osmium.SimpleHandler):
    def area(s,a):
        if a.tags.get('boundary')=='administrative' and a.tags.get('admin_level') in('3','4','5','6'):
            try: adm.append((a.tags.get('admin_level'),a.tags.get('name:en') or a.tags.get('name'),dict(a.tags),wkb.create_multipolygon(a)))
            except Exception: pass
C().apply_file(F,locations=True,idx='flex_mem',filters=[osmium.filter.KeyFilter('boundary')]) if False else None
pickle.dump((peaks,pois,rels,ways),open('osm.pkl','wb'));print('saved',flush=True)
C().apply_file(F,locations=True,idx='flex_mem');pickle.dump(adm,open('adm.pkl','wb'));print('adm',len(adm))
