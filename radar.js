// Only published IRIDE artifacts; no upstream radar requests.
const irideBase='https://raw.githubusercontent.com/19francomenenti73-dev/Iride/main/docs/data/';
const radarEntities=new Cesium.CustomDataSource('IRIDE');viewer.dataSources.add(radarEntities);
const radarStatus=document.createElement('small');document.querySelector('header').append(radarStatus);
let radarLayer=null;
const region={west:10.5,east:15,south:40.5,north:43.3};
function regional(c){const p=[[c.lat,c.lon],...(c.perimeter||[])].filter(x=>Array.isArray(x)&&x.length>=2&&x.every(Number.isFinite));return p.length&&Math.min(...p.map(x=>x[0]))<=region.north&&Math.max(...p.map(x=>x[0]))>=region.south&&Math.min(...p.map(x=>x[1]))<=region.east&&Math.max(...p.map(x=>x[1]))>=region.west}
async function refreshRadar(){try{const res=await fetch(irideBase+'iride.json',{cache:'no-cache'});if(!res.ok)throw Error('IRIDE '+res.status);const d=await res.json();if(!Array.isArray(d.cells)||!Number.isFinite(Date.parse(d.timestamp)))throw Error('schema');const cells=d.cells.filter(regional);radarEntities.entities.removeAll();for(const c of cells){radarEntities.entities.add({position:Cesium.Cartesian3.fromDegrees(c.lon,c.lat),point:{pixelSize:12,color:Cesium.Color.CYAN,heightReference:Cesium.HeightReference.CLAMP_TO_GROUND},name:c.id,description:'DBZH max: '+Number(c.max_dbz)+' · centroid radar 2D'});for(const [key,color] of [['real',Cesium.Color.CYAN],['predictive_30m',Cesium.Color.YELLOW],['predictive_60m',Cesium.Color.ORANGE],['predictive_180m',Cesium.Color.RED]]){const v=c.vectors?.[key];if(Array.isArray(v)&&v.length>=2&&v.every(p=>Array.isArray(p)&&p.length>=2&&p.every(Number.isFinite)))radarEntities.entities.add({polyline:{positions:Cesium.Cartesian3.fromDegreesArray(v.flatMap(p=>[p[1],p[0]])),width:3,material:color,clampToGround:true}})}}const age=Math.max(0,Math.round((Date.now()-Date.parse(d.timestamp))/60000));radarStatus.textContent='IRIDE · '+d.timestamp+' · '+age+' min · '+cells.length+' celle nel riquadro Lazio esteso'+(age>60?' · DATI NON RECENTI':'')+' · '+(d.source?.attribution||'EUMETNET OPERA CC BY 4.0');}catch(e){radarStatus.textContent='IRIDE non disponibile; eventuali dati precedenti conservati. '+e.message}}
const volumeStatus=document.createElement('small');document.querySelector('header').append(volumeStatus);
let volumePrimitive=null, volumeBusy=false;
const volumeButton=document.createElement('button');volumeButton.textContent='Radar 3D';document.querySelector('header').append(volumeButton);
let volumeEnabled=true;
volumeButton.onclick=()=>{volumeEnabled=!volumeEnabled;if(volumePrimitive)volumePrimitive.show=volumeEnabled;volumeButton.textContent=volumeEnabled?'Radar 3D':'Radar 3D OFF';viewer.scene.requestRender();};
function radarColor(dbz){return Cesium.Color.fromCssColorString(dbz>=55?'#d928d9':dbz>=45?'#ed3030':dbz>=35?'#ff9b20':dbz>=25?'#e7e83c':'#36c9a1').withAlpha(0.32);}
async function refreshVolumes(){
 if(volumeBusy)return;volumeBusy=true;
 try{
 const base=irideBase+'dpc3d/';
 const get=async p=>{const r=await fetch(base+p,{cache:'no-cache'});if(!r.ok)throw Error('CAPPI HTTP '+r.status);return r.json();};
 const m=await get('manifest.json');
 if(m.status!=='ok'||!Number.isFinite(Date.parse(m.timestamp))||Date.now()-Date.parse(m.timestamp)>5400000)throw Error('CAPPI non disponibili o obsoleti');
 const instances=[];let count=0,missing=0;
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
 }}if(used)count++;
 }
 if(volumePrimitive){viewer.scene.primitives.remove(volumePrimitive);volumePrimitive=null;}
 if(instances.length){volumePrimitive=viewer.scene.primitives.add(new Cesium.Primitive({geometryInstances:instances,appearance:new Cesium.PerInstanceColorAppearance({flat:true,translucent:true,closed:false}),asynchronous:true,show:volumeEnabled}));}
 volumeStatus.textContent='CAPPI Radar-DPC · CC BY-SA 4.0 · '+m.timestamp+' · '+count+' volumi regionali · soglia 20 dBZ · quote nominali, datum da verificare'+(missing?' · '+missing+' griglie senza georeferenziazione escluse':'');
 }catch(e){if(volumePrimitive){viewer.scene.primitives.remove(volumePrimitive);volumePrimitive=null;}volumeStatus.textContent='Radar 3D: '+e.message;}finally{volumeBusy=false;viewer.scene.requestRender();}
}
refreshRadar();refreshVolumes();setInterval(refreshRadar,300000);setInterval(refreshVolumes,300000);

(()=>{let test=null;const b=document.createElement('button');b.textContent='TEST radar 3D';document.querySelector('header').append(b);const label=document.createElement('div');label.style.cssText='position:fixed;bottom:48px;left:8px;right:8px;background:#822;color:white;padding:5px;font:11px system-ui;text-align:center;border-radius:4px;z-index:10;display:none';label.textContent='SIMULAZIONE GRAFICA — NON DATI METEO';document.body.append(label);b.onclick=()=>{if(test){viewer.scene.primitives.remove(test);test=null;label.style.display='none';radarEntities.show=true;if(volumePrimitive)volumePrimitive.show=volumeEnabled;return;}const instances=[];for(let k=1;k<=10;k++)for(let y=-7;y<=7;y++)for(let x=-7;x<=7;x++){const d=Math.hypot(x-k*.18,y);const dbz=65-d*5-k*2;if(dbz<20)continue;const lon=12.65+x*.025,lat=41.9+y*.019;instances.push(new Cesium.GeometryInstance({geometry:new Cesium.RectangleGeometry({rectangle:Cesium.Rectangle.fromDegrees(lon-.0125,lat-.0095,lon+.0125,lat+.0095),height:k*1000,extrudedHeight:k*1000-180,vertexFormat:Cesium.PerInstanceColorAppearance.FLAT_VERTEX_FORMAT}),attributes:{color:Cesium.ColorGeometryInstanceAttribute.fromColor(radarColor(dbz))}}));}test=viewer.scene.primitives.add(new Cesium.Primitive({geometryInstances:instances,appearance:new Cesium.PerInstanceColorAppearance({flat:true,translucent:true}),asynchronous:true}));radarEntities.show=false;if(volumePrimitive)volumePrimitive.show=false;label.style.display='block';document.querySelector('header').classList.add('collapsed');viewer.camera.lookAt(Cesium.Cartesian3.fromDegrees(12.65,41.9,5000),new Cesium.HeadingPitchRange(0,Cesium.Math.toRadians(-20),65000));viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);};viewer.scene.preRender.addEventListener(()=>{if(test&&volumePrimitive)volumePrimitive.show=false;});})();
