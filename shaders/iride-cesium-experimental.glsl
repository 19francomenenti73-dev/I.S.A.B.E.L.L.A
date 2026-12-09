uniform sampler2D colorTexture;
uniform sampler2D depthTexture;
uniform sampler2D packedData;
uniform mat4 eyeToLocal;
uniform float height;
uniform float pulse;
uniform int mode;
in vec2 v_textureCoordinates;
vec2 samplePacked(vec3 q){
 vec3 p=clamp(q*vec3(32.,10.,32.)-.5,vec3(0.),vec3(31.,9.,31.));
 float z=floor(p.z), y=floor(p.y);
 vec2 a=texture(packedData,vec2((p.x+.5)/32.,(z*10.+y+.5)/320.)).rg;
 vec2 b=texture(packedData,vec2((p.x+.5)/32.,(z*10.+min(y+1.,9.)+.5)/320.)).rg;
 float z1=min(z+1.,31.);
 vec2 c=texture(packedData,vec2((p.x+.5)/32.,(z1*10.+y+.5)/320.)).rg;
 vec2 d=texture(packedData,vec2((p.x+.5)/32.,(z1*10.+min(y+1.,9.)+.5)/320.)).rg;
 return mix(mix(a,b,fract(p.y)),mix(c,d,fract(p.y)),fract(p.z));
}
vec3 palette(float v){
 vec3 b=vec3(.22,.49,.91);
 vec3 g=vec3(.14,.74,.44);
 vec3 y=vec3(.96,.83,.24);
 vec3 r=vec3(.94,.47,.20);
 vec3 m=vec3(.93,.26,.78);
 if(v<25.)return mix(b,g,smoothstep(15.,25.,v));
 if(v<30.)return mix(g,y,smoothstep(25.,30.,v));
 if(v<35.)return mix(y,r,smoothstep(30.,35.,v));
 return mix(r,m,smoothstep(35.,45.,v));
}
vec2 sampleAt(vec3 p){
 float km=p.y/height*10.;
 if(km<1.||km>10.||
    abs(p.x)>2.25||abs(p.z)>2.25)
  return vec2(-33.,0.);
 vec3 q=vec3(
  (p.x+2.25)/4.5,
  (km-.5)/10.,
  (p.z+2.25)/4.5
 );
 vec2 v=samplePacked(q);
 return vec2(v.r*127.5-33.,v.g);
}
float density(float v){
 if(v<15.)return 0.;
 if(v<25.)return mix(.12,.28,smoothstep(15.,25.,v));
 if(v<30.)return mix(.28,.65,smoothstep(25.,30.,v));
 if(v<35.)return mix(.65,1.25,smoothstep(30.,35.,v));
 if(v<45.)return mix(1.25,2.2,smoothstep(35.,45.,v));
 return 2.2;
}
float field(vec3 p){
 vec2 s=sampleAt(p);
 return s.y>.5?s.x:-33.;
}
vec3 gradientAt(vec3 p){
 vec3 dx=vec3(.065,0.,0.);
 vec3 dy=vec3(0.,max(height*.012,.025),0.);
 vec3 dz=vec3(0.,0.,.065);
 return vec3(
  field(p+dx)-field(p-dx),
  (field(p+dy)-field(p-dy))*.40,
  field(p+dz)-field(p-dz)
 );
}

void main(){
 vec4 base=texture(colorTexture,v_textureCoordinates);
 out_FragColor=base;
 vec4 e=czm_windowToEyeCoordinates(gl_FragCoord.xy,1.);
 vec3 ray=normalize((eyeToLocal*vec4(normalize(e.xyz/e.w),0.)).xyz);
 vec3 eye=(eyeToLocal*vec4(0.,0.,0.,1.)).xyz;
 vec3 safeRay=sign(ray+vec3(1.e-10))*max(abs(ray),vec3(.000001));
 vec3 a=(vec3(-2.25,height*.1,-2.25)-eye)/safeRay;
 vec3 b=(vec3(2.25,height,2.25)-eye)/safeRay;
 vec3 lo=min(a,b),hi=max(a,b);
 float start=max(0.,max(lo.x,max(lo.y,lo.z)));
 float finish=min(hi.x,min(hi.y,hi.z));
 float depth=czm_unpackDepth(texture(depthTexture,v_textureCoordinates));
 if(depth>0. && depth<1.){
 vec4 hit=czm_windowToEyeCoordinates(gl_FragCoord.xy,depth);
 vec3 localHit=(eyeToLocal*vec4(hit.xyz/hit.w,1.)).xyz;
 finish=min(finish,dot(localHit-eye,ray));
 }
 if(finish>start){
  float rayStep=(finish-start)/160.;
  float trans=1.;
  vec3 sum=vec3(0.);
  vec2 prev=sampleAt(eye+ray*start);
  for(int i=1;i<=160;i++){
   vec3 p=eye+ray*(start+float(i)*rayStep);
   vec2 v=sampleAt(p);
   float edge=smoothstep(
    0.,.12,min(2.25-abs(p.x),2.25-abs(p.z))
   );
   float valid=smoothstep(.85,.995,v.y);
   float alpha=0.;
   vec3 c=palette(max(v.x,15.));
   if(mode==0){
    // Volume V16 invariato.
    float d=density(v.x);
    alpha=1.-exp(-d*rayStep*4.4);
    alpha=min(alpha,.23);
    float core=smoothstep(29.,43.,v.x);
    c*=mix(.83,1.20,core);
   }else if(mode==1){
    // ISO: attraversamento delle soglie.
    float surface=0.;
    for(int k=0;k<5;k++){
     float level=k==0?15.:
      k==1?25.:k==2?30.:k==3?35.:45.;
     bool enter=prev.x<level&&v.x>=level;
     bool leave=prev.x>=level&&v.x<level;
     if(prev.y>.7&&(enter||leave)){
      float opacity=k==0?.25:k==1?.40:
       k==2?.54:k==3?.66:.79;
      surface=max(surface,opacity);
     }
    }
    alpha=surface;
    if(alpha>0.){
     vec3 n=normalize(
      gradientAt(p)+vec3(.0001)
     );
     float light=.65+.35*abs(dot(
      n,normalize(vec3(-.4,.8,.6))
     ));
     c*=light;
    }
   }else{
    // V17: blu e verde pulsanti, nuclei stabili.
    float d=density(v.x)*smoothstep(17.,23.,v.x);
    vec3 g=gradientAt(p);
    vec3 n=normalize(g+vec3(.0001));
    float rim=pow(
     1.-abs(dot(n,ray)),1.7
    );
    float boundary=smoothstep(
     2.,15.,length(g)
    );
    if(v.x<25.){
     // Involucro blu-verde, pulsazione luminosa.
     float shell=max(
      rim*boundary,
      .35*boundary
     );
     float glow=mix(.68,1.32,pulse);
     alpha=(1.-exp(-d*rayStep*1.10))*.45;
     alpha+=shell*rayStep*.65*glow*smoothstep(17.,23.,v.x);
     alpha=clamp(alpha,0.,.19);
     c=mix(c,vec3(.27,.88,1.),.35);
     c*=.85+.75*glow;
    }else{
     // Nuclei progressivamente più compatti.
     float opacity=v.x<30.?.35:
      v.x<35.?.55:
      v.x<45.?.55:.75;
     float strength=opacity*7.0;
     alpha=1.-exp(-d*rayStep*strength);
     alpha=min(alpha,opacity*.65);
     float core=smoothstep(30.,45.,v.x);
     c*= (.70+.30*abs(dot(n,normalize(vec3(-.4,.8,.6)))))*(1.05+.25*core);
    }
   }
   alpha=clamp(alpha*edge*valid,0.,.85);
   sum+=trans*alpha*c;
   trans*=1.-alpha;
   prev=v;
   if(trans<.015)break;
  }

 out_FragColor=vec4(sum+trans*base.rgb,base.a);
 }
}