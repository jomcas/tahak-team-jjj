from net import *
import unicodedata
import shapely.wkb,shapely
adm=pickle.load(open('adm.pkl','rb'))
A={}
for l,n,t,w in adm: A.setdefault(l,[]).append((n,shapely.from_wkb(w)))
T={l:(shapely.STRtree([g for _,g in v]),v) for l,v in A.items()}
def place(x,y):
    p=shapely.Point(x,y);r={}
    for l,(t,v) in T.items():
        for i in t.query(p,predicate='intersects'): r[l]=v[i][0]
    return r
def norm(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()
    s=re.sub(r"\(.*?\)|\[.*?\]",' ',s);s=re.sub(r'\b(mount|mt|mts|bundok|peak|summit|volcano|hill|range|ng|bulkang|the)\b\.?',' ',s)
    return re.sub(r'[^a-z0-9]+',' ',s).strip()
