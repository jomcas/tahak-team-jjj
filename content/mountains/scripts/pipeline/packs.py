"""sel.json + small.json + dem.json + specs.json -> packs.json (Destination Packs, app shape) and turnback numbers."""
import json,re,math,unicodedata
S=json.load(open('sel.json'));K=json.load(open('small.json'));D=json.load(open('dem.json'));PUB=json.load(open('pub.json'))
xy={int(k):v for k,v in K['xy'].items()}
TODAY='2026-12-25'
def dist(a,b):
    k=math.cos(math.radians((a[1]+b[1])/2));return 111195*math.hypot((a[0]-b[0])*k,a[1]-b[1])
SKIP={'EBJ Peak','Mount Wiji','Tibig Peak'}
RENAME={'Mount Panay':('gulugod-baboy','Gulugod Baboy (Mt. Panay)'),'Mount Malepunyo':('malipunyo','Mt. Malipunyo'),'Mount Kappugan':('kappugan','Mt. Kapugan'),'Mount Madja-as':('madja-as','Mt. Madja-as'),'Tibig Peak':('tibig','Mt. Tibig'),'Tarak Peak':('tarak-ridge','Tarak Ridge'),'Simagaysay':('simagaysay','Mt. Simagaysay'),'Toong':('toong','Mt. Toong'),'Kalisungan':('kalisungan','Mt. Kalisungan'),'Bantay Lakay':('bantay-lakay','Bantay Lakay')}
MUN={'Montalban':'Rodriguez'};PROV={'Naga':'Camarines Sur','Butuan':'Agusan del Norte','Puerto Princesa':'Palawan','Davao City':'Davao del Sur'}
# id: (en, fil, source url, date) — reported access limits, shown first in the summary.
NOTICE={
'guiting-guiting':("Climbing is reported suspended from 1 November 2026 to 31 January 2027.","Iniulat na suspendido ang pag-akyat mula 1 Nobyembre 2026 hanggang 31 Enero 2027.","https://romblonparadise.com/mt-guiting-guiting-climbing-suspension-2026/","2026-11"),
'halcon':("Climbing is reported open only from 1 February to 31 May.","Iniulat na bukas lang ang pag-akyat mula 1 Pebrero hanggang 31 Mayo.","https://lakbaypinas.com/guide-to-mt-halcon-baco-oriental-mindoro-hike/","2026"),
'apo':("The park closes to climbers every year from 1 June to 31 August.","Sarado ang parke sa mga umaakyat taon-taon mula 1 Hunyo hanggang 31 Agosto.","https://www.sunstar.com.ph/davao/mt-apo-natural-park-starts-annual-3-month-closure","2026-06"),
'dulang-dulang':("Climbing is reported closed every year from March to May.","Iniulat na sarado ang pag-akyat taon-taon mula Marso hanggang Mayo.","https://lakbaypinas.com/mt-dulang-dulang-hiking-guide-bukidnon-trail/","2026"),
'kitanglad':("Climbing in the Kitanglad Range is reported closed every year from March to May.","Iniulat na sarado ang pag-akyat sa Kitanglad Range taon-taon mula Marso hanggang Mayo.","https://lakbaypinas.com/mt-dulang-dulang-hiking-guide-bukidnon-trail/","2026"),
'ugo':("Itogon suspended trekking here in April 2026 because of forest fire risk, and later lifted it. Check before you go.","Sinuspinde ng Itogon ang trekking dito noong Abril 2026 dahil sa panganib ng sunog, at inalis din ito kalaunan. Magtanong bago pumunta.","https://baguiocityguide.com/itogon-reopens-eco-tourism-sites-after-temporary-suspension/","2026"),
'arayat':("Arayat requires a guide. The Arayat National Park resort is reported closed since 2024.","Kailangan ng guide sa Arayat. Iniulat na sarado ang Arayat National Park resort mula 2024.","https://lakbaypinas.com/mt-arayat-in-pampanga-ultimate-diy-travel-guide/","2026")}
def slug(s):
    s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower();return re.sub(r'[^a-z0-9]+','-',s).strip('-')
def dname(n):
    if n in RENAME: return RENAME[n]
    b=re.sub(r'^(Mount|Mt\.?) ','',n);return slug(b),('Mt. '+b if n!=b else n)
def tname(o,mt):
    c=[n for f,n in o['names'] if f>=.3 and not n.startswith('R:')] or [n[2:] for f,n in o['names'] if f>=.5 and n.startswith('R:')] or ['Main Trail']
    n=c[0].replace('Gulugud','Gulugod').replace('Tinongdon - Ugu','Tinongdan - Ugo').replace('New trail to Mount Arayat North Peak','Arayat North Peak Trail');n=re.sub(r'^(?:Trail )?[Tt]o (Mount )?(.*?)( Summit)?$',lambda m:f"{m[2]} Trail",n) if re.match(r'(Trail )?[Tt]o ',n) else n
    return re.sub(r'^Mount ','Mt. ',n).replace('mountain trail','Binicayan Trail').replace(' trail',' Trail').replace('Mt. Mt.','Mt.')
def loc(pt,L,cum):
    b=(1e9,0,0)
    for i,(p,q) in enumerate(zip(L,L[1:])):
        k=math.cos(math.radians(pt[1]));ax,ay=(p[0]-pt[0])*k,p[1]-pt[1];dx,dy=(q[0]-p[0])*k,q[1]-p[1]
        t=0 if dx==dy==0 else max(0,min(1,-(ax*dx+ay*dy)/(dx*dx+dy*dy)));d=math.hypot(ax+t*dx,ay+t*dy)*111195
        if d<b[0]: b=(d,cum[i]+t*(cum[i+1]-cum[i]),i)
    return b
def smooth(e,cum,L):   # sample every 100 m to stop 30 m DEM noise adding fake climb
    out=[];x=0;j=0
    while x<cum[-1]:
        while cum[j+1]<x:j+=1
        f=(x-cum[j])/max(1e-9,cum[j+1]-cum[j]);out.append(e[j]+f*(e[j+1]-e[j]));x+=100
    out.append(e[-1]);return [sum(out[max(0,i-1):i+2])/len(out[max(0,i-1):i+2]) for i in range(len(out))]
def tobler(sl): return 6*math.exp(-3.5*abs(sl+.05))
def down_h(e,length):  # hours down: Tobler x 0.6 off-path, 10 min rest per hour, never faster than 1.4 km/h
    n=len(e)-1;s=length/n;h=0
    for a,b in zip(e[::-1],e[::-1][1:]):
        v=min(1.4,tobler((b-a)/s)*.6*50/60);h+=s/1000/max(v,.3)
    return h
if __name__=='__main__':
    P=[];flag=[]
    for i,ts in S.items():      # cand.py lists nodes summit first; packs go jump-off first
        for q in ts: q['nodes']=q['nodes'][::-1];q['ways']=q['ways'][::-1]
        if i in D: D[i]['trails']=[e[::-1] for e in D[i]['trails']]
    for i,ts in S.items():
        n=ts[0]['name']
        if n in SKIP or i not in D: continue
        did,name=dname(n);pl=ts[0]['place'];mu=pl.get('6') or pl.get('5');pr=pl.get('4') or PROV.get(mu);mu=MUN.get(mu,mu)
        region=', '.join(x for x in(mu,pr) if x);reg3=pl.get('3')
        osm=re.match(r'[\d.]+',ts[0]['ele'] or '');osm=float(osm[0]) if osm else None;sp=PUB.get(i,[])
        dem=D[i]['summit'];opts=[(abs(v-dem),pri,v,src) for pri,(v,src) in enumerate([(osm,'OpenStreetMap')]+[(s['ele'],s['url']) for s in sp]) if v]
        opts=[o for o in opts if o[0]<=150]
        ele,es=(round(min(opts)[2]),min(opts)[3]) if opts else (round(dem),'Copernicus GLO-30 height model')
        T=[]
        for o,e in zip(ts,D[i]['trails']):
            if n=='Mount Marami' and 'Pico' in (o['head'] or ''): continue
            if n=='Mount Kibonaan' and o['names'][0][1]=='Kibonaan Road': continue
            L=[tuple(xy[k]) for k in o['nodes']];cum=[0]
            assert o['nodes'][0]==o['end'] and dist(L[-1],(ts[0]['lon'],ts[0]['lat']))<=101,(n,o['len'])
            if e[0]>=max(e[-5:]): flag.append((name,'start is higher than the summit end',e[0],e[-1]))
            for a,b in zip(L,L[1:]): cum.append(cum[-1]+dist(a,b))
            g=smooth(e,cum,L);up=sum(max(0,b-a) for a,b in zip(g,g[1:]))
            tn=tname(o,n)
            T.append(dict(o=o,L=L,cum=cum,e=e,name=tn,len=round(cum[-1]),up=round(up),down_h=round(max([down_h(g,cum[-1])]+([float(sp[0]['hours'].split('-')[-1])/2] if sp and sp[0].get('hours') and len(ts)==1 else [])),2)))
        # distinct names
        for t in T:
            same=[u for u in T if u['name']==t['name']]
            if len(same)>1:
                for u in same:
                    h=u['o']['head'];p=u['o']['place'];w=re.sub(r'(?i)\s*(jump-?\s?off|trailhead)\s*$','',h) if h and h!='trailhead' else None
                    w=None if w and (slug(w).replace('mount','mt') in slug(u['name']).replace('mount','mt') or len(w)>28) else w
                    u['new']=f"{u['name']} from {w}" if w else f"{u['name']} ({u['len']/1000:.1f} km)"
        for t in T: t['name']=t.pop('new',t['name'])
        if len({t['name'] for t in T})!=len(T):
            for t in T: t['name']=re.sub(r' \([\d.]+ km\)$','',t['name'])+f" ({t['len']/1000:.2f} km)"
        trails=[];wps=[];tid=set()
        for t in T:
            id=f"{did}-{slug(t['name'])}"[:70].strip('-')
            assert id not in tid;tid.add(id);t['id']=id;o=t['o']
            trails.append(dict(id=id,name=t['name'],name_fil=t['name'],distance_m=t['len'],ascent_m=t['up'],descent_hours=t['down_h'],coordinates=[list(p) for p in t['L']],osm_ways=[f'way/{w}' for w in o['ways']],osm_timestamp=max(K['wts'][str(w)] for w in o['ways'])[:10],longest_gap_m=o['maxseg'],summit_offset_m=o['off']))
            ws=[]
            for q in K['pois']:
                x,y,tg=q[1],q[2],q[3]
                if not(min(p[0] for p in t['L'])-.001<x<max(p[0] for p in t['L'])+.001 and min(p[1] for p in t['L'])-.001<y<max(p[1] for p in t['L'])+.001): continue
                ty='campsite' if tg.get('tourism') in('camp_site','camp_pitch') else 'water' if tg.get('natural')=='spring' or tg.get('amenity') in('drinking_water','water_point') else None
                if not ty: continue
                d,al,_=loc((x,y),t['L'],t['cum'])
                if d<=50 and 50<al<t['len']-10 and not any(w[1]==ty and abs(w[0]-al)<60 for w in ws): ws.append((al,ty,q))
            ws.sort(key=lambda w:w[0])
            h=o['head'];jn=h if h and h!='trailhead' else f"Start of {t['name']}"
            rows=[('jump_off',jn,('Simula ng '+t['name']) if jn.startswith('Start of') else jn,t['L'][0],0,"Where the mapped Trail meets the road. Registration may be somewhere else; ask at the barangay or tourism office.",f"node/{o['end']}")]
            for al,ty,q in ws:
                nm=q[3].get('name') or ('Campsite' if ty=='campsite' else 'Water source')
                rows.append((ty,nm,q[3].get('name') or ('Campsite' if ty=='campsite' else 'Pinagkukunan ng tubig'),(q[1],q[2]),round(al),"Mapped in OpenStreetMap; flow isn't confirmed. Treat all water before drinking." if ty=='water' else "Mapped in OpenStreetMap. Ask when you register if camping is allowed.",f"node/{q[0]}"))
            rows.append(('summit',f"{name} summit" if 'Ridge' not in name else 'Tarak Peak',f"Tuktok ng {name}",(ts[0]['lon'],ts[0]['lat']),t['len'],f"About {ele:,} m."+(f" The mapped Trail ends about {o['off']} m from the summit point." if o['off']>30 else ''),f"node/{i}"))
            for k,(ty,a,b,p,al,note,src) in enumerate(rows,1):
                j=loc(p,t['L'],t['cum'])[2]
                wps.append(dict(id=f"{id}-{k}-{ty.replace('_','-')}",trail=id,type=ty,name=a,name_fil=b,note=note,latitude=p[1],longitude=p[0],elevation_m=ele if ty=='summit' else round(t['e'][j]),position=k,distance_m=al,source='osm:'+src))
        lens=' or '.join(f"{t['len']/1000:.1f} km" for t in T) if len(T)<3 else f"{min(t['len'] for t in T)/1000:.1f} to {max(t['len'] for t in T)/1000:.1f} km"
        lf=lens.replace(' or ',' o ').replace(' to ',' hanggang ')
        nt=NOTICE.get(did);best=sp[0] if sp else None
        s_en=(nt[0]+' ' if nt else '')+f"{name} is about {ele:,} m high"+(f", in {region}" if region else '')+f". The mapped Trail is {lens} one way."
        s_fil=(nt[1]+' ' if nt else '')+f"Mga {ele:,} m ang taas ng {name}"+(f", sa {region}" if region else '')+f". {lf} ang nakamapang Trail, isang direksyon."
        if best and best.get('diff'): s_en+=f" A {best['date'][:4]} guide rates it {best['diff'][0]} out of 9 for difficulty.";s_fil+=f" Ayon sa isang gabay noong {best['date'][:4]}, {best['diff'][0]} sa 9 ang hirap nito."
        s_en+=" The Trail comes from OpenStreetMap and Tahak hasn't walked it. Confirm the route, fees and rules when you register."
        s_fil+=" Galing sa OpenStreetMap ang Trail at hindi pa ito nalalakad ng Tahak. Kumpirmahin ang ruta, bayad at patakaran sa pagparehistro."
        SO=dict(title='OpenStreetMap',url='https://www.openstreetmap.org/copyright',published='2026-12-24',accessed=TODAY)
        ps=[]
        def add(k,topic,en,fil,src,asof): ps.append(dict(key=k,topic=topic,en=en,fil=fil,sources=src,as_of=asof))
        det=' '.join(f"{t['name']}: {t['len']/1000:.1f} km one way, about {round(t['up'],-1):,} m of climbing." for t in T)
        detf=' '.join(f"{t['name']}: {t['len']/1000:.1f} km isang direksyon, mga {round(t['up'],-1):,} m na akyat." for t in T)
        add('trails','getting_there',f"Trails on {name}. {det} Lengths are from OpenStreetMap and climbing is estimated from a 30 m height model, so both can differ from what a guide tells you.",f"Mga Trail sa {name}. {detf} Galing sa OpenStreetMap ang haba, at tantiya mula sa 30 m na height model ang akyat, kaya puwedeng iba sa sasabihin ng guide.",[SO],TODAY)
        if best:
            f_en=[];f_fi=[]
            j=best.get('jump_clean')
            if j: f_en.append(f"gives the jump-off as {j}");f_fi.append(f"jump-off ang {j}")
            if best.get('hours'): f_en.append(f"says {best['hours']} hours to the summit");f_fi.append(f"{best['hours']} oras papuntang tuktok")
            if best.get('days'): f_en.append(f"suggests {best['days']} in total");f_fi.append(f"{best['days'].replace('days','araw').replace('day','araw')} lahat")
            if best.get('diff'): f_en.append(f"rates difficulty {'-'.join(best['diff'])} out of 9");f_fi.append(f"{'-'.join(best['diff'])} sa 9 ang hirap")
            if f_en: add('published','getting_there',f"What a published guide says about {name}. Pinoy Mountaineer ({best['date'][:4]}) "+', '.join(f_en)+". This is an older report, and the mapped Trail in Tahak may start somewhere else. Confirm with your guide.",f"Ayon sa isang nailathalang gabay tungkol sa {name}, Pinoy Mountaineer ({best['date'][:4]}): "+', '.join(f_fi)+". Luma na ang ulat na ito, at puwedeng iba ang simula ng nakamapang Trail sa Tahak. Kumpirmahin sa guide.",[dict(title=best['title'],url=best['url'],published=best['date'],accessed=TODAY)],best['date'][:7])
        src=[dict(title='Access report',url=nt[2],published=nt[3],accessed=TODAY)] if nt else [SO]
        add('access','registration',(nt[0]+' ' if nt else '')+f"Tahak has no confirmed current fee, permit or guide rule for {name}. Ask the barangay, the municipal tourism office"+(f" of {mu}" if mu else '')+" or the park office before you travel, and register before you start.",(nt[1]+' ' if nt else '')+f"Walang kumpirmadong kasalukuyang bayad, permit o patakaran sa guide ang Tahak para sa {name}. Magtanong sa barangay, sa municipal tourism office"+(f" ng {mu}" if mu else '')+" o sa park office bago bumiyahe, at magparehistro bago magsimula.",src,nt[3] if nt else TODAY)
        nw=len({w['source'] for w in wps if w['type']=='water'})
        add('water','water',(f"OpenStreetMap shows {nw} water source{'s' if nw>1 else ''} along the Trails on {name}, but nobody has confirmed the flow. " if nw else f"No water source is mapped along the Trails on {name}. ")+"Carry all the water you need from the start, and treat any water you collect.",(f"May {nw} pinagkukunan ng tubig sa OpenStreetMap sa mga Trail ng {name}, pero walang nagkumpirma ng daloy. " if nw else f"Walang nakamapang tubig sa mga Trail ng {name}. ")+"Magdala ng sapat na tubig mula sa simula, at linisin ang anumang tubig na kukunin.",[SO],TODAY)
        # checks
        hrs=best and best.get('hours') and [float(x) for x in best['hours'].split('-')]
        if hrs:
            for t in T:
                naismith=t['len']/5000+t['up']/600
                if naismith>hrs[-1]*1.5 or naismith<hrs[0]*.2: flag.append((name,t['name'],t['len'],t['up'],'published h',best['hours'],'Naismith %.1f'%naismith))
        if abs(ele-dem)>100: flag.append((name,'height',ele,'dem',dem,es))
        P.append(dict(id=did,osm_peak=int(i),name=name,region=region,province=pr,municipality=mu,admin_region=reg3,latitude=ts[0]['lat'],longitude=ts[0]['lon'],elevation_m=ele,elevation_source=es,dem_summit_m=dem,summary_en=s_en,summary_fil=s_fil,notice=nt and dict(en=nt[0],fil=nt[1],url=nt[2],as_of=nt[3]),published=[{k:v for k,v in s.items() if k in('title','url','date','ele','hours','days','diff','jump_clean')} for s in sp],trails=trails,waypoints=wps,passages=ps))
    ids=[p['id'] for p in P];assert len(set(ids))==len(ids),[x for x in ids if ids.count(x)>1]
    json.dump(sorted(P,key=lambda p:p['id']),open('packs.json','w'),ensure_ascii=False,indent=1)
    print(len(P),'packs',sum(len(p['trails']) for p in P),'trails',sum(len(p['waypoints']) for p in P),'waypoints',sum(len(p['passages']) for p in P)*2,'passages')
    for f in flag: print('FLAG',*f)
    json.dump(flag,open('flags.json','w'))
