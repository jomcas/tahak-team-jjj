from final import *
DROP='''Bansalan Peak|Davao Peak|Digos Peak|España Peak|Kidapawan Peak|Mayo's Peak|Mingan Peak 1|Mingan Peak 3|Mingan Peak 4|Salakot Peak|Peak of Deception|Remvaldely Peak|Santa Cruz Peak|Makiling Peak 3|Mount Makiling Peak 2|North Peak|South Peak|Pinacle Peak|Palay-Palay|Gungal Peak - 2nd Peak|Mount Ulap|Mount Ulap Summit|Mount Pulag|Mount Batulao|Bantay Lakay Peak 1|Bubuos|Balbalite|Saulay|Timarid|Gitna|Mount Tagaytay|Mount Tinako|Karan-Karan Peak|Tambaraan Peak|Malusing Peak|Mount Juloy|Mount Byaon|Pulapulahan Peak|Mount Bira-Bira|Mount Naulaw|Mount Dayungan|Mount Pink|Mount Labalasan|Rocking Peak|Mount Induyan|Mount Tayawang|Mount Santa Rosa|Mount Vulcan|Mount Aguada|Sunset Hill|Mount Masarat|Mount Masola|Tugbok ti Apánluk|Mount Marikit'''.split('|')
HOLD={'Kanlaon','Mount Mayon','Mount Maculot','Mount San Cristobal','Mount Makiling','Mount Matutum','Mount Talinis','Mount Pico de Loro','Kabunian Peak','Bud Tumantangis','Simunul Peak','Tambisan Peak','Tinondakan Peak','Marapara Peak','Sirao Peak'}
sel={}
for i,os_ in pk.items():
    n=PN[i][0]
    if n in DROP or n in HOLD: continue
    good=[]
    for o in os_:
        w=[x for x in ok(o) if not(x.startswith('gap') and o['maxseg']<=180)]
        if w: continue
        nm=max([f for f,_ in o['names']] or [0])
        if nm<.5 and good: continue
        good.append(o)
    if good: sel[i]=good[:3]
if __name__=='__main__':
    json.dump({str(k):v for k,v in sel.items()},open('sel.json','w'),ensure_ascii=False)
    print(len(sel),sum(map(len,sel.values())))
