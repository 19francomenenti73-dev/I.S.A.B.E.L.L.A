// Historical CAPPI IRIDE postprocess. No upstream requests.
(()=>{
const C=Cesium, scene=viewer.scene;
const button=document.createElement('button');button.textContent='LAB Ray Marching';document.querySelector('header').append(button);
const status=document.createElement('small');document.querySelector('header').append(status);
const banner=document.createElement('div');banner.style.cssText='display:none;position:fixed;top:48px;right:8px;max-width:48%;background:#822d;color:white;text-align:left;padding:4px 6px;font:10px/1.2 system-ui;border-radius:4px;z-index:20;pointer-events:none';banner.textContent='LAB CAPPI STORICO · 22/11/2026 23:20 UTC · Radar-DPC CC BY-SA 4.0 · proiezione CAPPI 1 km';document.body.append(banner);
let stage=null, busy=false, footprint=null;
const selector=document.createElement('select');selector.setAttribute('aria-label','Modalità radar 3D');for(const [value,label] of [[0,'Volume 3D V16'],[1,'ISO-superficie'],[2,'Olografico V17']]){const o=document.createElement('option');o.value=value;o.textContent=label;selector.append(o);}selector.value='2';button.after(selector);selector.onchange=()=>scene.requestRender();
const origin=C.Cartesian3.fromDegrees(12.6005,41.7679,0);
const enu=C.Transforms.eastNorthUpToFixedFrame(origin);
const inv=C.Matrix4.inverseTransformation(enu,new C.Matrix4());
const scale=4.5/48000;
const local=new C.Matrix4(scale,0,0,0,0,0,scale,0,0,-scale,0,0,0,0,0,1);
const worldToLocal=C.Matrix4.multiply(local,inv,new C.Matrix4());
const eyeToLocal=new C.Matrix4();
function stop(){if(footprint){scene.groundPrimitives.remove(footprint);footprint=null;}if(stage){scene.postProcessStages.remove(stage);stage=null;}banner.style.display='none';button.textContent='LAB Ray Marching';window.irideLiveSync?.();scene.requestRender();}
button.onclick=async()=>{
 if(stage){stop();return;}if(busy)return;busy=true;
 try{
 if(!scene.context.webgl2)throw Error('WebGL2 richiesto');
 const response=await fetch('shaders/iride-cesium-experimental.glsl?v=37');if(!response.ok)throw Error('Shader HTTP '+response.status);
 const fragmentShader=await response.text();
 const vr=await fetch('data/lab/cappi-real.json');if(!vr.ok)throw Error('CAPPI storico non disponibile');const v=await vr.json();if(v.side!==32||v.layers.length!==10)throw Error('CAPPI non valido');const canvas=document.createElement('canvas');canvas.width=32;canvas.height=320;
 const ctx=canvas.getContext('2d');const img=ctx.createImageData(32,320);
 // Canvas upload flips Y in Cesium; pack bottom-up for shader coordinates.
 for(let z=0;z<32;z++)for(let y=0;y<10;y++)for(let x=0;x<32;x++){
 const code=Array.isArray(v.layers[y][z])?v.layers[y][z][x]:v.layers[y][z*32+x];
 const i=((319-z*10-y)*32+x)*4;
 img.data[i]=code;
 img.data[i+1]=code>=2?255:0;img.data[i+3]=255;
 }
 ctx.putImageData(img,0,0);
 const instances=[];const lat=41.7679,lon=12.6005,dy=48/111.195/32,dx=dy/Math.cos(C.Math.toRadians(lat));
 for(let z=0;z<32;z++)for(let x=0;x<32;x++){const code=Array.isArray(v.layers[0][z])?v.layers[0][z][x]:v.layers[0][z*32+x];const dbz=code/2-33;if(code<2||dbz<20)continue;const west=lon+(x-16)*dx,north=lat+(16-z)*dy;const color=(dbz>=35?C.Color.ORANGERED:dbz>=30?C.Color.ORANGE:dbz>=25?C.Color.YELLOW:C.Color.CYAN).withAlpha(.28);instances.push(new C.GeometryInstance({geometry:new C.RectangleGeometry({rectangle:C.Rectangle.fromDegrees(west,north-dy,west+dx,north),vertexFormat:C.PerInstanceColorAppearance.VERTEX_FORMAT}),attributes:{color:C.ColorGeometryInstanceAttribute.fromColor(color)}}));}
 if(instances.length)footprint=scene.groundPrimitives.add(new C.GroundPrimitive({geometryInstances:instances,appearance:new C.PerInstanceColorAppearance({flat:true,translucent:true}),classificationType:C.ClassificationType.TERRAIN}));

 stage=new C.PostProcessStage({name:'iride_lab',fragmentShader,textureScale:1,sampleMode:C.PostProcessStageSampleMode.LINEAR,uniforms:{packedData:canvas.toDataURL(),height:10000*scale,mode:()=>Number(selector.value),pulse:()=>.5+.5*Math.sin(performance.now()*Math.PI*2/3000),eyeToLocal:()=>C.Matrix4.multiply(worldToLocal,viewer.camera.inverseViewMatrix,eyeToLocal)}});
 scene.postProcessStages.add(stage);window.irideLiveSync?.();
 banner.style.display='block';button.textContent='STOP LAB';status.textContent='Ray Marching sperimentale · quote nominali 1–10 km · CAPPI storico reale · posizione originale · griglia locale approssimata · proiezione al suolo del CAPPI 1 km, non misura al suolo';
 viewer.camera.lookAt(C.Cartesian3.fromDegrees(12.6005,41.7679,5000),new C.HeadingPitchRange(0,C.Math.toRadians(-35),65000));viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
 scene.requestRender();
 }catch(e){stop();status.textContent='LAB: '+e.message;}finally{busy=false;}
};
scene.renderError.addEventListener((s,e)=>{if(stage){stop();status.textContent='LAB disattivato: '+e.message;}});

 // Live CAPPI: reuse the same shader and selector; no new upstream acquisitions.
 const live=new Map();let liveBusy=false,liveStamp='',liveExpiry=0,shaderPromise;
 const liveStatus=document.createElement('small');document.querySelector('header').append(liveStatus);const liveBadge=document.createElement('div');liveBadge.style.cssText='position:fixed;top:48px;right:8px;max-width:48%;background:#243d50dd;color:white;padding:4px 6px;font:10px/1.2 system-ui;border-radius:4px;z-index:19;pointer-events:none';document.body.append(liveBadge);liveBadge.textContent='IRIDE · acquisizione CAPPI';
 function removeLive(id){const a=live.get(id);if(!a)return;scene.postProcessStages.remove(a.stage);if(a.ground)scene.groundPrimitives.remove(a.ground);live.delete(id);}
 function clearLive(){for(const id of live.keys())removeLive(id);liveStamp='';}
 window.irideLiveSync=()=>{for(const a of live.values()){const show=volumeEnabled&&!stage&&!testActive&&Date.now()<liveExpiry;a.stage.enabled=show;if(a.ground)a.ground.show=show;}scene.requestRender();};
 function buildLive(v,fragmentShader){
 const g=v.grid_georeference?.corners_lonlat;
 if(v.side!==32||!Array.isArray(g)||g.length!==33||!g.every(row=>Array.isArray(row)&&row.length===33&&row.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))||v.layers?.length!==10||!v.altitudes_m?.every((h,i)=>h===(i+1)*1000)||v.altitudes_m.length!==10)throw Error('griglia CAPPI non valida');
 const corners=g.flat();if(Math.max(...corners.map(p=>p[0]))<region.west||Math.min(...corners.map(p=>p[0]))>region.east||Math.max(...corners.map(p=>p[1]))<region.south||Math.min(...corners.map(p=>p[1]))>region.north)return null;
 const center=g[16][16], frame=C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(...center)), inverse=C.Matrix4.inverseTransformation(frame,new C.Matrix4());
 const point=p=>C.Matrix4.multiplyByPoint(inverse,C.Cartesian3.fromDegrees(...p),new C.Cartesian3());
 const a=point(g[0][0]),b=point(g[0][32]),d=point(g[32][0]);
 const ux=b.x-a.x,uy=b.y-a.y,vx=d.x-a.x,vy=d.y-a.y,det=ux*vy-uy*vx;
 if(!Number.isFinite(det)||Math.abs(det)<1)throw Error('griglia degenere');
 const s=4.5/Math.sqrt(Math.abs(det));
 const affine=new C.Matrix4(4.5*vy/det,-4.5*vx/det,0,-2.25-4.5*(vy*a.x-vx*a.y)/det,0,0,s,0,-4.5*uy/det,4.5*ux/det,0,-2.25-4.5*(-uy*a.x+ux*a.y)/det,0,0,0,1);
 const transform=C.Matrix4.multiply(affine,inverse,new C.Matrix4()),eye=new C.Matrix4();
 const canvas=document.createElement('canvas');canvas.width=32;canvas.height=320;const ctx=canvas.getContext('2d'),img=ctx.createImageData(32,320),instances=[];let echoes=0;
 for(let k=0;k<10;k++)for(let y=0;y<32;y++)for(let x=0;x<32;x++){const code=v.layers[k]?.[y]?.[x];if(!Number.isInteger(code)||code<0||code>246)throw Error('codifica CAPPI non valida');const i=((319-y*10-k)*32+x)*4;img.data[i]=code;img.data[i+1]=code>=1?255:0;img.data[i+3]=255;if(code>=98)echoes++;if(k===0&&code>=106){const dbz=code/2-33,p=[g[y][x],g[y][x+1],g[y+1][x+1],g[y+1][x]];instances.push(new C.GeometryInstance({geometry:new C.PolygonGeometry({polygonHierarchy:new C.PolygonHierarchy(C.Cartesian3.fromDegreesArray(p.flat())),vertexFormat:C.PerInstanceColorAppearance.VERTEX_FORMAT}),attributes:{color:C.ColorGeometryInstanceAttribute.fromColor((dbz>=35?C.Color.ORANGERED:dbz>=30?C.Color.ORANGE:dbz>=25?C.Color.YELLOW:C.Color.CYAN).withAlpha(.28))}}));}}
 if(!echoes)return null;ctx.putImageData(img,0,0);
 const st=new C.PostProcessStage({fragmentShader,textureScale:1,sampleMode:C.PostProcessStageSampleMode.LINEAR,uniforms:{packedData:canvas.toDataURL(),height:10000*s,mode:()=>Number(selector.value),pulse:()=>.5+.5*Math.sin(performance.now()*Math.PI*2/3000),eyeToLocal:()=>C.Matrix4.multiply(transform,viewer.camera.inverseViewMatrix,eye)}});
 st.enabled=false;scene.postProcessStages.add(st);let ground=null;try{if(instances.length)ground=scene.groundPrimitives.add(new C.GroundPrimitive({geometryInstances:instances,appearance:new C.PerInstanceColorAppearance({flat:true,translucent:true}),classificationType:C.ClassificationType.TERRAIN,show:false}));}catch(e){scene.postProcessStages.remove(st);throw e;}return {stage:st,ground};
 }
 async function refreshLive(){if(liveBusy)return;liveBusy=true;try{
 const get=async p=>{const r=await fetch(irideBase+'dpc3d/'+p,{cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);return r.json();};
 const m=await get('manifest.json'),t=Date.parse(m.timestamp),bt=Date.parse(m.base_timestamp);
 if(m.status!=='ok'||!Number.isFinite(t)||!Number.isFinite(bt)||Date.now()-t>5400000||t>Date.now()+300000||Math.abs(t-bt)>1800000)throw Error('CAPPI non recenti o incoerenti');
 const stamp=m.timestamp+'|'+m.base_timestamp;liveExpiry=t+5400000;
 if(stamp===liveStamp)return;
 const entries=Object.entries(m.cells||{});let rejected=0;const next=new Map();
 if(entries.length){if(!scene.context.webgl2)throw Error('WebGL2 richiesto');shaderPromise??=fetch('shaders/iride-cesium-experimental.glsl?v=37').then(r=>{if(!r.ok)throw Error('shader');return r.text();}).catch(e=>{shaderPromise=null;throw e;});const shader=await shaderPromise;
 for(const [id,file] of entries){try{if(!/^[A-Za-z0-9_-]+\.json$/.test(file))throw Error('nome file');const v=await get(file);if(v.track_id!==id||v.timestamp!==m.timestamp||v.base_timestamp!==m.base_timestamp)throw Error('timestamp');const a=buildLive(v,shader);if(a)next.set(id,a);}catch(e){rejected++;}}
 }
 clearLive();for(const [id,a] of next)live.set(id,a);liveStamp=stamp;window.irideLiveSync();liveBadge.textContent='IRIDE · '+live.size+' volumi CAPPI · '+new Date(t).toISOString().slice(11,16)+' UTC · Radar-DPC CC BY-SA 4.0';liveStatus.textContent='CAPPI Radar-DPC CC BY-SA 4.0 · '+m.timestamp+' · '+live.size+' volumi · quote nominali 1–10 km · interpolazione grafica, griglia locale affine · datum verticale da verificare'+(rejected?' · '+rejected+' file esclusi':'');
 }catch(e){clearLive();liveBadge.textContent='IRIDE · CAPPI non disponibili';liveStatus.textContent='CAPPI live: '+e.message;}finally{liveBusy=false;scene.requestRender();}}
 scene.preRender.addEventListener(()=>{liveBadge.style.display=stage||testActive||!volumeEnabled?'none':'block';if(Date.now()>=liveExpiry&&liveExpiry)liveBadge.textContent='IRIDE · CAPPI scaduti';for(const a of live.values()){const show=volumeEnabled&&!stage&&!testActive&&Date.now()<liveExpiry;if(a.stage.enabled!==show)a.stage.enabled=show;if(a.ground&&a.ground.show!==show)a.ground.show=show;}});
 scene.renderError.addEventListener((s,e)=>{if(live.size){clearLive();liveStatus.textContent='CAPPI live disattivato: '+e.message;}});
 refreshLive();setInterval(refreshLive,300000);

})();