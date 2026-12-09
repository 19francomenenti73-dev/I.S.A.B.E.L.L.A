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
function stop(){if(footprint){scene.groundPrimitives.remove(footprint);footprint=null;}if(stage){scene.postProcessStages.remove(stage);stage=null;}banner.style.display='none';button.textContent='LAB Ray Marching';scene.requestRender();}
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
 scene.postProcessStages.add(stage);
 banner.style.display='block';button.textContent='STOP LAB';status.textContent='Ray Marching sperimentale · quote nominali 1–10 km · CAPPI storico reale · posizione originale · griglia locale approssimata · proiezione al suolo del CAPPI 1 km, non misura al suolo';
 viewer.camera.lookAt(C.Cartesian3.fromDegrees(12.6005,41.7679,5000),new C.HeadingPitchRange(0,C.Math.toRadians(-35),65000));viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
 scene.requestRender();
 }catch(e){stop();status.textContent='LAB: '+e.message;}finally{busy=false;}
};
scene.renderError.addEventListener((s,e)=>{if(stage){stop();status.textContent='LAB disattivato: '+e.message;}});
})();