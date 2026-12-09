import osmium, json, pathlib, math
from collections import defaultdict
tiles=defaultdict(list)
class Buildings(osmium.SimpleHandler):
 def way(self,w):
  if not w.tags.get('building') or not w.is_closed(): return
  try: p=[[round(n.lon,6),round(n.lat,6)] for n in w.nodes]
  except osmium.InvalidLocationError: return
  if len(p)<4:return
  x,y=p[0]
  if not (11<=x<=14.2 and 40.7<=y<=43):return
  try:
   h=float(w.tags.get('height','').replace(' m','')); assert 0<h<=500
   source='height'
  except (ValueError,AssertionError):
   try:
    h=float(w.tags.get('building:levels',''))*3; assert 0<h<=500
    source='levels'
   except (ValueError,AssertionError):h=9;source='default'
  tiles[(math.floor(x*50),math.floor(y*50))].append([w.id,h,source,p])
Buildings().apply_file('centro-latest.osm.pbf',locations=True)
out=pathlib.Path('data/buildings');out.mkdir(parents=True,exist_ok=True)
for (x,y),rows in tiles.items():
 (out/f'{x}_{y}.json').write_text(json.dumps(rows,separators=(',',':')))
(out/'manifest.json').write_text(json.dumps({'tiles':len(tiles),'buildings':sum(map(len,tiles.values())),'source':'OpenStreetMap contributors via Geofabrik','license':'ODbL','tileDegrees':0.02}))
