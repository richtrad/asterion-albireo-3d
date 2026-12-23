(async function(){
'use strict'
const $=q=>document.getElementById(q),canvas=$('scene'), meta=$('info'), V=(x,y,z)=>new Vector3(x,y,z), rad=Math.PI/180
const puff=async str=>{
 if(Uint8Array.fromBase64)return new Response(new Blob([Uint8Array.fromBase64(str)]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
 const str0=atob(str),b=new Uint8Array(str0.length)
 for(let j=0;j<b.length;j++)b[j]=str0.charCodeAt(j)
 return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
const phaseText=$('wait').querySelector('span')
const layoutElement=$('layout'),shapeElement=$('shape')
async function loadWalk(){
 if(shapeElement.dataset.format!=='segments'){
  phaseText.textContent='Načítám model města…'
  const output=await Promise.all([shapeElement,layoutElement].map(el=>{const blob=el.textContent;el.remove();return puff(blob)}))
  return output
 }
 const index=JSON.parse(shapeElement.textContent)
 const dst=new Uint8Array(index.bytes)
 let next=0,done=0
 const signal=new AbortController()
 const say=()=>phaseText.textContent='Načítám město • '+done+' z '+index.parts.length+' částí'
 async function download(block){
  for(let n=0;n<3;n++){
   const timer=new AbortController()
   const stop=()=>timer.abort()
   signal.signal.addEventListener('abort',stop)
   const ttl=setTimeout(stop,95000)
   try{
    const res=await fetch('./model/'+block.name,{signal:timer.signal,cache:n?'reload':'default'})
    if(!res.ok)throw Error('HTTP '+res.status)
    const data=new Uint8Array(await res.arrayBuffer())
    if(data.length!==block.size)throw Error('Neúplný přenos')
    if(globalThis.crypto?.subtle){
     const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),x=>x.toString(16).padStart(2,'0')).join('')
     if(hash!==block.sha256)throw Error('Poškozená data')
    }
    const raw=await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
    if(raw.byteLength!==block.bytes)throw Error('Nesouhlasí rozsah dat')
    return raw
   }catch(error){
    if(signal.signal.aborted||n===2)throw error
    await new Promise(resolve=>setTimeout(resolve,600*(n+1)))
   }finally{clearTimeout(ttl);signal.signal.removeEventListener('abort',stop)}
  }
 }
 async function runPart(){
  while(next<index.parts.length){
   const segment=index.parts[next++]
   const raw=await download(segment)
   dst.set(new Uint8Array(raw),segment.offset);done++;say()
  }
 }
 say()
 try{
  const [layout]=await Promise.all([download(index.layout),...Array.from({length:innerWidth<700?2:3},runPart)])
  return [dst.buffer,layout]
 }catch(error){
  signal.abort()
  throw Error('Přenos modelu se nezdařil. '+error.message+' Zkuste obnovit stránku nebo použít staženou verzi.')
 }
}
const [buffer,data]=await loadWalk()
$('wait').querySelector('span').textContent='Připravuji ulice a stíny…'
const D=JSON.parse(new TextDecoder().decode(data))
const scale=D.scale, W=(x,z,h)=>V((x-850)*scale,h,(z-650)*scale)
const renderer=new WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false,preserveDrawingBuffer:true})
const gl=renderer.getContext(),infoGL=gl.getExtension('WEBGL_debug_renderer_info')
const gpu=infoGL?gl.getParameter(infoGL.UNMASKED_RENDERER_WEBGL):''
const slow=/swiftshader|llvmpipe|basic render/i.test(gpu),lite=innerWidth<700||slow||/Intel/i.test(gpu),high=new URLSearchParams(location.search).has('hq')
renderer.outputEncoding=sRGBEncoding;renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite?1.15:1.75))
renderer.setSize(innerWidth,innerHeight,false)
renderer.shadowMap.enabled=true;renderer.shadowMap.type=PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
const town=new Scene(),cam=new PerspectiveCamera(50,innerWidth/innerHeight,.4,14200)
const control=new OrbitControls(cam,canvas);control.maxPolarAngle=Math.PI*.49995;control.minDistance=2;control.maxDistance=6200;control.enableDamping=false;control.screenSpacePanning=false;control.zoomSpeed=1.1;control.panSpeed=.99
town.background=new Color(0xc9e4e6);town.fog=new FogExp2(0xd5e3de,.00041)
const sun=new DirectionalLight(0xffe7c7,1.04),ambi=new HemisphereLight(0xd8eaff,0xf5c7a6,.564)
town.add(sun,sun.target,ambi);sun.castShadow=true;sun.shadow.mapSize.setScalar((lite&&!high)?2048:4096);sun.shadow.bias=-.00015;sun.shadow.normalBias=.115;sun.shadow.radius=1.8
let evening=false,clock={value:0},dark={value:0},sunAxis=V(-.88,.59,-.079).normalize(),shadowPos=V(0,-100,0),disabled=false
const sky=new Mesh(new SphereGeometry(10300,48,28),new ShaderMaterial({side:BackSide,depthWrite:false,uniforms:{dir:{value:sunAxis},mood:dark},vertexShader:`
varying vec3 world;
void main(){world=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
fragmentShader:`varying vec3 world;uniform vec3 dir;uniform float mood;
float hsh(vec2 p){p=fract(p*vec2(.1031,.11369)); p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
float nv(vec2 p){vec2 b=floor(p),t=fract(p);t=t*t*(3.-2.*t);return mix(mix(hsh(b),hsh(b+vec2(1,0)),t.x),mix(hsh(b+vec2(0,1)),hsh(b+1.),t.x),t.y);}
void main(){
vec3 d=normalize(world);float a=clamp(d.y,0.,1.);float l=max(dot(d,dir),0.);
vec3 c=mix(mix(vec3(.71,.84,.83),vec3(.107,.416,.72),pow(a,.52)),mix(vec3(1.,.51,.245),vec3(.092,.13,.32),pow(a,.58)),mood);
vec2 p=d.xz/(max(a,.025)+.022)*2.1;
float cloud=smoothstep(.57,.82,.59*nv(p)+.23*nv(2.85*p)+.14*nv(6.*p)+.04*nv(13.*p))*smoothstep(.02,.24,a);
c=mix(mix(vec3(.668,.769,.731),vec3(.817,.46,.295),mood),c,smoothstep(.03,.25,a));
 c=mix(c,mix(vec3(1.,.992,.949),vec3(1.,.66,.47),mood),.68*cloud);
c+=vec3(1.,.75,.41)*(.10*pow(l,6.)+.33*pow(l,40.)+2.*pow(l,950.)+1.6*smoothstep(.99965,.99987,l));
gl_FragColor=vec4(c,1.);
#include <encodings_fragment>
}`}))
sky.frustumCulled=false;sky.renderOrder=-2;town.add(sky)
const targetR=new WebGLRenderTarget(high?1536:lite?768:1024,high?956:lite?468:640,{minFilter:LinearFilter,magFilter:LinearFilter})
const reflectCam=cam.clone(),refMat=new Matrix4()
const ripple=new ShaderMaterial({side:DoubleSide,uniforms:{uvMat:{value:refMat},sunPosition:{value:sunAxis},rt:{value:targetR.texture},t:clock,mood:dark,farFog:{value:town.fog.color},mist:{value:.00046}},vertexShader:`
varying vec4 vuv;varying vec3 wp;uniform mat4 uvMat;
void main(){wp=position;vuv=uvMat*vec4(position,1.); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`,fragmentShader:`
uniform sampler2D rt;uniform float t,mood,mist;uniform vec3 sunPosition,farFog; varying vec4 vuv;varying vec3 wp;
float ns(vec2 uv){vec2 p=fract(uv*vec2(123.4,345.65));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float no(vec2 p){vec2 b=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(ns(b),ns(b+vec2(1,0)),f.x),mix(ns(b+vec2(0,1)),ns(b+1.),f.x),f.y);}
void main(){
vec3 v=normalize(cameraPosition-wp);float dist=distance(cameraPosition,wp);
vec2 p=wp.xz*vec2(.24,.53);
float a=no(p+vec2(t*.3,t*.24))-.5,b=no(2.82*p.yx+vec2(-.49*t,t*.21))-.5;
float w=sin(.44*wp.z+a*2.7+t*.74)+sin(.78*wp.x+b*2.35-t*.66);
float m=no(p*.14-.08*t);
vec2 uv=vuv.xy/vuv.w*.5+.5+vec2(b*.011+w*.0014,a*.028+w*.004);
vec3 r=texture2D(rt,clamp(uv,.002,.998)).rgb;
vec3 normal=normalize(vec3(a*.19+b*.16+.04*w,1.,b*.24+.05*w));
float f=pow(1.-clamp(dot(v,normal),.0,1.),3.);
float s=max(dot(reflect(-sunPosition,normal),v),0.);
vec3 base=mix(vec3(.026,.245,.262),vec3(.092,.539,.48),m*.76+.18*a+.095*b);
base=mix(base,vec3(.06,.172,.21),.55*mood);
vec3 c=mix(base,r,clamp(.24+f*.79-.1*v.y,.08,.91));
c+=vec3(1.,.78,.44)*(pow(s,84.)*.52+pow(s,420.)*2.32);
c+=vec3(.72,.94,.87)*.18*smoothstep(.58,.8,a+.52*b)*max(0.,1.-dist*.00075);
c=mix(c,farFog,1.-exp(-dist*dist*mist*mist));
gl_FragColor=vec4(c,1.);
#include <encodings_fragment>
}`})
const hull=V(0,1,0),batches=[],queue=[],geometryCache=new Map(),templates=new Map()
let water=null
const surface=new MeshPhongMaterial({side:DoubleSide,shininess:27,specular:0x57524b})
surface.shadowSide=DoubleSide
surface.onBeforeCompile=shader=>{
 shader.uniforms.lightDir={value:sunAxis}
 shader.uniforms.twilight=dark
 shader.vertexShader='attribute vec4 hallSize; varying vec4 roomDims; attribute vec4 pigment; attribute float curved; varying vec4 coat; varying vec3 wp; varying float smoothFlag; varying vec3 lp;\n'+shader.vertexShader.replace('#include <project_vertex>',`
  roomDims=hallSize;coat=pigment;smoothFlag=curved;lp=position;
  vec4 ps=vec4(transformed,1.);
  #ifdef USE_INSTANCING
   ps=instanceMatrix*ps;
  #endif
  wp=(modelMatrix*ps).xyz;
  #include <project_vertex>`)
 shader.fragmentShader=`
 varying vec4 roomDims; varying vec4 coat;varying vec3 wp;varying float smoothFlag;varying vec3 lp;
 uniform vec3 lightDir;uniform float twilight;
 float rnd(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float grain(vec2 p){vec2 b=floor(p),t=fract(p);t=t*t*(3.-2.*t);return mix(mix(rnd(b),rnd(b+vec2(1.,0.)),t.x),mix(rnd(b+vec2(0.,1.)),rnd(b+vec2(1.)),t.x),t.y);}
 float stoneScale(vec2 p,float width,float fade){
   p.x+=.5*mod(floor(p.y),2.);vec2 d=abs(fract(p)-.5);
   float seam=smoothstep(.5-width,.501,max(d.x,d.y));
   return (.94+.086*rnd(floor(p)))*(1.-.366*seam*fade);
 }
 `+shader.fragmentShader
 .replace('#include <color_fragment>',`
  float k=floor(coat.a*255.+.5);
  vec3 alb=pow(max(coat.rgb,vec3(.001)),vec3(2.2));
  vec3 facing=normalize(cross(dFdx(wp),dFdy(wp)));
  vec3 aw=abs(facing);
  vec2 tex0=aw.y>max(aw.x,aw.z)?wp.xz:aw.x>aw.z?wp.zy:wp.xy;
  vec2 q=tex0+vec2(.01,-.317);
  float aa=1.-smoothstep(.056,.673,length(fwidth(q)));
  float nz=grain(.82*q)*.51+grain(3.21*q)*.304+grain(14.61*q)*.186;
  float fine=mix(.5,grain(68.51*q),1.-smoothstep(.008,.04,length(fwidth(q))))*.067;
  float hOcc=.79+.18*smoothstep(-.02,2.4,wp.y);
  float grainy=.85+.198*nz+fine;
  float spec=.019;
  if (k==1.||k==2.||k==10.) {
    vec2 l=wp.xz+wp.y*vec2(.624,.371);
    float v=.019+.87*grain(l*.473+vec2(.9*nz,-.51*nz))+.111*grain(l*4.8);
    float vein=1.-smoothstep(.0,.026,abs(v-.539));
    if(k==2.){alb+=vec3(.019,.024,.027)*vein*aa+.009*nz;spec=.52;}
    else{alb*=1.-aa*(.095*vein+.076*nz);spec=.064;}
    if(k==10.)alb*=stoneScale(wp.xz/vec2(1.76,1.323),.014,aa);
    hOcc=.901+.069*smoothstep(.05,1.3,wp.y);
  } else if(k==3.){spec=1.72;grainy=.76+.372*nz;}
  else if(k==4.){vec2 tile=lp.xz*vec2(3.26,2.31);grainy*=.942+aa*(.072*sin(6.283*tile.x)+.05*cos(6.283*tile.y));}
  else if(k==5.){grainy*=.755+.389*grain(q*vec2(13.9,1.97));}
  else if(k==6.){alb*=vec3(1.,1.18,.854);spec=.05;grainy=.8+.42*nz;}
  else if(k==7.){spec=1.4;alb=mix(vec3(.073,.409,.433),vec3(.581,.872,.91),.54*nz+.342*coat.r);}
  else if(k==15.){
    float chipped=grain(q*4.4+nz*2.7)*.4+grain(q*15.3)*.17+.43*nz;
    float stain=.7+.32*smoothstep(.35,.642,wp.y*.29+.437*nz);
    grainy*=stain*(.66+.612*chipped);
    alb=mix(alb,vec3(.118,.067,.039),min(.65,.341*(1.-smoothstep(.321,.447,chipped))*aa));
  } else if(k==16.){
    float gravel=grain(wp.xz*17.41+nz*.35);
    float dust=grain(wp.xz*.19);
    grainy*=.48+.38*nz+.42*dust+aa*(.28*gravel+.109*grain(q*31.7));
    alb*=vec3(1.,.945,.862)*(1.-.265*aa*smoothstep(.708,.87,gravel));
  } else if(k==8.||k==11.||k==13.){
    vec2 dim=k==11.?vec2(1.15,.77):k==13.?vec2(.8,.377):vec2(.506,.351);
    if(k!=13.||aw.y<.72)grainy*=stoneScale(q/dim,k==11.?.022:.043,aa);
    if(k==8.||k==11.)grainy*=.86+.233*grain(q*6.53);
  } else if(k==9.||k==14.){
    float g=.28*grain(q*.019)+.29*grain(q*.154)+.24*grain(q*.73)+.19*grain(q*2.7);
    grainy*=.51+.76*g;alb=mix(alb,vec3(.195,.143,.055),.29*smoothstep(.41,.72,g));
  } else if(k==19.){
    float chalk=grain(q*2.7+.3*nz)*.42+grain(q*18.)*.23+nz*.35;
    float baseStain=1.-smoothstep(.15,.55,wp.y-.58*nz);
    float hair=1.-smoothstep(.005,.022,abs(grain(q*.9+.03*chalk)-.514));
    float abrasion=smoothstep(.639,.816,chalk);
    alb=mix(alb,vec3(.312,.226,.139),aa*(.076*hair+.21*baseStain+.13*abrasion));
    grainy=.919+.117*chalk+.46*fine;
    spec=.009;
  } else if(k==25.){
    vec2 gridPos=wp.xz+wp.y*vec2(.127,-.381);
    float soil=.45*grain(gridPos*.0045)+.28*grain(gridPos*.014)+.17*grain(gridPos*.051)+.1*grain(gridPos*.183);
    float cliff=smoothstep(.609,.82,wp.y*.000539+(1.-aw.y)*.193+soil*.81);
    vec3 canopy=mix(vec3(.047,.074,.032),vec3(.113,.14,.059),soil);
    alb=mix(canopy,vec3(.288,.271,.217),cliff);
    grainy=.74+.48*soil;hOcc=.979;spec=.008;
  } else if(k==21.){
    float leafTint=grain(wp.xz*.194+wp.y*.537);
    grainy=.792+.245*nz+.124*leafTint+.31*fine;
    spec=.086;
  } else if(k==22.){
    float flush=grain(q*7.7+vec2(.26,.061));
    alb*=vec3(1.+.037*flush,.993,.969);
    grainy=.962+.054*nz+.285*fine;
    spec=.135;
  } else if(k==23.){
    float strands=grain(q*vec2(383.,37.));
    grainy=.872+.2*nz+.155*(strands-.5)*(1.-smoothstep(.001,.006,length(fwidth(q))));
    spec=.169;
  } else if(k==24.){
    float thread=grain(q*vec2(325.,181.));
    grainy=.857+.207*nz+fine+.214*(thread-.5)*(1.-smoothstep(.002,.009,length(fwidth(q))));
    spec=.043;
  } else if(k==12.){spec=.661;}
  else {grainy*=.902+.131*nz;}
  diffuseColor.rgb=alb*grainy*hOcc;`)
 .replace('#include <specularmap_fragment>','float specularStrength=spec;')
 .replace('#include <normal_fragment_begin>',`
  #include <normal_fragment_begin>
  if(smoothFlag<.5)normal=normalize(mat3(viewMatrix)*facing);
  if(dot(normal,vViewPosition)<0.)normal=-normal;
 `)
 .replace('#include <opaque_fragment>',`
  #include <opaque_fragment>`)
 .replace('#include <output_fragment>',`
  vec3 N=normalize(inverseTransformDirection(normal,viewMatrix));vec3 E=normalize(cameraPosition-wp);
  float fr=pow(1.-clamp(dot(E,N),0.,1.),4.);
  vec3 refl=reflect(-E,N);float skyPart=smoothstep(-.13,.37,refl.y);
  if(k==3.||k==2.||k==12.||k==7.){
   vec3 env=mix(vec3(.164,.133,.079),vec3(.48,.691,.93),skyPart);
   env=mix(env,vec3(.99,.664,.451),twilight*.4);
   env+=vec3(1.,.823,.396)*pow(max(0.,dot(refl,lightDir)),13.);
   if(k==3.)outgoingLight=outgoingLight*(.619+.38*skyPart)+env*alb*(.52+fr);
   if(k==2.)outgoingLight+=env*(.038+.199*fr);
   if(k==12.)outgoingLight+=env*(.069+.118*fr);
   if(k==7.)outgoingLight=mix(outgoingLight,env,.11+.642*fr);
  }
  if(k==21.){
   float glow=pow(max(0.,dot(-E,lightDir)),4.);
   outgoingLight+=alb*vec3(1.13,1.08,.72)*(.045+.54*glow)*(.53+.47*abs(dot(lightDir,N)));
  }
  if(k==22.){
   float rim=clamp(.28-dot(lightDir,N),0.,1.);
   outgoingLight+=alb*vec3(.148,.057,.032)*rim+vec3(.046,.026,.014)*fr;
  }
  if(k==23.||k==24.)outgoingLight+=alb*(.02+.18*fr);
  if(k==17.)outgoingLight+=vec3(2.42,1.061,.281);
  // Reflected skylight falls off under the arcades. Soft contact shading at the
  // wall bases and window reveals, using local dimensions in metres.
  if(roomDims.x>0. && lp.y<roomDims.z && k!=17. && k!=18.){
    float wing=roomDims.x-abs(lp.x), back=roomDims.y+lp.z, front=roomDims.y-lp.z;
    if(min(min(front,back),wing)>0.){
      float porch=roomDims.w;
      float z=front-porch;
      float door=1.-smoothstep(1.7,3.8,abs(lp.x));
      float skydome=1.-smoothstep(.2,porch+2.6,front);
      float sideLight=1.-smoothstep(0.,9.2,wing);
      float entrance=door*(1.-smoothstep(0.,12.,z));
      float nearWall=min(wing,min(back,abs(z)+door*2.7));
      float bounce=.645+.31*skydome+.119*sideLight+.211*entrance;
      float contact=1.-.29*(1.-smoothstep(.18,1.58,nearWall))*(1.-smoothstep(.1,2.7,lp.y));
      outgoingLight*=mix(vec3(1.),vec3(1.,.959,.924)*bounce*contact,smoothstep(.15,1.15,front));
      if(porch>3.){
        float pitch=(roomDims.y*2.-5.)/floor((roomDims.y*2.-5.)/4.22+.5);
        float win=abs(mod(back-2.5+.21*wing,pitch)-pitch*.5);
        float w=1.-smoothstep(.41,1.33,win);
        float lum=w*(.28+.58*smoothstep(1.5,4.,wing))*(1.-smoothstep(3.,9.,wing));
        float spill=lum*(1.-smoothstep(1.9,5.,lp.y))*smoothstep(.35,2.26,z);
        outgoingLight+=alb*vec3(1.,.827,.59)*(spill*.497*(1.-twilight)+.081*entrance);
      }
    }
  }
  // Light through the clerestory and the oculus. Local axes match the Blender halls.
  if(k==18.) outgoingLight+=alb*vec3(.77,.588,.33)*(1.08+twilight);
  if(wp.x< -368. && wp.y<35.){
    vec2 d0=wp.xz-vec2(-912.174,-274.737);
    float d1=dot(d0,d0);
    if(d1<2550.){
      vec2 uv=mat2(.60269,.79798,.79798,-.60269)*d0;
      if(abs(uv.x)<40.78 && uv.y> -22.45 && uv.y<26.28){
       float beam=1.-smoothstep(2.,6.2,length(uv-vec2(4.-wp.y*.12,5.1-wp.y*.128)));
       vec2 vc=vec2(abs(uv.x)-11.1,mod(uv.y+3.06,9.)-4.5);
       float spill=.6/(1.+.092*dot(vc,vc)+.085*(wp.y-6.)*(wp.y-6.));
       outgoingLight*=vec3(1.,.927,.823)*(.91+.31*smoothstep(0.,14.,wp.y));
       outgoingLight+=alb*vec3(1.,.714,.36)*(.096+spill+.884*beam*(1.-twilight));
      }
    }
    vec2 hall=wp.xz-vec2(-567.711,-256.026);
    if(dot(hall,hall)<1360. && wp.y<11.1){
      vec2 uv=mat2(.61375,-.7895,-.7895,-.61375)*hall;
      if(abs(uv.x)<31.15 && uv.y> -13.49 && uv.y<17.15){
       float stage=1.-smoothstep(4.,14.,length(uv-vec2(0.,10.)));
       outgoingLight=outgoingLight*vec3(.97,.876,.74)+alb*vec3(1.,.651,.324)*(.111+.537*stage);
      }
    }
  }
  // Light from the lamps above the stalls, anvil and oven
  if(wp.y<7.6 && wp.z>259. && wp.z<567. && wp.x>-555. && wp.x<483.){
    vec3 bench=vec3(-520.702,4.087,407.351);
    if(wp.x< -494.){if(wp.z<345.)bench=vec3(-526.903,4.087,292.151);}
    else if(wp.x< -388.)bench=vec3(-435.358,4.087,541.459);
    else if(wp.x< -243.)bench=vec3(-286.709,4.087,501.472);
    else if(wp.x< -147.)bench=wp.z<451.?vec3(-204.720,4.087,409.873):vec3(-181.276,4.087,486.205);
    else bench=vec3(446.891,4.087,452.532);
    vec3 L=bench-wp;float r=dot(L,L);
    if(r<115.){
      float fall=(1.-smoothstep(5.,115.,r));
      float tint=fall*(.21+max(0.,dot(N,normalize(L))))*(2.45+twilight)/(1.11+r);
      outgoingLight*=mix(vec3(1.),vec3(.895,.78,.70),fall);
      outgoingLight+=alb*vec3(1.,.601,.323)*tint;
    }
    vec3 fire=wp-(wp.x< -395.?vec3(-527.51,1.52,293.052):vec3(-204.06,1.39,425.061));
    float glow=dot(fire,fire);
    if(glow<32.)outgoingLight+=(vec3(1.58,.294,.033)*alb+.026*vec3(1.,.37,.14))*(1.-smoothstep(6.,32.,glow))/(.533+glow);
  }
  if(wp.y<12. && wp.x> -68. && wp.x< -3. && wp.z>210. && wp.z<321.){
    vec2 hPos=mat2(.992689,-.120705,.120705,.992689)*(wp.xz-vec2(-35.526,265.263));
    if(abs(hPos.x)<22.63&&abs(hPos.y)<47.42){
      vec2 hOff=vec2(hPos.x,mod(hPos.y+16.,32.)-16.);
      vec3 dome=mix(vec3(.738,.861,.873),vec3(1.13,1.185,1.16),1.-smoothstep(2.,16.,length(hOff)));
      outgoingLight=outgoingLight*dome+vec3(.035,.018,.005)*alb;
    }
  }
  // The actual positions of the candlesticks in the two refurbished houses.
  // Local coordinates keep the bounce, sill lighting and flame falloff attached to the parcel.
  if(roomDims.x< -37.5 && lp.y<9.3 && abs(lp.z)<6.13 && abs(lp.x)<8.98 && k!=18.){
    bool lodging=roomDims.x> -38.5;
    bool upper=lodging&&lp.y>4.574;
    float front=(!lodging?5.815:upper?5.81:2.75)-lp.z;
    float roof=upper?8.922:lodging?4.407:4.996;
    if(front>0. && lp.y<roof){
      float z=lp.y-(upper?4.705:.18);
      float side=8.74-abs(lp.x), back=5.96+lp.z;
      float fromWall=min(min(front,back),side);
      float windowX=min(abs(abs(lp.x)-2.729),abs(abs(lp.x)-6.527));
      float jamb=1.-smoothstep(.48,1.27,windowX);
      float door=1.-smoothstep(1.,2.52,abs(lp.x));
      float daylight=(.57*jamb+.43)*exp(-min(back,front)*.491);
      float entrance=exp(-front*.374)*door;
      float contact=(1.-smoothstep(.02,1.34,fromWall))*(1.-smoothstep(.08,1.43,z));
      float falloff=.524+.29*daylight+.23*entrance-.235*contact;
      outgoingLight*=mix(vec3(1.),vec3(1.,.945,.851)*falloff,smoothstep(.03,.694,fromWall));
      vec3 lamp=lp-(!lodging?vec3(-5.507,1.458,.636):upper?vec3(7.63,6.108,3.868):vec3(6.229,1.596,1.482));
      float fire=1.05/(.159+dot(lamp,lamp));
      if(!upper){
        vec3 low=lp-(lodging?vec3(6.45,1.596,-3.373):vec3(-3.49,1.458,-.879));
        fire+=.951/(.151+dot(low,low));
        if(lodging){vec3 corner=lp-vec3(-5.36,1.211,.961);fire+=.812/(.216+dot(corner,corner));}
      }
      if(lodging&&upper){
        vec3 sconce=vec3(lp.x+8.027,lp.y-6.519,abs(lp.z+2.10)-1.341);
        vec3 taper=lp-vec3(-5.231,5.918,.916);
        fire+=1.392/(.295+dot(sconce,sconce))+.603/(.181+dot(taper,taper));
      }
      if(!lodging){
        vec3 sconce=lp-(lp.z<0.?vec3(3.667,2.86,-4.994):vec3(-3.818,3.11,4.899));
        fire+=1.18/(.349+dot(sconce,sconce));
      }
      vec3 day=alb*vec3(.397,.44,.459)*(daylight+.636*entrance)*(1.-.81*twilight);
      vec3 warm=alb*vec3(1.,.456,.14)*fire*(.67+.94*twilight);
      outgoingLight+=day+warm;
      if(k==3.)outgoingLight+=vec3(.047,.021,.005)*fire*(.39+fr);
    }
  }
  vec3 toInn=wp-vec3(419.68,2.1,833.2);
  if(dot(toInn,toInn)<100.){
    vec3 lamp=wp-vec3(422.52,2.435,836.974);
    vec3 lamp2=wp-vec3(424.49,4.77,832.99);
    vec3 lamp3=wp-vec3(415.92,4.72,832.32);
    float warmth=1.42/(.41+dot(lamp,lamp))+1.8/(.53+dot(lamp2,lamp2))+1.7/(.47+dot(lamp3,lamp3));
    outgoingLight+=alb*vec3(1.,.468,.137)*warmth*smoothstep(0.,2.,10.-length(toInn));
  }
  if(k==6.)outgoingLight+=alb*vec3(.45,.326,.124)*max(.0,dot(-E,lightDir));
  outgoingLight*=.918+.082*smoothstep(-.04,.98,wp.y);
  outgoingLight=outgoingLight/(.942+.177*outgoingLight);
  #include <output_fragment>`)
}
function geometry(id){
 if(geometryCache.has(id))return geometryCache.get(id)
 const [op,on,oc,oi,n,t,min,w,wide]=D.geom[id],g=new BufferGeometry()
 let p
 if(wide)p=new Float32Array(buffer,op,n*3)
 else{
  const v=new Uint16Array(buffer,op,n*3);p=new Float32Array(n*3)
  for(let i=0;i<3;i++){let b=min[i],a=w[i]/65535;for(let j=i;j<v.length;j+=3)p[j]=v[j]*a+b}
 }
 const norms=new InterleavedBuffer(new Int8Array(buffer,on,n*4),4)
 g.setAttribute('position',new BufferAttribute(p,3))
 g.setAttribute('normal',new InterleavedBufferAttribute(norms,3,0,true))
 g.setAttribute('curved',new InterleavedBufferAttribute(norms,1,3,true))
 g.setAttribute('pigment',new BufferAttribute(new Uint8Array(buffer,oc,n*4),4,true))
 const typ=n<65536?Uint16Array:Uint32Array
 g.setIndex(new BufferAttribute(new typ(buffer,oi,t),1))
 g.boundingSphere=new Sphere(V(min[0]+w[0]*.5,min[1]+w[1]*.5,min[2]+w[2]*.5),Math.hypot(...w)/2)
 geometryCache.set(id,g);return g
}
const caps=new Map(),dimensions=new Map()
for(const [name,h,m,l,r1,r2,z,entries] of D.groups){
 const info=name.startsWith('Východ • L38 • ')?[-38,0,0,0]:name.startsWith('Východ • L39 • ')?[-39,0,0,0]:name.startsWith('Zlatá • ')? D.halls[name.split(' • ')[1]] : name.startsWith('Zlatá vila ')? [9,6.1,5.71,2.97] : null
 for(let q of new Set([h,m,l]))if(q>=0){
  if(info)dimensions.set(q,info)
  caps.set(q,(caps.get(q)||0)+entries.length)
 }
}
function batch(id,cast=true){
 if(id<0)return null
 if(templates.has(id))return templates.get(id)
 const mesh=new InstancedMesh(geometry(id),surface,caps.get(id))
 mesh.geometry.setAttribute('hallSize',new InstancedBufferAttribute(new Float32Array(dimensions.get(id)||[0,0,0,0]),4,false,caps.get(id)))
 mesh.instanceMatrix.setUsage(DynamicDrawUsage);mesh.frustumCulled=false;mesh.matrixAutoUpdate=false
 mesh.castShadow=cast;mesh.receiveShadow=true;mesh.count=0;mesh.visible=false
 town.add(mesh);templates.set(id,mesh);queue.push(mesh);return mesh
}
const motors=[[],[],[]],chains=[],grilles=[]
let objectCount=0
for(const [name,h,m,l,r1,r2,z,entries] of D.groups){
 objectCount+=entries.length
 if(name==='Podklad • Voda'){water=new Mesh(geometry(h),ripple);town.add(water);continue}
 const cast=!/Podklad • (Cesty|Tráva|Pole|Mozaiky|Mramor|Pahorky|Niva|Nábřeží|Zahrady)/.test(name)
 const a=batch(h,cast),b=batch(m,cast),c=batch(l,cast)
 const center=a.geometry.boundingSphere,objs=[]
 for(const [x,y,z0,angle,sx,sy,sz,eraId=0] of entries){
  let mat=new Matrix4().compose(V(x,y,z0),new Quaternion().setFromAxisAngle(hull,angle),V(sx,sy,sz))
  let sphere=center.clone().applyMatrix4(mat)
  const p={mat,sphere,eraId};objs.push(p)
  if(name.startsWith('Zdvih|')){
   const [,j,s,kind]=name.split('|');Object.assign(p,{start:mat.clone(),s:+s,kind,bound:center});motors[+j].push(p)
  }
  if(name.startsWith('Říční uzávěra ')||name.startsWith('Hřeben|')){
   const j=+name.slice(-1);Object.assign(p,{start:mat.clone(),j,bound:center});(name.startsWith('Hřeben')?grilles:chains).push(p)
  }
 }
 batches.push({a,b,c,objs,r1,r2,z,name,main:h===m&&m===l,terrain:!cast||name.startsWith('Podklad • Hradby')||name.startsWith('Listnatý háj'),garden:/Dřevina|Oleandr|Pomeranč|Cypřiš|Datlovník|Amfora/.test(name)})
}
const frustum=new Frustum(),pr=new Matrix4()
let performanceMode=high?2:slow||innerWidth<700?0:/NVIDIA|Radeon RX/.test(gpu)?2:1,vis=0
function cull(camera,reflected){
 frustum.setFromProjectionMatrix(pr.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
 const near=reflected?.18:[.63,.93,1.28][performanceMode],medium=reflected?.38:[.61,.88,1.19][performanceMode],eye=camera.position
 const sh=!reflected&&renderer.shadowMap.needsUpdate,rad0=sun.shadow.camera.right
 for(let b of queue)b.count=0
 vis=0
 for(const s of batches){
  for(const o of s.objs){
   if(showColony?o.eraId===-1:o.eraId===1)continue
   const sp=o.sphere,dist=Math.max(0,sp.center.distanceTo(eye)-sp.radius*.66)
   if(dist>s.z||!s.terrain&&dist>(reflected?585:[730,1100,1860][performanceMode])&&Math.abs(eye.y)<20&&!/Citadela|ochoz|korouhev|architektura|Hradby/.test(s.name)||reflected&&dist>Math.max(1275,eye.y+1750)&&!s.terrain)continue
   const seen=frustum.intersectsSphere(sp)
   if(!seen&&!(sh&&sp.center.distanceTo(shadowPos)<rad0*1.391+sp.radius))continue
   const proxy=reflected||!seen,d=proxy?Math.max(dist,s.r1*1.3):dist
   const mesh=s.main?s.a:(d<s.r1*near?s.a:d<s.r2*medium?s.b:s.c)
   if(!mesh)continue
   mesh.setMatrixAt(mesh.count++,o.mat);vis++
  }
 }
 for(const m of queue){
  m.visible=m.count>0
  if(m.visible){m.instanceMatrix.updateRange.count=m.count*16;m.instanceMatrix.needsUpdate=true}
 }
}

let need=true,reflect=true,lastDay=-1,mode='orbit',index=0,auto=false
const shots=[
 ['Soutok obou řek',[962,333,223],[743,618,22],'Královská a Měsíční řeka'],
 ['Celé Albireo',[847,1504,3215],[813,693,0],'Pět čtvrtí a sarindarská kolonie'],
 ['Riodenův most',[936,470,11],[847,486,3.8],'Mýto na Zlaté promenádě'],
 ['Sloní věž',[608,591,34],[739,618,69],'Arvedanská citadela'],
 ['Lordův palác',[651,528,45],[718,588,21],'Zlatá čtvrť'],
 ['Zlatá promenáda',[692,564,3.75],[749,524,4.7],'Dvojřadí palem a bílý mramor'],
 ['Přístaviště',[924,647,29],[1008,564,8],'Překladiště a loděnice'],
 ['Velká tržnice',[944,453,37],[1006,401,1.4],'Přístavní čtvrť'],
 ['Vnitřní čtvrť',[759,966,75],[833,762,5],'Dílny a bahenní lázně'],
 ['Univerzita od západu',[506,1032,59],[574,994,11],'Malá čtvrť'],
 ['Aurionův chrám',[367,605,66],[447,527,17],'Mezi hřbitovem a akademií'],
 ['Montarův most',[1015,908,43],[1086,797,4],'U Východní čtvrti'],
 ['Firunův most',[599,805,32],[601,654,3],'Od Malé čtvrti ke strážnici'],
 ['Sarindarská kolonie',[242,745,174],[117,655,4],'Před západními hradbami'],
 ['Černí sloni',[719.9,632.2,5.2],[738.85,619.4,7.8],'Vchod do Sloní věže']
]
function cp(p){return W(...p)}
function shadow(){
 const dist=cam.position.distanceTo(control.target)
 let ctr=control.target.clone().lerp(cam.position,.26);ctr.y=0
 if(mode==='walk'||mode==='fly')ctr=cam.position.clone().addScaledVector(cam.getWorldDirection(V(0,0,0)),29)
 ctr.y=0
 const extent=mode==='walk'||riding?74:dist>2090?2200:dist>930?1320:dist>537?670:dist>260?475:dist>85?278:161
 if(ctr.distanceTo(shadowPos)>extent*.28||extent!==sun.shadow.camera.right||lastDay!==evening){
  lastDay=evening;shadowPos.copy(ctr);sun.target.position.copy(ctr)
  sun.position.copy(ctr).addScaledVector(sunAxis,Math.max(321,extent*1.63))
  Object.assign(sun.shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent,near:3,far:Math.max(662,extent*3.6)})
  sun.shadow.camera.updateProjectionMatrix();renderer.shadowMap.needsUpdate=true
  sun.shadow.normalBias=Math.max(.041,extent/3500);sun.shadow.bias=-Math.max(.000039,extent/sun.shadow.mapSize.x*.000097)*(evening?1.7:1)
 }
}
// Depth-based contact shadows in metres. The colour and depth belong to this frame.
const rtMain=new WebGLRenderTarget(1,1,{minFilter:LinearFilter,magFilter:LinearFilter,samples:Math.min(4,renderer.capabilities.maxSamples||0)})
rtMain.depthTexture=new DepthTexture(1,1,UnsignedIntType)
const postCam=new OrthographicCamera(-1,1,1,-1,0,1),postScene=new Scene()
const viewSize=new Vector2(),projScale=new Vector2(),zLimits=new Vector2()
const grade=new ShaderMaterial({depthWrite:false,depthTest:false,
 uniforms:{colorImage:{value:rtMain.texture},zbuffer:{value:rtMain.depthTexture},size:{value:viewSize},zlim:{value:zLimits},scaleP:{value:projScale}},
 vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`
 uniform sampler2D colorImage;uniform sampler2D zbuffer;uniform vec2 size,zlim,scaleP;varying vec2 v;
 vec3 coord3(vec2 u){
  float z=texture2D(zbuffer,u).x;
  float dz=zlim.x/(1.-z*(1.-zlim.x/zlim.y));
  return vec3((u*2.-1.)*scaleP*dz,-dz);
 }
 void main(){
  vec3 c=texture2D(colorImage,v).rgb;
  vec3 p=coord3(v);vec3 nn=normalize(cross(dFdx(p),dFdy(p)));
  if(p.z> -215.&&dot(nn,nn)>.92){
   float ds=-p.z;
   float range=clamp(.65+.024*ds,.75,3.8);
   float reach=clamp(range*size.y/(-2.*p.z*scaleP.y),2.,67.);
   float sg=fract(dot(floor(gl_FragCoord.xy),vec2(.75487766,.56984029)))*.773;
   vec2 step0=vec2(cos(sg),sin(sg));float occ=0.;
   for(int j=0;j<20;j++){
    step0=mat2(-.73737,.67549,-.67549,-.73737)*step0;
    float t=(float(j)+.8)/20.;
    vec2 dif=floor(step0*(1.17+reach*t*t)+.5)/size;
    vec3 dp=coord3(v+dif)-p;
    float dd=length(dp)+.0001;
    float hemi=max(0.,dot(dp,nn)/dd-.089-.0025/dd);
    occ+=hemi*(1.-smoothstep(.1*range,range,dd));
   }
   c*=1.-min(.59,occ*.121)*(1.-smoothstep(108.,215.,ds));
  }
  vec2 r=v-.5;
  c*=1.02-.20*dot(r,r);
  c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))),c,1.035);
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
  #include <encodings_fragment>
 }`})
postScene.add(new Mesh(new PlaneGeometry(2,2),grade))
let frameStats=[0,0,0],postEnabled=performanceMode>0&&renderer.capabilities.isWebGL2
function display(){
 const hasAO=postEnabled&&cam.position.y<470
 if(hasAO){
  renderer.getDrawingBufferSize(viewSize)
  if(rtMain.width!==viewSize.x||rtMain.height!==viewSize.y)rtMain.setSize(viewSize.x,viewSize.y)
  projScale.set(1/cam.projectionMatrix.elements[0],1/cam.projectionMatrix.elements[5]);zLimits.set(cam.near,cam.far)
  renderer.setRenderTarget(rtMain)
 }
 renderer.render(town,cam)
 frameStats=[renderer.info.render.triangles,renderer.info.render.calls,renderer.info.render.frame]
 if(hasAO){
  renderer.setRenderTarget(null);renderer.render(postScene,postCam)
 }
}

const lastPos=V(0,0,0),lastAxis=V(0,0,0);let lastMood=null;
function draw(){
 updateAction()
 const view=cam.getWorldDirection(V(0,0,0)),height=cam.position.y
 const subjectLens=index>=243&&!(index<251&&height>11)?D.frontier[index-startFrontier]?.lens:0
 cam.fov=mode==='walk'?61:riding?60:subjectLens?Math.min(76,Math.atan(Math.max(11.25,18/cam.aspect)/subjectLens)*360/Math.PI):50;cam.near=height>750?4:height>110?1.4:height>26?.36:.105;cam.updateProjectionMatrix();cam.updateMatrixWorld()
 town.fog.density=(evening?.000324:.000241)*Math.max(.406,1-height/3300)
 ripple.uniforms.mist.value=town.fog.density
 shadow()
 if(reflect&&water&&(!lastRef||lastRef<0||performance.now()-lastRef>(mode==='walk'?196:42)||cam.position.distanceTo(lastPos)>6||lastAxis.dot(view)<.985||lastMood!==evening)){
  lastAxis.copy(view);lastPos.copy(cam.position);lastMood=evening;lastRef=performance.now()
  const pt=cam.position.clone().addScaledVector(view,110)
  reflectCam.position.copy(cam.position);reflectCam.position.y=-6.6-cam.position.y;pt.y=-6.6-pt.y
  reflectCam.aspect=cam.aspect;reflectCam.near=cam.near;reflectCam.fov=cam.fov;reflectCam.updateProjectionMatrix()
  reflectCam.lookAt(pt);reflectCam.updateMatrixWorld()
  refMat.multiplyMatrices(reflectCam.projectionMatrix,reflectCam.matrixWorldInverse)
  water.visible=false;sky.position.copy(reflectCam.position);cull(reflectCam,true)
  const shad=renderer.shadowMap.needsUpdate;renderer.shadowMap.needsUpdate=false
  renderer.setRenderTarget(targetR);renderer.render(town,reflectCam);renderer.setRenderTarget(null)
  renderer.shadowMap.needsUpdate=shad;water.visible=true;reflect=false
 }
 sky.position.copy(cam.position);cull(cam,false);display();need=false
}
function place(i){
 index=(i+shots.length)%shots.length;let s=shots[index]
 control.minDistance=index>=243&&index<251?1.12:2
 cam.position.copy(cp(s[1]));control.target.copy(cp(s[2]));if(cam.aspect<1&&[0,1,3,4,8,9,10,13].includes(index))cam.position.lerp(control.target,1-Math.min(index===1?1.95:1.26,.96/cam.aspect));control.update();need=reflect=true
}
const grid=new Map(),cell=45
const gateProgress=[0,0,0],locks=[0,0,0]
const portalFrames=(D.portals||[]).map(r=>[r.pos[0],-r.pos[1],Math.cos(r.a),Math.sin(r.a)])
function gateContact(x,z,j,w=6,d=.719){
 const [a,b,u,v]=portalFrames[j]
 return Math.abs((x-a)*u-(z-b)*v)<w&&Math.abs(-(x-a)*v-(z-b)*u+.78)<d
}
const paperLate=$('paperimg').getAttribute('src');let showColony=true
const lateShapes=new Set(D.obstacles.slice(D.laterStart)),steps=[0,0,0],targets=[0,0,0]
const spanData=D.bridges.map(([[a,b],[c,d]],j)=>{
 const dx=c-a,dz=d-b,r=Math.hypot(dx,dz)
 return [(a+c)*.5,(b+d)*.5,dx/r,dz/r,r*.5,D.lifts[j][2],D.lifts[j][3]]
})
function deckCoord(x,z,j){
 const [a,b,u,v]=spanData[j];return [(x-a)*u+(z-b)*v,(x-a)*v-(z-b)*u]
}
function groundSpan(x,z){
 for(let j=0;j<3;j++){
  const [a,b,u,v,L,w,h]=spanData[j]
  if(Math.abs(x-a)>L+15||Math.abs(z-b)>L+15)continue
  const dx=Math.abs((x-a)*u+(z-b)*v),dy=Math.abs((x-a)*v-(z-b)*u)
  if(dx>L+1.6||dy>w*.5+1)continue
  if(dy>w*.5-(dx>h-1&&dx<h+8.8?2.19:1.381))return -1
  if((steps[j]>0||targets[j])&&dx<h+.87)return -1
  return .24
 }
 return null
}
for(const p of D.obstacles){
 const xs=p.map(v=>v[0]),zs=p.map(v=>v[1])
 for(let x=Math.floor(Math.min(...xs)/cell);x<=Math.floor(Math.max(...xs)/cell);x++)
 for(let z=Math.floor(Math.min(...zs)/cell);z<=Math.floor(Math.max(...zs)/cell);z++){
  const k=x+'|'+z;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(p)
 }
}
function inside(x,z,p){
 let yes=false
 for(let i=0,j=p.length-1;i<p.length;j=i++){
  const a=p[i],b=p[j]
  if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes
 }
 return yes
}
function onSpan(x,z,a,b,c,d,w){
 let dx=c-a,dz=d-b,r=Math.hypot(dx,dz),k=((x-a)*dx+(z-b)*dz)/r
 return k>=-1.6&&k<=r+1.6&&Math.abs((x-a)*dz-(z-b)*dx)<r*(w*.5-.85)
}
const cGrid=new Map()
for(const p of D.round){
 let [x,z,r]=p
 for(let j=Math.floor((x-r)/cell);j<=Math.floor((x+r)/cell);j++)for(let m=Math.floor((z-r)/cell);m<=Math.floor((z+r)/cell);m++){
  let k=j+'|'+m;if(!cGrid.has(k))cGrid.set(k,[]);cGrid.get(k).push(p)
 }
}
// The same floor function is used for collision, height and route tests.
// The balcony and the arcade below it occupy the same XY coordinates.
function interior(x,z,standing){
 if(!D.lodge)return null
 const a=D.lodge.inn.pos,b=D.lodge.guard.pos
 if((Math.abs(x-a[0])>14||Math.abs(z+a[1])>14)&&(Math.abs(x-b[0])>14||Math.abs(z+b[1])>14))return null
 const {inn,guard,upper}=D.lodge
 for(const r of [inn,guard]){
  let dx=x-r.pos[0],dz=z+r.pos[1]
  if(Math.abs(dx)>13||Math.abs(dz)>14)continue
  let c=Math.cos(r.a),s=Math.sin(r.a),u=(dx*c-dz*s)/r.sc[0],v=(-dx*s-dz*c)/r.sc[1]
  const at=h=>r.pos[2]+r.sc[2]*h
  if(r===inn){
   const deck=at(4.705),base=at(.202)
   const stairs=u<=1.36&&u>=-5.984&&Math.abs(v-2.1)<.874
   if(stairs){
    const step=Math.min(26,Math.max(1,Math.ceil((1.36-u)/.28)))
    const floor=base+(deck-base)*step/26
    if(standing===undefined?step>1:Math.abs(standing-floor)>.305)return -1
    return floor
   }
   if((standing??0)>at(3.681)){
    if(Math.abs(u)>8.34||v>5.449||v< -6.781||(v< -5.58&&Math.abs(u)>7.91))return -1
    if(upper.some(p=>inside(x,z,p)))return -1
    if(u<1.447&&u> -5.924&&Math.abs(v-2.10)<1.17)return -1
    return deck
   }
   if(u< -5.91&&u> -8.67&&Math.abs(v-2.1)<1.174&&standing!==undefined&&standing>at(2.368))return deck
   if(Math.abs(u)<9.04&&v>=-6.384&&v<=6.09)return base
  }else if(Math.abs(u)<9&&v>=-6.136&&v<=6.06)return at(.139)
 }
 return null
}
function level(x,z,standing){
 const innerFloor=interior(x,z,standing)
 if(innerFloor!==null&&(innerFloor<0||innerFloor>.29))return innerFloor
 if(Math.abs(x)>2840||Math.abs(z)>2050)return -1
 const floor=groundSpan(x,z);if(floor!==null)return floor
 for(let j=0;j<3;j++)if((locks[j]||gateProgress[j]>0)&&gateContact(x,z,j))return -1
 const deck=D.docks.some(t=>onSpan(x,z,...t))
 if(!deck&&!D.land.some(p=>inside(x,z,p)))return -1
 let key=Math.floor(x/cell)+'|'+Math.floor(z/cell)
 const a=grid.get(key),crowd=cGrid.get(key)
 if(a&&a.some(p=>(showColony||!lateShapes.has(p))&&inside(x,z,p)))return -1
 if(crowd&&crowd.some(p=>(p[3]!==-1||!showColony)&&(p[0]-x)**2+(p[1]-z)**2<p[2]*p[2]))return -1
 if(innerFloor!==null)return innerFloor
 if(deck)return .24
 let dx=x+310.2632,dz=z+142.1053
 if(dx*dx+dz*dz<140*140){
  let u=-dx*Math.cos(.594)+dz*Math.sin(.594),v=dx*Math.sin(.594)+dz*Math.cos(.594),b=Math.abs(u),c=Math.abs(v-84)
  let rr=Math.hypot(u,v-84)
  if(u>0&&u<22.554&&c<5.68)return .119+Math.min(10,Math.ceil((22.554-u)/.394))*.175
  if(b<2.87&&v>=12.62&&v<68.9)return 1.383+Math.max(0,Math.min(3,Math.floor((v-63.89)/.405)+1))*.172
  if(rr<19.36)return .119+Math.min(10,Math.ceil((19.36-rr)/.403))*.175
  if(u>=2.86&&u<5.903&&Math.min(Math.abs(v-25.375),Math.abs(v-57.225))<1.871)return .119+.158*Math.ceil((5.903-u)/.38)
  const front=b<15.82?16.26:b<48?11.27:42.36
  if(b<66.09&&v<11.434&&v>=-front-2.484)return .154+.167*Math.min(6,Math.ceil((v+front+2.484)/.414))
  if(b<15.82&&v>=11.4&&v<16.232)return 1.16
 }
 return .139
}
const pc=(x,y,h=0)=>[719+(-Math.cos(.594)*x+Math.sin(.594)*y)/scale,590+(Math.sin(.594)*x+Math.cos(.594)*y)/scale,h]
const mw=(x,y,u,v)=>[...pc(x,y).slice(0,2),...pc(u,v).slice(0,2)]
shots[3][1]=pc(170,52,29);shots[3][2]=pc(0,84,66)
shots[4][1]=pc(-23,-92,22);shots[4][2]=pc(0,-8,8.2)
shots[5][1]=pc(-109,-88,3.8);shots[5][2]=pc(-24,-81,5.9)
shots[7][1]=[973,447,17];shots[7][2]=[1003,417,2.4]
shots[8][1]=[810,816,38];shots[8][2]=[835,762,5]
shots[9][1]=[567,1040,32];shots[9][2]=[559,970,9.1]
shots[10][1]=[407,584,49];shots[10][2]=[464.86,534,16]
shots[14][1]=pc(46,84,4.2);shots[14][2]=pc(14,84,8.15)
shots.push(['Krytá chodba',pc(.73,22,3.28),pc(0,54,3.94),'Mezi palácem a citadelou'],
 ['Bardská akademie',[660,576,31],[617,540,6],'Zlatá čtvrť'],
 ['Královský palác',[535,237,42],[494,191,9],'Palácová kolonáda'],
 ['Malá tržnice',[689,860,29],[712,822,1.6],'Přístřešky kupců'],
 ['Strážnice',[510,765,34],[484,711,9],'Městská stráž'],
 ['Zahrady',pc(62,124,27),pc(1,47,10),'Pod ochozem citadely'],
 ['Východní čtvrť',[1091,868,53],[1197,772,7],'Na okraji ruin'],
 ['Malá čtvrť',[391,914,24],[502,987,2.7],'Uličky pod univerzitou'])
const walkers=[[985,633.6,739,618],[619,1054,607,751],[933,469,844,486],mw(138,84,0,84),mw(-17,-59,2,-13),mw(-107,-88,-28,-83),[1009,569,967,578],[963.9,419.9,976.4,421.8],[838,796,835,762],[539.9637,1001.3154,573.5977,996.4031],[430,551,448,527],[1057,858,1083,792],[610,765,601,679],[102,618,121,615.1],mw(43,84,14,84),mw(1,23,-.23,67),[634,553.4,617,540],[508,207,494,191],[707.6,833.6,703,818],[492.3,731,484,711],mw(33,96,23,2),[1141,799.5,1158,808],[402.8,934,421.4,929.8]]

const startEast=shots.length
for(const e of D.east){
 shots.push([e.name,e.orbit,e.look,e.sub])
 walkers.push(e.walk)
}
const startHarbour=shots.length
for(const e of D.harbor){
 shots.push([e.name,e.orbit,e.look,e.sub])
 walkers.push(e.walk)
}
const startInner=shots.length
for(const e of D.inner){
 shots.push([e.name,e.orbit,e.look,e.sub])
 walkers.push(e.walk)
}
const startAcademy=shots.length,acadPins=new Set([0,3,5,9,13,14,16,18,21,22,23,24,25,26,27])
for(const e of D.academy){
 shots.push([e.name,e.orbit,e.look,e.sub])
 walkers.push(e.walk)
}
const startGold=shots.length,royalPins=new Set([0,5,7,8,12,17,20,23,24,25,27,28,30,31,33,35,36,37,38,39,40,41,42,43,44,45,46,47])
for(const e of D.royal){
 shots.push([e.name,e.orbit,e.look,e.sub])
 walkers.push(e.walk)
}
const startFrontier=shots.length
for(const e of D.frontier){shots.push([e.name,e.orbit,e.look,e.sub]);walkers.push(e.walk)}
walkers[13]=[96,663.3333,98,631]
walkers[10]=[430,551,464.86,534]
walkers[16]=[634,553.4,610.3,541.9]
walkers[17]=[514,218,493,191.6]
walkers[19]=[492.3,731,484,711]
// The forward line crosses both archways at a comfortable distance from their jambs.
walkers[startEast]=[...walkers[startEast].slice(0,2),1027.199,1001.797]
walkers[21]=[1247.66,845.33,1210.39,830.62]
shots[21][1]=[1294,882,62];shots[21][2]=[1210,830,4];shots[21][3]='Levý břeh Měsíční řeky'
function passageCheck(){
 let faults=[],samples=0
 function check(id,a,b){
  const n=Math.ceil(Math.hypot(a[0]-b[0],a[1]-b[1])/.2)
  for(let k=0;k<=n;k++){let t=k/n;samples++;if(level(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t)<0){faults.push(id);break}}
 }
 for(let [id,a,b] of [...D.passages,...D.quaypaths,...D.workPaths,...D.academyPaths,...D.goldPaths,...D.gatePaths,...(D.newPaths||[])])check(id,a,b)
 const p=W(1478.182456,1100.5365,0),q=W(1498.401576,1114.352904,0)
 check('Montar',[p.x,p.z],[q.x,q.z])
 return {ruins:D.passages.length,harbour:D.quaypaths.length,inner:D.workPaths.length,academy:D.academyPaths.length,gold:D.goldPaths.length,frontier:D.gatePaths.length,newPaths:D.newPaths?.length,gate:1,faults,samples}
}
let yaw=0,pitch=0,grab=null,held=new Set(),moveAt=0,lastX=0,lastZ=0,lastRef=-1,viewMoved=false,flatMap=true
const frontierPins=new Set([0,3,6,9,10,11,13,16,19,22,23,24,25,26,27,28,29,33,37,41,43,44,47,50,52,55,56])
function changed(){need=reflect=true;renderer.shadowMap.needsUpdate=true}
function turnModel(p,dx,dy,a){
 p.mat.multiply(new Matrix4().makeTranslation(dx,dy,0)).multiply(new Matrix4().makeRotationZ(a)).multiply(new Matrix4().makeTranslation(-dx,-dy,0))
}
function moveSpans(j){
 const a=steps[j],theta=(.5-.5*Math.cos(a*Math.PI))*71*rad,d=spanData[j][6]*.9
 const h=.083,x=.63,y=15.57,dy=h-y,d0=Math.hypot(d+x,dy),off=d*Math.cos(theta)-h*Math.sin(theta)+x
 const dz=d*Math.sin(theta)+h*Math.cos(theta)-y,dl=Math.hypot(off,dz),travel=d0-dl
 for(const p of motors[j]){
  const {kind,s}=p;p.mat.copy(p.start)
  if(!a){p.sphere.copy(p.bound).applyMatrix4(p.mat);continue}
  if(kind==='leaf')p.mat.multiply(new Matrix4().makeRotationZ(-s*theta))
  else if(kind==='line'){
   const t=Math.atan2(dz,-s*off),b=Math.atan2(dy,-s*(d+x))
   p.mat.multiply(new Matrix4().makeTranslation(s*x,y,0)).multiply(new Matrix4().makeRotationZ(t)).multiply(new Matrix4().makeScale(dl/d0,1,1)).multiply(new Matrix4().makeRotationZ(-b)).multiply(new Matrix4().makeTranslation(-s*x,-y,0))
  }else if(kind==='head')turnModel(p,s*1.336,15.57,-s*travel/.707)
  else if(kind==='reel')turnModel(p,s*5.245,1.971,-s*travel/.553)
  else turnModel(p,s*6.686,1.971,s*travel*32/(11*.553))
  p.sphere.copy(p.bound).applyMatrix4(p.mat)
 }
 changed()
}
function restoreDecks(){
 for(let j=0;j<3;j++)if(steps[j]||targets[j]){steps[j]=targets[j]=0;moveSpans(j)}
}
function atGate(){
 if(riding)return -1
 const p=mode==='walk'?cam.position:control.target
 return portalFrames.findIndex((r,i)=>gateContact(p.x,p.z,i,275,68))
}
function doorway(j){
 const hit=p=>gateContact(p.x,p.z,j,6,1.43)
 return mode==='walk'&&hit(cam.position)||savedWalk&&hit(savedWalk.p)
}
function changeGate(){
 const j=atGate()
 if(j<0||!locks[j]&&doorway(j))return
 locks[j]=1-locks[j];need=true
}
function portals(dt){
 for(let j=0;j<3;j++){
  if(gateProgress[j]===locks[j])continue
  const p=gateProgress[j]+=Math.sign(locks[j]-gateProgress[j])*Math.min(Math.abs(locks[j]-gateProgress[j]),dt/4.5)
  const v=.5-.5*Math.cos(p*Math.PI)
  for(const a of [...grilles,...chains])if(a.j===j){
   a.mat.copy(a.start).multiply(new Matrix4().makeTranslation(0,-v*(grilles.includes(a)?7.703:10.005),0))
   a.sphere.copy(a.bound).applyMatrix4(a.mat)
  }
  changed()
 }
}
$('lock').onclick=changeGate
function whichSpan(){
 if(riding)return -1
 const p=mode==='walk'?cam.position:control.target
 for(let j=0;j<3;j++){
  const [x,y]=deckCoord(p.x,p.z,j)
  if(Math.abs(x)<spanData[j][4]+24&&Math.abs(y)<37&&p.y<65)return j
 }
 return -1
}
function inWay(j,p){
 const [x,y]=deckCoord(p.x,p.z,j)
 return Math.abs(x)<spanData[j][6]+1.34&&Math.abs(y)<spanData[j][5]*.5+1
}
function switchSpan(){
 const j=whichSpan();if(j<0)return
 if(!targets[j]&&(mode==='walk'&&inWay(j,cam.position)||savedWalk&&inWay(j,savedWalk.p)))return
 targets[j]=1-targets[j];need=true
}
function updateAction(){
 const k=atGate(),lock=$('lock')
 lock.hidden=k<0
 if(k>=0){
  const msg=!locks[k]&&doorway(k)?'Ustupte zpod mříže':(locks[k]?'Otevřít':'Uzavřít')+' · '+['Riodenova','Firunova','Montarova'][k]+' brána  N'
  if(lock.textContent!==msg)lock.textContent=msg
  lock.disabled=!!(!locks[k]&&doorway(k));lock.setAttribute('aria-pressed',String(!!locks[k]))
 }
 const j=whichSpan(),el=$('raise')
 el.hidden=j<0
 if(j>=0){
  const danger=!targets[j]&&((mode==='walk'&&inWay(j,cam.position))||savedWalk&&inWay(j,savedWalk.p))
  const v=danger?'Přejděte na pevnou část mostu':(targets[j]?'Spustit':'Zvednout')+' · '+D.lifts[j][4]+' most  X'
  if(el.textContent!==v)el.textContent=v
  el.disabled=!!danger;el.setAttribute('aria-pressed',String(!!targets[j]))
 }
}
function era(val){
 showColony=val;$('paperimg').setAttribute('src',val?paperLate:$('paperimg').dataset.rok)
 if(mode==='walk'&&level(cam.position.x,cam.position.z,cam.position.y-1.70)<0){const t=cam.position.clone(),f=cam.getWorldDirection(V(0,0,0));stand(850+t.x/scale,650+t.z/scale,850+(t.x+f.x*10)/scale,650+(t.z+f.z*10)/scale)}
 if(savedWalk&&level(savedWalk.p.x,savedWalk.p.z,savedWalk.p.y-1.70)<0)savedWalk=null
 $('era').textContent=val?'852+  ·  kolonie a diaspora':'845  ·  původní město'
 $('era').setAttribute('aria-pressed',String(val))
 $('tracing').replaceChildren()
 if((index===239||index===240)&&!viewMoved&&!riding){
  index=val?240:239;text()
 }else if(index===13||D.frontier[index-startFrontier]?.late){viewMoved=!val;text();if(!val){let east=index>=210&&index<=222;$('title').textContent=east?'Proluky na východě':'Před západními hradbami';$('desc').textContent='Rok 845 · před založením '+(east?'diaspory':'kolonie')}}
 changed()
}
$('raise').onclick=switchSpan;$('era').onclick=()=>era(!showColony)
function mechanismTime(dt){
 for(let j=0;j<3;j++){
  if(steps[j]===targets[j])continue
  steps[j]+=Math.sign(targets[j]-steps[j])*Math.min(Math.abs(targets[j]-steps[j]),dt/5.4)
  moveSpans(j)
 }
}

const select=$('views'),atlas=$('atlas'),dialogs=[atlas,meta]
for(const [title,first,last] of [['Tváře Albirea',243,251],['Za hradbami',251,shots.length],['Od chrámu ke zdi',232,243],['Severní pohled a interiéry',223,232],['Elfská diaspora • od 852',210,223],['Sarindarská kolonie • od 852',startFrontier,startFrontier+13],['Brány a opevnění',startFrontier+13,startFrontier+29],['Zvedací mosty',startFrontier+29,startFrontier+41],['Uličky kolonie',startFrontier+41,210],['Zlatá čtvrť a promenáda',startGold,startFrontier],['Malá čtvrť',startAcademy,startGold],['Vnitřní čtvrť',startInner,startAcademy],['Přístavní čtvrť',startHarbour,startInner],['Východní čtvrť',startEast,startHarbour],['Celé Albireo',0,startEast]]){
 const group=document.createElement('optgroup');group.label=title
 for(let i=first;i<last;i++){let a=document.createElement('option');a.textContent=shots[i][0];a.value=String(i);group.appendChild(a)}
 select.appendChild(group)
}
// The closed circuit follows the geometric centerline exactly. Only the look-ahead is smoothed.
const road=[],legs=[]
function addRoad(nodes,title){
 const start=road.length?road[road.length-1].s:0
 for(const a of nodes){
  const u=road[road.length-1],s=u?u.s+Math.hypot(a[0]-u.x,a[1]-u.z):0
  if(!u||s-u.s>.00001)road.push({x:a[0],z:a[1],s})
 }
 legs.push([start,road[road.length-1].s,title])
}
function mapped(j){return D.prom[j].map(v=>[(v[0]-850)*scale,(v[1]-650)*scale]).reverse()}
addRoad([...D.bridges[0]].reverse(),'Riodenův most');addRoad(mapped(2),'Zlatá čtvrť')
addRoad(D.bridges[1],'Firunův most');addRoad(mapped(1),'Vnitřní čtvrť')
addRoad([...D.bridges[2]].reverse(),'Montarův most');addRoad(mapped(0),'Přístavní čtvrť')
const lengthRoad=road[road.length-1].s
let riding=false,distRoad=0,rideOn=false
function sample(s){
 s=(s+lengthRoad)%lengthRoad;let k=1
 while(road[k].s<s&&k<road.length-1)k++
 const a=road[k-1],b=road[k],f=(s-a.s)/(b.s-a.s)
 return V(a.x+(b.x-a.x)*f,4.2,a.z+(b.z-a.z)*f)
}
const fresh=[]
for(const [x,z] of D.fresh){
 const prev=fresh[fresh.length-1],s=prev?prev.s+Math.hypot(x-prev.x,z-prev.z):0
 fresh.push({x,z,s})
}
const freshLength=fresh[fresh.length-1].s
let trading=false
function sampleTrade(d){
 const s=Math.min(freshLength,Math.max(0,d))
 let k=1;while(k<fresh.length-1&&fresh[k].s<s)k++
 const a=fresh[k-1],b=fresh[k],f=(s-a.s)/(b.s-a.s)
 const x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f
 return V(x,1.70+level(x,z),z)
}
function tradeFrame(){
 const d=distRoad,p=sampleTrade(d),v=sampleTrade(d+9).sub(sampleTrade(d-7)).normalize()
 const ease=(center,width)=>Math.exp(-((d-center)**2)/(width*width))
 const bend=.34*ease(15,21)+1.08*ease(136,10)+.67*ease(freshLength,9)
 v.applyAxisAngle(V(0,1,0),-bend);v.y=.024+.189*ease(14,32)
 cam.position.copy(p);control.target.copy(p).addScaledVector(v,15);cam.lookAt(control.target)
 $('pos').value=d;$('desc').textContent=Math.round(d)+' / '+Math.round(freshLength)+' m · '+(d<92?'Od lodi po prvním molu':d<155?'Odbavení u písaře':d<223?'K jižnímu podloubí':'Rybáři na Velké tržnici')
 need=reflect=true
}
function tradeCheck(){
 const n=Math.ceil(freshLength/.2)
 let faults=0
 for(let i=0;i<=n;i++)if(sampleTrade(freshLength*i/n).y<1.69)faults++
 return {m:freshLength,faults,samples:n+1}
}
// Walking route from the forecourt down to the old western rampart. Both time layers
// use the same path. Camera height comes from the identical terrain as free walking.
let western=false
const gateWalk=[]
for(const [x,z]of D.west.tracks[0].points){
 const last=gateWalk[gateWalk.length-1]
 gateWalk.push({x,z,s:last?last.s+Math.hypot(x-last.x,z-last.z):0})
}
const gateLength=gateWalk.at(-1).s
function westSample(d){
 const s=Math.max(0,Math.min(gateLength,d))
 let k=1;while(k<gateWalk.length-1&&gateWalk[k].s<s)k++
 const a=gateWalk[k-1],b=gateWalk[k],f=(s-a.s)/(b.s-a.s)
 const x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f
 return V(x,1.70+level(x,z),z)
}
function westProof(){
 const n=Math.ceil(gateLength*10),gaps=[]
 for(let i=0;i<=n;i++)if(westSample(i*gateLength/n).y<1.699)gaps.push(i)
 return {metres:gateLength,samples:n+1,gaps}
}
function westFrame(){
 const d=distRoad,p=westSample(d),aim=westSample(d+5.9).sub(westSample(d-4.9)).normalize()
 const remain=gateLength-d
 const focus=(point,spread)=>Math.exp(-((remain-point)**2)/(spread*spread))
 const look=-.24*focus(467,19)-.37*focus(267,26)+.83*focus(196,13)-.71*focus(147,19)+1.16*focus(36,9)-.77*focus(8,5)
 aim.applyAxisAngle(V(0,1,0),look)
 aim.y=.018-.163*focus(192,17)-.116*focus(39,7)+.21*focus(1,11)
 cam.position.copy(p);control.target.copy(p).addScaledVector(aim,13);cam.lookAt(control.target)
 $('pos').value=d
 const place=remain>461?'Před Aurionovým chrámem':remain>273?'Ulicí mezi vilami':remain>212?'Východní okraj hřbitova':remain>93?'Hlavní cesta mezi hroby':remain>52?'Branka k hradbám':remain>21?'U kameníka':showColony?'U opravené zdi':'Průhled do Tabitského lesa'
 $('desc').textContent=Math.round(d)+' / '+Math.round(gateLength)+' m · '+place
 need=reflect=true
}
const travelLimit=()=>western?gateLength:trading?freshLength:lengthRoad
function roadFrame(){
 if(western){westFrame();return}
 if(trading){tradeFrame();return}
 const p=sample(distRoad),q=sample(distRoad-15),v=sample(distRoad+22)
 cam.position.copy(p);control.target.copy(p).add(v.sub(q));control.target.y=5.32;cam.lookAt(control.target)
 $('pos').value=distRoad;$('desc').textContent=(distRoad/1000).toFixed(2).replace('.',',')+' / 4,325 km · '+legs.find(l=>l[1]>=distRoad)[2]
 need=reflect=true
}
function pauseRoad(on){if(on&&distRoad>=travelLimit())distRoad=0;rideOn=on;$('hold').textContent=on?'Pauza':'Pokračovat'}
function stopRoad(){
 if(!riding)return
 const lastLook=cam.getWorldDirection(V(0,0,0)),at=cam.position.clone()
 riding=rideOn=false;$('journey').hidden=true;$('route').classList.remove('on')
 if(trading||western){
  western=trading=false;viewMoved=true
  stand(at.x/scale+850,at.z/scale+650,(at.x+lastLook.x)/scale+850,(at.z+lastLook.z)/scale+650)
  pitch=Math.asin(lastLook.y);pointWalk();return
 }
 control.enabled=true;mode='orbit';control.target.y=.1;control.update();viewMoved=true;text()
}
function journey(freshRoute=false,wallRoute=false){
 restoreDecks()
 savedWalk=null;
 if(riding&&freshRoute===trading&&wallRoute===western){stopRoad();return}
 trading=freshRoute;western=wallRoute
 held.clear();mode='orbit';control.enabled=false;auto=false;riding=true;distRoad=0
 text();$('coord').textContent='Okruh přes tři mosty';$('title').textContent='Zlatá promenáda'
 if(trading){$('coord').textContent='Po cestě čerstvého zboží';$('title').textContent='Z mola na trh'}
 if(western){$('coord').textContent='Zlatá čtvrť';$('title').textContent='Od chrámu ke zdi'}
 $('westTrip').textContent=western?'Promenáda':'K hradbám'
 $('otherTrip').textContent=trading?'Promenáda':'Na trh'
 $('journey').hidden=false;$('route').classList.add('on');$('pos').max=travelLimit()
 pauseRoad(true);roadFrame()
}
$('route').onclick=()=>journey(riding&&trading,riding&&western);$('westTrip').onclick=()=>journey(false,!western);$('otherTrip').onclick=()=>journey(!trading);$('hold').onclick=()=>pauseRoad(!rideOn)
$('pos').oninput=e=>{distRoad=+e.target.value;pauseRoad(false);roadFrame()}
$('pos').onchange=()=>$('pos').blur()
$('end').onclick=stopRoad

function pointWalk(){
 cam.lookAt(cam.position.clone().add(V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))))
 control.target.copy(cam.position).addScaledVector(cam.getWorldDirection(V(0,0,0)),15)
 need=reflect=true
}
function text(){
 const s=shots[index]
 $('coord').textContent=mode==='walk'?'Pěšky  ·  1,70 m nad zemí':'Město bílého mramoru'
 $('title').textContent=viewMoved?'Vlastní pohled':s[0]
 $('desc').textContent=mode==='walk'?(index>=startEast&&!viewMoved?s[3]:'Rozhlížení tažením myši nebo Q a E'):viewMoved?'Albireo · Dálavy':s[3]
 select.value=String(index)
 $('walk').classList.toggle('on',mode==='walk')
 $('walk').querySelector('span').textContent=mode==='walk'?'Nadhled':'Pěšky'
 $('tour').classList.toggle('on',auto)
 $('tour').querySelector('span').textContent=auto?'Zastavit':'Oblet'
 $('keys').textContent=mode==='walk'?'W A S D pohyb · 5 lidé · 6 krajina · F nadhled':'Táhnout pro otočení · Kolečko přiblíží · H skryje ovládání'
 document.body.dataset.mode=mode
}
function go(i){
 if(showColony&&D.frontier[(i+shots.length)%shots.length-startFrontier]?.year===845)era(false)
 if(!showColony&&(i===13||D.frontier[(i+shots.length)%shots.length-startFrontier]?.late))era(true)
 savedWalk=null;stopRoad()
 auto=false;mode='orbit';control.enabled=true;viewMoved=false;held.clear()
 place(i);text()
}
function stand(x,z,tx,tz,standing){
 const p=W(x,z,0),look=W(tx,tz,1)
 let y=level(p.x,p.z,standing)
 if(y<0)outer:for(let r=1;r<=180;r+=1.25)for(let k=0;k<32;k++){
  const xx=p.x+r*Math.cos(k*.19635),zz=p.z+r*Math.sin(k*.19635);y=level(xx,zz,standing)
  if(y>=0){p.x=xx;p.z=zz;break outer}
 }
 if(y<0)return stand(...walkers[0])
 cam.position.copy(p);cam.position.y=1.70+y;yaw=Math.atan2(look.x-p.x,p.z-look.z);pitch=viewMoved?.047:index>=startFrontier?D.frontier[index-startFrontier].pitch:index>=startGold?D.royal[index-startGold].pitch:index>=startAcademy?D.academy[index-startAcademy].pitch:index>=startInner?D.inner[index-startInner].pitch:index>=startHarbour?D.harbor[index-startHarbour].pitch:index>=startEast?D.east[index-startEast].pitch:({3:.418,4:.143,5:.079,7:.053,8:.16,9:.123,10:.428,14:.181,15:.063,16:.192,17:.243,19:.144,20:.087}[index]??.072)
 control.enabled=false;auto=false;mode='walk';held.clear();pointWalk();text()
}
let savedWalk=null
function walkToggle(){
 if(riding){const wasTrade=trading||western;stopRoad();if(wasTrade)return;const p=cam.position,v=cam.getWorldDirection(V(0,0,0));stand(p.x/scale+850,p.z/scale+650,p.x/scale+850+v.x*10,p.z/scale+650+v.z*10);return}
 if(mode==='walk'){
  savedWalk={p:cam.position.clone(),yaw,pitch,index};const p=cam.position.clone(),q=p.clone().addScaledVector(cam.getWorldDirection(V(0,0,0)),64)
  if(index>=243){
   const [u,v]=walkers[index],a=W(u,v,0)
   if(Math.hypot(p.x-a.x,p.z-a.z)<.98){
    mode='orbit';control.enabled=true;viewMoved=false;place(index);text();return
   }
  }
  q.y=0;cam.position.copy(p);cam.position.y=79;control.target.copy(q);mode='orbit';control.enabled=true;control.update();viewMoved=true;need=reflect=true;text()
 }else if(savedWalk&&savedWalk.index===index){
  cam.position.copy(savedWalk.p);yaw=savedWalk.yaw;pitch=savedWalk.pitch;savedWalk=null;control.enabled=false;auto=false;mode='walk';held.clear();pointWalk();text()
 }else if(index>=243&&index<251&&cam.position.y<11){
  viewMoved=false;stand(...walkers[index])
 }else if(viewMoved){
  const c=control.target;stand(c.x/scale+850,c.z/scale+650,c.x/scale+850,c.z/scale+613)
 }else stand(...walkers[index])
}
function advance(dt){
 if(mode==='walk'&&(held.has('KeyQ')||held.has('KeyE'))){yaw+=dt*1.615*(held.has('KeyE')?1:-1);pointWalk()}
 let f=+(held.has('KeyW')||held.has('ArrowUp'))-+(held.has('KeyS')||held.has('ArrowDown')), r=+(held.has('KeyD')||held.has('ArrowRight'))-+(held.has('KeyA')||held.has('ArrowLeft'))
 if(!f&&!r)return
 let ds=dt*((held.has('ShiftLeft')||held.has('ShiftRight'))?18:5.8)/Math.hypot(f,r)
 const p=cam.position;let dx=(f*Math.sin(yaw)+r*Math.cos(yaw))*ds,dz=(-f*Math.cos(yaw)+r*Math.sin(yaw))*ds
 if(mode==='orbit'){
  savedWalk=null;viewMoved=true;const v=cam.getWorldDirection(V(0,0,0));v.y=0;v.normalize()
  const mv=V(0,0,0).copy(v).multiplyScalar(f).addScaledVector(V(-v.z,0,v.x),r).multiplyScalar(ds*(2+cam.position.y*.026))
  control.target.add(mv);p.add(mv);control.update();need=reflect=true;return
 }
 const inn=D.lodge?.inn.pos,nearInn=inn&&Math.abs(p.x-inn[0])<17&&Math.abs(p.z+inn[1])<17
 const nn=Math.max(1,Math.ceil(Math.hypot(dx,dz)/(nearInn?.106:.34)))
 let ground=Number.isFinite(p.y)?p.y-1.70:undefined
 for(let i=0;i<nn;i++){
  let h=level(p.x+dx/nn,p.z,ground)
  if(h>=0){p.x+=dx/nn;ground=h}
  h=level(p.x,p.z+dz/nn,ground)
  if(h>=0){p.z+=dz/nn;ground=h}
 }
 p.y=1.70+(ground??level(p.x,p.z));pointWalk()
}
function fit(){
 let limit=[1060000,2350000,5800000][performanceMode]
 const ratio=Math.min(window.devicePixelRatio,performanceMode===0?1:performanceMode===1?1.35:2,Math.sqrt(limit/(innerWidth*innerHeight)))
 renderer.setPixelRatio(ratio)
 renderer.setSize(innerWidth,innerHeight,false)
}
function quality(){
 performanceMode=(performanceMode+1)%3
 $('quality').textContent=['Úsporná','Vyvážená','Vysoká'][performanceMode]
 fit()
 postEnabled=performanceMode>0&&renderer.capabilities.isWebGL2;lastDay=-1;need=reflect=true
}
$('quality').onclick=quality;$('quality').textContent=['Úsporná','Vyvážená','Vysoká'][performanceMode]
function night(){
 evening=!evening;dark.value=evening?1:0
 sunAxis.copy(evening?V(.69,.31,-.64):V(-.88,.59,-.079)).normalize()
 sun.intensity=evening?1.14:1.04;sun.color.setHex(evening?0xffad6b:0xffe7c7)
 ambi.color.setHex(evening?0xb7c9fb:0xd8eaff);ambi.groundColor.setHex(evening?0xc68a81:0xf5c7a6);ambi.intensity=evening?.43:.564
 town.fog.color.setHex(evening?0xe7b593:0xd5e3de)
 $('day').classList.toggle('on',evening);$('day').querySelector('span').textContent=evening?'Poledne':'Podvečer';need=reflect=true
}
function fly(){
 stopRoad()
 if(mode==='walk')walkToggle()
 if(!auto&&cam.position.y<35){cam.position.y=67;control.update()}
 auto=!auto;text();need=true
}
function drawMap(){
 const marker=$('marker'),p=cam.position,d=cam.getWorldDirection(V(0,0,0))
 const x=p.x/scale+850,y=p.z/scale+650
 marker.setAttribute('transform','translate('+x+' '+y+') rotate('+Math.atan2(d.x,-d.z)/rad+')')
 const overlay=$('tracing')
 if(!overlay.childNodes.length){
  function line(points,col,width,fill,closed){
   let el=document.createElementNS('http://www.w3.org/2000/svg',closed?'polygon':'polyline')
   el.setAttribute('points',points.map(v=>v.join(',')).join(' '));el.setAttribute('stroke',col);el.setAttribute('fill',fill||'none');el.setAttribute('stroke-width',width);el.setAttribute('stroke-linejoin','round');overlay.appendChild(el)
  }
  D.banks.forEach(q=>line(q,'#077e95',5))
  D.prom.forEach(q=>line(q,'#dca039b3',19))
  D.bridges.forEach(q=>line(q.map(v=>[850+v[0]/scale,650+v[1]/scale]),'#cc5d22',10))
  for(const [r,x,len,mode,late] of D.wallPlan||[]){if(late===1&&!showColony||late===-1&&showColony||mode===2)continue;line([x-len/2,x+len/2].map(j=>[850+(r.pos[0]+j*Math.cos(r.a))/scale,650-(r.pos[1]+j*Math.sin(r.a))/scale]),'#804e34',3)}
  const westernTrace=gateWalk.map(p=>[850+p.x/scale,650+p.z/scale])
  line(westernTrace,'#faf1ca',7)
  line(westernTrace,'#8e422d',3)
  if(showColony&&D.whiteWall)line(D.whiteWall,'#2b8a83',3,null,true)
  D.east.forEach((spot,i)=>{
   if(i===5||i===11)return
   const [x,y]=spot.walk,pin=document.createElementNS('http://www.w3.org/2000/svg','circle')
   for(const [k,v] of Object.entries({cx:x,cy:y,r:8,stroke:'#fff8df','stroke-width':3,fill:'#14646a'}))pin.setAttribute(k,v)
   overlay.appendChild(pin)
  })
  D.harbor.forEach((spot,i)=>{
   if([2,4,8,13,15].includes(i))return
   const [x,y]=spot.walk,pin=document.createElementNS('http://www.w3.org/2000/svg','circle')
   for(const [k,v] of Object.entries({cx:x,cy:y,r:8,stroke:'#fff8df','stroke-width':3,fill:'#b35220'}))pin.setAttribute(k,v)
   overlay.appendChild(pin)
  })
  D.inner.forEach((spot,i)=>{
   if([1,3,5,7,9,11,16,17,18].includes(i))return
   const [x,y]=spot.walk,pin=document.createElementNS('http://www.w3.org/2000/svg','circle')
   for(const [k,v] of Object.entries({cx:x,cy:y,r:7,stroke:'#fff8df','stroke-width':3,fill:'#74448e'}))pin.setAttribute(k,v)
   overlay.appendChild(pin)
  })
  D.academy.forEach((spot,i)=>{
   if(!acadPins.has(i))return
   const [x,y]=spot.walk,pin=document.createElementNS('http://www.w3.org/2000/svg','circle')
   for(const [k,v] of Object.entries({cx:x,cy:y,r:7,stroke:'#fff8df','stroke-width':3,fill:'#2456a1'}))pin.setAttribute(k,v)
   overlay.appendChild(pin)
  })
  // Průběh zdí se přebírá z modelu.
  D.frontier.forEach((spot,i)=>{
   if(!frontierPins.has(i)||!showColony&&spot.late)return
   const [x,y]=spot.walk,pin=document.createElementNS('http://www.w3.org/2000/svg','circle')
   for(const [k,v] of Object.entries({cx:x,cy:y,r:7,stroke:'#582615','stroke-width':2,fill:i>=44?'#2f8074':'#fe9565'}))pin.setAttribute(k,v)
   overlay.appendChild(pin)
  })
  D.royal.forEach((spot,i)=>{
   if(!royalPins.has(i))return
   const [x,y]=spot.walk,pin=document.createElementNS('http://www.w3.org/2000/svg','circle')
   for(const [k,v] of Object.entries({cx:x,cy:y,r:6.7,stroke:'#54340e','stroke-width':2,fill:'#fac44e'}))pin.setAttribute(k,v)
   overlay.appendChild(pin)
  })
  const pt=control.target;let tx=pt.x/scale+850,ty=pt.z/scale+650
 }
 $('hint').textContent='Kliknutím se přenesete na vybrané místo. Při chůzi zůstanete na zemi. Červená šipka ukazuje polohu kamery, pokud je uvnitř plánu. Obrysy 3D zvýrazní břehy, obvod města, mosty a promenádu. Zelenomodré body vpravo vedou do diaspory. Oranžové body vedou k opevnění, do kolonie a na mosty. Zlaté body vedou do Zlaté čtvrti, modré do Malé čtvrti, fialové do Vnitřní čtvrti, oranžové do přístavu, tyrkysové na východ.'
}
function mapView(on){
 flatMap=on;$('paper').hidden=!on;$('view').hidden=on;$('lines').hidden=!on;$('paperbtn').classList.toggle('on',on);$('veduta').classList.toggle('on',!on)
 if(on)drawMap();else $('hint').textContent='Panorama Albirea • pohled z kamery v modelu. Plán vlevo slouží k přímému přesunu.'
}
function show(dialog){
 stopRoad()
 held.clear();auto=false;text()
 if(dialog===atlas)mapView(true)
 if(dialog.open)dialog.close();else{dialogs.filter(q=>q.open).forEach(q=>q.close());dialog.showModal()}
}
$('paper').onclick=e=>{
 let b=$('paper').getBoundingClientRect(),x=(e.clientX-b.left)/b.width*1760,z=(e.clientY-b.top)/b.height*1260
 atlas.close();savedWalk=null
 if($('lines').classList.contains('on')){
  let hit=-1,near=10
  D.frontier.forEach((v,i)=>{if(!frontierPins.has(i)||v.late&&!showColony)return
   let d=Math.hypot(x-v.walk[0],z-v.walk[1]);if(d<near){hit=i;near=d}})
  if(hit>=0){choose(startFrontier+hit);return}
  D.royal.forEach((v,i)=>{if(!royalPins.has(i))return
   let d=Math.hypot(x-v.walk[0],z-v.walk[1]);if(d<near){hit=i;near=d}})
  if(hit>=0){choose(startGold+hit);return}
  D.academy.forEach((v,i)=>{if(!acadPins.has(i))return
   let d=Math.hypot(x-v.walk[0],z-v.walk[1]);if(d<near){hit=i;near=d}})
  if(hit>=0){choose(startAcademy+hit);return}
  D.inner.forEach((v,i)=>{if([1,3,5,7,9,11,16,17,18].includes(i))return
   let d=Math.hypot(x-v.walk[0],z-v.walk[1]);if(d<near){hit=i;near=d}})
  if(hit>=0){choose(startInner+hit);return}
  let q=D.harbor.findIndex((e,i)=>![2,4,8,13,15].includes(i)&&Math.hypot(x-e.walk[0],z-e.walk[1])<10)
  if(q>=0){choose(startHarbour+q);return}
  let k=D.east.findIndex((e,i)=>i!==5&&i!==11&&Math.hypot(x-e.walk[0],z-e.walk[1])<10)
  if(k>=0){choose(startEast+k);return}
 }
 viewMoved=true;if(mode==='walk'){stand(x,z,x,z-40);return}mode='orbit';auto=false;control.enabled=true;control.target.copy(W(x,z,0));cam.position.copy(control.target).add(V(0,191,109));control.update();viewMoved=true;text();need=reflect=true
}
$('lines').onclick=()=>{$('tracing').setAttribute('visibility',$('lines').classList.toggle('on')?'visible':'hidden')}
$('paperbtn').onclick=()=>mapView(true);$('veduta').onclick=()=>mapView(false)
$('plan').onclick=()=>show(atlas);$('help').onclick=()=>show(meta);$('walk').onclick=walkToggle;$('day').onclick=night;$('tour').onclick=fly
$('where').textContent='V modelu je '+D.count.domy.toLocaleString('cs-CZ')+' zastavěných parcel a '+D.count.ruiny+' ruin. Z toho je 944 parcel ve Zlaté, 399 v Malé, 588 ve Vnitřní a 651 v Přístavní čtvrti. Dominanty a překladiště se počítají zvlášť. Pozdější diaspora přidává 50 obytných dvorů. Procházku vykresluje Three.js r149.'
function choose(i){let on=mode==='walk';go(i);if(on)stand(...walkers[index])}
$('next').onclick=()=>choose(index+1);$('prev').onclick=()=>choose(index-1)
select.onchange=()=>{choose(Number(select.value));select.blur()}
$('compass').onclick=()=>{
 stopRoad()
 if(mode==='walk'){yaw=0;pitch=0;pointWalk();return}
 let t=control.target,d=Math.max(95,t.distanceTo(cam.position));cam.position.copy(t).add(V(0,.965*d,.26*d));control.update();auto=false;text();need=reflect=true
}
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close())
dialogs.forEach(a=>a.addEventListener('click',e=>{if(e.target===a)a.close()}))
const hide=()=>document.body.classList.toggle('hide')
$('restore').onclick=hide;$('clean').onclick=()=>{meta.close();hide()}
control.addEventListener('change',()=>{need=reflect=true})
control.addEventListener('start',()=>{if(mode==='orbit'&&!riding){savedWalk=null;viewMoved=true}auto=false;text()})
canvas.addEventListener('pointerdown',e=>{select.blur();if(mode==='walk'){grab=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}})
canvas.addEventListener('pointermove',e=>{if(!grab||mode!=='walk')return;yaw+=(e.clientX-grab[0])*.0041;pitch=Math.max(-1.24,Math.min(1.43,pitch-(e.clientY-grab[1])*.004));grab=[e.clientX,e.clientY];pointWalk()})
for(const evt of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(evt,()=>grab=null)
document.querySelectorAll('[data-key]').forEach(b=>{
 b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);held.add(b.dataset.key)}
 b.onpointerup=b.onlostpointercapture=b.onpointercancel=()=>held.delete(b.dataset.key)
})
window.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.altKey||e.metaKey||e.target===select)return
 if(dialogs.some(q=>q.open)){if(e.code==='KeyM'&&atlas.open)atlas.close();return}
 if(['KeyQ','KeyE','KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight'].includes(e.code)){held.add(e.code);e.preventDefault();return}
 if(e.repeat)return
 switch(e.code){
 case 'KeyV':choose(index<startEast||index>=startHarbour-1?startEast:index+1);break
 case 'KeyB':choose(index<startHarbour||index>=startInner-1?startHarbour:index+1);break
 case 'KeyC':choose(index<startInner||index>=startAcademy-1?startInner:index+1);break
  case 'KeyU':choose(index<startAcademy||index>=startGold-1?startAcademy:index+1);break
  case 'Digit5':choose(index<243||index>=250?243:index+1);break
  case 'Digit6':choose(index<251||index>=256?251:index+1);break
  case 'Digit0':choose(index<232||index>=242?232:index+1);break
  case 'Digit7':journey(false,true);break
  case 'Digit9':choose(index<223||index>=231?223:index+1);break
  case 'Digit8':choose(index<210||index>=222?210:index+1);break
  case 'KeyO':choose(index<startFrontier||index>=209?startFrontier:index+1);break
 case 'KeyR':choose(startFrontier+29+4*((whichSpan()+1)%3));break
 case 'KeyN':if(!e.repeat)changeGate();break
 case 'KeyX':if(!e.repeat)switchSpan();break
 case 'KeyY':if(!e.repeat)era(!showColony);break
 case 'KeyJ':choose(index<startGold||index>=startFrontier-1?startGold:index+1);break
 case 'KeyZ':soundToggle();break
 case 'KeyK':quality();break
 case 'KeyT':journey();break
 case 'KeyG':journey(true);break
 case 'KeyF':walkToggle();break
 case 'KeyH':hide();break
 case 'KeyL':night();break
 case 'KeyI':show(meta);break
 case 'KeyP':fly();break
 case 'KeyM':show(atlas);break
 case 'Home':go(0);break
 case 'Escape':if(document.body.classList.contains('hide'))hide();else if(riding)stopRoad();else if(mode==='walk')walkToggle();else{auto=false;text()}break
 default:return
 }
 e.preventDefault()
})
window.addEventListener('keyup',e=>held.delete(e.code));window.addEventListener('blur',()=>{held.clear();grab=null})
window.addEventListener('resize',()=>{cam.aspect=innerWidth/innerHeight;cam.updateProjectionMatrix();fit();need=reflect=true})
// The books mention hammers and bellows. Build the short sounds in memory, on request only.
let soundOn=false,audioCtx,mix,noiseBuf,beat=0,nextSound=0,noteCount=0
function soundToggle(){
 const btn=$('sound')
 if(!audioCtx){
  const A=window.AudioContext||window.webkitAudioContext
  if(!A){btn.disabled=true;return}
  audioCtx=new A();mix=audioCtx.createGain();mix.gain.value=0;mix.connect(audioCtx.destination)
  noiseBuf=audioCtx.createBuffer(1,audioCtx.sampleRate*2,audioCtx.sampleRate)
  let a=noiseBuf.getChannelData(0)
  for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
 }
 soundOn=!soundOn
 if(soundOn){audioCtx.resume();nextSound=0;beat=0}
 mix.gain.setTargetAtTime(soundOn?.51:0,audioCtx.currentTime,.063)
 btn.classList.toggle('on',soundOn);btn.setAttribute('aria-pressed',String(soundOn))
 btn.title=(soundOn?'Ztišit':'Zapnout')+' zvuky města (Z)'
}
function activity(){
 if(!soundOn||audioCtx.state!=='running'||audioCtx.currentTime<nextSound)return
 const ctx=audioCtx,t=ctx.currentTime+.01
 nextSound=t+.34+Math.random()*.073;beat++
 const {x,y,z}=cam.position,dir=cam.getWorldDirection(V(0,0,0))
 for(const k of ['3','2','4','1','5','trh','lazne','bar']){
  let [u,v]=D.crafts[k],dx=u-x,dz=v-z
  if(k==='lazne'){const s=Math.max(-36,Math.min(36,dx*.121-dz*.993));dx-=.121*s;dz+=.993*s}
  const dist=Math.hypot(dx,dz,y-1.6),f=Math.max(0,1-dist/({3:102,trh:49,lazne:50,bar:64}[k]||34))**1.3
  if(f<.004)continue
  const side=Math.min(1,Math.max(-1,(dir.x*dz-dir.z*dx)/Math.max(4,dist)))
  function note(hz,gain,len,delay=0,air=0,rise=.003){
   const b=t+delay,h=ctx.createGain(),p=ctx.createStereoPanner()
   let src
   if(air){
    src=ctx.createBufferSource();src.buffer=noiseBuf;src.loop=true
    const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.frequency.value=hz;filter.Q.value=air
    src.connect(filter);filter.connect(h)
   }else{src=ctx.createOscillator();src.frequency.value=hz;src.connect(h)}
   p.pan.value=side;h.connect(p);p.connect(mix)
   h.gain.setValueAtTime(.00001,b);h.gain.exponentialRampToValueAtTime(Math.max(.00002,gain*f),b+rise);h.gain.exponentialRampToValueAtTime(.00001,b+len)
   if(air)src.start(b,Math.random());else src.start(b)
   src.stop(b+len+.01);src.onended=()=>{p.disconnect();h.disconnect();src.disconnect()};noteCount++
  }
  if(k==='bar'){
   const ph=beat%32,chord=[146.83,174.61,130.81,164.81][Math.floor(ph/8)]
   const nt=[0,7,12,15,14,12,7,5,3,7,12,15,19,17,15,12,-2,5,10,14,17,14,12,10,2,9,14,16,19,16,14,9]
   const hz=293.665*Math.pow(2,nt[ph]/12)
   if(ph%4===0)note(chord,.142,1.71,.002,0,.009)
   if(ph%8!==7){
    const vel=ph%4===0?.146:.108
    for(const [f,v,l]of [[1,1,1.14],[2,.45,.646],[3.005,.228,.299],[4.01,.094,.184]])note(hz*f,v*vel,l,.006,0,.008)
    note(hz*2,.011,.077,0,4,.004)
   }
  }else if(k==='3'||k==='1'){
   if(beat%12<8&&Math.random()>.24){
    const c=k==='3'?1:1.75,amp=(k==='3'?1:.27)*(.65+.35*Math.random())
    note(2570,.39*amp,.128,0,.7)
    for(const [hz,v0,l] of [[267,.178,.242],[794,.082,.85],[1713,.056,.69],[2814,.028,.54],[3461,.023,.47]])note(hz*c,v0*amp,l)
   }else if(k==='3'&&beat%12===9)note(489,.74,1.576,0,.79,.643)
  }else if(k==='trh'||k==='lazne'){
   note(1262,.16,1.59,0,.64,.511);note(411,.092,1.471,0,.9,.49)
   for(let j=0;j<4;j++)note(620+Math.random()*1350,.03,.148,.41*Math.random(),13,.022)
  }else if(k==='2'){
   note(271,.33,1.453,0,.91,.513)
   if(Math.random()>.44)note(1219,.098,.113,Math.random()*.3,.4)
  }else if(k==='4'){
   if(beat%5===1)for(let i=0;i<4;i++)note(2960+i*217,.054,.219,i*.134,1.53,.048)
  }else if(beat%4!==0){note(176,.091,.18);note(923,.18,.103,0,1)}
 }
}
$('sound').onclick=soundToggle
document.addEventListener('visibilitychange',()=>{if(audioCtx&&soundOn){if(document.hidden)audioCtx.suspend();else audioCtx.resume()}})

function run(now){
 const seconds=Math.min(.32,Math.max(0,(now-moveAt)/1000));let elapsed=Math.min(.09,seconds);moveAt=now
 if(!dialogs.some(q=>q.open)&&!document.hidden){
  activity();mechanismTime(seconds);portals(seconds)
  if(riding&&rideOn){distRoad+=elapsed*(western?3.29:trading?4.13:12.01);if(distRoad>=travelLimit()){distRoad=travelLimit();pauseRoad(false)}roadFrame()}
  if(held.size&&!riding)advance(elapsed)
  if(auto){
   const t=control.target;cam.position.sub(t).applyAxisAngle(V(0,1,0),.079*elapsed).add(t);control.update();need=reflect=true
  }
  if(need||(reflect&&now-lastRef>160)){
   if(mode==='orbit'){
    const lower=index>=243&&index<251?.76:1.46
    if(cam.position.y<lower){cam.position.y=lower+.04;cam.lookAt(control.target)}
   }
   const d=cam.getWorldDirection(V(0,0,0))
   $('needle').style.transform='rotate('+(-Math.atan2(d.x,-d.z)/rad)+'deg)'
   clock.value=now*.001
   draw()
  }
 }
 requestAnimationFrame(run)
}
function startAtMarker(){
 const m=location.hash.match(/^#m(\d{1,3})$/)
 const wantsPath=location.hash==='#zapad'
 const oldYear=new URLSearchParams(location.search).get('rok')==='845'||wantsPath
 const target=m&&Number(m[1])<walkers.length?Number(m[1]):oldYear?4:210
 if((oldYear||target===223)&&showColony)era(false)
 for(const d of dialogs)if(d.open)d.close()
 savedWalk=null;held.clear()
 if(wantsPath){
  if(riding)stopRoad()
  go(114);journey(false,true);draw();return
 }
 go(target);if(!new URLSearchParams(location.search).has('nadhled'))stand(...walkers[target]);draw()
}
fit();startAtMarker();window.addEventListener('hashchange',startAtMarker);$('wait').hidden=true
window.lines=[gpu,objectCount];window.showMe=i=>{go(i);draw()}
window.albireo={era,mechanics:()=>({showColony,gateProgress,locks,gate:atGate(),gates:[grilles.length,chains.length],targets,steps,parts:motors.map(q=>q.length),active:whichSpan(),moving:motors.map(arr=>arr.filter(p=>!p.mat.equals(p.start)).length)}),level,tradeCheck,westProof,passageCheck,shots,lengthRoad,walkers,walk:i=>{go(i);stand(...walkers[index]);draw()},get stats(){return [performanceMode,vis,...frameStats]},routePass:()=>{let faults=0;for(let i=0;i<lengthRoad;i+=.5){let p=sample(i);if(level(p.x,p.z)<0)faults++}return faults},get state(){return {soundOn,noteCount,mode,index,evening,auto,riding,trading,western,rideOn,distRoad,pos:cam.position.toArray(),forward:cam.getWorldDirection(V(0,0,0)).toArray(),walkable:level(cam.position.x,cam.position.z,cam.position.y-1.70)}},check:()=>D.bridges.map(b=>{let [a,c]=b,ok=true;for(let i=0;i<=500;i++){let f=i/500;ok=ok&&(level(a[0]*(1-f)+c[0]*f,a[1]*(1-f)+c[1]*f)>=0)}return ok})}
requestAnimationFrame(run)
})().catch(err=>{document.getElementById('wait').textContent='Pro zobrazení je potřeba aktuální Chrome nebo Edge s WebGL 2. '+err.message;console.error(err)})
