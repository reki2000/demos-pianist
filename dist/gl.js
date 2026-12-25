/* Small, dependency-free WebGL renderer for the animated recital.
 *
 * Every primitive is a unit mesh with an affine transform and a colour. Between
 * begin() and end() primitives are only queued; end() uploads one instance
 * buffer per mesh and issues one instanced draw per mesh, first into a shadow
 * map and then to the screen. batch(key, fn) records motionless scenery once.
 * Contexts without ANGLE_instanced_arrays (and the Node test stubs) take the
 * immediate path: one uniform-driven draw per primitive, without shadows.
 *
 * `metal` is 0..1 (polished wood, brass); a negative value makes the primitive
 * emit its own colour (lamps, windows).
 *
 * One renderer exists per canvas: the piano and the shell share it and only
 * change setWorldScale(). */
window.RecitalGL=(()=>{
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm=a=>{let l=Math.hypot(...a)||1;return a.map(v=>v/l)};
function multiply(a,b){let c=new Float32Array(16);for(let j=0;j<4;j++)for(let i=0;i<4;i++)for(let k=0;k<4;k++)c[j*4+i]+=a[k*4+i]*b[j*4+k];return c}
function model(p,s,r=0){let c=Math.cos(r),n=Math.sin(r);return new Float32Array([s[0],0,0,0,0,c*s[1],n*s[1],0,0,-n*s[2],c*s[2],0,...p,1])}
function look(eye,at,up=[0,1,0]){let z=norm(sub(eye,at)),x=norm(cross(up,z)),y=cross(z,x);return new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1])}
function perspective(aspect,fov=.57,n=.05,z=80){let f=1/Math.tan(fov/2);return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(z+n)/(n-z),-1,0,0,2*z*n/(n-z),0])}
// Planning uses pianist-local +X to the right. WebGL's +Z-facing actor has
// physical right along -X. Convert geometry and cameras here; lighting uses WebGL world coordinates.
const toWorld=p=>[-p[0],p[1],p[2]];

const uv=(a,b)=>[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];

// Light of a venue (WebGL world coordinates, metres). key/rim are positional.
const DEFAULT_LOOK={keyPos:[1.8,5.6,-2.6],key:[.98,.88,.74],sky:[.34,.36,.42],ground:[.20,.16,.13],rimA:[-3.4,4.2,3.4],rimAColor:[.42,.52,.74],rimB:[3.2,3.6,3.2],rimBColor:[.62,.44,.26],fog:[.030,.034,.045],clear:[.028,.032,.042],pool:[2.6,7.5],exposure:1};

const LIGHT_GLSL=`
uniform vec3 uEye,uKeyPos,uKey,uSky,uGround,uRimA,uRimAC,uRimB,uRimBC,uFog;uniform vec2 uPool;uniform float uWorldScale,uExposure;
#ifdef SHADOWS
uniform sampler2D uShadow;uniform mat4 uLight;uniform float uTexel;
float lit(vec3 Q,vec3 N,float ndl){vec4 p=uLight*vec4(Q+N*(.010+.022*(1.-clamp(ndl,0.,1.))),1.);vec3 s=p.xyz/p.w*.5+.5;
 if(p.w<=0.||s.x<.01||s.y<.01||s.x>.99||s.y>.99||s.z>1.)return 1.;float a=0.;
 for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)a+=step(s.z-.0006,texture2D(uShadow,s.xy+vec2(float(x),float(y))*uTexel*1.4).r);
 float edge=smoothstep(.99,.90,max(abs(s.x-.5),abs(s.y-.5))*2.);return mix(1.,a/9.,edge);}
#else
float lit(vec3 Q,vec3 N,float ndl){return 1.;}
#endif
vec3 env(vec3 r){vec3 c=mix(uGround*.7,uSky*.9,smoothstep(-.25,.7,r.y));float strip=smoothstep(.12,.0,abs(r.y-.42))*smoothstep(-.2,.6,-r.z);return c+uKey*strip*.9+uKey*pow(max(dot(r,normalize(uKeyPos)),0.),24.)*1.4;}
vec3 shade(vec3 P,vec3 n,vec3 C,float metal){
 if(metal<0.)return C;
 vec3 Q=P/uWorldScale,E=uEye/uWorldScale,N=normalize(n),V=normalize(E-Q),L=normalize(uKeyPos-Q);
 float ndl=dot(N,L),sh=lit(Q,N,ndl),pool=mix(.22,1.,1.-smoothstep(uPool.x,uPool.y,length(Q.xz)));
 float wrap=max((ndl+.22)/1.22,0.)*mix(.12,1.,sh),fres=pow(1.-max(dot(N,V),0.),4.);
 vec3 A=normalize(uRimA-Q),B=normalize(uRimB-Q);
 vec3 light=mix(uGround,uSky,N.y*.5+.5)*mix(.86,1.,sh)+uKey*wrap*pool+uRimAC*pow(max(dot(N,A),0.),1.4)*.75*pool+uRimBC*pow(max(dot(N,B),0.),1.4)*.75*pool;
 vec3 c=C*light;
 float gloss=mix(18.,90.,metal),spec=pow(max(dot(N,normalize(L+V)),0.),gloss)*sh*pool;
 c+=uKey*spec*(.07+metal*.62)*mix(vec3(1.),C*1.6+.25,metal);
 c+=(uRimAC*max(dot(N,A)+.35,0.)+uRimBC*max(dot(N,B)+.35,0.))*fres*(.32+.2*metal)*pool;
 vec3 r=reflect(-V,N);c+=env(r)*metal*(C*.75+.05+.40*fres)*mix(.55,1.,pool);
 float fog=clamp(length(Q-E)/26.,0.,.55);c=mix(c*uExposure,uFog,fog);
 c=mix(c,.72+.28*(1.-exp(-(c-.72)/.28)),step(.72,c));return pow(max(c,0.),vec3(.82));
}`;
const PRECISION='#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
const DITHER='float dn=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);';
const INST_VERT=`attribute vec3 aP,aN;attribute vec4 iA,iB,iC,iD;uniform mat4 uVP;varying vec3 vP,vN;varying vec4 vC;
void main(){vec3 X=iA.xyz,Y=iB.xyz,Z=iC.xyz;vec3 p=X*aP.x+Y*aP.y+Z*aP.z+vec3(iA.w,iB.w,iC.w);vP=p;
vN=X*(aN.x/max(dot(X,X),1e-12))+Y*(aN.y/max(dot(Y,Y),1e-12))+Z*(aN.z/max(dot(Z,Z),1e-12));vN*=1./max(length(vN),1e-12);vC=iD;gl_Position=uVP*vec4(p,1.);}`;
const DEPTH_VERT=`attribute vec3 aP;attribute vec4 iA,iB,iC;uniform mat4 uLight;uniform float uWorldScale;
void main(){vec3 p=iA.xyz*aP.x+iB.xyz*aP.y+iC.xyz*aP.z+vec3(iA.w,iB.w,iC.w);gl_Position=uLight*vec4(p/uWorldScale,1.);}`;

const renderers=new WeakMap();
function create(canvas){
if(renderers.has(canvas))return renderers.get(canvas);
const gl=canvas.getContext('webgl',{antialias:true,alpha:false,powerPreference:'high-performance'});if(!gl)throw Error('WebGL is not available in this browser. Please try another browser.');
const inst=gl.getExtension?.('ANGLE_instanced_arrays')||null,depthTex=inst&&gl.getExtension('WEBGL_depth_texture');
function shader(kind,src){let s=gl.createShader(kind);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s}
const SLOTS=['aP','aN','iA','iB','iC','iD'];
function program(vert,frag,uniforms){const p=gl.createProgram();gl.attachShader(p,shader(gl.VERTEX_SHADER,vert));gl.attachShader(p,shader(gl.FRAGMENT_SHADER,frag));if(inst)SLOTS.forEach((n,i)=>gl.bindAttribLocation(p,i,n));gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));const u={};for(const n of uniforms)u[n]=gl.getUniformLocation(p,n);return{p,u}}
const LIGHT_UNIFORMS=['uVP','uEye','uWorldScale','uKeyPos','uKey','uSky','uGround','uRimA','uRimAC','uRimB','uRimBC','uFog','uPool','uExposure'];
const instFrag=shadows=>PRECISION+(shadows?'#define SHADOWS\n':'')+'varying vec3 vP,vN;varying vec4 vC;'+LIGHT_GLSL+'void main(){'+DITHER+'gl_FragColor=vec4(shade(vP,vN,vC.rgb,vC.a)+(dn-.5)/255.,1.);}';
let plain=null,shaded=null,depth=null,immediate=null,attrs=null;
if(inst){plain=program(INST_VERT,instFrag(false),LIGHT_UNIFORMS);if(depthTex){shaded=program(INST_VERT,instFrag(true),[...LIGHT_UNIFORMS,'uShadow','uLight','uTexel']);depth=program(DEPTH_VERT,'precision mediump float;void main(){gl_FragColor=vec4(1.);}',['uLight','uWorldScale'])}}
else{immediate=program(`attribute vec3 aP;attribute vec3 aN;uniform mat4 uM,uVP;uniform mat3 uN;varying vec3 vP,vN;void main(){vec4 p=uM*vec4(aP,1.);vP=p.xyz;vN=normalize(uN*aN);gl_Position=uVP*p;}`,PRECISION+'uniform vec3 uC;uniform float uMetal;varying vec3 vP,vN;'+LIGHT_GLSL+'void main(){gl_FragColor=vec4(shade(vP,vN,uC,uMetal),1.);}',[...LIGHT_UNIFORMS,'uM','uN','uC','uMetal']);attrs=['aP','aN'].map(n=>gl.getAttribLocation(immediate.p,n));gl.useProgram(immediate.p)}
// Shares equal [position, normal] vertices, so the GPU transforms each one once per pass.
function weld(data){const n=data.length/6,bits=new Uint32Array(data.buffer,data.byteOffset,data.length);let size=1024;while(size<n*2)size*=2;
 const table=new Int32Array(size).fill(-1),index=new Uint16Array(n),first=[];
 for(let i=0;i<n;i++){const o=i*6;let h=0;for(let k=0;k<6;k++)h=Math.imul(h^bits[o+k],0x9E3779B1)^h>>>15;h=(h^h>>>13)&size-1;
  for(;;){const v=table[h];if(v<0){if(first.length>65535)return null;table[h]=first.length;index[i]=first.length;first.push(o);break}
   const q=first[v];let k=0;while(k<6&&bits[q+k]===bits[o+k])k++;if(k===6){index[i]=v;break}h=h+1&size-1}}
 const vertices=new Float32Array(first.length*6);for(let v=0;v<first.length;v++)vertices.set(data.subarray(first[v],first[v]+6),v*6);return{vertices,index}}
function indexBuffer(index){const b=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW);return b}
function mesh(data){let b=gl.createBuffer(),f=data instanceof Float32Array?data:new Float32Array(data),w=inst&&weld(f);gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,w?w.vertices:f,gl.STATIC_DRAW);return{b,index:w?indexBuffer(w.index):null,count:data.length/6}}
let cube=[];for(let [n,verts] of [[[0,0,1],[[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]]],[[0,0,-1],[[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]]],[[1,0,0],[[.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]]],[[-1,0,0],[[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]]],[[0,1,0],[[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]]],[[0,-1,0],[[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]]]])for(let i of [0,1,2,0,2,3])cube.push(...verts[i],...n);
let sphere=[];const uv=(a,b)=>[Math.sin(a)*Math.cos(b),Math.cos(a),Math.sin(a)*Math.sin(b)];for(let i=0;i<14;i++)for(let j=0;j<20;j++){let a=i*Math.PI/14,b=j*Math.PI*2/20,da=Math.PI/14,db=Math.PI*2/20;let ps=[uv(a,b),uv(a+da,b),uv(a+da,b+db),uv(a,b+db)];for(let k of [0,1,2,0,2,3])sphere.push(...ps[k],...ps[k])}
// Thin strings, bows and stage rails do not need the full ball mesh.
let rod=[];const ri=6,rj=8;for(let i=0;i<ri;i++)for(let j=0;j<rj;j++){let a=i*Math.PI/ri,b=j*Math.PI*2/rj,da=Math.PI/ri,db=Math.PI*2/rj;let ps=[uv(a,b),uv(a+da,b),uv(a+da,b+db),uv(a,b+db)];for(let k of [0,1,2,0,2,3])rod.push(...ps[k],...ps[k])}
function loft(sections,sides=20){let data=[],n=sections.length;
// Rings are elliptical sections [y,rx,rz,dz]; vertex normals are averaged so curved parts shade smoothly.
const se=(v,e)=>Math.sign(v)*Math.abs(v)**(2/e);
// fold: depth of the cloth's folds (nine around); crease: a pressed edge front and back.
let rings=sections.map(([y,rx,rz,dz=0,e=2,fold=0,crease=0])=>Array.from({length:sides},(_,j)=>{let a=(j+.5)*Math.PI*2/sides,k=1+fold*Math.cos(9*a+.6*Math.sin(a*2))+crease*Math.abs(Math.sin(a))**22;return[se(Math.cos(a),e)*rx*k,y,se(Math.sin(a),e)*rz*k+dz]}));
let normals=rings.map(r=>r.map(()=>[0,0,0])),add=(i,j,v)=>{let q=normals[i][j];for(let k=0;k<3;k++)q[k]+=v[k]};
for(let i=0;i<n-1;i++)for(let j=0;j<sides;j++){let k=(j+1)%sides,a=rings[i][j],b=rings[i+1][j],c=rings[i+1][k],d=rings[i][k],f=cross(sub(b,a),sub(c,a)),g=cross(sub(c,a),sub(d,a));for(let [x,y] of [[i,j],[i+1,j],[i+1,k]])add(x,y,f);for(let [x,y] of [[i,j],[i+1,k],[i,k]])add(x,y,g)}
normals=normals.map(r=>r.map(norm));
const vertex=(i,j)=>data.push(...rings[i][j],...normals[i][j]),flat=(a,b,c,m)=>{for(let p of [a,b,c])data.push(...p,...m)};
for(let i=0;i<n-1;i++)for(let j=0;j<sides;j++){let k=(j+1)%sides;vertex(i,j);vertex(i+1,j);vertex(i+1,k);vertex(i,j);vertex(i+1,k);vertex(i,k)}
for(let j=0;j<sides;j++){let k=(j+1)%sides,c0=[0,sections[0][0],sections[0][3]||0],c1=[0,sections.at(-1)[0],sections.at(-1)[3]||0];flat(c0,rings[0][k],rings[0][j],[0,-1,0]);flat(c1,rings.at(-1)[j],rings.at(-1)[k],[0,1,0])}return data}
// Loft along local Z instead of Y (for shoes): swap the Y and Z of positions and normals.
const alongZ=data=>{let out=data.slice();for(let i=0;i<out.length;i+=3){let y=out[i+1];out[i+1]=out[i+2];out[i+2]=y}return out};


const solids={box:(cube),sphere:(sphere),rod:(rod),
forearm:(loft([[-1,1,1],[-.8,1,1],[-.2,.93,.93],[.4,.78,.78],[1,.595238,.595238]])),
torso:(loft([[-1,.55,.62],[-.93,.73,.80],[-.78,.86,.92],[-.3,.97,1],[.1,1,1],[.4,1,.98],[.8,.9,.86],[.93,.74,.75],[1,.50,.55]],24)),
jacket:(loft([[-1,.62,.70],[-.95,.74,.80],[-.62,.72,.81],[-.35,.74,.83],[-.15,.79,.87],[.12,.87,.92],[.38,.95,.94],[.56,.995,.92],[.70,1,.88],[.80,.95,.80],[.88,.80,.70],[.95,.56,.55],[1,.30,.36]],28)),
head:(loft([[-1,.17,.15,.56],[-.95,.33,.30,.48],[-.86,.48,.46,.38],[-.70,.62,.62,.25],[-.48,.76,.80,.10],[-.15,.88,.94,.01],[.2,.95,1,-.02],[.52,.93,.98,-.05],[.78,.8,.85,-.07],[.93,.55,.6,-.08],[1,.2,.24,-.08]],48)),
hair:(loft([[-.45,.8,.6,-.42],[-.2,.95,.8,-.28],[.12,1.0,.88,-.17],[.4,1.0,.9,-.13],[.64,.96,1.02,-.05],[.86,.76,.82,-.06],[.98,.46,.52,-.07],[1.03,.1,.12,-.07]],48)),
palm:(loft([[-1,.4,.5,0,2.6],[-.6,.85,.9,0,2.6],[.3,1,1,0,2.6],[.8,.9,.92,0,2.6],[1,.5,.55,0,2.6]],16)),
shoe:(alongZ(loft([[-1,.55,.55,-.05],[-.92,.72,.82,-.02],[-.82,.80,.94,0],[-.25,.84,1,0],[.10,.88,.90,-.09],[.35,.88,.78,-.18],[.75,.68,.52,-.3],[.92,.45,.36,-.34],[1,.18,.18,-.36]],16))),
limb:(loft([[-1.04,.25,.25],[-1,.62,.62],[-.9,.9,.9],[-.7,1,1],[.7,1,1],[.9,.9,.9],[1,.62,.62],[1.04,.25,.25]])),
// Sleeves and trouser legs stay full to the end; a 'joint' of the same radius closes the bend.
bodyLimb:(loft([[-1.004,.80,.80],[-.99,.96,.96],[-.95,1,1],[-.5,1.01,1.01],[0,.985,.985],[.5,1.01,1.01],[.95,1,1],[.99,.96,.96],[1.004,.80,.80]],18)),
joint:(loft([[-1,.25,.25],[-.92,.50,.50],[-.75,.76,.76],[-.4,.96,.96],[0,1,1],[.4,.96,.96],[.75,.76,.76],[.92,.50,.50],[1,.25,.25]],18)),
column:(loft([[-1,1,1],[1,1,1]],20)),
skirt:(loft([[-1,1.02,1.02,0,2,.055],[-.96,1.04,1.04,0,2,.055],[-.6,.93,.92,0,2,.045],[-.2,.80,.80,0,2,.032],[.2,.70,.70,0,2,.020],[.6,.63,.64,0,2,.009],[.9,.60,.62],[1,.52,.54]],72)),
// Clothes (figure.js): trouser legs run from the hip or knee (-1) down, with a pressed crease and a break over the shoe.
hips:(loft([[-1,.34,.36,.06],[-.9,.62,.56,.06],[-.66,.90,.74,.06],[-.25,1,.88,.05],[.25,.985,.92,.02],[.7,.90,.90],[1,.86,.86]],24)),
thigh:(loft([[-1,1.12,1.16],[-.6,1.16,1.18,0,2,0,.02],[0,1.10,1.10,0,2,0,.04],[.6,1.03,1.02,0,2,0,.03],[1,1,1]],18)),
shin:(loft([[-1,1,1],[-.7,.99,1.03,.02,2,0,.03],[-.1,.94,.98,.05,2,0,.06],[.5,.90,.93,.02,2,0,.07],[.72,.91,.92,0,2,0,.05],[.80,.87,.90,-.03,2,0,.03],[.90,.94,1.0,-.05,2,0,.04],[1,.95,1.04,-.08,2,0,.05]],18)),
coat:(loft([[-1,1.00,1.0],[-.97,1.02,1.02],[-.4,.98,.99],[.2,.92,.92],[.7,.86,.86],[1,.80,.80]],28)),
sleeve:(loft([[-1,1.10,1.10],[-.7,1.12,1.10],[-.1,1.03,1.03],[.35,.99,1.0],[.52,1.03,1.0],[.66,.96,.98],[.80,1.02,1.0],[1,.957,.957]],18)),
bell:(loft([[-1,1,1],[-.4,1.12,1.10],[.3,1.34,1.25],[.97,1.62,1.40],[1,1.58,1.36]],20)),
nose:(loft([[-1,.62,.55,.25],[-.7,1,.95,.35],[-.2,.72,.7,.18],[.4,.5,.5,.05],[1,.38,.4,0]],12)),
tail:(loft([[-1,.5,.1],[-.6,.92,.13],[.4,1,.14],[1,.8,.12]],12)),
fingertip:(loft([[-1,.62,.62],[-.8,1,1],[.45,.75,.75],[1,.12,.12]],10)),
cushion:(loft([[-1,.9,.88,0,5],[-.55,1,1,0,5],[.45,1,1,0,5],[.85,.96,.94,0,5],[1,.84,.8,0,5]],16))};
const shapes={};for(const name in solids)shapes[name]=mesh(solids[name]);

// The standard shapes are closed, so their far side never shows and is not drawn. Which
// winding that is follows from the normals; an instance that is mirrored once more than
// the usual reflection goes into a second list ('box~') with the opposite winding.
function closed(name,data){let turn=0;for(let i=0;i<data.length;i+=18){const p=[0,6,12].map(k=>data.slice(i+k,i+k+3)),n=cross(sub(p[1],p[0]),sub(p[2],p[0])),side=dot(n,[3,4,5].map(k=>data[i+k]+data[i+k+6]+data[i+k+12]));
 if(Math.hypot(...n)<1e-9)continue;if(turn&&turn*side<0)return;turn=Math.sign(side)}
 const me=shapes[name];me.cull=turn>0?gl.FRONT:gl.BACK;me.mirrored=name+'~';shapes[me.mirrored]={...me,mirrored:null,cull:turn>0?gl.BACK:gl.FRONT}}
if(inst)for(const [name,data] of Object.entries(solids))closed(name,data);

let faceDetail=false,worldScale=1,lookNow={...DEFAULT_LOOK};
function setWorldScale(value){worldScale=value;}
function setFaceDetail(value){faceDetail=!!value}
function setLook(value){lookNow={...DEFAULT_LOOK,...value}}
// A parent frame for the violin upper-body hierarchy, applied before the
// renderer's X reflection. Dynamic hand skins share this same rigid transform.
let parentFrame=null;
function withTransform(frame,render){const previous=parentFrame;parentFrame=frame;try{return render();}finally{parentFrame=previous;}}

// ---- Queue ----------------------------------------------------------------
const STRIDE=16,frameQueue={lists:new Map(),calls:0},batches=new Map(),frameBatches=[];
let target=frameQueue;
const stats={draws:0,primitives:0,triangles:0};
function slot(queue,shape){let q=queue.lists.get(shape);if(!q){q={data:new Float32Array(STRIDE*8),n:0,buffer:null};queue.lists.set(shape,q)}if((q.n+1)*STRIDE>q.data.length){const d=new Float32Array(q.data.length*2);d.set(q.data);q.data=d}return q}
// Performer palette: replaces the shared skin and hair constants of every model.
let palette=null;const colorKey=c=>Math.round(c[0]*1000)*1e6+Math.round(c[1]*1000)*1e3+Math.round(c[2]*1000);
const PALETTE_KEYS={skin:[.74,.55,.43],skinLight:[.80,.62,.50],hair:[.07,.055,.048],hairF:[.115,.068,.046]};
function withPalette(colors,render){const previous=palette;palette=colors?new Map(Object.entries(colors).filter(([k])=>PALETTE_KEYS[k]).map(([k,v])=>[colorKey(PALETTE_KEYS[k]),v])):null;try{return render()}finally{palette=previous}}
const scratch=new Float32Array(16),normal=new Float32Array(9);
function draw(shape,source,c,metal=0,physical=false){if(palette)c=palette.get(colorKey(c))||c;const m=scratch;m.set(source);if(!physical)for(let j=0;j<4;j++)for(let i=0;i<3;i++)m[j*4+i]*=worldScale;
if(parentFrame){const {U,V,W,O}=parentFrame;for(let j=0;j<4;j++){const k=j*4,x=m[k],y=m[k+1],z=m[k+2];for(let i=0;i<3;i++)m[k+i]=U[i]*x+V[i]*y+W[i]*z+(j===3?O[i]:0);}}for(let i=0;i<16;i+=4)m[i]=-m[i];
if(inst){const turned=shapes[shape].mirrored;if(turned&&m[0]*(m[5]*m[10]-m[6]*m[9])-m[1]*(m[4]*m[10]-m[6]*m[8])+m[2]*(m[4]*m[9]-m[5]*m[8])>0)shape=turned;const q=slot(target,shape),d=q.data,o=q.n++*STRIDE;
 d[o]=m[0];d[o+1]=m[1];d[o+2]=m[2];d[o+3]=m[12];d[o+4]=m[4];d[o+5]=m[5];d[o+6]=m[6];d[o+7]=m[13];d[o+8]=m[8];d[o+9]=m[9];d[o+10]=m[10];d[o+11]=m[14];d[o+12]=c[0];d[o+13]=c[1];d[o+14]=c[2];d[o+15]=metal;return}
for(let j=0;j<3;j++){let k=j*4,n=m[k]*m[k]+m[k+1]*m[k+1]+m[k+2]*m[k+2];for(let i=0;i<3;i++)normal[j*3+i]=m[k+i]/Math.max(n,1e-12)}
const u=immediate.u;gl.uniformMatrix3fv(u.uN,false,normal);let me=shapes[shape];gl.bindBuffer(gl.ARRAY_BUFFER,me.b);for(let i=0;i<2;i++){gl.enableVertexAttribArray(attrs[i]);gl.vertexAttribPointer(attrs[i],3,gl.FLOAT,false,24,i*12)}gl.uniformMatrix4fv(u.uM,false,m);gl.uniform3fv(u.uC,c);gl.uniform1f(u.uMetal,metal);gl.drawArrays(gl.TRIANGLES,0,me.count)}
// Motionless scenery: fn's primitives are recorded on the first use of `key`.
function batch(key,fn,shadows=false){if(!inst){fn();return}let b=batches.get(key);if(!b){b={lists:new Map(),shadows};const previous=target;target=b;try{fn()}finally{target=previous}
 for(const q of b.lists.values()){q.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,q.buffer);gl.bufferData(gl.ARRAY_BUFFER,q.data.subarray(0,q.n*STRIDE),gl.STATIC_DRAW)}batches.set(key,b)}frameBatches.push(b)}
function drawLists(lists,count){for(const [shape,q] of lists){if(!q.n)continue;const me=shapes[shape];if(me.cull){gl.enable(gl.CULL_FACE);gl.cullFace(me.cull)}else gl.disable(gl.CULL_FACE);gl.bindBuffer(gl.ARRAY_BUFFER,me.b);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(1,3,gl.FLOAT,false,24,12);gl.bindBuffer(gl.ARRAY_BUFFER,q.buffer);for(let i=0;i<4;i++)gl.vertexAttribPointer(2+i,4,gl.FLOAT,false,STRIDE*4,i*16);if(me.index){gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,me.index);inst.drawElementsInstancedANGLE(gl.TRIANGLES,me.count,gl.UNSIGNED_SHORT,0,q.n)}else inst.drawArraysInstancedANGLE(gl.TRIANGLES,0,me.count,q.n);if(count){stats.draws++;stats.primitives+=q.n;stats.triangles+=q.n*me.count/3}}}
let shadowMap=null;
function shadowTarget(size){if(shadowMap?.size===size)return shadowMap;if(shadowMap){gl.deleteTexture(shadowMap.depth);gl.deleteTexture(shadowMap.color);gl.deleteFramebuffer(shadowMap.fb)}
 const texture=(format,type)=>{const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);gl.texImage2D(gl.TEXTURE_2D,0,format,size,size,0,format,type,null);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,gl.NEAREST],[gl.TEXTURE_MAG_FILTER,gl.NEAREST],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);return t};
 const color=texture(gl.RGBA,gl.UNSIGNED_BYTE),depthT=texture(gl.DEPTH_COMPONENT,gl.UNSIGNED_INT),fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,depthT,0);
 const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,null);return shadowMap={size,fb,color,depth:depthT,ok}}
let pending=null; // camera of the frame being queued
function end(){if(!pending||!inst){pending=null;return}const {vpM,eye,w,h,scale}=pending;pending=null;stats.draws=stats.primitives=stats.triangles=0;
 for(let i=0;i<6;i++){gl.enableVertexAttribArray(i);inst.vertexAttribDivisorANGLE(i,i<2?0:1)}
 for(const [shape,q] of frameQueue.lists){if(!q.n)continue;if(!q.buffer)q.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,q.buffer);gl.bufferData(gl.ARRAY_BUFFER,q.data.subarray(0,q.n*STRIDE),gl.DYNAMIC_DRAW)}
 const K=lookNow,map=shaded&&quality.shadows?shadowTarget(quality.shadows):null,useShadow=!!map?.ok;let light=null;gl.enable(gl.DEPTH_TEST);
 if(useShadow){light=multiply(perspective(1,1.16,1.6,13),look(K.keyPos,K.keyAt||[0,.5,0]));gl.useProgram(depth.p);gl.bindFramebuffer(gl.FRAMEBUFFER,map.fb);gl.viewport(0,0,map.size,map.size);gl.colorMask(false,false,false,false);gl.clear(gl.DEPTH_BUFFER_BIT);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,2);gl.uniformMatrix4fv(depth.u.uLight,false,light);gl.uniform1f(depth.u.uWorldScale,scale);drawLists(frameQueue.lists,false);for(const b of frameBatches)if(b.shadows)drawLists(b.lists,false);gl.disable(gl.POLYGON_OFFSET_FILL);gl.colorMask(true,true,true,true);gl.bindFramebuffer(gl.FRAMEBUFFER,null)}
 const P=useShadow?shaded:plain;gl.useProgram(P.p);gl.viewport(0,0,w,h);gl.clearColor(...K.clear,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);lightUniforms(P.u,vpM,eye,scale);
 if(useShadow){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,map.depth);gl.uniform1i(P.u.uShadow,0);gl.uniformMatrix4fv(P.u.uLight,false,light);gl.uniform1f(P.u.uTexel,1/map.size)}
 // Nearest first: performers, their instruments (which cast shadows), then the room behind them.
 drawLists(frameQueue.lists,true);for(const near of [true,false])for(const b of frameBatches)if(b.shadows===near)drawLists(b.lists,true);
 for(const q of frameQueue.lists.values())q.n=0;frameBatches.length=0}
function lightUniforms(u,vpM,eye,scale){const K=lookNow;gl.uniformMatrix4fv(u.uVP,false,vpM);gl.uniform3fv(u.uEye,eye);gl.uniform1f(u.uWorldScale,scale);for(const [name,key] of [['uKeyPos','keyPos'],['uKey','key'],['uSky','sky'],['uGround','ground'],['uRimA','rimA'],['uRimAC','rimAColor'],['uRimB','rimB'],['uRimBC','rimBColor'],['uFog','fog']])gl.uniform3fv(u[name],K[key]);gl.uniform2fv?.(u.uPool,K.pool);gl.uniform1f(u.uExposure,K.exposure)}

function box(p,s,c,metal=0,r=0){draw('box',model(p,s,r),c,metal)}
function ball(p,s,c,metal=0,r=0){draw('sphere',model(p,s,r),c,metal)}
function piece(shape,p,s,c,rx=0,ry=0,rz=0,metal=0){let m=model(p,s,rx);if(ry){let cy=Math.cos(ry),sy=Math.sin(ry);for(let i=0;i<3;i++){let x=m[i*4],z=m[i*4+2];m[i*4]=x*cy+z*sy;m[i*4+2]=z*cy-x*sy}}if(rz){let c=Math.cos(rz),s=Math.sin(rz);for(let j=0;j<3;j++){let k=j*4,x=m[k],y=m[k+1];m[k]=x*c-y*s;m[k+1]=x*s+y*c}}draw(shape,m,c,metal)}
// Unit mesh stretched from a to b with radius r (Y is the axis).
function along(shape,a,b,r,c,metal){let dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],l=Math.hypot(dx,dy,dz),k=l||1;dx/=k;dy/=k;dz/=k;
 let x0,x1,x2;if(Math.abs(dz)>.9){x0=0;x1=-dz;x2=dy}else{x0=-dy;x1=dx;x2=0}const q=Math.hypot(x0,x1,x2)||1;x0/=q;x1/=q;x2/=q;const z0=x1*dz-x2*dy,z1=x2*dx-x0*dz,z2=x0*dy-x1*dx,m=axis;
 m[0]=x0*r;m[1]=x1*r;m[2]=x2*r;m[4]=dx*l/2;m[5]=dy*l/2;m[6]=dz*l/2;m[8]=z0*r;m[9]=z1*r;m[10]=z2*r;m[12]=(a[0]+b[0])/2;m[13]=(a[1]+b[1])/2;m[14]=(a[2]+b[2])/2;m[15]=1;draw(shape,m,c,metal)}
const axis=new Float32Array(16);
function segment(a,b,r,c,shape=faceDetail?'limb':'bodyLimb',metal=0){along(shape,a,b,r,c,metal)}
function bone(a,b,r,c,metal=0){along('rod',a,b,r,c,metal)}
// Shape with an explicit orthonormal basis (X,Y,Z) and per-axis scale: the
// violin's body, fingerboard and bow are tilted in all three axes at once.
function oriented(shape,p,s,c,metal,X,Y,Z){draw(shape,new Float32Array([X[0]*s[0],X[1]*s[0],X[2]*s[0],0,Y[0]*s[1],Y[1]*s[1],Y[2]*s[1],0,Z[0]*s[2],Z[1]*s[2],Z[2]*s[2],0,...p,1]),c,metal)}
const meshBuffers=new WeakMap();
function drawMesh(data,color,F,metal=0){let key=meshBuffers.get(data);if(!key){key='custom'+Object.keys(shapes).length;shapes[key]=mesh(data);meshBuffers.set(data,key)}const {U,V,W,O}=F||{U:[1,0,0],V:[0,1,0],W:[0,0,1],O:[0,0,0]};draw(key,new Float32Array([...U,0,...V,0,...W,0,...O,1]),color,metal)}
const dynamicBuffers=new Map(),identity=new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
let dynamicUploads=0,dynamicBytes=0;
// `indices` (only where R.indexed): data then holds each vertex once.
function dynamicMesh(key,data,color,indices){
  let entry=dynamicBuffers.get(key);
  if(!entry){
    const b=gl.createBuffer();entry={b,index:indices?indexBuffer(indices):null,count:indices?indices.length:data.length/6,bytes:data.byteLength,shape:'dynamic:'+key};dynamicBuffers.set(key,entry);shapes[entry.shape]=entry;
    gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
  }else{
    if(entry.bytes!==data.byteLength)throw Error('Dynamic mesh topology changed: '+key);
    gl.bindBuffer(gl.ARRAY_BUFFER,entry.b);gl.bufferSubData(gl.ARRAY_BUFFER,0,data);
  }
  dynamicUploads++;dynamicBytes+=data.byteLength;draw(entry.shape,identity,color,0,true);
}
function dynamicStats(){return {buffers:dynamicBuffers.size,uploads:dynamicUploads,bytes:dynamicBytes};}
let vp;function project(p){p=toWorld(p.map(v=>v*worldScale));if(!vp)return null;let q=[...p,1],v=[0,0,0,0];for(let i=0;i<4;i++)for(let k=0;k<4;k++)v[i]+=vp[k*4+i]*q[k];return{x:(v[0]/v[3]+1)/2,y:(1-v[1]/v[3])/2,visible:v[3]>0&&Math.abs(v[0]/v[3])<.95&&Math.abs(v[1]/v[3])<.95}}

// Whether a dynamic mesh within `radius` of p (in the current parent frame) can reach the picture.
function near(p,radius){if(!vp)return true;const F=parentFrame,q=F?F.O.map((o,i)=>o+F.U[i]*p[0]+F.V[i]*p[1]+F.W[i]*p[2]):p,row=i=>-vp[i]*q[0]+vp[4+i]*q[1]+vp[8+i]*q[2]+vp[12+i],w=row(3);
 return w>-radius&&[0,1].every(i=>w-Math.abs(row(i))>-radius*Math.hypot(1,vp[i],vp[4+i],vp[8+i]))}

// ---- Adaptive quality -----------------------------------------------------
// Playback steps down when frames arrive late and never climbs back while
// playing, so the picture does not pulse. `interval` is the frame spacing.
const LEVELS=[{dpr:2,shadows:2048,interval:1000/60},{dpr:1.75,shadows:2048,interval:1000/30},{dpr:1.5,shadows:1024,interval:1000/30},{dpr:1.25,shadows:1024,interval:1000/30},{dpr:1,shadows:512,interval:1000/30},{dpr:.8,shadows:0,interval:1000/30}];
let level=(globalThis.navigator?.hardwareConcurrency||8)<=4||(globalThis.matchMedia?.('(pointer:coarse)').matches)?1:0,quality=LEVELS[level],late=0,lastFrame=0;
function pace(now){const gap=now-lastFrame;lastFrame=now;if(gap>400||gap<=0){late=0;return}late=Math.max(0,late+(gap>quality.interval*1.45?1:-.35));if(late>24&&level<LEVELS.length-1){quality=LEVELS[++level];late=0}}
// True when the next frame is due; hosts call this from requestAnimationFrame.
function due(now){return now-lastFrame>=quality.interval-3}

function begin(eye,at,up=[0,1,0]){if(pending)end();eye=toWorld(eye.map(v=>v*worldScale));at=toWorld(at.map(v=>v*worldScale));up=toWorld(up);
let dpr=Math.min(globalThis.devicePixelRatio||1,quality.dpr),w=Math.round(canvas.clientWidth*dpr),h=Math.round(canvas.clientHeight*dpr);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
vp=multiply(perspective(w/h),look(eye,at,up));pending={vpM:vp,eye,w,h,scale:worldScale};
if(!inst){gl.useProgram(immediate.p);gl.viewport(0,0,w,h);gl.clearColor(...lookNow.clear,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.enable(gl.DEPTH_TEST);lightUniforms(immediate.u,vp,eye,worldScale)}}
const R={box,ball,bone,piece,segment,setFaceDetail,setWorldScale,setLook,withPalette,withTransform,oriented,mesh:drawMesh,staticMesh:drawMesh,dynamicMesh,dynamicStats,indexed:!!inst,batch,begin,end,project,near,pace,due,stats,gl,
 get quality(){return{level,...quality}},setQuality(l){level=Math.max(0,Math.min(LEVELS.length-1,l));quality=LEVELS[level];late=0}};
renderers.set(canvas,R);return R;}
return{create,toWorld,look,perspective,multiply,DEFAULT_LOOK};})();
