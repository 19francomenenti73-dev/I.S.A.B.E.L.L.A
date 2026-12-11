// Only published IRIDE artifacts; no upstream radar requests.
const irideBase='https://raw.githubusercontent.com/19francomenenti73-dev/Iride/main/docs/data/';
const radarEntities=new Cesium.CustomDataSource('IRIDE');viewer.dataSources.add(radarEntities);
const radarStatus=document.createElement('small');document.querySelector('header').append(radarStatus);
let radarLayer=null;

 // Independent observed 2D radar. IRIDE PNG uses EPSG:3857, so use a one-tile WebMercator scheme.
 let overlayStamp='', overlayBusy=false, overlayEnabled=true;
 const overlayButton=document.createElement('button');overlayButton.textContent='Radar 2D ON';document.querySelector('header').append(overlayButton);
 const overlayStatus=document.createElement('small');document.querySelector('header').append(overlayStatus);
 overlayButton.onclick=()=>{overlayEnabled=!overlayEnabled;if(radarLayer)radarLayer.show=overlayEnabled;overlayButton.textContent='Radar 2D '+(overlayEnabled?'ON':'OFF');viewer.scene.requestRender();};
 async function refreshObservedOverlay(d){
 if(overlayBusy)return;overlayBusy=true;
 try{
 const o=d.radar_overlay,t=Date.parse(d.timestamp);
 if(!o||o.image!=='data/iride_radar.png'||!Number.isFinite(t)||Date.now()-t>5400000||t>Date.now()+300000)throw Error('raster assente o scaduto');
 const [[south,west],[north,east]]=o.bounds;
 if(![south,west,north,east].every(Number.isFinite)||south>=north||west>=east||south< -85||north>85||west< -180||east>180)throw Error('bounds non validi');
 if(overlayStamp===d.timestamp&&radarLayer)return;
 const projection=new Cesium.WebMercatorProjection();
 const sw=projection.project(Cesium.Cartographic.fromDegrees(west,south)),ne=projection.project(Cesium.Cartographic.fromDegrees(east,north));
 const scheme=new Cesium.WebMercatorTilingScheme({numberOfLevelZeroTilesX:1,numberOfLevelZeroTilesY:1,rectangleSouthwestInMeters:new Cesium.Cartesian2(sw.x,sw.y),rectangleNortheastInMeters:new Cesium.Cartesian2(ne.x,ne.y)});
 const url=irideBase+'iride_radar.png?t='+encodeURIComponent(d.timestamp);
 const image=await Cesium.Resource.fetchImage({url});
 if(!image)throw Error('PNG non disponibile');
 const provider={tilingScheme:scheme,rectangle:scheme.rectangle,tileWidth:image.width,tileHeight:image.height,minimumLevel:0,maximumLevel:0,hasAlphaChannel:true,errorEvent:new Cesium.Event(),credit:new Cesium.Credit(d.source?.provider==='Radar-DPC'?'Radar-DPC CC BY-SA 4.0 · I.R.I.D.E.':'EUMETNET OPERA CC BY 4.0 · I.R.I.D.E.',true),requestImage:()=>Promise.resolve(image),getTileCredits:()=>undefined,pickFeatures:()=>undefined};
 const next=viewer.imageryLayers.addImageryProvider(provider);next.alpha=.75;next.show=overlayEnabled;
 if(radarLayer)viewer.imageryLayers.remove(radarLayer);radarLayer=next;overlayStamp=d.timestamp;
 overlayStatus.textContent='Radar 2D · '+d.timestamp+' · '+(d.source?.provider==='Radar-DPC'?'Radar-DPC CC BY-SA 4.0':'EUMETNET OPERA CC BY 4.0');
 }catch(e){if(radarLayer){viewer.imageryLayers.remove(radarLayer);radarLayer=null;}overlayStamp='';overlayStatus.textContent='Radar 2D non disponibile: '+e.message;}finally{overlayBusy=false;viewer.scene.requestRender();}
 }

const region={west:10.5,east:15,south:40.5,north:43.3};
function regional(c){const p=[[c.lat,c.lon],...(c.perimeter||[])].filter(x=>Array.isArray(x)&&x.length>=2&&x.every(Number.isFinite));return p.length&&Math.min(...p.map(x=>x[0]))<=region.north&&Math.max(...p.map(x=>x[0]))>=region.south&&Math.min(...p.map(x=>x[1]))<=region.east&&Math.max(...p.map(x=>x[1]))>=region.west}
async function refreshRadar(){try{const res=await fetch(irideBase+'iride.json',{cache:'no-cache'});if(!res.ok)throw Error('IRIDE '+res.status);const d=await res.json();if(!Array.isArray(d.cells)||!Number.isFinite(Date.parse(d.timestamp)))throw Error('schema');void refreshObservedOverlay(d);const cells=d.cells.filter(regional);radarEntities.entities.removeAll();for(const c of cells){radarEntities.entities.add({position:Cesium.Cartesian3.fromDegrees(c.lon,c.lat),point:{pixelSize:12,color:Cesium.Color.CYAN,heightReference:Cesium.HeightReference.CLAMP_TO_GROUND},name:c.id,description:'DBZH max: '+Number(c.max_dbz)+' · centroid radar 2D'});for(const [key,color] of [['real',Cesium.Color.CYAN],['predictive_30m',Cesium.Color.YELLOW],['predictive_60m',Cesium.Color.ORANGE],['predictive_180m',Cesium.Color.RED]]){const v=c.vectors?.[key];if(Array.isArray(v)&&v.length>=2&&v.every(p=>Array.isArray(p)&&p.length>=2&&p.every(Number.isFinite)))radarEntities.entities.add({polyline:{positions:Cesium.Cartesian3.fromDegreesArray(v.flatMap(p=>[p[1],p[0]])),width:3,material:color,clampToGround:true}})}}const age=Math.max(0,Math.round((Date.now()-Date.parse(d.timestamp))/60000));radarStatus.textContent='IRIDE · '+d.timestamp+' · '+age+' min · '+cells.length+' celle nel riquadro Lazio esteso'+(age>60?' · DATI NON RECENTI':'')+' · '+(d.source?.attribution||'EUMETNET OPERA CC BY 4.0');}catch(e){radarStatus.textContent='IRIDE non disponibile; eventuali dati precedenti conservati. '+e.message}}
const volumeStatus=document.createElement('small');document.querySelector('header').append(volumeStatus);
let volumePrimitive=null, volumeBusy=false;
const volumeButton=document.createElement('button');volumeButton.textContent='Radar 3D';document.querySelector('header').append(volumeButton);
let volumeEnabled=true;
volumeButton.onclick=()=>{volumeEnabled=!volumeEnabled;if(volumePrimitive)volumePrimitive.show=volumeEnabled;syncMode();volumeButton.textContent=volumeEnabled?'Radar 3D':'Radar 3D OFF';window.irideLiveSync?.();viewer.scene.requestRender();};
function radarColor(dbz){return Cesium.Color.fromCssColorString(dbz>=55?'#d928d9':dbz>=45?'#ed3030':dbz>=35?'#ff9b20':dbz>=25?'#e7e83c':'#36c9a1').withAlpha(0.32);}

let isoMode=true, isoPrimitive=null, testIso=null, testActive=false;
const modeButton=document.createElement('button');modeButton.textContent='Ologramma / strati';modeButton.style.display='none';document.querySelector('header').append(modeButton);
function syncMode(){if(volumePrimitive)volumePrimitive.show=volumeEnabled&&!testActive&&!isoMode;if(isoPrimitive)isoPrimitive.show=volumeEnabled&&!testActive&&isoMode;if(testIso)testIso.show=testActive&&isoMode;}
modeButton.onclick=()=>{isoMode=!isoMode;syncMode();viewer.scene.requestRender();};
function isoMeshes(n,levels,point,value){
 const out=[], offsets=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]], tetra=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
 for(const threshold of [20,35,45,55]){
 const pos=[];
 function triangle(a,b,c){for(const p of [a,b,c])pos.push(p.x,p.y,p.z);}
 for(let z=0;z<levels-1;z++)for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){
 const vals=offsets.map(o=>value(x+o[0],y+o[1],z+o[2]));if(vals.some(v=>!Number.isFinite(v))||Math.min(...vals)>=threshold||Math.max(...vals)<threshold)continue;
 const pts=offsets.map(o=>point(x+o[0],y+o[1],z+o[2]));
 const edge=(a,b)=>Cesium.Cartesian3.lerp(pts[a],pts[b],(threshold-vals[a])/(vals[b]-vals[a]),new Cesium.Cartesian3());
 for(const t of tetra){const a=t.filter(i=>vals[i]>=threshold),b=t.filter(i=>vals[i]<threshold);if(a.length===1)triangle(...b.map(j=>edge(a[0],j)));else if(b.length===1)triangle(...a.map(j=>edge(b[0],j)));else if(a.length===2){const p=edge(a[0],b[0]),q=edge(a[0],b[1]),r=edge(a[1],b[0]),s=edge(a[1],b[1]);triangle(p,q,r);triangle(q,s,r);}}
 }
 if(pos.length){const geometry=new Cesium.Geometry({attributes:{position:new Cesium.GeometryAttribute({componentDatatype:Cesium.ComponentDatatype.DOUBLE,componentsPerAttribute:3,values:new Float64Array(pos)})},primitiveType:Cesium.PrimitiveType.TRIANGLES,boundingSphere:Cesium.BoundingSphere.fromVertices(pos)});out.push(new Cesium.GeometryInstance({geometry,attributes:{color:Cesium.ColorGeometryInstanceAttribute.fromColor(radarColor(threshold).withAlpha(threshold===20?.12:.28))}}));}
 }return out;
}
function makeIso(instances){return instances.length?viewer.scene.primitives.add(new Cesium.Primitive({geometryInstances:instances,appearance:new Cesium.PerInstanceColorAppearance({flat:true,translucent:true,closed:false}),asynchronous:false})):null;}

async function refreshVolumes(){
 if(volumeBusy)return;volumeBusy=true;
 try{
 const base=irideBase+'dpc3d/';
 const get=async p=>{const r=await fetch(base+p,{cache:'no-cache'});if(!r.ok)throw Error('CAPPI HTTP '+r.status);return r.json();};
 const m=await get('manifest.json');
 if(m.status!=='ok'||!Number.isFinite(Date.parse(m.timestamp))||Date.now()-Date.parse(m.timestamp)>5400000)throw Error('CAPPI non disponibili o obsoleti');
 const instances=[],isos=[];let count=0,missing=0;
 for(const [id,file] of Object.entries(m.cells||{})){
 if(!/^[A-Za-z0-9_-]+\.json$/.test(file))continue;
 const v=await get(file);if(v.track_id!==id||v.timestamp!==m.timestamp||v.base_timestamp!==m.base_timestamp)continue;
 const g=v.grid_georeference?.corners_lonlat,n=v.side;
 if(n!==32||!Array.isArray(g)||g.length!==33||!g.every(row=>Array.isArray(row)&&row.length===33&&row.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))){missing++;continue;}
 if(!Array.isArray(v.layers)||v.layers.length!==10||!Array.isArray(v.altitudes_m)||v.altitudes_m.length!==10)continue;
 let used=false;
 for(let k=0;k<10;k++){const h=v.altitudes_m[k];if(h!==(k+1)*1000)continue;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
 const code=v.layers[k]?.[y]?.[x];if(!Number.isInteger(code)||code<2||code>246)continue;
 const dbz=(code-2)/2-32;if(dbz<20)continue;
 const p=[g[y][x],g[y][x+1],g[y+1][x+1],g[y+1][x]];
 if(Math.max(...p.map(q=>q[0]))<region.west||Math.min(...p.map(q=>q[0]))>region.east||Math.max(...p.map(q=>q[1]))<region.south||Math.min(...p.map(q=>q[1]))>region.north)continue;
 instances.push(new Cesium.GeometryInstance({geometry:new Cesium.PolygonGeometry({polygonHierarchy:new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromDegreesArray(p.flat())),height:h,extrudedHeight:h-180,vertexFormat:Cesium.PerInstanceColorAppearance.FLAT_VERTEX_FORMAT}),attributes:{color:Cesium.ColorGeometryInstanceAttribute.fromColor(radarColor(dbz))}}));used=true;
 }}if(used){count++;isos.push(...isoMeshes(n,10,(x,y,z)=>{const p=[g[y][x],g[y][x+1],g[y+1][x],g[y+1][x+1]];return Cesium.Cartesian3.fromDegrees(p.reduce((a,b)=>a+b[0],0)/4,p.reduce((a,b)=>a+b[1],0)/4,v.altitudes_m[z]);},(x,y,z)=>{const code=v.layers[z]?.[y]?.[x];return code>=2&&code<=246?(code-2)/2-32:NaN;}));}
 }
 if(volumePrimitive){viewer.scene.primitives.remove(volumePrimitive);volumePrimitive=null;}
 if(instances.length){volumePrimitive=viewer.scene.primitives.add(new Cesium.Primitive({geometryInstances:instances,appearance:new Cesium.PerInstanceColorAppearance({flat:true,translucent:true,closed:false}),asynchronous:true,show:volumeEnabled}));}
 if(isoPrimitive)viewer.scene.primitives.remove(isoPrimitive);isoPrimitive=makeIso(isos);syncMode();
 volumeStatus.textContent='CAPPI Radar-DPC · CC BY-SA 4.0 · '+m.timestamp+' · '+count+' volumi regionali · soglia 20 dBZ · isosuperfici interpolate · quote nominali, datum da verificare'+(missing?' · '+missing+' griglie senza georeferenziazione escluse':'');
 }catch(e){if(isoPrimitive){viewer.scene.primitives.remove(isoPrimitive);isoPrimitive=null;}if(volumePrimitive){viewer.scene.primitives.remove(volumePrimitive);volumePrimitive=null;}volumeStatus.textContent='Radar 3D: '+e.message;}finally{volumeBusy=false;viewer.scene.requestRender();}
}
refreshRadar();setInterval(refreshRadar,300000);

(()=>{let test=null;const b=document.createElement('button');b.textContent='TEST radar 3D';document.querySelector('header').append(b);const label=document.createElement('div');label.style.cssText='position:fixed;bottom:48px;left:8px;right:8px;background:#822;color:white;padding:5px;font:11px system-ui;text-align:center;border-radius:4px;z-index:10;display:none';label.textContent='SIMULAZIONE GRAFICA — NON DATI METEO';document.body.append(label);b.onclick=()=>{if(test){viewer.scene.primitives.remove(test);test=null;if(testIso){viewer.scene.primitives.remove(testIso);testIso=null;}testActive=false;syncMode();label.style.display='none';radarEntities.show=true;syncMode();return;}const instances=[];for(let k=1;k<=10;k++)for(let y=-7;y<=7;y++)for(let x=-7;x<=7;x++){const d=Math.hypot(x-k*.18,y);const dbz=65-d*5-k*2;if(dbz<20)continue;const lon=12.65+x*.025,lat=41.9+y*.019;instances.push(new Cesium.GeometryInstance({geometry:new Cesium.RectangleGeometry({rectangle:Cesium.Rectangle.fromDegrees(lon-.0125,lat-.0095,lon+.0125,lat+.0095),height:k*1000,extrudedHeight:k*1000-180,vertexFormat:Cesium.PerInstanceColorAppearance.FLAT_VERTEX_FORMAT}),attributes:{color:Cesium.ColorGeometryInstanceAttribute.fromColor(radarColor(dbz))}}));}test=viewer.scene.primitives.add(new Cesium.Primitive({geometryInstances:instances,appearance:new Cesium.PerInstanceColorAppearance({flat:true,translucent:true}),asynchronous:true}));testActive=true;testIso=makeIso(isoMeshes(17,10,(x,y,z)=>Cesium.Cartesian3.fromDegrees(12.65+(x-8)*.025,41.9+(y-8)*.019,(z+1)*1000),(x,y,z)=>65-Math.hypot(x-8-(z+1)*.18,y-8)*5-(z+1)*2));syncMode();radarEntities.show=false;if(volumePrimitive)volumePrimitive.show=false;label.style.display='block';document.querySelector('header').classList.add('collapsed');viewer.camera.lookAt(Cesium.Cartesian3.fromDegrees(12.65,41.9,5000),new Cesium.HeadingPitchRange(0,Cesium.Math.toRadians(-20),65000));viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);};viewer.scene.preRender.addEventListener(()=>{if(test){test.show=!isoMode;syncMode();}});})();


/* Original IRIDE V11 standalone WebGL panel; no changes to Cesium CAPPI. */
(()=>{
const button=document.createElement('button');button.textContent='V11 IRIDE';document.querySelector('header').append(button);
const panel=document.createElement('div');panel.style.cssText='position:fixed;inset:8% 3% 8%;z-index:100;background:#08121f;color:white;display:none;flex-direction:column;padding:8px;gap:6px;border:1px solid #456;border-radius:8px';
const bar=document.createElement('div'),select=document.createElement('select'),close=document.createElement('button'),status=document.createElement('small'),canvas=document.createElement('canvas');
close.textContent='Chiudi V11';bar.append(select,close);canvas.style.cssText='width:100%;flex:1;min-height:0;touch-action:none';panel.append(bar,status,canvas);document.body.append(panel);
let gl,program,uniforms,texture,distanceTexture,shapeTexture,activeCell,yaw=-.35,pitch=.34,distance=7.1,cells=[],generation=0;
const fragment="#version 300 es\nprecision highp float;\nin vec2 uv;\nout vec4 outputColor;\nuniform vec2 resolution;\nuniform vec3 cameraPosition;\nuniform vec3 cameraRight;\nuniform vec3 cameraUp;\nuniform vec3 cameraForward;\nuniform float fov;\nuniform sampler2D radarTexture;\nuniform sampler2D distanceTexture;\nuniform sampler2D shapeTexture;\nuniform int renderMode;\nconst vec3 BG=vec3(.008,.018,.031);\n\nvec4 radar(vec2 p){\n if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))return vec4(0.);\n return texture(radarTexture,p);\n}\nfloat echoClass(vec3 c){\n if(c.b>c.r*1.22 && c.b>c.g*1.12)return 1.;\n if(c.g>c.r*1.12 && c.g>c.b*1.05)return 2.;\n if(c.r>.65 && c.g>.55 && c.b<.35)return 3.;\n if(c.r>.65 && c.g<.50 && c.b<.35)return 4.;\n if(c.r>.60 && c.b>.35 && c.g<.40)return 5.;\n return 0.;\n}\nvec4 masks(vec2 uv){\n vec4 r=radar(uv);float k=echoClass(r.rgb);\n return vec4(k==1.?r.a:0.,k==2.?r.a:0.,k==3.?r.a:0.,k>=4.?r.a:0.);\n}\nfloat densityV11(vec3 p,out vec3 cellColor,out float klass){\n cellColor=vec3(0.);klass=0.;\n if(p.y<.04||p.y>3.75)return 0.;\n vec2 uvMap=vec2((p.x+2.25)/4.5,(p.z+2.25)/4.5);\n float h=p.y;\n vec4 direct=masks(uvMap),spread=direct;\n vec2 edge=clamp(uvMap,0.,1.);\n vec2 distances=texture(distanceTexture,edge).rg*1.414214+length(uvMap-edge);\n float rb=.012+.09*smoothstep(.25,3.,h);\n float rg=.009+.055*smoothstep(.20,2.5,h);\n spread.r=exp(-pow(distances.r/max(rb,.001),2.)*2.);\n spread.g=exp(-pow(distances.g/max(rg,.001),2.)*2.);\n vec4 eroded=direct;\n for(int i=0;i<4;i++){\n  float angle=float(i)*1.5707963;\n  eroded=min(eroded,masks(uvMap+vec2(cos(angle),sin(angle))/72.));\n }\n vec4 base=radar(uvMap);\n float k=echoClass(base.rgb);\n float blue=direct.r*.025*exp(-pow((h-.48)/.34,2.))+\n  spread.r*.18*exp(-pow((h-2.55)/.66,2.));\n float green=direct.g*.035*exp(-pow((h-.72)/.42,2.))+\n  spread.g*.26*exp(-pow((h-1.95)/.62,2.));\n float yellow=mix(direct.b,eroded.b,.10)*.54*exp(-pow((h-1.10)/.48,2.));\n float hot=mix(direct.a,eroded.a,k==5.?.30:.20)*\n  (k==5.?.92:.78)*exp(-pow((h-1.04)/.43,2.));\n float density=max(max(blue,green),max(yellow,hot));\n if(density<=.001)return 0.;\n if(density==hot){cellColor=base.rgb;klass=k;}\n else if(density==yellow){cellColor=vec3(.957,.831,.243);klass=3.;}\n else if(density==green){cellColor=vec3(.141,.741,.439);klass=2.;}\n else{cellColor=vec3(.224,.494,.910);klass=1.;}\n if(renderMode==2){\n  float line=1.-smoothstep(.04,.16,abs(fract(h*9.)-.5));\n  density*=.12+.88*line;\n }\n return density;\n}\nfloat densityAt(vec3 p,out vec3 cellColor,out float klass){\n if(renderMode==0)return densityV11(p,cellColor,klass);\n cellColor=vec3(0.);klass=0.;\n if(p.y<.04||p.y>3.75)return 0.;\n vec2 q=(p.xz+2.25)/4.5;\n if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.))))return 0.;\n float h=p.y;\n vec4 field=texture(shapeTexture,q);\n float dbz=field.r*90.;\n float localTop=clamp(dbz/55.,0.,1.);\n vec2 ds=texture(distanceTexture,q).rg*1.414214;\n float blue=exp(-pow(ds.r/(.012+.085*smoothstep(.25,3.,h)),2.)*2.)*\n  .20*exp(-pow((h-(1.85+.65*localTop))/.62,2.));\n float green=exp(-pow(ds.g/(.009+.05*smoothstep(.20,2.5,h)),2.)*2.)*\n  .30*exp(-pow((h-(1.40+.55*localTop))/.62,2.));\n float yellow=smoothstep(27.,34.,dbz)*.60*exp(-pow((h-1.05)/.58,2.));\n float red=smoothstep(33.,43.,dbz)*.82*exp(-pow((h-.85)/.52,2.));\n float magenta=smoothstep(43.,55.,dbz)*.98*exp(-pow((h-.68)/.43,2.));\n float d=max(max(blue,green),max(yellow,max(red,magenta)));\n if(d==magenta){cellColor=vec3(.93,.16,.76);klass=5.;}\n else if(d==red){cellColor=vec3(.95,.20,.12);klass=4.;}\n else if(d==yellow){cellColor=vec3(.96,.83,.24);klass=3.;}\n else if(d==green){cellColor=vec3(.14,.74,.44);klass=2.;}\n else{cellColor=vec3(.22,.49,.91);klass=1.;}\n return d;\n}\nfloat fieldAt(vec3 p){vec3 c;float k;return densityAt(p,c,k);}\nbool intersectBox(vec3 ro,vec3 rd,out float nearT,out float farT){\n vec3 low=vec3(-2.8,.04,-2.8),high=vec3(2.8,3.75,2.8);\n vec3 inv=1./rd,a=(low-ro)*inv,b=(high-ro)*inv;\n vec3 mn=min(a,b),mx=max(a,b);\n nearT=max(max(mn.x,mn.y),mn.z);\n farT=min(min(mx.x,mx.y),mx.z);\n return farT>max(nearT,0.);\n}\nvec3 surfaceNormal(vec3 p){\n float e=.025;\n vec3 n=vec3(fieldAt(p+vec3(e,0.,0.))-fieldAt(p-vec3(e,0.,0.)),\n  fieldAt(p+vec3(0.,e,0.))-fieldAt(p-vec3(0.,e,0.)),\n  fieldAt(p+vec3(0.,0.,e))-fieldAt(p-vec3(0.,0.,e)));\n return normalize(-n+vec3(.00001));\n}\nvoid main(){\n vec2 screen=uv*2.-1.;screen.x*=resolution.x/resolution.y;\n vec3 direction=normalize(cameraForward+cameraRight*screen.x*fov+cameraUp*screen.y*fov);\n float nearT,farT;vec3 result=BG;float floorT=-1.;\n if(direction.y<-.0001)floorT=(.04-cameraPosition.y)/direction.y;\n if(floorT>0.){\n  vec3 fp=cameraPosition+direction*floorT;\n  if(abs(fp.x)<=2.25&&abs(fp.z)<=2.25){\n   vec2 floorUV=vec2((fp.x+2.25)/4.5,(fp.z+2.25)/4.5);\n   vec4 base=radar(floorUV);result=mix(BG,base.rgb,base.a);\n  }\n }\n if(intersectBox(cameraPosition,direction,nearT,farT)){\n  float startT=max(nearT,0.),endT=farT;\n  if(floorT>startT)endT=min(endT,floorT);\n  float stepSize=max((endT-startT)/160.,.001);\n  float transparency=1.;vec3 volume=vec3(0.);\n  if(renderMode==1||renderMode==2){\n   float previous=0.;\n   for(int i=0;i<160;i++){\n    float t=startT+(float(i)+.5)*stepSize;\n    vec3 p=cameraPosition+direction*t;\n    float d=fieldAt(p);\n    if((d>=.075&&previous<.075)||(renderMode==2&&d>=.38&&previous<.38)){\n     float level=d>=.38&&previous<.38&&renderMode==2?.38:.075;\n     float blend=clamp((level-previous)/max(d-previous,.00001),0.,1.);\n     p-=direction*stepSize*(1.-blend);\n     vec3 cellColor;float klass;densityAt(p,cellColor,klass);\n     vec3 normal=surfaceNormal(p),light=normalize(vec3(-.45,.85,.55));\n     float diffuse=max(dot(normal,light),0.);\n     float rim=pow(1.-abs(dot(normal,-direction)),2.);\n     float alpha=klass<=2.?.16:(klass==3.?.45:.78);\n     if(renderMode==2)alpha=klass<=2.?.09:(klass==3.?.23:.48);\n     if(renderMode==2)cellColor*=1.05+.45*rim;\n     volume+=transparency*alpha*cellColor*(.55+.40*diffuse+.15*rim);\n     transparency*=1.-alpha;\n     if(transparency<.03)break;\n    }\n    previous=d;\n   }\n   result=volume+transparency*result;\n  }else{\n   for(int i=0;i<160;i++){\n    float t=startT+(float(i)+.5)*stepSize;\n    vec3 p=cameraPosition+direction*t,cellColor;float klass;\n    float density=densityAt(p,cellColor,klass);\n    if(density>.012){\n     float alpha=1.-exp(-density*stepSize*(renderMode==0?5.2:2.2));\n     alpha=renderMode==0?min(.88,alpha):min(.42,alpha);\n     volume+=transparency*alpha*cellColor;\n     transparency*=1.-alpha;\n    }\n    if(transparency<.018)break;\n   }\n   result=volume+transparency*result;\n  }\n }\n outputColor=vec4(result,1.);\n}";
function compile(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;}
function init(){gl=canvas.getContext('webgl2');if(!gl)throw Error('WebGL2 non disponibile');program=gl.createProgram();gl.attachShader(program,compile(gl.VERTEX_SHADER,'#version 300 es\nout vec2 uv;void main(){vec2 p=vec2(float(gl_VertexID%2),float(gl_VertexID/2));uv=p;gl_Position=vec4(p*2.-1.,0.,1.);}'));gl.attachShader(program,compile(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);uniforms={};for(const n of ['radarTexture','distanceTexture','shapeTexture','resolution','cameraPosition','cameraRight','cameraUp','cameraForward','fov','renderMode'])uniforms[n]=gl.getUniformLocation(program,n);texture=gl.createTexture();distanceTexture=gl.createTexture();shapeTexture=gl.createTexture();gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);for(const [p,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);}
function radarColor(dbz){
 if(dbz>=45)return [237,66,200,255];
 if(dbz>=35)return [240,120,50,255];
 if(dbz>=30)return [244,212,62,255];
 if(dbz>=25)return [36,189,112,255];
 if(dbz>=15)return [57,126,232,255];
 return [0,0,0,0];
    }function uploadRadarMatrix(cell){
 const matrix=cell.grid_matrix;
 if(!Array.isArray(matrix)||matrix.length!==72){
  throw Error('Matrice DBZH 72×72 non disponibile');
 }
 const width=72,height=72;
 const pixels=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++){
  const row=matrix[y]||[];
  if(!Array.isArray(row)||row.length!==72){
   throw Error('Riga matrice DBZH non valida');
  }
  for(let x=0;x<width;x++){
   const value=Number(row[x]);
   const rgba=radarColor(Number.isFinite(value)?value:0);
   const offset=(y*width+x)*4;
   pixels[offset]=rgba[0];
   pixels[offset+1]=rgba[1];
   pixels[offset+2]=rgba[2];
   pixels[offset+3]=rgba[3];
  }
 }

 const shape=new Uint8Array(width*height*4);
 const weights=[1,4,6,4,1];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  let total=0;
  for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
   const v=Number(matrix[y+dy]?.[x+dx])||0;
   total+=Math.max(0,v)*weights[dy+2]*weights[dx+2];
  }
  shape[(y*width+x)*4]=Math.round(Math.min(90,total/256)/90*255);
  shape[(y*width+x)*4+3]=255;
 }
 gl.activeTexture(gl.TEXTURE2);
 gl.bindTexture(gl.TEXTURE_2D,shapeTexture);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,shape);
 gl.uniform1i(uniforms.shapeTexture,2);

 const distances=new Uint8Array(width*height*4);
 const seeds=[[],[]];
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const v=Number(matrix[y][x]);
  if(v>=15&&v<25)seeds[0].push([x,y]);  if(v>=25&&v<30)seeds[1].push([x,y]);
 }
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const offset=(y*width+x)*4;
  for(let k=0;k<2;k++){
   let best=width*width*2;
   for(const [sx,sy] of seeds[k]){
    best=Math.min(best,(x-sx)**2+(y-sy)**2);
   }
   distances[offset+k]=Math.round(Math.sqrt(best)/width/Math.SQRT2*255);
  }
  distances[offset+3]=255;
 }
 gl.activeTexture(gl.TEXTURE1);
 gl.bindTexture(gl.TEXTURE_2D,distanceTexture);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,distances);
 gl.uniform1i(uniforms.distanceTexture,1);

 gl.activeTexture(gl.TEXTURE0);
 gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);
 gl.texImage2D(
  gl.TEXTURE_2D,0,gl.RGBA,width,height,0,
  gl.RGBA,gl.UNSIGNED_BYTE,pixels
 );
}


const norm=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n);},cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function draw(){if(!activeCell||panel.style.display==='none')return;const rect=canvas.getBoundingClientRect(),ratio=Math.min(devicePixelRatio||1,1.35);canvas.width=Math.max(1,Math.round(rect.width*ratio));canvas.height=Math.max(1,Math.round(rect.height*ratio));gl.viewport(0,0,canvas.width,canvas.height);gl.useProgram(program);const cp=Math.cos(pitch),camera=[distance*cp*Math.sin(yaw),.9+distance*Math.sin(pitch),distance*cp*Math.cos(yaw)],forward=norm([-camera[0],.9-camera[1],-camera[2]]),right=norm(cross(forward,[0,1,0])),up=norm(cross(right,forward));gl.uniform1i(uniforms.radarTexture,0);gl.uniform1i(uniforms.distanceTexture,1);gl.uniform1i(uniforms.shapeTexture,2);gl.uniform2f(uniforms.resolution,canvas.width,canvas.height);gl.uniform3fv(uniforms.cameraPosition,camera);gl.uniform3fv(uniforms.cameraRight,right);gl.uniform3fv(uniforms.cameraUp,up);gl.uniform3fv(uniforms.cameraForward,forward);gl.uniform1f(uniforms.fov,Math.tan(32*Math.PI/180));gl.uniform1i(uniforms.renderMode,0);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);}
function choose(){try{activeCell=null;const c=cells[Number(select.value)];if(!c)return;if(!program)init();uploadRadarMatrix(c);activeCell=c;yaw=-.35;pitch=.34;distance=7.1;requestAnimationFrame(draw);}catch(e){status.textContent='V11: '+e.message;}}
select.onchange=choose;close.onclick=()=>{generation++;panel.style.display='none';activeCell=null;};
button.onclick=async()=>{const token=++generation;panel.style.display='flex';activeCell=null;select.replaceChildren();status.textContent='Caricamento V11';try{const res=await fetch(irideBase+'iride.json',{cache:'no-cache'});if(!res.ok)throw Error('HTTP '+res.status);const d=await res.json();if(token!==generation)return;const t=Date.parse(d.timestamp);if(!Number.isFinite(t)||Date.now()-t>5400000||t>Date.now()+300000)throw Error('dati non recenti');cells=d.cells.filter(c=>c['3d_available']===true&&Array.isArray(c.grid_matrix)&&c.grid_matrix.length===72).sort((a,b)=>Number(regional(b))-Number(regional(a)));cells.forEach((c,i)=>{const o=document.createElement('option');o.value=i;o.textContent=(regional(c)?'Lazio · ':'')+(c.track_id||c.id)+' · '+c.max_dbz+' dBZ';select.append(o);});status.textContent='V11 originale · quote ricostruite, non misurate · '+d.timestamp+' · '+(d.source?.attribution||(d.source?.provider==='Radar-DPC'?'Radar-DPC CC BY-SA 4.0':'EUMETNET OPERA CC BY 4.0'))+(cells.length?'':' · nessuna cella disponibile');if(cells.length)choose();}catch(e){if(token===generation)status.textContent='V11: '+e.message;}};
let drag=null;canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId);};canvas.onpointermove=e=>{if(!drag)return;yaw+=(e.clientX-drag[0])*.008;pitch=Math.max(-.1,Math.min(1.4,pitch+(e.clientY-drag[1])*.008));drag=[e.clientX,e.clientY];draw();};canvas.onpointerup=canvas.onpointercancel=()=>{drag=null;};canvas.onwheel=e=>{e.preventDefault();distance=Math.max(3,Math.min(15,distance+e.deltaY*.01));draw();};window.addEventListener('resize',draw);
})();
