// Everything that touches the GPU: instanced feathers, soft shadows, lens blur, bloom, grade.
import { program, persp, ortho, view, basis, mmul, norm, add, mul } from './gl.js';
import { plumeCanvas } from './plume.js';

const GEOM = `
layout(location=0) in vec2 g;            // u across the vane, v root to tip
layout(location=1) in vec4 aPos;         // xyz, length
layout(location=2) in vec4 aQ;
layout(location=3) in vec4 aForm;        // width, bend, lift, type + ao
layout(location=4) in vec4 aA;           // pigment, iridescence
layout(location=5) in vec4 aB;           // structural colour, film
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void feather(out vec3 P, out vec3 N, out vec3 T, out vec3 B){
  float v=g.y, u=g.x, b=aForm.y, l=aPos.w, w=aForm.x, a=b*v;
  float s=abs(b)<.01 ? v : sin(a)/b, h=abs(b)<.01 ? 0. : (1.-cos(a))/b;
  vec3 p=vec3(u*.5*w, l*s, -l*h - .13*w*u*u);
  vec3 n=vec3(.52*u, sin(a), cos(a)), t=vec3(0., cos(a), -sin(a));
  float cl=cos(aForm.z), sl=sin(aForm.z);              // lift hinges at the root
  p.yz=vec2(p.y*cl-p.z*sl, p.y*sl+p.z*cl); n.yz=vec2(n.y*cl-n.z*sl, n.y*sl+n.z*cl); t.yz=vec2(t.y*cl-t.z*sl, t.y*sl+t.z*cl);
  P=aPos.xyz+rot(aQ,p); N=rot(aQ,normalize(n)); T=rot(aQ,t); B=rot(aQ,vec3(1.,0.,0.));
}`;

const ENV = `
uniform vec3 uKey,uKeyC,uRim,uRimC,uSky,uGround;
vec3 env(vec3 r){                                       // a photo studio: sky, ground, two softboxes
  vec3 c=mix(uGround,uSky,smoothstep(-.5,.7,r.y));
  c+=uKeyC*1.5*smoothstep(.55,.93,dot(r,uKey));
  c+=uRimC*1.7*smoothstep(.6,.95,dot(r,uRim));
  return c;
}`;

const FEATHER_VS = GEOM + `
uniform mat4 uVP,uLVP; out vec3 vP,vN,vT,vB; out vec4 vL; out vec2 vG; flat out vec4 vA,vBc; flat out vec3 vF;
void main(){ feather(vP,vN,vT,vB); gl_Position=uVP*vec4(vP,1.); vL=uLVP*vec4(vP+vN*.012,1.); vG=g; vA=aA; vBc=aB;
  float ty=floor(aForm.w); vF=vec3(ty,(aForm.w-ty)/.98,aForm.x); }`;

const FEATHER_FS = ENV + `
uniform sampler2D uAtlas; uniform highp sampler2DShadow uShadow; uniform vec3 uEye; uniform vec4 uFog; uniform float uFogZ;
in vec3 vP,vN,vT,vB; in vec4 vL; in vec2 vG; flat in vec4 vA,vBc; flat in vec3 vF; out vec4 o;
vec3 hue(vec3 c,float a){ const vec3 k=vec3(.57735); float s=sin(a),q=cos(a); return max(c*q+cross(k,c)*s+k*dot(k,c)*(1.-q),0.); }
const vec2 PD[8]=vec2[](vec2(-.33,-.73),vec2(.6,-.4),vec2(-.85,.1),vec2(.15,.2),vec2(.9,.35),vec2(-.4,.75),vec2(.4,.85),vec2(-.1,-.2));
void main(){
  vec2 at=vec2((vF.x+.01+.98*(vG.x*.5+.5))/3.,1.-vG.y);
  vec3 t=texture(uAtlas,at).rgb; float a=clamp((t.r-.45)/max(fwidth(t.r)*1.2,.5)+.5,0.,1.);
  if(a<.03) discard;
  float tone=t.g/max(t.r,.2), ridge=t.b/max(t.r,.2), sd=vG.x<0.?-1.:1.;
  vec3 V=normalize(uEye-vP), N=normalize(vN); float face=dot(N,V)<0.?-1.:1.; N*=face;
  vec3 barb=normalize(vT*.66+vB*sd*.75), over=normalize(cross(N,barb));
  N=normalize(N+over*(tone-.5)*.55+barb*(ridge-.5)*.12);
  vec3 H=normalize(uKey+V);
  // soft shadow
  vec3 s=vL.xyz/vL.w*.5+.5; float sh=0.;
  float r=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283; mat2 m=mat2(cos(r),sin(r),-sin(r),cos(r));
  for(int i=0;i<8;i++) sh+=texture(uShadow,vec3(s.xy+m*PD[i]*.0034,s.z-.0016)); sh/=8.;
  float root=mix(mix(.66,.34,min(vA.a*1.6,1.)),1.,smoothstep(.0,.62,vG.y)), ao=vF.y*root;
  float nl=dot(N,uKey), dif=clamp((nl+.3)/1.3,0.,1.); dif*=dif;
  float thin=vF.x>.5&&vF.x<1.5?.75:.28, through=clamp(-nl,0.,1.)*thin+pow(clamp(dot(-V,uRim),0.,1.),3.)*thin;
  vec3 pig=vA.rgb*(.5+.95*tone)*mix(.62,1.12,ridge);
  vec3 amb=mix(uGround,uSky,N.y*.5+.5);
  vec3 c=pig*(uKeyC*dif*sh*1.9+amb*ao*.95+uRimC*clamp(dot(N,uRim),0.,1.)*.5*ao)+pig*uKeyC*through*(.35+.65*sh);
  // structural colour: barbules act as tiny stacked mirrors, so hue slides with angle
  float nv=clamp(dot(N,V),0.,1.); vec3 R=reflect(-V,N);
  float bh=dot(barb,H), an=pow(sqrt(max(0.,1.-bh*bh)),46.)*clamp(dot(N,H),0.,1.);
  vec3 film=hue(vBc.rgb,pow(1.-nv,1.6)*vBc.a*1.15+(tone-.5)*.25);
  vec3 mir=env(R); float ml=dot(mir,vec3(.3,.55,.15));
  c+=film*vA.a*(ml*.72*mix(.45,1.,sh)+an*2.6*sh*ml+.12*ao)*mix(.35,1.,ridge)*root*(face<0.?.35:1.);
  // plain keratin sheen
  float fr=.035+.5*pow(1.-nv,5.); c+=mir*fr*.42*ao+uKeyC*an*.11*sh;
  float shaft=smoothstep(.035,.012,abs(vG.x))*step(.5,vF.x)*step(vF.x,1.5); c=mix(c,c*.6+vec3(.10,.075,.05)*(dif*sh+.4),shaft*.7);
  float fog=clamp((length(uEye-vP)-uFogZ)*uFog.a,0.,.75); c=mix(c,uFog.rgb,fog);
  o=vec4(c,a);
}`;

const SHADOW_VS = GEOM + `uniform mat4 uLVP; out vec2 vG; flat out float ty; void main(){ vec3 P,N,T,B; feather(P,N,T,B); gl_Position=uLVP*vec4(P,1.); vG=g; ty=floor(aForm.w); }`;
const SHADOW_FS = `uniform sampler2D uAtlas; in vec2 vG; flat in float ty; void main(){ if(texture(uAtlas,vec2((ty+.01+.98*(vG.x*.5+.5))/3.,1.-vG.y),1.5).r<.45) discard; }`;

const SOLID_VS = `layout(location=0) in vec3 p; layout(location=1) in vec3 n; uniform mat4 uVP; uniform vec4 uQ; uniform vec3 uP,uS; out vec3 vP,vN;
vec3 rot(vec4 q, vec3 v){ return v + 2.*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
void main(){ vP=uP+rot(uQ,p*uS); vN=rot(uQ,n/uS); gl_Position=uVP*vec4(vP,1.); }`;
const SOLID_FS = ENV + `uniform vec3 uEye,uC; uniform float uGloss; in vec3 vP,vN; out vec4 o;
void main(){ vec3 N=normalize(vN),V=normalize(uEye-vP),R=reflect(-V,N); float f=.04+.96*pow(1.-clamp(dot(N,V),0.,1.),5.);
  vec3 c=uC*(uKeyC*clamp(dot(N,uKey),0.,1.)+mix(uGround,uSky,N.y*.5+.5)*.7)+env(R)*f*uGloss;
  c+=uKeyC*uGloss*2.6*smoothstep(.986,.996,dot(R,uKey)); o=vec4(c,1.); }`;

const FULL_VS = `out vec2 uv; uniform float uZ; void main(){ vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); uv=p*.5+.5; gl_Position=vec4(p,uZ,1.); }`;
const ALPHA_FS = `in vec2 uv; out vec4 o; void main(){ o=vec4(0.,0.,0.,1.); }`;
const COC = `uniform highp sampler2D uDepth; uniform vec2 uNF; uniform vec3 uLens;
float dist(vec2 p){ float z=texture(uDepth,p).r*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); }
float coc(float d){ return clamp((d-uLens.x)/d*uLens.y,-uLens.z,uLens.z); }`;
// Lens blur: gather over a golden-angle disc. Near feathers bleed over what is behind them.
const DOF_FS = COC + `uniform sampler2D uImg; uniform vec2 uPx; in vec2 uv; out vec4 o;
void main(){ float c0=coc(dist(uv)); vec4 sum=min(texture(uImg,uv),vec4(9.,9.,9.,1.)); float w=1.;
  float r=.5; for(int i=1;i<44;i++){ float a=float(i)*2.39996; r=sqrt(float(i)/44.); vec2 p=uv+vec2(cos(a),sin(a))*r*uLens.z*uPx;
    float c=coc(dist(p)), reach=c<0.?abs(c):min(abs(c),max(abs(c0),0.)+1.); float k=smoothstep(r*uLens.z-1.5,r*uLens.z+.5,reach);
    vec4 s=min(texture(uImg,p),vec4(9.,9.,9.,1.)); k*=1.+.35*dot(s.rgb,vec3(.33)); sum+=s*k; w+=k; }
  o=sum/w; }`;
const BRIGHT_FS = `uniform sampler2D uImg; in vec2 uv; out vec4 o; void main(){ vec4 c=min(texture(uImg,uv),vec4(12.)); float l=max(c.r,max(c.g,c.b)); o=c*smoothstep(3.,8.,l)*.35; }`;
const BLUR_FS = `uniform sampler2D uImg; uniform vec2 uDir; in vec2 uv; out vec4 o; void main(){ vec4 c=texture(uImg,uv)*.2; for(int i=1;i<7;i++){ float w=.4*exp(-float(i*i)*.09)*.52; c+=(texture(uImg,uv+uDir*float(i)*1.4)+texture(uImg,uv-uDir*float(i)*1.4))*w; } o=c*.824; }`;
const FINAL_FS = COC + `uniform sampler2D uImg,uSoft,uBloom; uniform vec2 uC; uniform vec4 uPanel; uniform vec3 uSoftEdge; uniform float uWhip,uT; in vec2 uv; out vec4 o;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
vec4 at(vec2 p){ float c=abs(coc(dist(p))); vec4 s=texture(uSoft,p), f=texture(uImg,p); float k=max(smoothstep(.6,2.2,c), smoothstep(f.a+.02,f.a+.2,s.a)); return mix(f,s,k); }
void main(){ vec4 c;
  if(uWhip>.004){ // shutter blur: samples along the swoosh, colour split at the edge of the lens
    vec2 d=(uv-uC)*uWhip; c=vec4(0.); float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
    for(int i=0;i<9;i++){ float k=(float(i)+j)/9.-.5; vec4 a=at(uv-d*(k-.06)), b=at(uv-d*k), e=at(uv-d*(k+.06)); c+=vec4(a.r,b.g,e.b,(a.a+b.a+e.a)/3.); } c/=9.;
  } else c=at(uv);
  c.rgb+=texture(uBloom,uv).rgb*.3; float a=clamp(c.a,0.,1.);
  vec3 col=a>.001?c.rgb/max(a,.001):c.rgb; col=aces(col*.92); col=pow(col,vec3(1./2.2));
  col+=(fract(sin(dot(gl_FragCoord.xy+uT,vec2(12.9898,78.233)))*43758.5)-.5)*.022;
  // feathers thin out behind writing, so every word stays readable
  vec2 q=max(uPanel.xy-uv,uv-uPanel.zw)*vec2(uSoftEdge.z,1.); float clear=smoothstep(-.01,.09,length(max(q,0.)));
  clear=min(clear,smoothstep(uSoftEdge.x*.55,uSoftEdge.x*1.5,uv.y)); clear=min(clear,mix(.12,1.,smoothstep(uSoftEdge.y*.6,uSoftEdge.y*1.6,1.-uv.y)));
  a*=mix(clear,1.,clamp(uWhip*4.,0.,1.));
  o=vec4(clamp(col,0.,1.)*a,a);
}`;

export function createRenderer(canvas, N, quality) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  gl.getExtension('OES_texture_float_linear');
  const P = {
    feather: program(gl, FEATHER_VS, FEATHER_FS), shadow: program(gl, SHADOW_VS, SHADOW_FS), solid: program(gl, SOLID_VS, SOLID_FS),
    alpha: program(gl, FULL_VS, ALPHA_FS), dof: program(gl, FULL_VS, DOF_FS), bright: program(gl, FULL_VS, BRIGHT_FS), blur: program(gl, FULL_VS, BLUR_FS), final: program(gl, FULL_VS, FINAL_FS),
  };
  const none = gl.createVertexArray();

  // feather atlas
  const atlas = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, atlas);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, plumeCanvas(quality.plume)); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 4);

  // one feather: 5 x 7 grid
  const cols = 4, rows = 6, verts = [], idx = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) verts.push(i / cols * 2 - 1, j / rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i; idx.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1); }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const buf = (target, data, use) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, use); return b; };
  buf(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
  const data = new Float32Array(N * 20), inst = buf(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  for (let k = 0; k < 5; k++) { gl.enableVertexAttribArray(1 + k); gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, 80, k * 16); gl.vertexAttribDivisor(1 + k, 1); }

  // solids: sphere, and a beak
  function mesh(fn, a, b) {
    const v = [], ix = []; for (let j = 0; j <= b; j++) for (let i = 0; i <= a; i++) v.push(...fn(i / a, j / b));
    for (let j = 0; j < b; j++) for (let i = 0; i < a; i++) { const k = j * (a + 1) + i; ix.push(k, k + a + 1, k + 1, k + 1, k + a + 1, k + a + 2); }
    const o = gl.createVertexArray(); gl.bindVertexArray(o); buf(gl.ARRAY_BUFFER, new Float32Array(v), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
    buf(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW); return { o, n: ix.length };
  }
  const T = Math.PI * 2;
  const sphere = mesh((u, v) => { const a = u * T, b = v * Math.PI, s = Math.sin(b), n = [s * Math.cos(a), Math.cos(b), s * Math.sin(a)]; return [...n, ...n]; }, 32, 20);
  const beak = mesh((u, v) => { const a = u * T, r = .034 * Math.pow(1 - v, .55) * (1 - .45 * v) + .003, y = -.075 * v * v; return [v * .74, y + Math.cos(a) * r * .8, Math.sin(a) * r, .05, Math.cos(a), Math.sin(a)]; }, 14, 16);

  // targets
  const SH = quality.shadow, shTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SH, SH);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const shFb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shFb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shTex, 0); gl.drawBuffers([gl.NONE]);
  const MS = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  let W = 0, H = 0, F = {}, trash = [];
  function tex(w, h, f, filter) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); trash.push(() => gl.deleteTexture(t)); return t; }
  function fbo(w, h, depth) { const t = tex(w, h, gl.RGBA16F, gl.LINEAR), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); let d; if (depth) { d = tex(w, h, gl.DEPTH_COMPONENT24, gl.NEAREST); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, d, 0); } trash.push(() => gl.deleteFramebuffer(f)); return { f, t, d, w, h }; }
  function resize(w, h) {
    if (w === W && h === H) return; W = canvas.width = w; H = canvas.height = h; trash.forEach(f => f()); trash = [];
    const f = gl.createFramebuffer(), c = gl.createRenderbuffer(), d = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, MS, gl.RGBA16F, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, MS, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    trash.push(() => { gl.deleteFramebuffer(f); gl.deleteRenderbuffer(c); gl.deleteRenderbuffer(d); });
    F = { ms: f, res: fbo(w, h, true), soft: fbo(w >> 1, h >> 1), b1: fbo(w >> 2, h >> 2), b2: fbo(w >> 2, h >> 2) };
  }
  const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  function pass(prog, target, textures, set) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.f : null); gl.viewport(0, 0, target ? target.w : W, target ? target.h : H); gl.useProgram(prog.p);
    let k = 0; for (const n in textures) { bind(k, textures[n]); gl.uniform1i(prog.u[n], k++); } set && set(prog.u); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function draw(s) {
    const { eye, at, roll, fov, sx, sy, look, focus, blur, whip, center, time, solids, extent } = s;
    const near = .12, far = 40, B = basis(eye, at, roll), VP = mmul(persp(fov, W / H, near, far, sx, sy), view(eye, B.x, B.y, B.z));
    // lights ride with the camera, so turning a form makes its colours slide like the real thing
    const dir = d => norm(add(add(mul(B.x, d[0]), B.y, d[1]), B.z, d[2])), key = dir(look.key), rim = dir(look.rim);
    const le = mul(key, 9), LB = basis(le, [0, 0, 0]), LVP = mmul(ortho(extent, 2, 16), view(le, LB.x, LB.y, LB.z));
    gl.bindBuffer(gl.ARRAY_BUFFER, inst); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.depthFunc(gl.LESS); gl.colorMask(true, true, true, true);

    gl.bindFramebuffer(gl.FRAMEBUFFER, shFb); gl.viewport(0, 0, SH, SH); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(P.shadow.p); bind(0, atlas); gl.uniform1i(P.shadow.u.uAtlas, 0); gl.uniformMatrix4fv(P.shadow.u.uLVP, false, LVP);
    gl.bindVertexArray(vao); gl.drawElementsInstanced(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0, N);

    gl.bindFramebuffer(gl.FRAMEBUFFER, F.ms); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const lights = u => { gl.uniform3fv(u.uKey, key); gl.uniform3fv(u.uRim, rim); gl.uniform3fv(u.uKeyC, look.keyC); gl.uniform3fv(u.uRimC, look.rimC); gl.uniform3fv(u.uSky, look.sky); gl.uniform3fv(u.uGround, look.ground); gl.uniform3fv(u.uEye, eye); gl.uniformMatrix4fv(u.uVP, false, VP); };
    if (solids.length) {
      gl.useProgram(P.solid.p); const u = P.solid.u; lights(u);
      for (const q of solids) { const m = q.beak ? beak : sphere; gl.bindVertexArray(m.o); gl.uniform4fv(u.uQ, q.q); gl.uniform3fv(u.uP, q.p); gl.uniform3fv(u.uS, q.s); gl.uniform3fv(u.uC, q.c); gl.uniform1f(u.uGloss, q.g); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0); }
    }
    gl.useProgram(P.feather.p); const u = P.feather.u; lights(u); bind(0, atlas); gl.uniform1i(u.uAtlas, 0); bind(1, shTex); gl.uniform1i(u.uShadow, 1);
    gl.uniformMatrix4fv(u.uLVP, false, LVP); gl.uniform4f(u.uFog, ...look.fog, look.fogK); gl.uniform1f(u.uFogZ, focus + .2);
    gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.bindVertexArray(vao); gl.drawElementsInstanced(gl.TRIANGLES, idx.length, gl.UNSIGNED_SHORT, 0, N); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    // every covered sample becomes fully opaque
    gl.bindVertexArray(none); gl.colorMask(false, false, false, true); gl.depthMask(false); gl.depthFunc(gl.GREATER);
    gl.useProgram(P.alpha.p); gl.uniform1f(P.alpha.u.uZ, .99999); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.colorMask(true, true, true, true); gl.depthMask(true); gl.disable(gl.DEPTH_TEST);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, F.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, F.res.f);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.DEPTH_BUFFER_BIT, gl.NEAREST);

    const lens = v => { gl.uniform2f(v.uNF, near, far); gl.uniform3f(v.uLens, focus, blur * H / 900, 15 * H / 900); };
    pass(P.dof, F.soft, { uImg: F.res.t, uDepth: F.res.d }, v => { lens(v); gl.uniform2f(v.uPx, 1 / W, 1 / H); });
    pass(P.bright, F.b1, { uImg: F.res.t });
    for (const k of [1, 2.6]) { pass(P.blur, F.b2, { uImg: F.b1.t }, v => gl.uniform2f(v.uDir, k / F.b1.w, 0)); pass(P.blur, F.b1, { uImg: F.b2.t }, v => gl.uniform2f(v.uDir, 0, k / F.b1.h)); }
    pass(P.final, null, { uImg: F.res.t, uSoft: F.soft.t, uBloom: F.b1.t, uDepth: F.res.d }, v => { lens(v); gl.uniform2fv(v.uC, center); gl.uniform1f(v.uWhip, whip); gl.uniform4fv(v.uPanel, s.panel); gl.uniform3f(v.uSoftEdge, s.navH, s.headH, W / H); gl.uniform1f(v.uT, (time * 60 | 0) % 61); });
    return { VP, B };
  }
  return { gl, data, resize, draw };
}
