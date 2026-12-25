import json,glob,re,html
P=[]
for f in glob.glob('pm/*.json'):
    d=json.load(open(f)); P+= d if isinstance(d,list) else []
out=[]
def clean(h): return re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]+>',' ',h))).strip()
K=r'(?:Major jump-?\s?off(?: point)?s?|Jump-?\s?off(?: point)?s?|Entry points?|Exit points?|LLA|Days? required[^:]{0,40}|Hours to summit|Specs?|Features?|Article (?:created|history)|Last updated|BACKGROUND|Background|\*Features|Note|Author|Trails?)\s*:?'
def ll(s):
    n=re.findall(r'(\d{1,3}(?:\.\d+)?)\s*[°º˚]?\s*(?:(\d{1,2}(?:\.\d+)?)\s*[′\'’‘]\s*(?:(\d{1,2}(?:\.\d+)?)\s*[″"”′\'’]*)?)?\s*[″"”′\'’]*\s*([NE])',s)
    r={}
    for d,m,x,c in n: r.setdefault(c,float(d)+float(m or 0)/60+float(x or 0)/3600)
    la,lo=r.get('N'),r.get('E')
    return [round(la,5),round(lo,5)] if la and lo and 4<la<21.5 and 116<lo<127.5 else None
for p in P:
    t=clean(p['content']['rendered']);T=clean(p['title']['rendered'])
    m=re.search(r'Specs?\s*:',t)
    if not m or m.start()>1500 or not re.search(r'jump-?\s?off|Entry point',t[:1500],re.I): continue
    head=t[:m.end()+400]
    g=lambda k:(lambda x:x.group(1).strip(' :') if x else None)(re.search(k+r'\s*:\s*(.*?)\s*(?='+K+r'|$)',head,re.I))
    hrs=g(r'(?:Days? required\s*/?\s*(?:Hours to summit)?|Hours to summit)'); specs=re.split(r'BACKGROUND|Article|Features',t[m.end():m.end()+260])[0].strip()
    lla=g('LLA'); el=re.search(r'([\d,]{3,5})\s*\+?\s*(?:MASL|m\b)',lla or '') or re.search(r'\(([\d,]{3,5})\s*\+?\s*(?:MASL)?\s*\)',T)
    d=re.search(r'Difficulty\s*(\d)\s*(?:-\s*(\d)\s*)?/\s*9',specs)
    out.append(dict(title=T,url=p['link'],date=p['date'][:10],mod=p['modified'][:10],place=t[:m.start()][:160],jump=g(r'(?:Major jump-?\s?off(?: point)?s?|Jump-?\s?off(?: point)?s?|Entry point)'),lla=lla,ll=ll(lla or ''),ele=int(el.group(1).replace(',','')) if el else None,time=hrs,specs=specs[:160],diff=d and [x for x in d.groups() if x]))
json.dump(out,open('specs.json','w'),ensure_ascii=False,indent=1)
print(len(out),sum(bool(o['ll']) for o in out),sum(bool(o['ele']) for o in out),sum(bool(o['diff']) for o in out),sum(bool(o['time']) for o in out))
for o in sorted(out,key=lambda o:o['title']): print(o['title'][:58],'|',o['ele'],'|',o['ll'],'|',(o['jump'] or '-')[:45],'|',(o['time'] or '-')[:45],'|',o['diff'])
