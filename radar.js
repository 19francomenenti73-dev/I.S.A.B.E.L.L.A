// Only published IRIDE artifacts; no upstream radar requests.
const irideBase='https://raw.githubusercontent.com/19francomenenti73-dev/Iride/main/docs/data/';
const radarEntities=new Cesium.CustomDataSource('IRIDE');viewer.dataSources.add(radarEntities);
const radarStatus=document.createElement('small');document.querySelector('header').append(radarStatus);
let radarLayer=null;

 // Independent observed 2D radar: regional crop reprojected from EPSG:3857 to geographic.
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
 const merc=lat=>Math.log(Math.tan(Math.PI/4+lat*Math.PI/360));
 const w=Math.max(west,10.5),e=Math.min(east,15),lo=Math.max(south,40.5),hi=Math.min(north,43.3);
 if(w>=e||lo>=hi)throw Error('raster fuori regione');
 const url=irideBase+'iride_radar.png?t='+encodeURIComponent(d.timestamp);
 const image=await Cesium.Resource.fetchImage({url});
 if(!image)throw Error('PNG non disponibile');
 const canvas=document.createElement('canvas');canvas.width=768;canvas.height=512;
 const ctx=canvas.getContext('2d');ctx.imageSmoothingEnabled=false;
 const sx=(w-west)/(east-west)*image.width,sw=(e-w)/(east-west)*image.width;
 const span=merc(north)-merc(south);
 for(let y=0;y<canvas.height;y++){
 const lat=hi-(hi-lo)*(y+.5)/canvas.height;
 const sy=(merc(north)-merc(lat))/span*image.height;
 ctx.drawImage(image,sx,Math.min(image.height-1,Math.max(0,Math.floor(sy))),sw,1,0,y,canvas.width,1);
 }
 const provider=await Cesium.SingleTileImageryProvider.fromUrl(canvas.toDataURL('image/png'),{rectangle:Cesium.Rectangle.fromDegrees(w,lo,e,hi),credit:new Cesium.Credit(d.source?.provider==='Radar-DPC'?'Radar-DPC CC BY-SA 4.0 · I.R.I.D.E.':'EUMETNET OPERA CC BY 4.0 · I.R.I.D.E.',true)});
 const next=viewer.imageryLayers.addImageryProvider(provider);next.alpha=.75;next.show=overlayEnabled;
 if(radarLayer)viewer.imageryLayers.remove(radarLayer);radarLayer=next;overlayStamp=d.timestamp;
 overlayStatus.textContent='Radar 2D · '+d.timestamp+' · '+(d.source?.provider==='Radar-DPC'?'Radar-DPC CC BY-SA 4.0':'EUMETNET OPERA CC BY 4.0');
 }catch(e){if(radarLayer){viewer.imageryLayers.remove(radarLayer);radarLayer=null;}overlayStamp='';overlayStatus.textContent='Radar 2D non disponibile: '+e.message;}finally{overlayBusy=false;viewer.scene.requestRender();}
 }

const region={west:10.5,east:15,south:40.5,north:43.3};
function regional(c){const p=[[c.lat,c.lon],...(c.perimeter||[])].filter(x=>Array.isArray(x)&&x.length>=2&&x.every(Number.isFinite));return p.length&&Math.min(...p.map(x=>x[0]))<=region.north&&Math.max(...p.map(x=>x[0]))>=region.south&&Math.min(...p.map(x=>x[1]))<=region.east&&Math.max(...p.map(x=>x[1]))>=region.west}
function radarCentroidIcon(dbz,flash){const n=dbz>=35?3:dbz>=25?2:1;const drops=Array.from({length:n},(_,i)=>'<path transform="translate('+ (24+(i-(n-1)/2)*13) +' 0)" d="M0 5 C-3 11 -7 16 -7 21 A7 7 0 0 0 7 21 C7 16 3 11 0 5Z" fill="#39caff" stroke="#075b9c" stroke-width="1.5"/>').join('');return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="44" viewBox="0 0 48 44">'+drops+(dbz>45?'<path d="M26 23 L17 34 H24 L21 43 L34 30 H27 L31 23Z" fill="'+(flash?'#fff176':'#e6a900')+'" stroke="#8a6500" stroke-width="1"/>':'')+'</svg>');}

 // Conservative snow estimate: only observed radar centroids on actual mountain terrain.
 let snowGeneration=0;
 const snowIcon='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="48" height="44" viewBox="0 0 48 44"><g stroke="white" stroke-width="2.5" stroke-linecap="round" fill="none" transform="translate(24 20)"><path d="M-12 0H12 M-6 -10.4L6 10.4 M-6 10.4L6 -10.4 M-8 0L-11 -4 M-8 0L-11 4 M8 0L11 -4 M8 0L11 4 M-4 -7L-9 -7 M-4 -7L-2 -12 M4 7L9 7 M4 7L2 12 M-4 7L-9 7 M-4 7L-2 12 M4 -7L9 -7 M4 -7L2 -12"/></g></svg>');
 async function classifySnow(d, candidates, generation){
 try{
 const stamp=Date.parse(d.timestamp);
 if(Date.now()-stamp>2700000||stamp>Date.now()+300000||!candidates.length||viewer.terrainProvider instanceof Cesium.EllipsoidTerrainProvider)return;
 const chosen=candidates.filter(({c})=>Number(c.max_dbz)>=20&&Number(c.max_dbz)<45&&Number.isFinite(c.lat)&&Number.isFinite(c.lon)&&c.lat>=region.south&&c.lat<=region.north&&c.lon>=region.west&&c.lon<=region.east).slice(0,12);
 if(!chosen.length)return;
 const heights=await Cesium.sampleTerrain(viewer.terrainProvider,10,chosen.map(({c})=>Cesium.Cartographic.fromDegrees(c.lon,c.lat)));
 const mountain=chosen.map((v,i)=>({...v,h:heights[i]?.height})).filter(v=>Number.isFinite(v.h)&&v.h>=700);
 if(!mountain.length||generation!==snowGeneration)return;
 const q=new URLSearchParams({latitude:mountain.map(v=>v.c.lat.toFixed(4)).join(','),longitude:mountain.map(v=>v.c.lon.toFixed(4)).join(','),elevation:mountain.map(v=>Math.round(v.h)).join(','),current:'temperature_2m,relative_humidity_2m,precipitation,snowfall',hourly:'freezing_level_height',timezone:'GMT',forecast_days:'1'});
 const res=await fetch('https://api.open-meteo.com/v1/forecast?'+q,{signal:AbortSignal.timeout(12000)});if(!res.ok)return;
 const raw=await res.json(), rows=Array.isArray(raw)?raw:[raw];
 if(rows.length!==mountain.length||generation!==snowGeneration||Date.now()-stamp>2700000)return;
 rows.forEach((v,i)=>{
 const a=v.current,h=v.hourly,m=mountain[i];if(!a||!h||!Array.isArray(h.time)||!Array.isArray(h.freezing_level_height))return;
 const t=Date.parse(a.time+'Z');if(!Number.isFinite(t)||Math.abs(t-stamp)>3600000)return;
 const j=h.time.findIndex(x=>Date.parse(x+'Z')===Math.floor(t/3600000)*3600000);
 const z=h.freezing_level_height[j],temp=a.temperature_2m,rh=a.relative_humidity_2m;
 if(![z,temp,rh,a.precipitation,a.snowfall].every(Number.isFinite)||rh<70||rh>100||temp>0||a.precipitation<=0||a.snowfall<=0||m.h<z+100)return;
 // Require model snowfall and subfreezing surface, above freezing level with margin.
 m.entity.billboard.image=snowIcon;
 m.entity.billboard.color=new Cesium.CallbackProperty(time=>Cesium.Color.WHITE.withAlpha(.65+.35*(.5+.5*Math.sin(time.secondsOfDay*Math.PI))),false);
 m.entity.description='Neve stimata al suolo (criteri prudenziali, non osservazione diretta) · quota DEM '+Math.round(m.h)+' m · Open-Meteo CC BY 4.0 · I.R.I.D.E.';
 });
 viewer.scene.requestRender();
 }catch(e){/* Preserve existing rain symbols on unavailable data. */}
 }

async function refreshRadar(){const generation=++snowGeneration;try{const res=await fetch(irideBase+'iride.json',{cache:'no-cache'});if(!res.ok)throw Error('IRIDE '+res.status);const d=await res.json();if(!Array.isArray(d.cells)||!Number.isFinite(Date.parse(d.timestamp)))throw Error('schema');void refreshObservedOverlay(d);window.irideV11Data?.(d);const cells=d.cells.filter(regional);radarEntities.entities.removeAll();const snowCandidates=[];for(const c of cells){const entity=radarEntities.entities.add({position:Cesium.Cartesian3.fromDegrees(c.lon,c.lat),billboard:{image:Number(c.max_dbz)>45?new Cesium.CallbackProperty(time=>radarCentroidIcon(Number(c.max_dbz),Math.floor(time.secondsOfDay*2)%2===0),false):radarCentroidIcon(Number(c.max_dbz),false),width:38,height:35,heightReference:Cesium.HeightReference.CLAMP_TO_GROUND,verticalOrigin:Cesium.VerticalOrigin.BOTTOM},name:c.id,description:'DBZH max: '+Number(c.max_dbz)+' · centroide radar 2D · simbolo di intensità radar, non rilevamento fulmini'});snowCandidates.push({c,entity});for(const [key,color] of [['real',Cesium.Color.CYAN],['predictive_30m',Cesium.Color.YELLOW],['predictive_60m',Cesium.Color.ORANGE],['predictive_180m',Cesium.Color.RED]]){const v=c.vectors?.[key];if(Array.isArray(v)&&v.length>=2&&v.every(p=>Array.isArray(p)&&p.length>=2&&p.every(Number.isFinite)))radarEntities.entities.add({polyline:{positions:Cesium.Cartesian3.fromDegreesArray(v.flatMap(p=>[p[1],p[0]])),width:3,material:color,clampToGround:true}})}}void classifySnow(d,snowCandidates,generation);const age=Math.max(0,Math.round((Date.now()-Date.parse(d.timestamp))/60000));radarStatus.textContent='IRIDE · '+d.timestamp+' · '+age+' min · '+cells.length+' celle nel riquadro Lazio esteso'+(age>60?' · DATI NON RECENTI':'')+' · '+(d.source?.attribution||'EUMETNET OPERA CC BY 4.0');}catch(e){radarStatus.textContent='IRIDE non disponibile; eventuali dati precedenti conservati. '+e.message}}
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
 instances.push(new Cesium.GeometryInstance({geometry:new Cesium.PolygonGeometry({polygonHierarchy:new Cesium.PolygonHierarchy(Cesium.Cartesian3.fromDegreesArray(p.flat())),height:1000+(h-1000)*radarVerticalScale,extrudedHeight:1000+(h-1000)*radarVerticalScale-180,vertexFormat:Cesium.PerInstanceColorAppearance.FLAT_VERTEX_FORMAT}),attributes:{color:Cesium.ColorGeometryInstanceAttribute.fromColor(radarColor(dbz))}}));used=true;
 }}if(used){count++;isos.push(...isoMeshes(n,10,(x,y,z)=>{const p=[g[y][x],g[y][x+1],g[y+1][x],g[y+1][x+1]];return Cesium.Cartesian3.fromDegrees(p.reduce((a,b)=>a+b[0],0)/4,p.reduce((a,b)=>a+b[1],0)/4,1000+(v.altitudes_m[z]-1000)*radarVerticalScale);},(x,y,z)=>{const code=v.layers[z]?.[y]?.[x];return code>=2&&code<=246?(code-2)/2-32:NaN;}));}
 }
 if(volumePrimitive){viewer.scene.primitives.remove(volumePrimitive);volumePrimitive=null;}
 if(instances.length){volumePrimitive=viewer.scene.primitives.add(new Cesium.Primitive({geometryInstances:instances,appearance:new Cesium.PerInstanceColorAppearance({flat:true,translucent:true,closed:false}),asynchronous:true,show:volumeEnabled}));}
 if(isoPrimitive)viewer.scene.primitives.remove(isoPrimitive);isoPrimitive=makeIso(isos);syncMode();
 volumeStatus.textContent='CAPPI Radar-DPC · CC BY-SA 4.0 · '+m.timestamp+' · '+count+' volumi regionali · soglia 20 dBZ · isosuperfici interpolate · quote nominali, datum da verificare'+(missing?' · '+missing+' griglie senza georeferenziazione escluse':'');
 }catch(e){if(isoPrimitive){viewer.scene.primitives.remove(isoPrimitive);isoPrimitive=null;}if(volumePrimitive){viewer.scene.primitives.remove(volumePrimitive);volumePrimitive=null;}volumeStatus.textContent='Radar 3D: '+e.message;}finally{volumeBusy=false;viewer.scene.requestRender();}
}
refreshRadar();setInterval(refreshRadar,300000);


/* V11 original density, regional georeferenced experimental overlay. */
(()=>{
const C=Cesium,scene=viewer.scene,button=document.createElement('button'),status=document.createElement('small');button.textContent='V11 OFF';document.querySelector('header').append(button,status);
let enabled=false,stages=[],latest=null;
const shader="uniform sampler2D colorTexture;uniform sampler2D depthTexture;uniform sampler2D radarTexture;uniform sampler2D distanceTexture;uniform mat4 eyeToLocal;in vec2 v_textureCoordinates;const int renderMode=0;\nvec4 radar(vec2 p){\n if(any(lessThan(p,vec2(0.)))||any(greaterThan(p,vec2(1.))))return vec4(0.);\n return texture(radarTexture,p);\n}\nfloat echoClass(vec3 c){\n if(c.b>c.r*1.22 && c.b>c.g*1.12)return 1.;\n if(c.g>c.r*1.12 && c.g>c.b*1.05)return 2.;\n if(c.r>.65 && c.g>.55 && c.b<.35)return 3.;\n if(c.r>.65 && c.g<.50 && c.b<.35)return 4.;\n if(c.r>.60 && c.b>.35 && c.g<.40)return 5.;\n return 0.;\n}\nvec4 masks(vec2 uv){\n vec4 r=radar(uv);float k=echoClass(r.rgb);\n return vec4(k==1.?r.a:0.,k==2.?r.a:0.,k==3.?r.a:0.,k>=4.?r.a:0.);\n}\nfloat densityV11(vec3 p,out vec3 cellColor,out float klass){\n cellColor=vec3(0.);klass=0.;\n if(p.y<.04||p.y>3.75)return 0.;\n vec2 uvMap=vec2((p.x+2.25)/4.5,(p.z+2.25)/4.5);\n float h=p.y;\n vec4 direct=masks(uvMap),spread=direct;\n vec2 edge=clamp(uvMap,0.,1.);\n vec2 distances=texture(distanceTexture,edge).rg*1.414214+length(uvMap-edge);\n float rb=.012+.09*smoothstep(.25,3.,h);\n float rg=.009+.055*smoothstep(.20,2.5,h);\n spread.r=exp(-pow(distances.r/max(rb,.001),2.)*2.);\n spread.g=exp(-pow(distances.g/max(rg,.001),2.)*2.);\n vec4 eroded=direct;\n for(int i=0;i<4;i++){\n  float angle=float(i)*1.5707963;\n  eroded=min(eroded,masks(uvMap+vec2(cos(angle),sin(angle))/72.));\n }\n vec4 base=radar(uvMap);\n float k=echoClass(base.rgb);\n float blue=direct.r*.025*exp(-pow((h-.48)/.34,2.))+\n  spread.r*.18*exp(-pow((h-2.55)/.66,2.));\n float green=direct.g*.035*exp(-pow((h-.72)/.42,2.))+\n  spread.g*.26*exp(-pow((h-1.95)/.62,2.));\n float yellow=mix(direct.b,eroded.b,.10)*.54*exp(-pow((h-1.10)/.48,2.));\n float hot=mix(direct.a,eroded.a,k==5.?.30:.20)*\n  (k==5.?.92:.78)*exp(-pow((h-1.04)/.43,2.));\n float density=max(max(blue,green),max(yellow,hot));\n if(density<=.001)return 0.;\n if(density==hot){cellColor=base.rgb;klass=k;}\n else if(density==yellow){cellColor=vec3(.957,.831,.243);klass=3.;}\n else if(density==green){cellColor=vec3(.141,.741,.439);klass=2.;}\n else{cellColor=vec3(.224,.494,.910);klass=1.;}\n if(renderMode==2){\n  float line=1.-smoothstep(.04,.16,abs(fract(h*9.)-.5));\n  density*=.12+.88*line;\n }\n return density;\n}\n\nvoid main(){vec4 base=texture(colorTexture,v_textureCoordinates);out_FragColor=base;vec4 e=czm_windowToEyeCoordinates(gl_FragCoord.xy,1.);vec3 ray=normalize((eyeToLocal*vec4(normalize(e.xyz/e.w),0.)).xyz);vec3 eye=(eyeToLocal*vec4(0.,0.,0.,1.)).xyz;vec3 safe=sign(ray+vec3(1.e-10))*max(abs(ray),vec3(.000001));vec3 a=(vec3(-2.8,.04,-2.8)-eye)/safe,b=(vec3(2.8,3.75,2.8)-eye)/safe;vec3 lo=min(a,b),hi=max(a,b);float start=max(0.,max(lo.x,max(lo.y,lo.z))),finish=min(hi.x,min(hi.y,hi.z));float depth=czm_unpackDepth(texture(depthTexture,v_textureCoordinates));if(depth>0.&&depth<1.){vec4 hit=czm_windowToEyeCoordinates(gl_FragCoord.xy,depth);finish=min(finish,dot((eyeToLocal*vec4(hit.xyz/hit.w,1.)).xyz-eye,ray));}if(finish<=start)return;float stepSize=(finish-start)/160.,trans=1.;vec3 sum=vec3(0.);for(int i=0;i<160;i++){vec3 c;float k;float d=densityV11(eye+ray*(start+(float(i)+.5)*stepSize),c,k);if(d>.012){float alpha=min(.88,1.-exp(-d*stepSize*5.2));sum+=trans*alpha*c;trans*=1.-alpha;}if(trans<.018)break;}out_FragColor=vec4(sum+trans*base.rgb,base.a);}";
function clear(){for(const st of stages)scene.postProcessStages.remove(st);stages=[];}
function texture(matrix,dist){const canvas=document.createElement('canvas');canvas.width=canvas.height=72;const ctx=canvas.getContext('2d'),img=ctx.createImageData(72,72),seeds=[[],[]];if(dist)for(let y=0;y<72;y++)for(let x=0;x<72;x++){const v=matrix[y][x];if(v>=15&&v<25)seeds[0].push([x,y]);if(v>=25&&v<30)seeds[1].push([x,y]);}for(let y=0;y<72;y++)for(let x=0;x<72;x++){const i=((71-y)*72+x)*4,v=matrix[y][x];if(dist){for(let k=0;k<2;k++){let best=10368;for(const [a,b] of seeds[k])best=Math.min(best,(x-a)**2+(y-b)**2);img.data[i+k]=Math.round(Math.sqrt(best)/72/Math.SQRT2*255);}img.data[i+3]=255;}else{img.data.set(v>=45?[237,66,200,255]:v>=35?[240,120,50,255]:v>=30?[244,212,62,255]:v>=25?[36,189,112,255]:v>=15?[57,126,232,255]:[0,0,0,0],i);}}ctx.putImageData(img,0,0);return canvas.toDataURL();}
function rebuild(){clear();if(!enabled||!latest)return;try{const d=latest;if(Date.now()-Date.parse(d.timestamp)>5400000)throw Error('dati scaduti');const sx=Number(d.grid?.xscale_m),sy=Number(d.grid?.yscale_m);if(!(sx>0&&sy>0))throw Error('scala griglia assente');for(const c of d.cells.filter(regional).filter(c=>c['3d_available']===true).slice(0,8)){const m=c.grid_matrix,n=c.matrix_sampling?.context_pixels;if(!Array.isArray(m)||m.length!==72||!m.every(r=>Array.isArray(r)&&r.length===72)||!(n>0))continue;const frame=C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(c.lon,c.lat)),inv=C.Matrix4.inverseTransformation(frame,new C.Matrix4()),affine=new C.Matrix4(4.5/(n*sx),0,0,0,0,0,3.75/(10000*radarVerticalScale),.04*(1-1/radarVerticalScale),0,-4.5/(n*sy),0,0,0,0,0,1),transform=C.Matrix4.multiply(affine,inv,new C.Matrix4()),eye=new C.Matrix4();const st=new C.PostProcessStage({fragmentShader:shader,uniforms:{radarTexture:texture(m,false),distanceTexture:texture(m,true),eyeToLocal:()=>C.Matrix4.multiply(transform,viewer.camera.inverseViewMatrix,eye)}});scene.postProcessStages.add(st);stages.push(st);}status.textContent='V11 · '+stages.length+' celle regionali · ricostruzione DBZH, verticale grafica ×8, posizione locale approssimata · '+d.timestamp;}catch(e){clear();status.textContent='V11: '+e.message;}scene.requestRender();}
window.irideV11Data=d=>{latest=d;if(enabled)rebuild();};button.onclick=()=>{enabled=!enabled;button.textContent='V11 '+(enabled?'ON':'OFF');if(enabled){if(volumeEnabled)volumeButton.click();rebuild();}else{clear();status.textContent='';}scene.requestRender();};scene.renderError.addEventListener((_,e)=>{if(stages.length){clear();enabled=false;button.textContent='V11 OFF';status.textContent='V11 disattivato: '+e.message;}});
})();
