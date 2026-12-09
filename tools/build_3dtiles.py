import json, pathlib, math, struct
import numpy as np
from pyproj import Transformer
from shapely.geometry import Polygon
from shapely.ops import triangulate
from functools import lru_cache
@lru_cache(maxsize=256)
def read_dem(p): return np.fromfile(p,dtype='<f4').reshape(65,65)
src=pathlib.Path('data/buildings')
out=pathlib.Path('data/buildings3d');out.mkdir(exist_ok=True)
ecef=Transformer.from_crs(4979,4978,always_xy=True)
def elevation(lon,lat):
 z=12; d=180/2**z;x=math.floor((lon+180)/d);y=math.floor((90-lat)/d)
 p=pathlib.Path(f'data/terrain/{z}/{x}/{y}.bin')
 if not p.exists():return None
 a=read_dem(p)
 u=min(64,max(0,round(((lon+180)/d-x)*64)));v=min(64,max(0,round(((90-lat)/d-y)*64)))
 return float(a[v,u])
def glb(p,verts):
 a,idx=np.unique(np.asarray(verts,dtype='<f4'),axis=0,return_inverse=True)
 idx=idx.astype('<u2' if len(a)<=65536 else '<u4')
 pos=a.tobytes();raw=pos+idx.tobytes();raw+=b'\0'*(-len(raw)%4)
 doc=dict(asset={'version':'2.0'},buffers=[{'byteLength':len(raw)}],bufferViews=[{'buffer':0,'byteLength':len(pos),'target':34962},{'buffer':0,'byteOffset':len(pos),'byteLength':idx.nbytes,'target':34963}],accessors=[{'bufferView':0,'componentType':5126,'count':len(a),'type':'VEC3','min':a.min(0).tolist(),'max':a.max(0).tolist()},{'bufferView':1,'componentType':5123 if idx.itemsize==2 else 5125,'count':len(idx),'type':'SCALAR'}],materials=[{'doubleSided':True,'pbrMetallicRoughness':{'baseColorFactor':[.66,.59,.51,1],'metallicFactor':0,'roughnessFactor':1}}],meshes=[{'primitives':[{'attributes':{'POSITION':0},'indices':1,'material':0}]}],nodes=[{'mesh':0}],scenes=[{'nodes':[0]}],scene=0)
 j=json.dumps(doc,separators=(',',':')).encode();j+=b' '*(-len(j)%4)
 p.write_bytes(struct.pack('<4sII',b'glTF',2,28+len(j)+len(raw))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(raw),b'BIN\0')+raw)

children=[]
for f in sorted(src.glob('*_*.json')):
 rows=json.loads(f.read_text());x,y=map(int,f.stem.split('_'));lon=(x+.5)/50;lat=(y+.5)/50
 origin=np.array(ecef.transform(lon,lat,0));verts=[];bounds=[]
 def point(q,h):
  v=np.array(ecef.transform(q[0],q[1],h))-origin
  return [v[0],v[2],-v[1]]
 for _,h,source,pts in rows:
  ground=elevation(*pts[0])
  if ground is None:continue
  poly=Polygon(pts)
  if not poly.is_valid or poly.area==0:continue
  for t in triangulate(poly):
   if not poly.covers(t):continue
   verts.extend(point(q,ground+h) for q in list(t.exterior.coords)[:3])
  for a,b in zip(pts,pts[1:]):
   A,B,C,D=point(a,ground),point(b,ground),point(b,ground+h),point(a,ground+h)
   verts.extend([A,B,C,A,C,D])
  bounds.extend((q[0],q[1],z) for q in pts for z in (ground,ground+h))
 if not verts:continue
 glb(out/(f.stem+'.glb'),verts)
 a=np.array(bounds);lo=a.min(0);hi=a.max(0)
 region=[*map(math.radians,lo[:2]),*map(math.radians,hi[:2]),float(lo[2]-5),float(hi[2]+5)]
 children.append(dict(boundingVolume={'region':region},geometricError=0,transform=[1,0,0,0,0,1,0,0,0,0,1,0,*origin.tolist(),1],content={'uri':f.stem+'.glb'}))
def group(items):
 regions=np.array([i['boundingVolume']['region'] for i in items])
 r=[regions[:,0].min(),regions[:,1].min(),regions[:,2].max(),regions[:,3].max(),regions[:,4].min(),regions[:,5].max()]
 if len(items)<=16:return dict(boundingVolume={'region':r},geometricError=150,refine='ADD',children=items)
 axis=0 if r[2]-r[0]>r[3]-r[1] else 1
 items.sort(key=lambda i:i['boundingVolume']['region'][axis]);m=len(items)//2
 return dict(boundingVolume={'region':r},geometricError=500,refine='ADD',children=[group(items[:m]),group(items[m:])])
(out/'tileset.json').write_text(json.dumps(dict(asset={'version':'1.1','copyright':'OpenStreetMap contributors ODbL; TINITALY INGV CC BY 4.0'},geometricError=500,root=group(children)),separators=(',',':')))
