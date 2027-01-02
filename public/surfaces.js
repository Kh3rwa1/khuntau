import {weekAt,seasonIndex} from './season-cycle.js';
// Shared by the Lambert and Standard materials, including a mid-game quality change.
// A small periodic noise tile supplies patches of grass, leaf clusters and two slopes
// for water. Use a private seed so painting the world never advances the game RNG.
export function surfaceKit(T) {
  const size = 128, pixels = new Uint8Array(size * size * 4);
  let seed = 713;
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  function octave(n) {
    const grid = Float32Array.from({length: n*n}, random);
    const at = (x, y) => grid[(y % n)*n + x % n];
    const mix = (a, b, t) => a + (b-a)*t*t*(3-2*t);
    return (x, y) => {
      x *= n/size; y *= n/size;
      const i = Math.floor(x), j = Math.floor(y);
      return mix(mix(at(i,j),at(i+1,j),x-i),mix(at(i,j+1),at(i+1,j+1),x-i),y-j);
    };
  }
  const [a,b,c,d] = [8,16,32,64].map(octave);
  for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
    const i = 4*(y*size+x);
    pixels[i] = 255*(.59*a(x,y)+.27*b(x,y)+.14*d(x,y));
    pixels[i+1] = 255*(.62*b(y,x)+.38*c(x,y));
    pixels[i+2] = 255*(.64*c(y,x)+.36*d(x,y));
    pixels[i+3] = 255;
  }
  const tile = new T.DataTexture(pixels,size,size);
  tile.wrapS = tile.wrapT = T.RepeatWrapping;
  tile.generateMipmaps = true;
  tile.minFilter = T.LinearMipmapLinearFilter; tile.magFilter = T.LinearFilter;
  tile.needsUpdate = true;
  const flow={value:0}, wind={value:new T.Vector4(1,0,.7,0)};
  const track={value:new T.Vector4(9999,9999,9999,9999)}, steps={value:Array.from({length:6},()=>new T.Vector4(0,0,0,0))};
  const climate={value:new T.Vector4()}; // xy cloud drift, z wetness, w village season
  let next=0;
  function landStep(foot,yaw) {
    steps.value[next].set(foot.x,foot.z,yaw,1);
    next=(next+1)%steps.value.length;
  }
  // xy is the point of contact, zw lags behind it. Reset across teleports.
  function tick(dt,weather,p) {
    flow.value+=dt;
    const w=wind.value, x=weather.windX??1.6, z=weather.windZ??.45;
    const speed=Math.hypot(x,z), wet=weather.rain||0, k=1-Math.exp(-3*dt);
    const heading=Math.atan2(z,x)-Math.atan2(w.y,w.x);
    const a=Math.atan2(w.y,w.x)+k*Math.atan2(Math.sin(heading),Math.cos(heading));
    w.set(Math.cos(a),Math.sin(a),w.z+k*(Math.min(1.8,.38+speed*.19+wet*.62)-w.z),wet);
    const sky=climate.value;
    sky.w=seasonIndex(weekAt());
    sky.x+=dt*w.x*w.z*.015; sky.y+=dt*w.y*w.z*.015;
    sky.z=weather.wet??wet;
    const t=track.value;
    if (p) {
      if (Math.hypot(p.x-t.x,p.z-t.y)>1.1 || t.x>5000) t.set(p.x,p.z,p.x,p.z);
      t.x=p.x; t.y=p.z;
      const follow=1-Math.exp(-5*dt);
      t.z+=follow*(p.x-t.z); t.w+=follow*(p.z-t.w);
    } else t.set(9999,9999,9999,9999);
    for (const mark of steps.value) mark.w=p?Math.max(0,mark.w-dt/(1.9+sky.z*6)):0;
  }
  return { grain: {value:tile}, barkTex:{value:tile}, barkOn:{value:0}, turf:{value:tile}, cover: {value:null}, flow, wind, track, steps, climate, tick, landStep };
}

// One static contact map instead of another shadow pass. The outer white margin
// clamps to full light beyond the home village, including the two travel maps.
export function villageCover(T, houses, props, sun) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d');
  c.fillStyle = 'white'; c.fillRect(0,0,1024,1024);
  c.translate(512,512); c.scale(8,8);
  function patch(x,z,w,d,angle,strength) {
    c.save(); c.translate(x,z); c.rotate(angle); c.scale(w,d);
    const g = c.createRadialGradient(0,0,.28,0,0,1);
    g.addColorStop(0,'black'); g.addColorStop(1,'transparent');
    c.fillStyle = g; c.globalAlpha = strength; c.fillRect(-1,-1,2,2); c.restore();
  }
  for (const h of houses) {
    patch(h.x,h.z,h.w*.86,h.d*.9,-h.rot,.88);
    for (let i=1;i<=4;i++) {
      patch(h.x-sun.x*i,h.z-sun.z*i,h.w*.74,h.d*.77,-h.rot,.32);
    }
  }
  for (const p of props) {
    patch(p.x,p.z,p.r*1.9,p.r*1.65,0,.76);
    if (!p.cr) continue;
    const x=p.x-sun.x*p.cy, z=p.z-sun.z*p.cy;
    patch((x+p.x)/2,(z+p.z)/2,p.cy*.7,.45,Math.atan2(-sun.z,-sun.x),.6);
    patch(x,z,p.cr*1.95,p.cr*1.55,.8,.62);
    for (let i=0; i<8; i++) patch(x+Math.cos(i*2.4)*2,z+Math.sin(i*2.4)*2,1.6,1.2,i,.29);
  }
  const tex = new T.CanvasTexture(canvas);
  tex.flipY = false;
  return tex;
}

// The hills round the land: one band of ground, not a row of domes. A near range with gaps in it and a farther, higher
// one behind, so ridges overlap and grow paler. Spurs and gullies run down to the plain; the crest is as rough as a
// line of sal. Positions come from noise in the plane, so the ring closes without a seam.
// Since 30 Dec the hills are the only edge of the land: they close round the home village in the south, run along both
// sides of the valley past the River village, and close again behind the Hill village (narrower and taller there). Every
// spoke starts on the valley's middle line (x = 0, z from 0 to VALLEY) and points at the hills.
export const VALLEY=-840;
export function hillRange(T, quality, s) {
  const ARC=[108,160,210][quality], GAP=[5.6,4.7,4][quality], J=[11,15,18][quality], R0=101, R1=158, SIDE=Math.round(-VALLEY/GAP);
  const A=2*(ARC+SIDE);
  const pos=new Float32Array((A+1)*(J+1)*3), uv=new Float32Array((A+1)*(J+1)*2);
  const hash=(x,y)=>{const v=Math.sin(x*127.1+y*311.7+s)*43758.5453;return v-Math.floor(v);};
  const noise=(x,y)=>{
    const i=Math.floor(x), j=Math.floor(y); let u=x-i, v=y-j; u*=u*(3-2*u); v*=v*(3-2*v);
    const a=hash(i,j), b=hash(i+1,j), c=hash(i,j+1), d=hash(i+1,j+1);
    return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
  };
  const ease=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x);};
  // spoke i: where it starts on the middle line, which way it points, and how far the hills have closed in (0 to 1)
  const spoke=i=>{
    i=(i%A+A)%A;
    let z=0, a=0;
    if(i<=ARC)a=Math.PI*i/ARC;
    else if(i<ARC+SIDE){a=Math.PI;z=VALLEY*(i-ARC)/SIDE;}
    else if(i<=2*ARC+SIDE){a=Math.PI*(1+(i-ARC-SIDE)/ARC);z=VALLEY;}
    else z=VALLEY*(A-i)/SIDE;
    return {z,c:Math.cos(a),d:Math.sin(a),k:ease(-VALLEY-240,-VALLEY-80,-z)};
  };
  const height=({z:z0,c:cx,d:dz,k},r)=>{
    const c=cx, d=dz+z0/120, x=cx*r, z=z0+dz*r;   // round the home village the same hills as before
    const near=ease(.3,.8,.68*noise(c*2.3+9,d*2.3)+.32*noise(c*6.1,d*6.1+5));
    const far=.55*noise(c*2.9+31,d*2.9+4)+.45*noise(c*7.3+2,d*7.3);
    const bend=9*(noise(c*3.7+17,d*3.7)-.5);
    const spur=Math.abs(2*noise(c*17,d*17+r*.012)-1), fine=noise(x*.14,z*.14);
    // slopes fall away on both sides of each crest; a spur reaches farther out than the gully beside it
    const fall=(at,w)=>{const t=Math.max(0,1-Math.abs(r-at-bend)/(w*(1.16-.42*spur)));return t*t*(1.9-.9*t);};
    const h=Math.max((1.5+14.5*near)*fall(120,20),(7+17*far)*fall(149,27));
    return (h*(.84+.3*fine-.16*spur*(1-Math.min(1,h/14)))-.9)*(1+.35*k)+3*k*ease(0,3,h);
  };
  const quads=[], shrink=new Float32Array(A+1); let run=0, px=0, pz=0;
  for(let i=0,n=0,m=0;i<=A;i++) {
    const q=spoke(i), near=1-.2*q.k; let along=0, y0=0;
    { const x=q.c*120, z=q.z+q.d*120; if(i)run+=Math.hypot(x-px,z-pz); px=x; pz=z; }
    shrink[i]=near;
    for(let j=0;j<=J;j++) {
      const r=R0+(R1-R0)*j/J, y=j?height(q,r)+(hash(i%A,j)-.5)*.75:Math.min(-.6,height(q,r));
      if(j)along+=Math.hypot((R1-R0)/J,y-y0);
      y0=y; pos[n++]=q.c*r*near; pos[n++]=y; pos[n++]=q.z+q.d*r*near;
      uv[m++]=run; uv[m++]=along/36;
    }
    if(i<A)quads.push([i,q.z+q.d*125]);
  }
  for(let i=0,turn=Math.round(run/37)/run;i<uv.length;i+=2)uv[i]*=turn;   // whole turns of the picture, so it meets itself
  // the whole valley is one mesh; its strips are kept from south to north, so the part near you is one run of triangles
  quads.sort((a,b)=>b[1]-a[1]);
  const idx=[];
  for(const [i] of quads)for(let j=0;j<J;j++){const p=i*(J+1)+j,q=p+J+1;idx.push(p,q,p+1,q,q+1,p+1);}
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3)); g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setIndex(idx); g.computeVertexNormals();
  const nor=g.attributes.normal, last=A*(J+1);   // the first and last spoke are the same line: one normal
  for(let j=0;j<=J;j++) {
    const v=new T.Vector3().fromBufferAttribute(nor,j).add(new T.Vector3().fromBufferAttribute(nor,last+j)).normalize();
    nor.setXYZ(j,v.x,v.y,v.z); nor.setXYZ(last+j,v.x,v.y,v.z);
  }
  g.userData.land={
    // how high the hills stand at a spot, read off the very ground that is drawn (-1 in the open valley)
    height(x,z){
      if(z<=0 && z>=VALLEY && Math.abs(x)<78)return -1;
      const z0=Math.min(0,Math.max(VALLEY,z)), d=Math.hypot(x,z-z0);
      let a=Math.atan2(z-z0,x), i; if(a<0)a+=2*Math.PI;
      if(z>=0)i=ARC*Math.min(a,Math.PI)/Math.PI;
      else if(z<VALLEY)i=ARC+SIDE+ARC*(Math.max(a,Math.PI)-Math.PI)/Math.PI;
      else i=x<0?ARC+SIDE*z/VALLEY:A-SIDE*z/VALLEY;
      const n=Math.min(A-1,Math.floor(i)), t=i-n, r=(d/(shrink[n]+(shrink[n+1]-shrink[n])*t)-R0)/(R1-R0)*J;
      if(r<=0)return -1;
      const j=Math.min(J-1,Math.floor(r)), u=Math.min(1,r-j), y=(p,q)=>pos[(p*(J+1)+q)*3+1];
      return t+u<=1?y(n,j)+(y(n+1,j)-y(n,j))*t+(y(n,j+1)-y(n,j))*u:y(n+1,j+1)+(y(n,j+1)-y(n+1,j+1))*(1-t)+(y(n+1,j)-y(n+1,j+1))*(1-u);   // the two triangles of this square
    },
    // Keep a walker, a wheel or a ball at the foot of the slope: whoever stands higher on it than `top` is put back
    // straight downhill, so you slide along the hill. True when it was needed.
    keep(p,top=.12){
      let h=this.height(p.x,p.z);
      if(h<=top)return false;
      for(let n=0;n<6 && h>top;n++){
        const e=.3, gx=(this.height(p.x+e,p.z)-this.height(p.x-e,p.z))/(2*e), gz=(this.height(p.x,p.z+e)-this.height(p.x,p.z-e))/(2*e), g2=gx*gx+gz*gz;
        if(g2<1e-4)break;
        const k=Math.min((h-top+.004)/g2,.8/Math.sqrt(g2));
        p.x-=gx*k;p.z-=gz*k;h=this.height(p.x,p.z);
      }
      for(let n=0;n<200 && h>top+.05;n++){   // far inside a hill (never on foot): back toward the middle of the valley
        const z0=Math.min(0,Math.max(VALLEY,p.z)), d=Math.hypot(p.x,p.z-z0)||1;
        p.x-=p.x/d*.5;p.z-=(p.z-z0)/d*.5;h=this.height(p.x,p.z);
      }
      return true;
    },
    // draw only the strips near z
    show(z,far=250){
      let a=0, b=quads.length;
      while(a<b && quads[a][1]>z+far)a++;
      while(b>a && quads[b-1][1]<z-far)b--;
      g.setDrawRange(a*J*6,(b-a)*J*6);
    }
  };
  g.userData.land.show(0);
  return g;
}

const land = `
  vec3 terrain = texture2D(grain, vPlace.xz*.026).rgb;
  float seed = texture2D(grain, vPlace.zx*.19).g;
  float dry = smoothstep(.28,.73,terrain.r*.7 + terrain.g*.15 + seed*.15);
  float shade = texture2D(cover, .5+vPlace.xz/128.).r;
  // Light shifts through the leaves only where the baked canopy casts shade.
  shade += (1.-shade)*.43*smoothstep(.38,.76,texture2D(grain,vPlace.xz*.33-breeze.xy*flow*.074).g);
  shade = mix(1.,shade,1.-.62*skyCycle.z);
  outgoingLight *= mix(vec3(.25,.34,.41),vec3(1.),shade);
  outgoingLight *= .78 + terrain.b*.32 + seed*.18;
  vec2 nearWalker=vPlace.xz-track.xy;
  if (dot(nearWalker,nearWalker)<100.) {
    for (int i=0;i<6;i++) {
      vec4 stepAt=steps[i];
      vec2 d=vPlace.xz-stepAt.xy;
      if (stepAt.w>0. && dot(d,d)<.08) {
        vec2 dir=vec2(sin(stepAt.z),cos(stepAt.z));
        vec2 sole=vec2(dot(d,vec2(dir.y,-dir.x)),dot(d,dir)-.047)*vec2(11.,6.2);
        vec2 heel=(sole+vec2(0.,.64))*vec2(1.38,2.45);
        vec2 toe=(sole-vec2(0.,.34))*vec2(1.,1.42);
        float edge=min(dot(heel,heel),dot(toe,toe))+.21*seed;
        float mud=(1.-smoothstep(.58,1.1,edge))*(.32+.48*climate.z);
        outgoingLight*=1.-mud*stepAt.w;
      }
    }
  }
`;
// World space keeps the penumbra continuous across trees and road tiles.
const drifting = `
  float bank=texture2D(grain,vPlace.xz*.008-climate.xy).r;
  float dim=smoothstep(.38,.68,bank)*(.22+.16*skyCycle.z)*(1.-skyCycle.x);
  outgoingLight*=1.-dim*vec3(1.,.86,.52);
`;
const sheen = `
  if (climate.z>.02) {
    float pools=smoothstep(.48,.57,terrain.g*.74+seed*.26)*smoothstep(.28,.82,climate.z);
    float edge=1.-clamp(normalize(cameraPosition-vPlace).y,0.,1.);
    outgoingLight*=1.-.29*climate.z;
    vec3 reflection=mix(vec3(.39,.62,.82),vec3(.95,.46,.24),skyCycle.y);
    outgoingLight=mix(outgoingLight,reflection*(1.-.87*skyCycle.x),pools*(.16+.53*edge*edge));
  }
`;
const SEASON = `(climate.w<.5 ? vec3(.95,1.03,1.1) : climate.w<1.5 ? vec3(1.66,.85,.61) : climate.w<2.5 ? vec3(.6,1.16,.84) : vec3(1.92,1.09,.46))`;
// The sal forest on the hills keeps more of its green than the land under it.
const FOREST = `(climate.w<.5 ? vec3(1.) : climate.w<1.5 ? vec3(1.6,.95,.66) : climate.w<2.5 ? vec3(.72,1.1,.82) : vec3(1.42,1.05,.62))`;
const season = `
  // Cool sage, parched grass, rain-green leaves, ripe gold.
  outgoingLight*=${SEASON};
`;
// The painted paddy is ripe already: the harvest tint above turned it orange. It keeps its own gold, bleaches in the dry months and is green in the rains.
const ripe = `
  outgoingLight*=climate.w<.5 ? vec3(1.,1.02,.95) :
    climate.w<1.5 ? vec3(1.16,1.06,.92) :
    climate.w<2.5 ? vec3(.5,1.12,.6) : vec3(1.13,1.12,.74);
`;
// Standing water in monsoon paddies, dry stubble after the rains. Keep the
// field atlas and the sickle's cut/uncut texture coordinates untouched.
const paddies = `
  if(climate.w>1.5 && climate.w<2.5) {
    float low=smoothstep(.34,.67,terrain.g*.68+seed*.32);
    vec3 reflection=vec3(.18,.37,.42)*(1.-.87*skyCycle.x)*shade;
    outgoingLight=mix(outgoingLight*vec3(.57,1.18,.75),reflection,.19+.53*low);
  } else {
    outgoingLight*=climate.w<.5 ? vec3(.95,1.,1.32) :
      climate.w<1.5 ? vec3(1.03,.82,.7) : vec3(1.28,1.09,.66);
  }
`;
// A plot has no ruler-straight side: the soil crumbles into the grass, darker and damp where the bund rises.
const crumble = `
  vec2 inward=min(vSides.xz,vSides.yw);
  float rim=1.-length(max(1.-inward,0.))+max(min(inward.x,inward.y)-1.,0.);
  rim-=.1+1.15*(texture2D(grain,vPlace.xz*.075).r-.3)+.75*(texture2D(grain,vPlace.zx*.43).g-.5);
  outgoingLight*=mix(vec3(.5,.52,.44),vec3(1.),smoothstep(-.05,.55,rim));
  diffuseColor.a*=smoothstep(-.04,.1,rim+.5*(texture2D(grain,vPlace.xz*1.7).b-.5));
`;
const grass = `
  outgoingLight *= mix(vec3(.66,1.02,.8),vec3(1.55,1.23,.87),dry);
`;
const crown = `
  // Bark and a thick layer of leaves (nb/bark.webp) laid on from the two sides, in world space: no UVs needed.
  float wood = step(diffuseColor.g,diffuseColor.r), scale = mix(.55,.62,wood);
  vec3 flat3 = abs(cross(dFdx(vPlace),dFdy(vPlace)));
  float side = smoothstep(.3,.7,flat3.x/(flat3.x+flat3.z+1e-7));
  vec2 skin2 = mix(texture2D(barkTex,vPlace.xy*scale).rg,texture2D(barkTex,vPlace.zy*scale+.37).rg,side);
  if (wood>.5) outgoingLight *= mix(vec3(1.),vec3(1.02,1.3,1.5)*pow(2.*skin2.r,1.35),barkOn);
  if (vPlace.y>.05 && wood<.5) { // crowns, and the bushes of the open land
    ${season}
    outgoingLight *= mix(1.,.12+2.3*pow(skin2.g,1.6),barkOn);
    vec3 leaf = texture2D(grain,(vPlace.xz + vPlace.y*vec2(.57,1.))*.22).rgb;
    vec3 fleck = texture2D(grain,vec2(vPlace.x-vPlace.z,vPlace.y)*.53).rgb;
    float light = smoothstep(.31,.68,dot(leaf+fleck,vec3(.14,.15,.21)));
    outgoingLight *= mix(vec3(.46,.64,.86),vec3(1.95,1.62,.87),light);
    outgoingLight += diffuseColor.rgb*vec3(.13,.19,.21)*(1.-.8*skyCycle.x);
  }
`;
// Hills. From across the valley: a sal forest seen from the air (nb/hills.webp). You can walk up to them (since 30 Dec), and from
// there that picture is a smear: a crown in it is half a metre wide. So where you are close (`close2`, hillWood's trees stand
// there by then) the slope is the valley's own ground: the same grass, in the same places, so there is no line at the foot.
// What changes slowly over the land (the stands of the forest, the drifting shade of the clouds) is read at the corners of the
// mesh (hillSlow), so a pixel still costs six picture reads, as many as before. (Reading each picture only where it shows, inside
// an `if` with its size given by hand, was tried: four times slower.)
const hillSlow = `
  vSlow = vec2(textureLod(grain,transformed.xz*.011,0.).g,textureLod(grain,transformed.xz*.008-climate.xy,0.).r);
`;
const hillMap = `
  float reach = length(cameraPosition-vPlace), close2 = 1.-smoothstep(TREES*.42,TREES*.95,reach);
  vec3 soil = texture2D(turf,vec2(vPlace.x,-vPlace.z)*.1).rgb*mix(1.,.5+texture2D(grain,vPlace.zx*1.7+vPlace.y).b,1.-smoothstep(5.,24.,reach));
  diffuseColor.rgb *= mix(texture2D(map,vMapUv).rgb,soil,close2);
`;
const hills = `
  // Sal forest: broad stands of different green, crowns that catch the low sun, pale mist lying at the foot.
  vec3 terrain = texture2D(grain,vPlace.xz*.026).rgb; float seed = texture2D(grain,vPlace.zx*.19).g;
  vec3 wood = mix(vec3(.66,1.12,.6),vec3(1.62,1.68,.8),smoothstep(.3,.7,vSlow.x))*${FOREST};
  float crowns = .5+1.05*texture2D(grain,vec2(vPlace.x-vPlace.z,vPlace.y*1.7)*.043).r;
  // the ground between the trees: at the foot coloured like the land (see land, grass, season and drifting above), higher up green undergrowth in their shade
  vec3 floor2 = (.78+terrain.b*.32+seed*.18)*mix(vec3(.66,1.02,.8),vec3(1.55,1.23,.87),smoothstep(.28,.73,terrain.r*.7+terrain.g*.15+seed*.15))*${SEASON};
  floor2 = mix(floor2,wood*(.52+.5*seed),smoothstep(.7,4.4,vPlace.y+3.4*(terrain.r-.5)+1.6*(seed-.5)));
  floor2 *= 1.-smoothstep(.38,.68,vSlow.y)*(.22+.16*skyCycle.z)*(1.-skyCycle.x)*vec3(1.,.86,.52);
  outgoingLight *= mix(wood*crowns,floor2,close2);
  float away = smoothstep(.95,1.55,vMapUv.y) /* how far up the ring: the second range is the bluer one, wherever you stand */, foot = 1.-smoothstep(0.,7.,vPlace.y);
  outgoingLight = mix(outgoingLight,vec3(.25,.36,.42)*(1.-.88*skyCycle.x),(.04+.1*foot)*(1.-close2)+.5*away);
`;
// How far from your eye the trees on the slopes are drawn, by quality. They grow out of the painted forest over the last quarter.
export const WOOD=[50,68,88];

// Displace in world axes, even on blades and leaf cards with random yaw.
// Trunks, cut stubble and the roots of each blade stay put. Keep this in
// shade() so the phone's Standard -> Lambert switch retains the motion.
function foliage(sh,fx,u) {
  const blades=fx.plant==='grass'||fx.plant==='paddy';
  Object.assign(sh.uniforms,{gWind:u.flow,breeze:u.wind,track:u.track,steps:u.steps});
  if (fx.plant==='grass') sh.fragmentShader=sh.fragmentShader.replace('#include <normal_fragment_begin>',
    '#include <normal_fragment_begin>\n normal *= faceDirection;');
  const setup=blades ? `
    float up=clamp((length(instanceMatrix[1].xyz) / length(instanceMatrix[0].xyz)-.35)*4.,0.,1.);
    float tip=clamp(position.y*position.y*${fx.plant==='grass'?'5.':'1.5'},0.,1.)*up;
    // Only upright stems grow. Leave fallen grass and cut sheaves alone.
    float height=climate.w<.5 ? .82 : climate.w<1.5 ? .62 : climate.w<2.5 ? 1.23 : 1.04;
    transformed.y*=mix(1.,height,up);
    vec2 at=instanceMatrix[3].xz;
  ` : fx.plant==='bank' ? `
    vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
    float tip=step(.38,wp.y)*smoothstep(.2,1.4,wp.y);
    vec2 at=wp.xz;
  ` : fx.slope ? `
    // a whole tree is one instance: it sways as one, and grows out of the painted forest as you come nearer
    transformed*=1.-smoothstep(${(.76*fx.slope).toFixed(1)},${fx.slope.toFixed(1)},distance(instanceMatrix[3].xz,cameraPosition.xz));
    vec3 wp=instanceMatrix[3].xyz;
    float tip=${fx.crown?'step(color.r,color.g)*':''}smoothstep(1.4,5.,transformed.y);
    vec2 at=wp.xz;
  ` : fx.crown ? `
    vec3 wp=(modelMatrix*vec4(transformed,1.)).xyz;
    float tip=step(color.r,color.g)*smoothstep(1.8,5.5,wp.y);
    vec2 at=wp.xz;
  ` : `
    vec3 wp=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;
    float tip=smoothstep(1.8,5.5,wp.y);
    vec2 at=wp.xz;
  `;
  const brush=blades ? `
    vec2 tail=track.zw-track.xy, d=at-track.xy;
    if (dot(d,d)<16.) {
      float lag=clamp(dot(d,tail)/max(.01,dot(tail,tail)),0.,1.);
      d-=lag*tail;
      float press=(1.-smoothstep(.1,.92,length(d)))*(1.-.52*lag);
      for(int i=0;i<6;i++) {
        vec2 foot=at-steps[i].xy;
        float bend=(1.-smoothstep(.015,.16,dot(foot,foot)))*steps[i].w;
        press=max(press,bend);
        offset+=foot*bend*.48;
      }
      offset+=press*(d*.58-tail*.11);
      transformed.y*=1.-press*.5*up;
    }
  ` : '';
  sh.vertexShader='uniform vec4 climate; uniform float gWind; uniform vec4 breeze, track, steps[6];\n#ifdef USE_FOG\n uniform float fogFar;\n#endif\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
  {
    ${setup}
    float ph=dot(at,breeze.xy);
    float gust=.48+.38*sin(gWind*1.52-ph*.46)+.14*sin(gWind*3.17-ph*.83+at.y*.37);
    vec2 offset=breeze.z*(breeze.xy*gust*${blades?'.135':'.21'}+
      vec2(-breeze.y,breeze.x)*.046*sin(gWind*2.3-at.x*.9));
    ${brush}
    vec3 delta=vec3(offset.x,0.,offset.y)*tip;
    ${blades||fx.plant==='bank'||fx.slope?'':`// A tree comes up out of the mist: flat on the ground where the haze is complete, whole a few steps nearer. So a
    // stretch of the valley can be left out beyond that line (awayHide in index.html) and nothing is seen to appear.
    #ifdef USE_FOG
      delta.y-=max(0.,wp.y)*smoothstep(.86,1.,-(viewMatrix*vec4(wp,1.)).z/fogFar);
    #endif`}
    #ifdef USE_INSTANCING
      transformed+=vec3(dot(delta,instanceMatrix[0].xyz),dot(delta,instanceMatrix[1].xyz),dot(delta,instanceMatrix[2].xyz))
        /max(.001,dot(instanceMatrix[0].xyz,instanceMatrix[0].xyz));
    #else
      transformed+=delta;
    #endif
  }`);
}

// A leopard's rosettes, worked out at every dot from where it lies on the animal at rest: a jittered point in each cube of
// a grid is the middle of one, a broken ring of black blots round a darker patch. So nothing stretches or swirls at the
// snout, and there are no seams. `fleck`: cells to the metre, how strong, how solid (head and legs have plain spots).
function pelt(sh) {
  sh.vertexShader='attribute vec3 rest, fleck; varying vec3 vRest, vFleck;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vRest=rest; vFleck=fleck;');
  sh.fragmentShader='varying vec3 vRest, vFleck;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
  {
    vec3 q=vRest*vFleck.x+vec3(7.3,3.1,11.7), id=floor(q), f=q-id, to=sign(f-.5), off=vec3(0.), h=vec3(0.);
    float best=9., blur=clamp(length(fwidth(q))*.4,.02,.22);
    for(int i=0;i<8;i++){
      vec3 c=id+to*vec3(float(i/4),float((i/2)-(i/4)*2),float(i-(i/2)*2));
      vec3 r=fract(sin(vec3(dot(c,vec3(12.99,78.23,37.72)),dot(c,vec3(39.35,11.14,83.16)),dot(c,vec3(73.16,52.24,9.15))))*4375.85);
      vec3 o=q-c-.5-(r-.5)*.62; float d=dot(o,o);
      if(d<best){best=d;off=o;h=r;}
    }
    float r=sqrt(best), lump=sin(dot(off,(h-.5)*21.)+h.x*6.3)*.5+.5;
    float ring=(1.-smoothstep(.085,.115+blur,abs(r-.34+.04*sin(dot(off,h*13.)))))*smoothstep(.16,.3+blur,lump);
    float spot=1.-smoothstep(.29+.1*h.y,.33+.1*h.y+blur,r*(1.+.25*lump));
    float ink=mix(ring,spot,step(.5,vFleck.z+(h.z-.5)*.7));
    float patchy=(1.-smoothstep(.2,.3+blur,r))*(1.-vFleck.z);
    diffuseColor.rgb*=mix(vec3(1.),vec3(.66,.5,.36),patchy*vFleck.y);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.011,.007,.005),ink*vFleck.y*.95);
  }`);
}

export function paintSurface(sh, fx, u, sky) {
  if (fx.pelt) pelt(sh);
  if (fx.plant || fx.crown) foliage(sh,fx,u);
  if (!(fx.land || fx.plant || fx.crown || fx.hills || fx.water || fx.room || fx.rim || fx.outside)) return;
  sh.uniforms.skyCycle = sky.skyCycle;
  let declarations = 'uniform vec4 skyCycle;\n', body = '';
  if (fx.land || fx.crown || fx.hills || fx.water) {
    sh.uniforms.grain = u.grain;
    declarations += 'uniform sampler2D grain;\n';
  }
  if (fx.land || fx.plant || fx.crown || fx.hills) {
    sh.uniforms.climate=u.climate;
    declarations+='uniform vec4 climate;\n';
  }
  if (fx.plant) body=fx.plant==='paddy'?ripe:fx.slope?`outgoingLight*=${FOREST};`:season;
  if (fx.land) {
    Object.assign(sh.uniforms,{cover:u.cover,flow:u.flow,breeze:u.wind,track:u.track,steps:u.steps});
    declarations += 'uniform float flow; uniform vec4 breeze,track,steps[6];\n';
    declarations += 'uniform sampler2D cover;\n';
    const ground=fx.land==='grass'?grass+season:fx.land==='field'?paddies+sheen:sheen;
    body=land+ground+drifting;
    if (fx.land==='field') {
      body+=crumble; declarations+='varying vec4 vSides;\n';
      sh.vertexShader='attribute vec4 sides; varying vec4 vSides;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vSides=sides;');
    }
  }
  if (fx.crown) {
    Object.assign(sh.uniforms,{barkTex:u.barkTex,barkOn:u.barkOn});
    declarations += 'uniform sampler2D barkTex; uniform float barkOn;\n';
    body = fx.slope?`outgoingLight*=mix(vec3(1.),1.25*${FOREST},step(diffuseColor.r,diffuseColor.g));`:crown+drifting;   // slope: only the shade between the leaves of its coat
  }
  if (fx.hills) {
    body = hills;
    sh.uniforms.turf=u.turf; declarations+='uniform sampler2D turf; varying vec2 vSlow;\n';
    sh.vertexShader='uniform sampler2D grain; uniform vec4 climate; varying vec2 vSlow;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>'+hillSlow);
    // the light turns from the flat ground into the slope over the first step, so the foot has no crease
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',hillMap.replace(/TREES/g,fx.hills.toFixed(1)))
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\n normal=normalize(mix(mat3(viewMatrix)*vec3(0.,1.,0.),normal,smoothstep(-.1,1.7,vPlace.y)));');
    // far enough to be all haze by the land's own fog: keep some of the forest (its foot lies in the mist), unless the weather closes in
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>',`#ifdef USE_FOG
      gl_FragColor.rgb = mix(gl_FragColor.rgb,fogColor,smoothstep(fogNear,fogFar,vFogDepth)*mix(1.,.6,smoothstep(80.,150.,fogFar)*smoothstep(-1.,5.+.06*max(0.,vFogDepth-90.),vPlace.y)));
    #endif`);
  }
  if (fx.outside) body = outside;
  if (fx.room || fx.rim) body = room;
  if (fx.water) {
    const {sun,pano,panoK,trees,treesK} = sky;
    Object.assign(sh.uniforms,{sun,pano,panoK,trees,treesK,flow:u.flow,breeze:u.wind});
    declarations += 'uniform vec3 sun; uniform sampler2D pano, trees; uniform float flow, panoK, treesK; uniform vec4 breeze;\n';
    body = water;
    if (fx.water==='river') {
      body = stream; declarations += 'varying vec4 vWay;\n';
      sh.vertexShader = 'attribute vec4 way; varying vec4 vWay;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vWay=way;');
    }
  }
  sh.fragmentShader = declarations + sh.fragmentShader.replace('#include <opaque_fragment>', '{'+body+'}\n#include <opaque_fragment>');
}

// Pond UVs run from the centre to the bank. River UVs cut through the same
// diameter. World coordinates keep the reflection continuous around the bend.
const water = `
  vec2 p = vPlace.xz;
  vec3 a = texture2D(grain,p*vec2(.105,.23)+flow*vec2(.013,-.029)).rgb-.5;
  vec3 b = texture2D(grain,p.yx*vec2(.13,.08)+flow*vec2(.021,.011)).rgb-.5;
  vec2 slope = (a.rg+b.gr*.65+a.bb*.23)*(.205+.21*skyCycle.z);
  // A travelling gust roughens the surface. Only real precipitation makes rings.
  slope += breeze.xy*.049*breeze.z*sin(dot(p,breeze.xy)*8.-flow*3.7+a.r*2.);
  if (breeze.w>.01) {
    vec2 cell=p*2.4, id=floor(cell);
    float seed=fract(sin(dot(id,vec2(17.3,63.1)))*1483.7);
    float age=fract(flow*1.7+seed);
    vec2 d=fract(cell)-.5-.34*(vec2(seed,fract(seed*31.))-.5);
    float wave=(length(d)-age*.33)*32.;
    slope+=d*(1.-smoothstep(0.,3.,abs(wave)))*sin(wave)*breeze.w*(1.-age)*3.;
  }
  vec3 N = normalize(vec3(slope.x,1.,slope.y));
  vec3 V = normalize(cameraPosition-vPlace);
  vec3 R = reflect(-V,N);
  float edge = length(vMapUv-.5)*2.;
  float shallows = smoothstep(.55,1.,edge+a.r*.15);
  float facing = 1.-clamp(dot(N,V),0.,1.);
  float az = atan(R.x,R.z);
  vec2 uv = vec2((az-atan(sun.x,sun.z))/3.14159,clamp(R.y/.7,.002,.998));
  vec3 sky = mix(vec3(.26,.55,.85),texture2D(pano,uv).rgb,panoK*.77);
  float sunDot = max(0.,dot(R,sun));
  sky += vec3(1.,.72,.27)*pow(sunDot,16.)*.75;
  sky = mix(sky,vec3(.25,.36,.49),skyCycle.z);
  sky = mix(sky,sky*vec3(1.34,.51,.36),skyCycle.y);
  sky = mix(sky,vec3(.038,.087,.22),skyCycle.x);
  vec4 treesAtBank = texture2D(trees,vec2(az*.955,clamp((R.y+.04)/.46,0.,1.)));
  sky = mix(sky,treesAtBank.rgb*.32,treesAtBank.a*treesK*.83);
  vec3 pool = mix(vec3(.003,.166,.227),vec3(.083,.49,.32),shallows);
  pool *= (1.+.65*a.g+.44*b.g)*(1.-.8*skyCycle.x-.32*skyCycle.z);
  vec3 lake = mix(pool,sky*vec3(.58,.87,1.06),.045+.74*facing*facing);
  float glint = pow(sunDot,250.)*2.5 + .48*smoothstep(.42,.69,a.b+b.g);
  float foam = smoothstep(.94,.992,edge+.06*a.g)*(1.-smoothstep(.982,1.,edge));
  vec3 gleam = mix(vec3(1.,.88,.55),vec3(.44,.69,1.),skyCycle.x);
  lake += gleam*(glint+.16*foam)*(1.-.87*skyCycle.z)*(1.-.52*skyCycle.x);
  outgoingLight = mix(outgoingLight,lake,.8)+.15*skyCycle.w;
`;

// The river (routes.js). `vWay`: metres from the middle (its sign is the side), metres along, and the way across. The
// waterline wanders by half a metre either way and laps; beyond it lies wet mud, then silt, then single grains of it in
// the grass. The ripples run downstream. Brown-green: you see the bed near the edge, the sky further out.
const stream = `
  float side = vWay.x<0. ? -1. : 1.;
  vec2 p = vPlace.xz, away = vWay.zw*side, q = vec2(vWay.y,vWay.x);
  vec3 g1 = texture2D(grain,p*.016+.21).rgb-.5, g2 = texture2D(grain,p*.067+.37).rgb-.5, g3 = texture2D(grain,p*.39).rgb-.5;
  float lap = .05*sin(flow*1.1+vWay.y*.8+g2.r*11.);
  float m = abs(vWay.x)-5.8-clamp(g1.r*2.1+g2.g*1.4,-.55,.6)-lap;

  // the bank: it rises away from the water, so one side of the river catches the low sun and the other lies in shade
  float top = 1.35+1.9*g1.b+1.3*g2.r;
  float wet = 1.-smoothstep(.05,.95,m+g2.b*.9);
  vec3 bank = mix(mix(vec3(.27,.19,.11),vec3(.17,.115,.066),clamp(.5+g2.b*2.2,0.,1.)),vec3(.062,.043,.026),wet)*(1.+g3.r*.75);
  float rise = .3*smoothstep(0.,.4,m)*(1.-smoothstep(top-.5,top+.2,m))+g3.g*.3;
  vec3 slopeN = normalize(vec3(-away.x*rise,1.,-away.y*rise));
  float relief = clamp(dot(slopeN,sun)/max(.12,sun.y),.55,1.6);
  bank *= outgoingLight*mix(relief,1.,max(skyCycle.x,skyCycle.z));
  float cover = 1.-smoothstep(top-.35,top+.4,m+g3.b*1.5+g2.g*.8);

  // the water
  vec3 a = texture2D(grain,q*vec2(.050,.17)+flow*vec2(-.026,.004)).rgb-.5;
  vec3 b = texture2D(grain,q*vec2(.115,.29)+a.rg*.10+flow*vec2(-.043,-.009)).rgb-.5;
  vec2 tilt = (a.rg+b.gr*.8)*(.15+.19*skyCycle.z);
  tilt += breeze.xy*.03*breeze.z*sin(dot(p,breeze.xy)*7.-flow*3.1+a.r*3.);
  if (breeze.w>.01) {
    vec2 cell=p*2.4, id=floor(cell);
    float seed=fract(sin(dot(id,vec2(17.3,63.1)))*1483.7), age=fract(flow*1.7+seed);
    vec2 d=fract(cell)-.5-.34*(vec2(seed,fract(seed*31.))-.5);
    float wave=(length(d)-age*.33)*32.;
    tilt+=d*(1.-smoothstep(0.,3.,abs(wave)))*sin(wave)*breeze.w*(1.-age)*3.;
  }
  vec3 N = normalize(vec3(tilt.x,1.,tilt.y)), V = normalize(cameraPosition-vPlace), R = reflect(-V,N);
  float facing = 1.-clamp(dot(N,V),0.,1.), az = atan(R.x,R.z), sunDot = max(0.,dot(R,sun));
  vec3 sky = mix(vec3(.26,.55,.85),textureLod(pano,vec2((az-atan(sun.x,sun.z))/3.14159,clamp(R.y/.7,.002,.998)),1.).rgb,panoK*.86);
  sky = mix(sky,vec3(.47,.54,.57),smoothstep(.42,.72,R.y));   // straight up every bearing is the same sky
  sky += vec3(1.,.72,.27)*pow(sunDot,16.)*.6*(1.-.9*skyCycle.x);
  sky = mix(sky,vec3(.25,.36,.49),skyCycle.z);
  sky = mix(sky,sky*vec3(1.34,.51,.36),skyCycle.y);
  sky = mix(sky,vec3(.038,.087,.22),skyCycle.x);
  vec4 wood = textureLod(trees,vec2(az*.955,clamp((R.y+.04)/.46,0.,1.)),1.);
  sky = mix(sky,wood.rgb*.5+.03,wood.a*treesK*.7);   // (a fixed level: where the bearing turns over, the picture's own choice drew pale loops)
  float depth = 1.-exp(min(0.,m)*(.95+.5*g1.g));
  vec3 bed = vec3(.19,.138,.070)*(1.+g3.r*.8+b.g*.9), deep = vec3(.040,.066,.040)*(1.+1.1*a.g+.7*b.g);
  vec3 pool = mix(bed,deep,depth)*(1.-.8*skyCycle.x-.32*skyCycle.z);
  vec3 flood = mix(pool,sky*vec3(.78,.79,.70),.05+.70*facing*facing);
  float run = smoothstep(.16,.32,texture2D(grain,q*vec2(.017,.37)+a.rb*.05+flow*vec2(-.05,0.)).g-.5+b.r*.3);   // long threads of current
  float foam = smoothstep(-.17,-.02,m+b.r*.22)*(1.-smoothstep(0.,.03,m))*(.4+1.6*max(0.,g3.g+.2));
  vec3 gleam = mix(vec3(1.,.9,.68),vec3(.44,.69,1.),skyCycle.x);
  flood += gleam*(pow(sunDot,250.)*2.2*(1.-.78*skyCycle.x)+.05*run+.15*foam)*(1.-.87*skyCycle.z)*(1.-.52*skyCycle.x);
  flood *= mix(.7+.3*smoothstep(.2,.9,dot(outgoingLight,vec3(.3333))),1.,max(skyCycle.x,skyCycle.z));

  float shoreline = smoothstep(-.035,.035,m);
  outgoingLight = mix(flood+.12*skyCycle.w,bank,shoreline);
  diffuseColor.a = mix(1.,cover,shoreline);
`;

// Light entering the cutaway room. Keep the apertures in interior.js aligned
// with these projections. The decorative floor and rug receive the same light.
const outside = `
  vec3 daylight = mix(vec3(1.5,1.3,1.05),vec3(.32,.44,.6),skyCycle.z);
  daylight *= mix(vec3(1.),vec3(1.,.52,.35),skyCycle.y);
  outgoingLight = diffuseColor.rgb*mix(daylight,vec3(.028,.09,.24),skyCycle.x)+.22*skyCycle.w;
`;
const room = `
  if (vPlace.y < -20.) {
    // The player’s home and guest rooms have separate cutaways.
    vec3 p = vPlace+vec3(0.,vPlace.y < -60. ? 80. : 40.,0.);
    float day = (1.-skyCycle.x)*(1.-.8*skyCycle.z)*(1.-.6*skyCycle.y);
    vec3 lamp = p-vec3(2.9,1.56,-2.64), fire = p-vec3(2.35,.28,-1.66);
    float glow = 1./(.28+dot(lamp,lamp))+.57/(.2+dot(fire,fire));
    vec3 edge = vec3(3.5-abs(p.x),2.72-p.y,p.z+2.8);
    float distanceIn = max(0.,min(edge.x,edge.z));
    float occlusion = .56+.44*smoothstep(0.,.6,min(edge.y,min(edge.z+edge.x,min(p.y+distanceIn,p.y+.25))));
    float sunbeam = 0.;
    if (p.y < .54) {
      float z = p.z+2.8;
      float slat = (p.x+2.12-.34*z)/.226;
      float glass = (1.-smoothstep(2.65,3.25,abs(slat)))*smoothstep(1.47,1.69,z)*(1.-smoothstep(3.32,3.56,z));
      sunbeam = glass*(.26+.74*smoothstep(.01,.25,abs(fract(slat+.5)-.5)))*smoothstep(.025,.15,abs(z-2.36));
      sunbeam += (1.-smoothstep(.42,.65,abs(p.z-1.15+.23*edge.x)))*smoothstep(-.45,.3,p.x);
      occlusion *= .42+.58*smoothstep(.5,1.,length((p.xz-vec2(-2.1,-1.75))*vec2(.72,1.17)));
      occlusion *= .32+.68*smoothstep(.21,.87,length(p.xz-vec2(-2.85,.75)));
      occlusion *= .45+.55*smoothstep(.15,.7,length(p.xz-vec2(-.25,-2.2)));
    }
    vec3 base = diffuseColor.rgb;
    vec3 light = outgoingLight*.49+base*vec3(.54,.32,.21)*(.52+.48*day);
    light += (base+.055)*vec3(1.,.38,.079)*glow;
    light += (base+.038)*vec3(1.9,1.43,.74)*sunbeam*day;
    outgoingLight = light*occlusion;
  }
`;

// Keep one draw for the whole grove. The trunks and leaves of each tree
// occupy one contiguous range of the baked mesh. On phones without a shadow
// pass, only upload a new list of indices when a tree crosses the view edge.
export function groveView(T,mesh,counts) {
  const g=mesh.geometry, pos=g.attributes.position;
  if (g.index || counts.reduce((n,c)=>n+c,0)!==pos.count) return;
  const bounds=new T.Box3(), point=new T.Vector3();
  let start=0;
  const trees=counts.map(count=>{
    const end=start+count;
    bounds.makeEmpty();
    for(let i=start;i<end;i++) bounds.expandByPoint(point.fromBufferAttribute(pos,i));
    const sphere=bounds.getBoundingSphere(new T.Sphere());
    sphere.radius+=1; // include the farthest sway of the branch tips
    const tree={start,end,sphere,visible:true};
    start=end;
    return tree;
  });
  const indices=pos.count>65535 ? new Uint32Array(pos.count) : new Uint16Array(pos.count);
  for(let i=0;i<indices.length;i++) indices[i]=i;
  const order=new T.BufferAttribute(indices,1).setUsage(T.DynamicDrawUsage);
  g.setIndex(order);g.setDrawRange(0,pos.count);
  const view=new T.Frustum(), clip=new T.Matrix4();
  return function update(camera,shadows) {
    if (!shadows) {
      camera.updateMatrixWorld();
      view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
    }
    let changed=false;
    for(const tree of trees){
      // Trees outside the camera can still cast shadows into the scene.
      const visible=shadows || view.intersectsSphere(tree.sphere);
      if(visible!==tree.visible){tree.visible=visible;changed=true;}
    }
    if(!changed)return;
    let n=0;
    for(const tree of trees)if(tree.visible){
      for(let i=tree.start;i<tree.end;i++)indices[n++]=i;
    }
    g.setDrawRange(0,n);
    if(n){
      order.clearUpdateRanges();
      order.addUpdateRange(0,n);
      order.needsUpdate=true;
    }
  };
}

// Paddy straw: stacks, sheaves and shocks, all in one material (one draw for everything that stands in the fields).
// The picture is drawn here: on the left packed stalks, on the right ragged ends, plain below and heavy with grain above.
export function strawKit(T, merge, quality) {
  const R=(a,b)=>a+Math.random()*(b-a), S=256, H=S/2, canvas=document.createElement('canvas');
  canvas.width=S*2; canvas.height=S; // the left half straw, the right half the scarecrow's cloth and pot
  const c=canvas.getContext('2d'), gold=['#857048','#a68f5e','#bfa976','#d3c092','#e5d6ae'];
  const stroke=(w,color,...p)=>{c.lineWidth=w;c.strokeStyle=color;c.beginPath();c.moveTo(p[0],p[1]);c.quadraticCurveTo(p[2],p[3],p[4],p[5]);c.stroke();};
  c.save(); c.beginPath(); c.rect(0,0,H,S); c.clip(); c.fillStyle='#5e4e30'; c.fillRect(0,0,H,S);
  for(let i=0;i<620;i++) {
    const x=R(-4,H+4), y=R(-60,S), l=R(50,170), d=R(-6,6);
    stroke(R(.8,2),gold[Math.min(4,i/620*3.4+R(0,1.6)|0)],x,y,x+d*.2,y+l*.5,x+d,y+l);
  }
  c.restore();
  for(const top of [0,H]) {
    c.save(); c.beginPath(); c.rect(H,top,H,H); c.clip();
    c.fillStyle='rgba(176,152,100,.03)'; c.fillRect(H,top,H,H);
    for(let i=0;i<150;i++) {
      const x=H+R(-3,H+3), l=top?R(26,H-4):R(56,100), d=R(-16,16), y=top+H, color=gold[Math.min(4,i/150*3+R(0,2)|0)];
      stroke(R(1.2,2.4),color,x,y,x+d*.2,y-l*.6,x+d,y-l);
      if(top||i%2)continue;
      // a head of paddy, bent over by its own weight
      const side=d<0?-1:1;
      for(let k=0;k<9;k++) {
        const t=k/8, hx=x+d+side*(3+13*t), hy=y-l-9*Math.sin(t*2.6)+22*t*t;
        c.fillStyle=k%3?'#dcc07c':'#b08f52'; c.beginPath(); c.ellipse(hx,hy,2.1,3.7,side*(.9-t),0,6.3); c.fill();
      }
    }
    c.restore();
  }
  // old handwoven cloth: threads, a few woven lines, creases, dust toward the hem
  c.fillStyle='#e9e4d8'; c.fillRect(S,0,H,S);
  for(let i=0;i<H;i+=2){c.fillStyle=`rgba(90,80,64,${R(.02,.13)})`;c.fillRect(S+i,0,1,S);}
  for(let i=0;i<S;i+=2){c.fillStyle=`rgba(90,80,64,${R(.02,.11)})`;c.fillRect(S,i,H,1);}
  for(const y of [208,214,226]){c.fillStyle='rgba(96,42,34,.5)';c.fillRect(S,y,H,y>220?6:2);}
  for(let i=0;i<26;i++)stroke(R(1,4),i%2?'rgba(70,60,46,.13)':'rgba(255,252,240,.16)',S+R(0,H),R(0,S),S+R(0,H),R(0,S),S+R(0,H),R(0,S));
  const dust=c.createLinearGradient(0,120,0,S); dust.addColorStop(0,'rgba(120,92,58,0)'); dust.addColorStop(1,'rgba(120,92,58,.5)'); c.fillStyle=dust; c.fillRect(S,120,H,S);
  // fired clay, sooty in patches; the upper half has the face, daubed in lime with a finger
  c.save(); c.beginPath(); c.rect(S+H,0,H,S); c.clip(); c.fillStyle='#a5593a'; c.fillRect(S+H,0,H,S);
  for(let i=0;i<90;i++){c.fillStyle=i%3?`rgba(${R(120,190)|0},${R(60,96)|0},${R(36,60)|0},.16)`:'rgba(38,26,20,.13)';c.beginPath();c.ellipse(S+H+R(0,H),R(0,S),R(4,22),R(2,9),R(-.3,.3),0,6.3);c.fill();}
  c.lineCap='round';
  for(let i=0;i<3;i++) {
    const X=S+H*1.5, q=()=>R(-1,1), lime=`rgba(243,236,218,${.55+.15*i})`;
    for(const x of [-21,21]) {
      stroke(5-i,lime,X+x-9+q(),50+q(),X+x+q(),42+q(),X+x+9+q(),50+q()); stroke(5-i,lime,X+x-9+q(),51+q(),X+x+q(),60+q(),X+x+9+q(),51+q());
      stroke(4,lime,X+x*1.6+q(),34+(x<0?0:-3)+q(),X+x+q(),27+q(),X+x*.42+q(),33+q());
    }
    stroke(4-i*.6,lime,X+q(),54,X+1+q(),62,X-3+q(),70+q());
    stroke(5-i,lime,X-22+q(),82+q(),X+q(),94+q(),X+24+q(),79+q());
    for(let k=-1;k<2;k++)stroke(2.4,lime,X+k*11+q(),82,X+k*11,87,X+k*11+q(),93);
  }
  for(const x of [-21,21]){c.fillStyle='#2a1a14';c.beginPath();c.arc(S+H*1.5+x+2,51,3.6,0,6.3);c.fill();}
  c.restore();
  const map=new T.CanvasTexture(canvas); map.colorSpace=T.SRGBColorSpace; map.anisotropy=4;
  const L=[.005,.245,0,1], END=[.255,.495,.004,.49], GRAIN=[.255,.495,.504,.99];
  const tint=new T.Color(), tint2=new T.Color();
  // A band round the upright axis, from height y0 and radius r0 to y1 and r1. m sides share one width of the picture.
  function band(seg,m,lump,cell,y0,r0,y1,r1,c0,c1,turn=0) {
    const pos=[],nor=[],uv=[],col=[],idx=[], up=y1>=y0?1:-1, l=Math.hypot(r1-r0,y1-y0)||1, nr=up*(y1-y0)/l, ny=-up*(r1-r0)/l;
    tint.set(c0); tint2.set(c1);
    for(let e=0;e<2;e++)for(let k=0;k<=seg;k++) {
      const t=(k%seg)/seg*Math.PI*2+turn, y=e?y1:y0, r=(e?r1:r0)*lump(t,y), C=e?tint2:tint, w=k/m%2;
      pos.push(Math.cos(t)*r,y,Math.sin(t)*r); nor.push(Math.cos(t)*nr,ny,Math.sin(t)*nr);
      uv.push(cell[0]+(cell[1]-cell[0])*(w>1?2-w:w),cell[2+e]); col.push(C.r,C.g,C.b);
      if(!e&&k<seg){const p=k,q=k+1,a=p+seg+1,b=q+seg+1;up>0?idx.push(p,a,q,q,a,b):idx.push(p,q,a,q,b,a);}
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); g.setAttribute('color',new T.Float32BufferAttribute(col,3)); g.setIndex(idx);
    return g;
  }
  const join=list=>{const g=merge(list,false);for(const x of list)x.dispose();return g;};
  // Built up in rounds of straw with ragged edges, under a combed cap tied at the top.
  function stack(r=1,h=2.6) {
    const seg=[12,16,20][quality], ph=R(0,6), list=[], lump=(t,y)=>1+.045*Math.sin(3*t+ph+y)+.028*Math.sin(5*t-ph+y*3);
    const add=(...a)=>list.push(band(seg,2,lump,...a));
    const layer=(y,out,top,inn,hang,light)=>{
      add(L,top,inn,y,out,'#7d6a4a',light); add(END,y,out,y-hang,out+hang*.42,light,light);
    };
    const eave=h*.55, B=3;
    for(let i=0;i<B;i++) {
      const y=eave*i/B, w=r*(.86+.045*i);
      layer(y+.13,w+.05,y+eave/B+.16,w-.03,.13,['#b3a585','#c9b88e','#d8c492'][i]);
    }
    for(let i=0;i<4;i++) {
      const y=eave-.06+(h-eave)*i/4.4, w=r*[1.14,.82,.53,.28][i], w2=r*[.74,.46,.21,.07][i];
      layer(y+.1,w,y+(h-eave)/4.4+.16,w2,[.2,.17,.15,.12][i],['#e6d09a','#efdba6','#f3e0ac','#f3e0ac'][i]);
    }
    add(L,h-.13,r*.085,h-.05,r*.075,'#6d5230','#6d5230'); add(END,h-.06,r*.07,h+.2,r*.2,'#d9c088','#f3e0ac');
    return join(list);
  }
  // One sheaf standing on its cut ends: tied low, opening into the heavy heads.
  function sheaf(full=true) {
    const seg=full?8:6, list=[], ph=R(0,6), lump=t=>1+.1*Math.sin(2*t+ph)+.06*Math.sin(3*t-ph), add=(...a)=>list.push(band(seg,seg/2,lump,...a));
    add(L,0,.012,.004,.125,'#efe0b4','#d8c08a'); add(L,0,.125,.27,.078,'#c9b07c','#a88f5c');
    add(L,.26,.086,.31,.086,'#5f4524','#5f4524'); add(L,.3,.078,.56,.135,'#b89c62','#ecd59c');
    add(GRAIN,.46,.1,.84,.2,'#d9bd7c','#fff0c4'); add(GRAIN,.44,.118,.76,.3,'#d9bd7c','#fff0c4',.4);
    if(full)add(GRAIN,.42,.13,.6,.36,'#c9ab6a','#f6e2ae',.8);
    return join(list);
  }
  // A scarecrow's clothes, pot and stuffing, facing +z; the bamboo cross it hangs on is 1.5 m up and stands in the houses' mesh.
  function crow(color) {
    const seg=quality?20:14, ph=R(0,6), list=[], paint=(g,hex)=>{const C=new T.Color(hex),n=g.attributes.position.count,a=new Float32Array(n*3);for(let i=0;i<n;i++)C.toArray(a,i*3);g.setAttribute('color',new T.BufferAttribute(a,3));return g;};
    // rows of points into one cloth: at(k,t) gives a place, t round it and k down it
    const cloth=(rows,at,hex,v0,v1)=>{
      const pos=[],uv=[],idx=[];
      for(let k=0;k<=rows;k++)for(let i=0;i<=seg;i++) {
        pos.push(...at(k/rows,i/seg*Math.PI*2,i%seg)); const u=i/seg*4%2; uv.push(.505+.24*(u>1?2-u:u),v0+(v1-v0)*k/rows);
        if(k&&i){const b=k*(seg+1)+i,a=b-seg-1;idx.push(a-1,b-1,a,a,b-1,b);}
      }
      const g=new T.BufferGeometry(); g.setAttribute('position',new T.Float32BufferAttribute(pos,3)); g.setAttribute('uv',new T.Float32BufferAttribute(uv,2)); g.setIndex(idx); g.computeVertexNormals();
      const n=g.attributes.normal; for(let k=0;k<=rows;k++){const a=k*(seg+1),b=a+seg,x=n.getX(a)+n.getX(b),y=n.getY(a)+n.getY(b),z=n.getZ(a)+n.getZ(b),l=Math.hypot(x,y,z)||1;n.setXYZ(a,x/l,y/l,z/l);n.setXYZ(b,x/l,y/l,z/l);}
      list.push(paint(g,hex));
    };
    const torn=Array.from({length:seg},(_,i)=>i%3?R(0,.05):R(.06,.19));
    cloth(quality?8:6,(k,t,i)=>{ // the shirt: thin over the bar, filled out below, its folds deeper toward the torn hem
      const f=1+(.03+.13*k)*Math.sin(5*t+ph)+.05*k*Math.sin(9*t-ph), wide=k<.12?.23+.2*k:.25-.05*Math.sin(Math.min(1,k)*2.6)+.09*k;
      return [Math.cos(t)*wide*f,1.555-.83*k-(k===1?torn[i]:0)-.05*Math.abs(Math.cos(t))*(1-k),Math.sin(t)*(.035+.125*Math.min(1,k*2.4)+.04*k)*f+.012];
    },color,.98,.04);
    for(const s of [-1,1]) {
      const cut=Array.from({length:seg},()=>R(-.07,.05));
      cloth(4,(k,t,i)=>{ // a sleeve hanging off the bar, lower and wider at the cuff
        const h=.075+.055*k, drop=Math.max(0,-Math.sin(t)), f=1+.1*k*Math.sin(3*t+ph+s);
        return [s*(.17+.45*k+(k===1?cut[i]:0)),1.545-.012*k+Math.sin(t)*h*f-h*.72-drop*.05*k,Math.cos(t)*(.05+.022*k)*f*(s>0?1:-1)];
      },color,.92,.5);
      // straw out of the cuff, one handful along the bar and one hanging
      const hand=(w,l)=>band(6,3,t=>1+.2*Math.sin(2*t+ph),END,0,.035,l,w,'#c9ab6a','#f3dfa8');
      list.push(hand(.1,.3).rotateZ(-s*1.62).translate(s*.55,1.5,0), hand(.08,.24).rotateZ(-s*2.45).translate(s*.58,1.47,.01));
    }
    list.push(band(8,4,t=>1+.12*Math.sin(3*t+ph),END,1.72,.05,1.5,.17,'#c9ab6a','#ecd59c'),band(8,4,t=>1+.15*Math.sin(3*t-ph),END,1.74,.045,1.96,.13,'#c9ab6a','#ecd59c')); // stuffing at the neck
    list.push(band(10,5,t=>1+.1*Math.sin(3*t),END,.86,.12,.58,.23,'#b89c62','#ecd59c')); // and out of the hem
    cloth(2,(k,t)=>[Math.cos(t)*(.075+.045*k),1.7-.085*k+.02*Math.sin(3*t+ph),Math.sin(t)*(.07+.05*k)],'#b5402d',.7,.5); // a rag round the neck
    list[list.length-1].translate(0,.01,.005);
    { // the pot, mouth down over the pole
      const p=[[.142,1.87],[.137,1.885],[.104,1.905],[.1,1.93],[.15,1.965],[.193,2.02],[.212,2.09],[.205,2.16],[.17,2.235],[.11,2.285],[.04,2.303],[0,2.305]].map(q=>new T.Vector2(...q));
      const g=new T.LatheGeometry(p,quality?24:16), P=g.attributes.position, U=g.attributes.uv;
      for(let i=0;i<P.count;i++){const x=P.getX(i),y=P.getY(i),z=P.getZ(i); z>.02?U.setXY(i,.875+x*.56,.5+(y-1.87)/.44*.5):U.setXY(i,.76+.23*Math.abs(x)/.22,.03+(y-1.87));}
      list.push(paint(g,'#ffffff').rotateZ(R(-.05,.05)).translate(0,0,0));
    }
    return join(list);
  }
  const lying=full=>sheaf(full).rotateZ(-Math.PI/2).scale(1,.86,1).translate(-.42,0,0);
  // Six sheaves set up on end, feet apart and heads together, to dry; a seventh fills the middle.
  function shock() {
    const list=[sheaf(false).scale(.8,1.46,.8)];
    for(let i=0;i<6;i++)list.push(sheaf(false).scale(.82,1.3*R(.94,1.06),.82).rotateX(-.42+R(-.04,.04)).translate(0,0,.5).rotateY(i*Math.PI/3+R(-.14,.14)));
    return join(list);
  }
  return {map,stack,sheaf,crow,lying,shock,join};
}

// The trees on the slopes. The hills are 2 km of forest, so only the trees round you are ever there: a square of places laid
// out like tiles (as with the grass in routes.js) goes with the camera, a place is always the same tree, and what is behind
// you is left out. Two draws: trunks with crowns, and their coat of leaves. Nobody can stand among them (the slope stops you
// before the first one), but the camera has to keep out of them: `hides`.
export function hillWood(T,{quality:Q,tree,shade,crownMat,leafMat,height,merge}) {
  const FAR=WOOD[Q], SIZE=2*FAR+12, ROW=Math.round(SIZE/[3.7,3.55,3.2][Q]), N=ROW*ROW, MAX=Math.round(N*.8);
  let s=9176; const rnd=()=>(s=(Math.imul(s,1103515245)+12345)>>>0)/4294967296;
  // a sal tree: straight trunk, crown taller than wide
  const H=3.1, balls=[[0,H+.35,0,1.42],[.5,H+1.55,-.22,1.2],[-.3,H+2.65,.2,.9]];
  // under the coat a crown is only the shade between the leaves: few triangles, round light
  const core=(r,k)=>{const g=new T.IcosahedronGeometry(1,Q>1?1:0),p=g.attributes.position,n=g.attributes.normal,c=new T.Color([0x649436,0x37794b][k]),col=[];
    for(let i=0;i<p.count;i++){const y=p.getY(i);n.setXYZ(i,p.getX(i),y,p.getZ(i));const b=.4+.14*y;col.push(c.r*b,c.g*b,c.b*b);}
    g.setAttribute('color',new T.Float32BufferAttribute(col,3));return g.scale(r*(Q>1?.93:1),r*(Q>1?1.04:1.12),r*(Q>1?.93:1));};
  const plain=g=>{const o=g.index?g.toNonIndexed():g;for(const k of Object.keys(o.attributes))if(!['position','normal','color'].includes(k))o.deleteAttribute(k);return o;};
  const body=merge([plain(tree.trunkG(.13,.24,H+.5,5).translate(0,(H+.5)/2,0)),...balls.map(([x,y,z,r],k)=>plain(core(r,k?1:0).translate(x,y,z)))]);
  // its leaves: cards facing outward over each ball, lighter on top; the ones inside the next ball are left out
  const cards=[], q=new T.Quaternion(), q2=new T.Quaternion(), Z=new T.Vector3(0,0,1), X=new T.Vector3(1,0,0), d=new T.Vector3(), m=new T.Matrix4(), per=[15,21,30][Q];
  for(const [i,[x,y,z,r]] of balls.entries())for(let k=0;k<per;k++){
    const v=1-1.72*(k+.5)/per, w=Math.sqrt(1-v*v), a=k*2.39996+i*2;
    d.set(w*Math.cos(a)+rnd()*.2-.1,v+rnd()*.2-.1,w*Math.sin(a)+rnd()*.2-.1).normalize();
    const px=x+d.x*r, py=y+d.y*r*.98, pz=z+d.z*r;
    if(balls.some(([bx,by,bz,br],j)=>j!==i && (bx-px)**2+((by-py)/.96)**2+(bz-pz)**2<(br*.84)**2))continue;
    q.setFromUnitVectors(Z,d).multiply(q2.setFromAxisAngle(Z,rnd()*6.28)).multiply(q2.setFromAxisAngle(X,rnd()-.5));
    const size=r*(1.02+rnd()*.35)*(Q?1:1.18), b=(.6+.5*(d.y*.5+.5))*(.88+rnd()*.26), g=new T.PlaneGeometry(size,size).applyMatrix4(m.makeRotationFromQuaternion(q)).translate(px,py,pz);
    g.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:12},(_,n)=>b*[1,Q?1.02:1.3,Q?.9:.76][n%3]),3)); cards.push(g);
  }
  const coat=merge(cards), at=new T.InstancedBufferAttribute(new Float32Array(MAX*16),16), tint=new T.InstancedBufferAttribute(new Float32Array(MAX*3),3);
  at.setUsage(T.DynamicDrawUsage); tint.setUsage(T.DynamicDrawUsage);
  const make=(g,mat,name)=>{const o=new T.InstancedMesh(g,mat,1);o.instanceMatrix=at;o.instanceColor=tint;o.count=1;o.visible=false;o.frustumCulled=false;o.castShadow=Q>=1;o.receiveShadow=false;o.name=name;o.userData.everywhere=1;// the shadow map reaches about 20 m: the rest of the wood stays out of it
    o.onBeforeShadow=()=>{o.count=close;};o.onAfterShadow=()=>{o.count=drawn;};return o;};
  let drawn=1;
  const meshes=[make(body,shade(crownMat,{crown:true,slope:FAR}),'hill trees'),make(coat,shade(leafMat,{ao:0,plant:'leaves',slope:FAR}),'hill leaves')];
  // one place in every square of a grid, anywhere in it: thrown at random they bunched up and left bald slopes
  const seeds=Array.from({length:N},(_,i)=>({a:(i%ROW+rnd())*SIZE/ROW,b:((i/ROW|0)+rnd())*SIZE/ROW,yaw:rnd()*6.28,s:.6+rnd()*.42,y:.88+rnd()*.34,c:rnd(),e:rnd()}));
  let close=0; const near=[], view=new T.Frustum(), clip=new T.Matrix4(), M=new T.Matrix4(), P=new T.Vector3(), S=new T.Vector3(), UP=new T.Vector3(0,1,0), C=new T.Color();
  let lx=1e9, lz=1e9, last='';
  // where a tree may stand: up the slope, clear of the strip you walk
  function lay(x,z){
    lx=x;lz=z;near.length=0;last='';
    for(const o of seeds){
      const u=x-SIZE/2+(((o.a-x+SIZE/2)%SIZE)+SIZE)%SIZE, v=z-SIZE/2+(((o.b-z+SIZE/2)%SIZE)+SIZE)%SIZE;
      if((u-x)**2+(v-z)**2>(FAR+4)**2)continue;
      const h=height(u,v); if(h<.85)continue;
      // the wood begins as undergrowth: near its edge many are bushes, a crown with no trunk above the ground
      const bush=o.e<(h<2.6?.75:.3), k=bush?o.s*.88:o.s, sy=bush?o.s*.45:k*o.y, y=h-(bush?H*sy*1.02:.15);
      M.compose(P.set(u,y,v),q.setFromAxisAngle(UP,o.yaw),S.set(k,sy,k));
      C.setRGB(.62+.5*o.c*o.c,1.02+.16*o.e,.8+.2*(1-o.c));   // most green, one in a few already yellow
      near.push({d:Math.hypot(u-x,v-z),x:u,y,z:v,k,sy,m:M.toArray(),c:C.toArray(),ball:new T.Sphere(new T.Vector3(u,y+3.6*sy,v),4.4*k)});
    }
    near.sort((a,b)=>a.d-b.d);   // the nearest first: only those throw a shadow, and only those can be in the camera's way
  }
  return {meshes, near,
    // called before every drawn frame
    view(camera){
      const p=camera.position, there=p.y>-10;   // indoors the camera is 40 m under the ground
      if(there && Math.hypot(p.x-lx,p.z-lz)>3)lay(p.x,p.z);
      if(!there || !near.length){for(const o of meshes)o.visible=false;return;}
      camera.updateMatrixWorld();view.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      let key='';
      const shows=near.map(o=>view.intersectsSphere(o.ball) || Q>0 && o.d<22);   // close behind you one still throws its shadow into the picture
      for(const v of shows)key+=v?1:0;
      if(key!==last){
        last=key;let n=0;close=0;
        for(let i=0;i<near.length && n<MAX;i++)if(shows[i]){if(near[i].d<27)close=n+1;at.array.set(near[i].m,n*16);tint.array.set(near[i].c,n*3);n++;}
        for(const [b,w] of [[at,16],[tint,3]]){b.clearUpdateRanges();b.addUpdateRange(0,n*w);b.needsUpdate=true;}
        drawn=n;for(const o of meshes)o.count=n;
      }
      for(const o of meshes)o.visible=drawn>0;
    },
    // is this point inside a crown or a trunk (for the camera)
    hides(q){
      if((q.x-lx)**2+(q.z-lz)**2>400)lay(q.x,q.z);   // the camera has just jumped here: nothing has been drawn from this place yet
      for(const o of near){
        if(o.d>26)break;
        const dx=q.x-o.x, dz=q.z-o.z, d2=dx*dx+dz*dz; if(d2>5)continue;
        const y=q.y-o.y;
        if(y>0 && y<(H+.5)*o.sy && d2<.12)return true;
        // The two upper crowns sit off the trunk. Their offsets rotate
        // with each instance and the vertical scale differs on bushes.
        const m=o.m;
        for(const [bx,by,bz,r] of balls){
          const x=dx-m[0]*bx-m[8]*bz,z=dz-m[2]*bx-m[10]*bz;
          const w=r*o.k+.34,h=1.12*r*o.sy+.34;
          if((x*x+z*z)/(w*w)+((y-by*o.sy)/h)**2<1)return true;
        }
      }
      return false;
    }};
}
