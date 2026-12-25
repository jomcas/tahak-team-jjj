import re,json
t=open('wplist.txt').read();t=t[t.index('==List=='):t.index('==Gallery==')]
t=re.sub(r'<ref[^>]*/>|<ref.*?</ref>','',t,flags=re.S);out=[]
strip=lambda s:re.sub(r'\s+',' ',re.sub(r"\{\{[^{}]*\}\}|'''?|<[^>]+>",' ',re.sub(r'\[\[(?:[^|\]]*\|)?([^\]]*)\]\]',r'\1',s))).strip(' |')
for row in t.split('\n|-')[1:]:
    c=re.search(r'\{\{coord\|([\d.]+)\|N\|([\d.]+)\|E',row,re.I);n=re.search(r'! scope="row"[^\n]*?\| *(.*)',row)
    if not n: continue
    lines=[l for l in row.split('\n') if l.startswith('|')]
    e=re.search(r'\{\{(?:cvt|convert)\|([\d,.]+)\|m',row) 
    w=re.search(r'\[\[([^|\]]+)',n.group(1))
    out.append(dict(name=strip(n.group(1)),wiki=w and w.group(1),ele=float(e.group(1).replace(',','')) if e else None,prov=strip(lines[2]) if len(lines)>2 else None,lat=c and float(c.group(1)),lon=c and float(c.group(2))))
json.dump(out,open('wp.json','w'),ensure_ascii=False,indent=0);print(len(out),sum(bool(o['lat']) for o in out),sum(bool(o['ele']) for o in out));print(out[:3],out[200],out[-1])
