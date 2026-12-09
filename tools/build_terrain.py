import json, pathlib, math, sys
import numpy as np
import rasterio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
src=pathlib.Path(sys.argv[1])
out=pathlib.Path('data/terrain')
bounds=[11,40.7,14.2,43]
maxlevel=12
with rasterio.open(src) as ds:
 for z in range(maxlevel+1):
  nx=2**(z+1); ny=2**z
  dx=360/nx; dy=180/ny
  for x in range(max(0,int((bounds[0]+180)/dx)),min(nx,int((bounds[2]+180)/dx)+1)):
   for y in range(max(0,int((90-bounds[3])/dy)),min(ny,int((90-bounds[1])/dy)+1)):
    w=-180+x*dx;n=90-y*dy
    a=np.zeros((65,65),dtype='<f4')
    reproject(rasterio.band(ds,1),a,src_transform=ds.transform,src_crs=ds.crs,src_nodata=ds.nodata,dst_transform=from_bounds(w-dx/128,n-dy-dy/128,w+dx+dx/128,n+dy/128,65,65),dst_crs='EPSG:4326',dst_nodata=0,resampling=Resampling.bilinear)
    p=out/str(z)/str(x)/(str(y)+'.bin');p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(a.tobytes())
(out/'manifest.json').write_text(json.dumps(dict(bounds=bounds,maxLevel=maxlevel,source='TINITALY 1.1 INGV',license='CC BY 4.0')))
