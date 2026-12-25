from final import SP
import json,re
sel=json.load(open('sel.json'));o={}
for i,ss in SP.items():
    if str(i) not in sel: continue
    r=[]
    for s in ss:
        t=s['time'] or ''
        h=re.search(r'(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*(?:hours|hrs|h\b)',t);d=re.search(r'(\d(?:\.\d)?(?:\s*-\s*\d)?)\s*days?\b',t)
        j=re.split(r'Altern|Elevation|Height|Minor|\*|/|;| second| E$|\(',s['jump'] or '')[0].strip(' ,;')
        s['hours']='-'.join(x for x in h.groups() if x) if h else None;s['days']=(d and re.sub(r'\s','',d[1])+(' day' if d[1].strip()=='1' else ' days')) or None
        s['jump_clean']=j if 6<=len(j)<=70 and not re.search(r'\bvi$',j) else None;r.append(s)
    o[i]=sorted(r,key=lambda s:(bool(re.search('Traverse',s['title'])),not s['hours']))
json.dump(o,open('pub.json','w'),ensure_ascii=False);print(len(o))
