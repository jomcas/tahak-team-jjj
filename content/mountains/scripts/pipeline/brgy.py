import osmium,pickle,osmium.geom
wkb=osmium.geom.WKBFactory();o=[]
class C(osmium.SimpleHandler):
    def area(s,a):
        if a.tags.get('boundary')=='administrative' and a.tags.get('admin_level') in('9','10'):
            try:o.append((a.tags.get('admin_level'),a.tags.get('name'),{},wkb.create_multipolygon(a)))
            except Exception:pass
C().apply_file('ph.osm.pbf',locations=True,idx='flex_mem');pickle.dump(o,open('brgy.pkl','wb'));print(len(o))
