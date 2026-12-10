import osmium,json,sys
from pathlib import Path
bbox=(11,40.7,14.2,43)
rome=(12.35,41.75,12.75,42.05)
def inside(p,b): return b[0]<=p[0]<=b[2] and b[1]<=p[1]<=b[3]
features=[]
class Extract(osmium.SimpleHandler):
    def node(self,n):
        if n.tags.get("highway")=="street_lamp" and n.location.valid():
            p=[n.location.lon,n.location.lat]
            if inside(p,bbox): features.append({"type":"Feature","geometry":{"type":"Point","coordinates":p},"properties":{"osm_id":n.id,"kind":"lamp"}})
    def way(self,w):
        lit=w.tags.get("lit")
        if not w.tags.get("highway") or lit not in ("yes","24/7","automatic"): return
        if not all(n.location.valid() for n in w.nodes): return
        pts=[[n.location.lon,n.location.lat] for n in w.nodes]
        if len(pts)>1 and any(inside(p,bbox) for p in pts):
            features.append({"type":"Feature","geometry":{"type":"LineString","coordinates":pts},"properties":{"osm_id":w.id,"kind":"road","lit":lit}})
Extract().apply_file(sys.argv[1],locations=True,idx="flex_mem")
out=Path("night-output");out.mkdir(exist_ok=True)
(out/"lighting.geojson").write_text(json.dumps({"type":"FeatureCollection","features":features},separators=(",",":")))
from collections import Counter
counts=Counter(f["properties"]["kind"] for f in features)
local=Counter(f["properties"]["kind"] for f in features if any(inside(p,rome) for p in ([f["geometry"]["coordinates"]] if f["geometry"]["type"]=="Point" else f["geometry"]["coordinates"])))
report={"domain":dict(counts),"rome_bbox":rome,"rome":dict(local),"bytes":(out/"lighting.geojson").stat().st_size,"source":"OpenStreetMap contributors via Geofabrik","license":"ODbL 1.0","note":"Rome rectangular sample, not administrative boundary; ways not clipped; no inferred lighting"}
(out/"report.json").write_text(json.dumps(report,indent=2))
(out/"LICENSE.txt").write_text("Data © OpenStreetMap contributors, ODbL 1.0. https://www.openstreetmap.org/copyright\nExtracted lighting features via Geofabrik; selected and reformatted.\n")
print(json.dumps(report,indent=2))
