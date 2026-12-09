// Experimental synthetic-only IRIDE postprocess. No upstream requests.
(()=>{
const C=Cesium, scene=viewer.scene;
const button=document.createElement('button');button.textContent='LAB Ray Marching';document.querySelector('header').append(button);
const status=document.createElement('small');document.querySelector('header').append(status);
const banner=document.createElement('div');banner.style.cssText='display:none;position:fixed;bottom:48px;left:8px;right:8px;background:#822;color:white;text-align:center;padding:6px;z-index:20';banner.textContent='LAB IRIDE — SIMULAZIONE, NON DATI METEO';document.body.append(banner);
let stage=null, busy=false;
const origin=C.Cartesian3.fromDegrees(12.65,41.9,0);
const enu=C.Transforms.eastNorthUpToFixedFrame(origin);
const inv=C.Matrix4.inverseTransformation(enu,new C.Matrix4());
const scale=4.5/64000;
const local=new C.Matrix4(scale,0,0,0,0,0,scale,0,0,-scale,0,0,0,0,0,1);
const worldToLocal=C.Matrix4.multiply(local,inv,new C.Matrix4());
const eyeToLocal=new C.Matrix4();
function stop(){if(stage){scene.postProcessStages.remove(stage);stage=null;}banner.style.display='none';button.textContent='LAB Ray Marching';scene.requestRender();}
button.onclick=async()=>{
 if(stage){stop();return;}if(busy)return;busy=true;
 try{
 if(!scene.context.webgl2)throw Error('WebGL2 richiesto');
 const response=await fetch('shaders/iride-cesium-experimental.glsl');if(!response.ok)throw Error('Shader HTTP '+response.status);
 const fragmentShader=await response.text();
 const canvas=document.createElement('canvas');canvas.width=32;canvas.height=320;
 const ctx=canvas.getContext('2d');const img=ctx.createImageData(32,320);
 // Canvas upload flips Y in Cesium; pack bottom-up for shader coordinates.
 for(let z=0;z<32;z++)for(let y=0;y<10;y++)for(let x=0;x<32;x++){
 const dbz=65-Math.hypot((x-15.5-y*.4)*.7,(z-15.5)*.7)*5-(y+1)*2;
 const i=((319-z*10-y)*32+x)*4;
 img.data[i]=Math.max(2,Math.min(246,Math.round((dbz+32)*2+2)));
 img.data[i+1]=255;img.data[i+3]=255;
 }
 ctx.putImageData(img,0,0);
 stage=new C.PostProcessStage({name:'iride_lab',fragmentShader,textureScale:1,sampleMode:C.PostProcessStageSampleMode.LINEAR,uniforms:{packedData:canvas.toDataURL(),height:10000*scale,mode:2,pulse:()=>.5+.5*Math.sin(performance.now()*Math.PI*2/3000),eyeToLocal:()=>C.Matrix4.multiply(worldToLocal,viewer.camera.inverseViewMatrix,eyeToLocal)}});
 scene.postProcessStages.add(stage);
 banner.style.display='block';button.textContent='STOP LAB';status.textContent='Ray Marching sperimentale · quote nominali 1–10 km · texture sintetica';
 viewer.camera.lookAt(C.Cartesian3.fromDegrees(12.65,41.9,5000),new C.HeadingPitchRange(0,C.Math.toRadians(-20),85000));viewer.camera.lookAtTransform(C.Matrix4.IDENTITY);
 scene.requestRender();
 }catch(e){stop();status.textContent='LAB: '+e.message;}finally{busy=false;}
};
scene.renderError.addEventListener((s,e)=>{if(stage){stop();status.textContent='LAB disattivato: '+e.message;}});
})();