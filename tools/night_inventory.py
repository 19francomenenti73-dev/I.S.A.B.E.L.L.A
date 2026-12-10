"""Offline OSM lighting inventory; no inferred lighting."""
import osmium, json, sys, collections
from pathlib import Path
bbox=(11,40.7,14.2,43)
counts=collections.Counter()
def inside(x,y): return bbox[0]<=x<=bbox[2] and bbox[1]<=y<=bbox[3]
class Inventory(osmium.SimpleHandler):
    def node(self,n):
        if n.tags.get("highway")=="street_lamp" and n.location.valid() and inside(n.location.lon,n.location.lat):
            counts["lamps"]+=1
    def way(self,w):
        if not w.tags.get("highway"): return
        lit=w.tags.get("lit","unknown")
        if any(n.location.valid() and inside(n.location.lon,n.location.lat) for n in w.nodes):
            counts["road_ways_"+lit]+=1
Inventory().apply_file(sys.argv[1],locations=True,idx="flex_mem")
Path(sys.argv[2]).write_text(json.dumps({"bbox":bbox,"counts":dict(counts),"source":"OpenStreetMap contributors via public Geofabrik","license":"ODbL 1.0","note":"Counts of OSM ways, not unique roads or completeness estimates"},indent=2))
