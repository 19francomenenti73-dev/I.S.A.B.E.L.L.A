import osmium,json,pathlib,re
rows=[]
class Names(osmium.SimpleHandler):
 def node(self,n):
  t=n.tags
  name=t.get('name:it') or t.get('name')
  if not name or not n.location.valid():return
  x,y=n.location.lon,n.location.lat
  if not (11<=x<=14.2 and 40.7<=y<=43):return
  kind='peak' if t.get('natural')=='peak' else t.get('place')
  if kind not in ('peak','city','town','village','hamlet','suburb','quarter','neighbourhood'):return
  ele=None
  if kind=='peak':
   m=re.fullmatch(r'\s*(\d+(?:[.,]\d+)?)\s*(?:m)?\s*',t.get('ele',''))
   if m:
    v=float(m[1].replace(',','.'))
    if 0<v<3500:ele=round(v)
  rows.append([n.id,name,round(x,6),round(y,6),kind,ele])
Names().apply_file('centro-latest.osm.pbf')
assert len(rows)>100
p=pathlib.Path('data/toponyms');p.mkdir(parents=True,exist_ok=True)
(p/'names.json').write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')))
(p/'README.md').write_text('© OpenStreetMap contributors via Geofabrik. ODbL 1.0. https://www.openstreetmap.org/copyright\nNamed nodes in regional bounding box; elevation from OSM ele tag, not independently surveyed. Missing elevations omitted.\n')
print(len(rows),'named nodes')
