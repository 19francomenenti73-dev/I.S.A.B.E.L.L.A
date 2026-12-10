"""Rasterize documented OSM lighting into sparse XYZ Web Mercator tiles."""
import json, math
from pathlib import Path
from collections import defaultdict
from PIL import Image, ImageDraw, ImageFilter
src=Path("night-output")
features=json.loads((src/"lighting.geojson").read_text())["features"]
out=src/"tiles"
def project(p,z):
    x,y=p; y=max(-85.05112878,min(85.05112878,y))
    n=256*2**z
    return ((x+180)/360*n,(1-math.asinh(math.tan(math.radians(y)))/math.pi)/2*n)
stats={}
for z in (9,10,11,12,13,14,15):
    buckets=defaultdict(list)
    for f in features:
        point=f["geometry"]["type"]=="Point"
        coords=f["geometry"]["coordinates"]
        pts=[project(p,z) for p in ([coords] if point else coords)]
        segments=[pts] if point else zip(pts,pts[1:])
        for seg in segments:
            xs,ys=zip(*seg)
            for x in range(int((min(xs)-8)//256),int((max(xs)+8)//256)+1):
                for y in range(int((min(ys)-8)//256),int((max(ys)+8)//256)+1):
                    buckets[x,y].append((point,seg))
    for (x,y),items in buckets.items():
        mask=Image.new("L",(272,272));d=ImageDraw.Draw(mask)
        for point,seg in items:
            p=[(a-x*256+8,b-y*256+8) for a,b in seg]
            if point:
                a,b=p[0];rad=2 if z>=13 else 1
                d.ellipse((a-rad,b-rad,a+rad,b+rad),fill=210)
            else: d.line(p,fill=135,width=2 if z>=13 else 1)
        glow=mask.filter(ImageFilter.GaussianBlur(2))
        from PIL import ImageChops
        alpha=ImageChops.lighter(mask,glow).crop((8,8,264,264))
        if not alpha.getbbox(): continue
        im=Image.new("RGBA",(256,256),(255,190,95,0));im.putalpha(alpha)
        p=out/str(z)/str(x)/f"{y}.png";p.parent.mkdir(parents=True,exist_ok=True);im.save(p,optimize=True)
    stats[str(z)]=len(list((out/str(z)).rglob("*.png"))) if (out/str(z)).exists() else 0
report={"scheme":"XYZ EPSG:3857","minZoom":9,"maxZoom":15,"tileSize":256,"counts":stats,"bytes":sum(p.stat().st_size for p in out.rglob("*.png")),"source":"OpenStreetMap contributors via Geofabrik","license":"ODbL 1.0","note":"Stylized lighting locations, not measured radiance; missing data is not darkness."}
(src/"tiles-manifest.json").write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
