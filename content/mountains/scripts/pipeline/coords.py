import pickle,json
peaks,pois,rels,ways=pickle.load(open('osm.pkl','rb'))
s=json.load(open('sel.json'));need={n for v in s.values() for o in v for n in o['nodes']}
xy={}
for w,(h,t,p,ts) in ways.items():
    for n,x,y in p:
        if n in need: xy[n]=(x,y)
u={w for v in s.values() for o in v for w in o['ways']}
json.dump(dict(xy=xy,wts={w:ways[w][3] for w in u},wh={w:ways[w][0] for w in u},pois=[p for p in pois],peaks={p[0]:p for p in peaks if str(p[0]) in s}),open('small.json','w'),ensure_ascii=False);print(len(xy),len(need))
