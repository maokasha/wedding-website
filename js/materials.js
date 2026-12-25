import * as THREE from '../vendor/three.module.min.js';

// shared by every surface: the light through the leaves, the paper grain
export const U = { tLight: { value: null }, uTime: { value: 0 }, uDapple: { value: .8 }, uSlope: { value: new THREE.Vector2() }, uSpan: { value: 1 }, tPaper: { value: null } };

// Soft shadows that widen with distance, as they do in daylight, plus the moving shade of leaves outside the window
export function installShadows(taps) {
 const k = 'shadowmap_pars_fragment', src = THREE.ShaderChunk[k], at = src.indexOf('float getShadow(');
 const stop = src.indexOf('vec2 cubeToUV') > 0 ? src.lastIndexOf('#if', src.indexOf('vec2 cubeToUV')) : -1;
 let depth = 0, i = src.indexOf('{', at); for (; i < src.length; i++) { if (src[i] === '{') depth++; if (src[i] === '}' && !--depth) break; }
 THREE.ShaderChunk[k] = src.slice(0, at) + `
 uniform sampler2D tLight; uniform float uTime, uDapple, uSpan; uniform vec2 uSlope;
 float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
 vec2 vogel(int i,int n,float a){ float r=sqrt((float(i)+.5)/float(n)), t=float(i)*2.39996323+a; return r*vec2(cos(t),sin(t)); }
 float leaves(vec2 uv){
  vec2 p=(uv-.5)*uSpan; float s=sin(uTime*.31)*.6+sin(uTime*.83+1.)*.25;
  vec2 q=p+.012*vec2(s,sin(uTime*.47)), w=p*1.35+vec2(.13,.21)+.021*vec2(sin(uTime*.39+2.),s*.8);
  return max(texture2D(tLight,q+.5,1.).r*.8, texture2D(tLight,w.yx+.5,2.).r*.55);
 }
 float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
  vec3 c=shadowCoord.xyz/shadowCoord.w; float lit=1.;
  if(c.x>.001&&c.x<.999&&c.y>.001&&c.y<.999&&c.z<1.){
   float a=ign(gl_FragCoord.xy)*6.2831853, z=c.z+shadowBias, sum=0., n=0., reach=shadowRadius*.22;
   for(int i=0;i<${Math.round(taps * .6)};i++){ vec2 o=vogel(i,${Math.round(taps * .6)},a)*reach; float d=unpackRGBAToDepth(texture2D(shadowMap,c.xy+o)); if(d<z+dot(o,uSlope)-.0004){ sum+=z+dot(o,uSlope)-d; n+=1.; } }
   if(n>0.){
    float r=clamp(sum/n*shadowRadius,1.1/shadowMapSize.x,reach); lit=0.;
    for(int i=0;i<${taps};i++){ vec2 o=vogel(i,${taps},a+1.)*r; lit+=step(z+dot(o,uSlope),unpackRGBAToDepth(texture2D(shadowMap,c.xy+o))); }
    lit/=float(${taps});
   }
  }
  return lit*(1.-uDapple*leaves(c.xy))*mix(1.12,.80,smoothstep(.2,.85,c.x*.6+(1.-c.y)*.5));
 }` + src.slice(i + 1);
}

function patch(m, uniforms, vert, frag) {
 m.onBeforeCompile = s => {
  Object.assign(s.uniforms, U, uniforms);
  s.vertexShader = vert(s.vertexShader); s.fragmentShader = frag(s.fragmentShader);
 };
 return m;
}
const after = (s, chunk, code) => s.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`);
// turns a height field over a flat coordinate (in cm) into a surface normal
const RELIEF = `
vec3 relief(vec3 N, vec2 g, vec2 p){
 vec3 e0=dFdx(-vViewPosition), e1=dFdy(-vViewPosition); vec2 a=dFdx(p), b=dFdy(p);
 vec3 T=normalize(e0*b.y-e1*a.y), B=normalize(-e0*b.x+e1*a.x); if(a.x*b.y-a.y*b.x<0.){T=-T;B=-B;}
 return normalize(N-T*g.x-B*g.y);
}`;

const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;

// the flap curls as it opens; x runs across it, y is the distance from the fold
const FLAP = `uniform vec4 uFlap; uniform float uSkin;
 float flapAngle(float q){ return uFlap.x*3.14159265+uFlap.y*(q-.35)*(1.-exp(-q*9.)); }
 vec3 flapAt(vec2 p){ float y=0., z=0., d=p.y/16.; for(int i=0;i<16;i++){ float t=flapAngle((float(i)+.5)*d/uFlap.w); y-=cos(t)*d; z+=sin(t)*d; } float a=flapAngle(p.y/uFlap.w); return vec3(p.x,y+sin(a)*uSkin,z+cos(a)*uSkin+uFlap.z); }`;

/** Cotton paper, with letterpress ink and foil when it has a print */
export function paper({ stock = '#fbfdf5', print = null, size, ink = '#3a1a72', puff = 0, tilt = [0, 0], names = null, side = THREE.FrontSide, grain = 1, flap = null, skin = 0 }) {
 const u = {
  tPrint: { value: print || black }, uSize: { value: new THREE.Vector2(...size) }, uInk: { value: new THREE.Color(ink) }, uPuff: { value: puff }, uTilt: { value: new THREE.Vector2(...tilt) }, uGrain: { value: grain },
  tNames: { value: names }, uNames: { value: new THREE.Vector4(0, 0, 1, 1) }, uWrite: { value: 0 }, uPress: { value: new THREE.Vector4() }, uPressed: { value: 0 }, uBend: { value: 0 }, uFrom: { value: .25 },
 };
 const m = new THREE.MeshStandardMaterial({ color: stock, roughness: .93, metalness: 0, side });
 if (names) m.defines = { ...m.defines, HAND: '' };
 if (print) m.defines = { ...m.defines, PRINT: '' };
 if (flap) { u.uFlap = flap; u.uSkin = { value: skin }; m.defines = { ...m.defines, FLAP: '' }; }
 m.u = u;
 return patch(m, u,
  v => after(after(v, 'common', 'varying vec2 vU; uniform float uBend, uFrom;\n#ifdef FLAP\n' + FLAP + '\n#endif'), 'begin_vertex', 'vU=uv; { float k=max(position.y/17.6+.5-uFrom,0.); transformed.z+=uBend*k*k; }\n#ifdef FLAP\n transformed=flapAt(position.xy);\n#endif')
   .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal=normalize(objectNormal+vec3(0.,-uBend*.114*max(position.y/17.6+.5-uFrom,0.)*objectNormal.z,0.));\n#ifdef FLAP\n { float a=flapAngle(position.y/uFlap.w); objectNormal=vec3(0.,sin(a),cos(a)); }\n#endif'),
  f => {
   f = after(f, 'common', `varying vec2 vU; uniform sampler2D tPrint, tPaper, tNames; uniform vec2 uSize; uniform vec3 uInk; uniform vec4 uNames, uPress; uniform vec2 uTilt; uniform float uPuff, uWrite, uPressed, uGrain;
    float gInk, gFoil, gWet, gMottle;` + RELIEF + `
    float hand(vec2 uv, out float wet){
     wet=0.;
     #ifdef HAND
      vec2 q=(uv-uNames.xy)/uNames.zw; if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) return 0.;
      vec2 n=texture2D(tNames,q).rg; float on=smoothstep(n.g-.001,n.g+.004,uWrite); wet=on*exp(-max(uWrite-n.g,0.)*7.); return n.r*on;
     #else
      return 0.;
     #endif
    }
    float level(vec2 uv){ float w; vec3 p=texture2D(tPrint,uv,.4).rgb; return -(p.r*.55+p.g*.75+p.b*1.5)+hand(uv,w)*(.25+w); }`);
   f = f.replace('#include <map_fragment>', `
    vec2 cm=vU*uSize; vec3 pr=texture2D(tPrint,vU,-.4).rgb; float soft=texture2D(tPrint,vU,2.6).r;
    float grain=texture2D(tPaper,cm*.21).r, cloud=texture2D(tPaper,cm*.037+.3).r;
    float wetv; float pen=hand(vU,wetv);
    gFoil=smoothstep(.25,.75,pr.g); gInk=max(pow(pr.r,.72)*(1.-gFoil),pow(pen,.8)); gWet=wetv*pen; gMottle=cloud;
    diffuseColor.rgb*=(.975+.05*grain)*(1.-pr.b*vec3(.055,.075,.022));
    // ink sits a little unevenly in the cotton and gathers at the edge of each letter
    vec3 inkc=uInk*(.80+.42*grain)*(1.04+.22*(cloud-.5)); inkc*=mix(.86,1.05,smoothstep(.35,.95,soft));
    inkc=mix(inkc,uInk*.62,pen*.8);
    diffuseColor.rgb=mix(diffuseColor.rgb,inkc,gInk*(.95+.05*grain));
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.98,.67,.27),gFoil);`);
   f = after(f, 'roughnessmap_fragment', 'roughnessFactor=mix(roughnessFactor,.66,gInk); roughnessFactor=mix(roughnessFactor,.16,gWet); roughnessFactor=mix(roughnessFactor,.27+.12*(grain-.5),gFoil);');
   f = after(f, 'metalnessmap_fragment', 'metalnessFactor=mix(metalnessFactor,1.,gFoil);');
   f = after(f, 'normal_fragment_maps', `{
     vec2 e=vec2(.0045), g; vec2 pe=e/.21;
     g=vec2(texture2D(tPaper,cm*.21+vec2(e.x,0.)).r-texture2D(tPaper,cm*.21-vec2(e.x,0.)).r, texture2D(tPaper,cm*.21+vec2(0.,e.y)).r-texture2D(tPaper,cm*.21-vec2(0.,e.y)).r)*1.5*uGrain*mix(1.,.35,max(gFoil,gInk));
     #if defined(PRINT) || defined(HAND)
      vec2 t=max(vec2(1.)/vec2(textureSize(tPrint,0)),fwidth(vU)*.75);
      #ifndef PRINT
       t=fwidth(vU);
      #endif
      g+=vec2(level(vU+vec2(t.x,0.))-level(vU-vec2(t.x,0.)), level(vU+vec2(0.,t.y))-level(vU-vec2(0.,t.y)))*.62;
     #endif
     // foil is never perfectly flat
     g+=gFoil*(vec2(texture2D(tPaper,cm*.055+vec2(.03,0.)).r-texture2D(tPaper,cm*.055-vec2(.03,0.)).r, texture2D(tPaper,cm*.055+vec2(0.,.03)).r-texture2D(tPaper,cm*.055-vec2(0.,.03)).r)*.5);
     // a full envelope is slightly rounded
     g-=uPuff*vec2(vU.x-.5,(vU.y-.5)*.7)+uTilt;
     // the pressed button
     if(uPressed>0.){ vec2 pq=(vU-uPress.xy)/max(uPress.zw,vec2(1e-3)), pd=abs(pq-.5)*2.; if(max(pd.x,pd.y)<1.) g+=vec2(pow(pd.x,18.)*sign(pq.x-.5),pow(pd.y,6.)*sign(pq.y-.5))*.8; }
     normal=relief(normal,g,cm);
    }`);
   return f;
  });
}

/** Natural linen tablecloth */
export function linen(tex) {
 const u = { tLinen: { value: tex } }, m = new THREE.MeshStandardMaterial({ color: '#d9d1ec', roughness: .95 });
 return patch(m, u, v => after(after(v, 'common', 'varying vec2 vU;'), 'begin_vertex', 'vU=position.xy;'),
  f => {
   f = after(f, 'common', 'varying vec2 vU; uniform sampler2D tLinen, tPaper;' + RELIEF);
   f = f.replace('#include <map_fragment>', `vec2 lu=vU*.118; float h=texture2D(tLinen,lu).r, slub=texture2D(tPaper,vU*vec2(.02,.031)).r;
    diffuseColor.rgb*=mix(.60,1.13,smoothstep(.08,.78,h))*(.95+.1*slub);`);
   return after(f, 'normal_fragment_maps', `{ vec2 e=vec2(.0022); vec2 g=vec2(texture2D(tLinen,lu+vec2(e.x,0.)).r-texture2D(tLinen,lu-vec2(e.x,0.)).r, texture2D(tLinen,lu+vec2(0.,e.y)).r-texture2D(tLinen,lu-vec2(0.,e.y)).r)*.75; normal=relief(normal,g,vU); }`);
  });
}

/** Metallic sealing wax: the relief comes from the normal map, red/green, with occlusion in blue */
export function wax(map, height) {
 const m = new THREE.MeshStandardMaterial({ map, color: '#edc070', roughness: .34, metalness: .9, envMapIntensity: 1.55, displacementMap: height, displacementScale: .46, alphaTest: .5, shadowSide: THREE.DoubleSide });
 m.alphaToCoverage = true;
 return patch(m, { tWax: { value: map } }, v => after(after(v, 'common', 'varying vec2 vU;'), 'begin_vertex', 'vU=uv;'),
  f => {
   f = after(f, 'common', 'varying vec2 vU; uniform sampler2D tWax, tPaper; vec4 wx;' + RELIEF);
   f = f.replace('#include <map_fragment>', 'wx=texture2D(tWax,vU); diffuseColor.a=wx.a; diffuseColor.rgb*=mix(vec3(.42,.27,.15),vec3(1.),smoothstep(0.,.9,wx.b))*(.9+.2*texture2D(tPaper,vU*.8).r);');
   f = f.replace('#include <alphatest_fragment>', 'diffuseColor.a=smoothstep(.5-fwidth(wx.a),.5+fwidth(wx.a),wx.a); if(diffuseColor.a<.02) discard;');
   f = after(f, 'roughnessmap_fragment', 'roughnessFactor+=.22*(texture2D(tPaper,vU*1.7).r-.5);');
   f = after(f, 'normal_fragment_maps', '{ vec2 q=wx.xy*2.-1.; normal=relief(normal,-1.25*q/max(sqrt(1.-dot(q,q)),.3)+.35*vec2(texture2D(tPaper,vU*.6).r-.5,texture2D(tPaper,vU.yx*.6+.4).r-.5),vU); }');
   return f.replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular*=wx.b; reflectedLight.indirectDiffuse*=wx.b;');
  });
}

/** Rendered flowers, relit by the scene so shadows and leaf shade fall on them too */
export function plate(map) {
 const m = new THREE.MeshStandardMaterial({ map, roughness: 1, transparent: true, alphaTest: .06, depthWrite: false, shadowSide: THREE.DoubleSide });
 return patch(m, {}, v => v, f => f);
}

/** The room the metal reflects: a bright window, a paler wall, a warm corner */
export function room(renderer) {
 const s = new THREE.Scene();
 s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 48), new THREE.ShaderMaterial({ side: THREE.BackSide,
  vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 d;
   float bar(float x,float a,float b,float s){ return smoothstep(a-s,a+s,x)*(1.-smoothstep(b-s,b+s,x)); }
   void main(){ vec3 n=normalize(d); vec2 p=n.xy/max(n.z+1.,.2)*2.; float q=dot(p,vec2(.80,-.60)), r=dot(p,vec2(.60,.80));
    vec3 c=mix(vec3(.42,.38,.50),vec3(.86,.82,.95),smoothstep(-.7,.9,n.z));
    c*=mix(.62,1.,smoothstep(-.9,.6,n.y));
    c+=vec3(1.,.97,.92)*2.3*bar(q,-.30,-.05,.05)*(1.-.85*bar(r,-.02,.02,.012));   // the window, with a glazing bar
    c+=vec3(1.,.96,.90)*1.5*bar(q,.17,.27,.035);
    c+=vec3(1.,.97,.93)*3.0*bar(q,-1.25,-.62,.08)*bar(r,-.6,.75,.1);
    c-=vec3(.42,.42,.40)*bar(q,-.02,.13,.04)*step(0.,n.z);
    c+=vec3(1.,.72,.42)*.5*smoothstep(.55,1.,dot(n,normalize(vec3(.8,-.5,.25))));
    gl_FragColor=vec4(max(c,.03),1.); }` })));
 const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0, .1, 50).texture; g.dispose(); return t;
}

/** shadow pass for a card whose top edge is being lifted */
export function bentDepth(uBend, uFrom) {
 const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
 m.onBeforeCompile = s => { s.uniforms.uBend = uBend; s.uniforms.uFrom = uFrom; s.vertexShader = after(after(s.vertexShader, 'common', 'uniform float uBend, uFrom;'), 'begin_vertex', '{ float k=max(position.y/17.6+.5-uFrom,0.); transformed.z+=uBend*k*k; }').replace('#include <uv_vertex>', ''); };
 return m;
}

/** shadow pass for the flap */
export function flapDepth(flap, skin) {
 const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
 m.onBeforeCompile = s => { s.uniforms.uFlap = flap; s.uniforms.uSkin = { value: skin }; s.vertexShader = after(after(s.vertexShader, 'common', FLAP), 'begin_vertex', 'transformed=flapAt(position.xy);'); };
 return m;
}
