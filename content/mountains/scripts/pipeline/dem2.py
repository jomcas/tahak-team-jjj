import json,rasterio,math,os,threading,certifi
from concurrent.futures import ThreadPoolExecutor
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',GDAL_HTTP_MAX_RETRY='5',GDAL_HTTP_RETRY_DELAY='3',CURL_CA_BUNDLE=certifi.where())
xy=json.load(open('small.json'))['xy'];sel=json.load(open('sel.json'));out=json.load(open('dem.json'));L=threading.Lock()
def grp(vs):
    R={}
    def smp(ps):
        r=[None]*len(ps);g={}
        for n,p in enumerate(ps): g.setdefault((math.floor(p[1]),math.floor(p[0])),[]).append(n)
        for (la,lo),ix in g.items():
            k=f"Copernicus_DSM_COG_10_N{la:02d}_00_E{lo:03d}_00_DEM"
            if k not in R:R[k]=rasterio.open(f"/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/{k}/{k}.tif")
            for n,v in zip(ix,R[k].sample([ps[n] for n in ix])): r[n]=round(float(v[0]),1)
        return r
    for i,ts in vs:
        x,y=ts[0]['lon'],ts[0]['lat']
        try: d=dict(summit=max(smp([(x+a*.0002778,y+b*.0002778) for a in range(-2,3) for b in range(-2,3)])),trails=[smp([tuple(xy[str(k)]) for k in o['nodes']]) for o in ts])
        except Exception as e: print(ts[0]['name'],e,flush=True);continue
        with L: out[i]=d;json.dump(out,open('dem.json.t','w'));os.replace('dem.json.t','dem.json')
G={}
for i,ts in sel.items():
    if i not in out: G.setdefault((int(ts[0]['lat']),int(ts[0]['lon'])),[]).append((i,ts))
with ThreadPoolExecutor(8) as ex: list(ex.map(grp,G.values()))
print('done',len(out),'of',len(sel))
