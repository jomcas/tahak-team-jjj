from sel import *
SP={}
for s in specs:
    for i in sm(s)[:1]: SP.setdefault(i,[]).append(s)
def ok(o):
    e=o['ev'];nm=sum(e.get(k,0) for k in('rel','name'));g=nm+e.get('sac',0)
    pub=o['peak'] in SP
    named=max([f for f,_ in o['names']] or [0])
    why=[]
    if g<.9: why.append('marked %.2f'%g)
    if not(named>=.5 or (pub and g>=.9)): why.append('no named trail or published hike')
    if not 400<=o['len']<=20000: why.append('length')
    if o['maxseg']>150: why.append('gap %d m'%o['maxseg'])
    return why
acc={};rej={}
for i,os_ in pk.items():
    for o in os_:
        w=ok(o);(rej if w else acc).setdefault(i,[]).append((o,w))
if __name__=='__main__':
    print(len(acc),'mountains pass',sum(map(len,acc.values())),'trails; published',len(set(acc)&set(SP)))
    for i,v in sorted(acc.items(),key=lambda k:PN[k[0]][0]):
        p=v[0][0]['place'];print(PN[i][0],PN[i][3].get('ele'),'*' if i in SP else '-',p.get('6') or p.get('5'),p.get('4'),'||',' ; '.join(f"{o['len']} {o['head'] or ''} {(o['names'] or [[0,'unnamed']])[0]} off{o['off']} seg{o['maxseg']}" for o,_ in v))
    print('\nPUBLISHED BUT FAILED');
    for i in SP:
        if i not in acc and i in rej: print(PN[i][0],[(o['len'],w) for o,w in rej[i]][:3])
