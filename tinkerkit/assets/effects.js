(()=>{
  'use strict';
  const groups={
  "Arrows": {
    "arrowSlide": "Arrow slide",
    "arrowUp": "Diagonal",
    "arrowCircle": "Circle swap",
    "arrowRotate": "Turn",
    "arrowLong": "Extend",
    "arrowDouble": "Double",
    "arrowDrop": "Drop in",
    "arrowBox": "Box slide",
    "arrowSwitch": "Reverse",
    "arrow": "Icon nudge"
  },
  "Mask & ripple": {
    "mask": "Text mask",
    "ripple": "Pointer ripple",
    "edge": "Edge ripple",
    "center": "Centre ripple",
    "twin": "Twin ripple",
    "wave": "Wave",
    "rings": "Echo",
    "bubble": "Bubbles",
    "dot": "Dot fill",
    "dotGrow": "Dot bloom",
    "dotswap": "Three dots"
  },
  "Type": {
    "flip": "Flip up",
    "flipDown": "Flip down",
    "flipSide": "Flip sideways",
    "reel": "Reel",
    "marquee": "Marquee",
    "marqueeBack": "Reverse scroll",
    "blur": "Blur swap",
    "split": "Split text",
    "prism": "Prism",
    "prismSide": "Side prism"
  },
  "Fills": {
    "sweep": "Sweep",
    "anyside": "Closest edge",
    "pixels": "Pixels",
    "stripes": "Stripes",
    "strip": "Centre strip",
    "layers": "Layered",
    "rainbow": "Rainbow",
    "crystal": "Crystal",
    "micro": "Micro boxes",
    "shine": "Shine",
    "outline": "Inset outline"
  },
  "Motion": {
    "lift": "Lift",
    "press": "Squeeze",
    "magnet": "Magnetic",
    "stretch": "Stretch",
    "glow": "Glow",
    "soft": "Soft press",
    "nudge": "Nudge"
  }
};
  const types={
    borders:{grid:'Grid lines',profile:'Background image glow',box:'Box glow'},
    sticky:{fixed:'Fixed background'},
    backgrounds:{mesh:'Mesh gradient',waves:'Silk waves',grainWaves:'Grain waves',bloom:'Colour bloom',aurora:'Aurora',dots:'Dot grid',dotField:'Dot grid family',topography:'Topography',crosshair:'Crosshair grid',vectors:'Vector field',edgeGlow:'Edge glow',drafting:'Drafting grid',lines:'Flowing lines',particles:'Particle network',spotlight:'Spotlight',rays:'Prism rays',beam:'Stage light',tiles:'Tile trail',pulse:'Pulse tiles',diamond:'Diamond tiles',cubes:'Rising cubes',grain:'Film grain',glass:'Fluted glass',shader:'Custom GLSL'},
    buttons:Object.assign({},...Object.values(groups))
  };
  const screens={all:'all',desktop:'(min-width:992px)',tablet:'(min-width:768px) and (max-width:991px)',mobileLandscape:'(min-width:478px) and (max-width:767px)',mobilePortrait:'(max-width:477px)',mobileDown:'(max-width:767px)',aboveMobile:'(min-width:768px)',tabletDown:'(max-width:991px)'};
  // Each annotation defines a uniform. Generate declarations centrally so the
  // canvas, frontend and editor agree on names, types and legal values.
  function controls(code){
    const seen=new Set(),result=[];
    for(const line of code.split('\n')){
      if(!/^\s*\/\/\s*@tk\b/.test(line))continue;
      const [spec,title]=line.replace(/^\s*\/\/\s*@tk\s*/,'').split('|');
      const [type,name,...args]=spec.trim().split(/\s+/);
      const fail=()=>{throw Error('Invalid shader control: '+line.trim().slice(0,100));};
      if(!/^u_[A-Za-z][A-Za-z0-9_]{0,39}$/.test(name||'')||seen.has(name)||name.includes('__')||
         ['u_resolution','u_mouse','u_time','u_scale','u_strength','u_color','u_accent'].includes(name))fail();
      if(seen.size>=16)throw Error('Use at most 16 shader controls.');
      seen.add(name);
      const label=title?.trim()||name.slice(2).replaceAll('_',' ');
      let initial,min,max,step;
      if(type==='slider'){
        [min,max,step,initial]=args.map(Number);
        if(args.length!==4||!args.every(n=>Number.isFinite(Number(n)))||min>=max||step<=0||step>max-min||initial<min||initial>max)fail();
      }else if(type==='color'&&args.length===1&&/^#[a-f0-9]{6}$/i.test(args[0]))initial=args[0];
      else if(type==='toggle'&&args.length===1&&['true','false'].includes(args[0]))initial=args[0]==='true';
      else fail();
      result.push({type,name,label,initial,min,max,step});
    }
    return result;
  }
  const validColour=v=>typeof v==='string' && /^(?:#[a-fA-F0-9]{6}|var\(\s*--[\w-]+\s*(?:,\s*#[a-fA-F0-9]{6}\s*)?\))$/.test(v);
  function controlValue(c,values){
    const v=values?.[c.name];
    if(c.type==='slider'&&Number.isFinite(v))return Math.max(c.min,Math.min(c.max,v));
    if(c.type==='color'&&validColour(v))return v;
    if(c.type==='toggle'&&typeof v==='boolean')return v;
    return c.initial;
  }
  const drafting=`uniform bool u_entireGrid;
// @tk slider u_spacing 12 80 1 28 | Grid spacing
// @tk slider u_radius 60 600 5 235 | Reveal radius
// @tk slider u_feather 0.1 1 0.05 0.85 | Edge softness
// @tk slider u_weight 0.5 3 0.1 1 | Line thickness
// @tk slider u_major 2 10 1 5 | Major line every
// @tk color u_ink #476982 | Grid colour
// @tk color u_mark #167CA0 | Crosshair colour
// @tk toggle u_crosses true | Registration marks

float stroke(float d, float w) {
  return 1.0 - smoothstep(max(0.0, w * 0.5 - 0.6), w * 0.5 + 0.6, d);
}

vec2 distances(vec2 p, float cell) {
  return abs(mod(p + cell * 0.5, cell) - cell * 0.5);
}

void main() {
  vec2 p = gl_FragCoord.xy;
  float r = length(p - u_mouse * u_resolution) / u_radius;
  float reveal = 1.0 - smoothstep(1.0 - u_feather, 1.0, r);
  vec2 grid = p - floor(u_resolution * 0.5) - 0.5;
  float cell = u_spacing * max(0.1, u_scale);
  vec2 smallGrid = distances(grid, cell);
  vec2 bigGrid = distances(grid, cell * u_major);
  float minorLine = stroke(min(smallGrid.x, smallGrid.y), u_weight);
  float majorLine = stroke(min(bigGrid.x, bigGrid.y), u_weight + 0.3);
  float mark = 0.0;
  if (u_crosses) {
    float arm = min(6.0, cell * 0.36);
    mark = stroke(min(bigGrid.x,bigGrid.y), u_weight + 0.8)
         * (1.0 - smoothstep(arm, arm + 1.0, max(bigGrid.x,bigGrid.y)));
  }
  float lines = max(0.24 * minorLine, 0.52 * majorLine);
  float alpha = (u_entireGrid ? 1.0 : reveal) * clamp(max(lines, mark) * u_strength, 0.0, 1.0);
  gl_FragColor = vec4(mix(u_ink, u_mark, mark) * alpha, alpha);
}`;
  const grainWaves=`// @tk slider u_grain 0 1 0.01 0.38 | Grain
// @tk slider u_height 0 0.4 0.01 0.09 | Wave height
// @tk slider u_freq 0.1 5 0.1 1 | Frequency
// @tk slider u_softness 0.2 2 0.01 1 | Softness
// @tk slider u_level -0.6 0.6 0.01 0 | Vertical offset
// @tk slider u_angle -180 180 1 0 | Angle
uniform sampler2D u_ramp;
void main(){
  vec2 uv=gl_FragCoord.xy/u_resolution;
  vec2 p=uv-0.5;
  p.x*=u_resolution.x/u_resolution.y;
  float a=radians(u_angle);
  p=mat2(cos(a),sin(a),-sin(a),cos(a))*p/u_scale;
  float t=u_time*0.55;
  float x=p.x*u_freq;
  float swell=sin(x*5.4+t)+0.32*sin(x*10.5-t*1.7)+0.18*cos(x*15.0+t);
  float drift=cos(x*4.4-t*0.8)+0.3*sin(x*8.6+t);
  float y=p.y-u_level+0.5;
  y+=u_height*mix(swell,drift,smoothstep(0.0,0.75,y));
  y+=u_strength*(u_mouse.y-0.5)*0.35*exp(-10.0*pow(abs(uv.x-u_mouse.x),2.0));
  float band=0.5+(y-0.38)/u_softness;
  float index=mix(0.5*smoothstep(0.18,0.48,band),0.5+0.5*smoothstep(0.48,1.1,band),step(0.48,band));
  vec4 c=texture2D(u_ramp,vec2(index,0.5));
  vec3 seed=fract(vec3(gl_FragCoord.xyx)*vec3(.1031,.1030,.0973));
  seed+=dot(seed,seed.yzx+33.33);
  float noise=fract((seed.x+seed.y)*seed.z)-0.5;
  gl_FragColor=vec4(clamp(c.rgb+noise*u_grain,0.0,1.0)*c.a,c.a);
}`;
  const dotModes=['Field','Magnetic','Displace','Breathe','Ripple','Trail','Connect','Orbit'];
  const textures=['dotField','topography','crosshair','vectors','edgeGlow'];
  // Keep the pattern in CSS pixels, independent of canvas quality.
  const textureBase=`
uniform float u_pixel, u_live;
vec2 sizePx(){return u_resolution/u_pixel;}
void paint(vec3 ink,float opacity){
  float a=clamp(opacity,0.,1.);
  gl_FragColor=vec4(ink*a,a);
}
`;
  function gridShader(r){
    const cross=r.effect==='crosshair', vector=r.effect==='vectors';
    const mode=cross?'Cross':vector?'Vector':dotModes.includes(r.dotMode)?r.dotMode:'Field';
    return textureBase+`
#define MODE_${mode}
// @tk slider u_spacing 10 100 1 24 | Spacing (px)
// @tk slider u_radius 30 650 5 180 | Interaction radius (px)
// @tk slider u_idle 0 1 0.01 0.12 | Resting opacity
// @tk slider u_hot 0 1 0.01 0.45 | Active opacity
${cross||vector?`// @tk slider u_length 2 30 1 10 | Mark length
// @tk slider u_line 0.5 5 0.1 1 | Stroke width`:`// @tk slider u_dot 1 16 0.5 2 | Dot diameter
// @tk slider u_big 1 20 0.5 5 | Active diameter`}
#ifdef MODE_Trail
uniform vec2 u_path[6];
#endif
void main(){
  vec2 p=gl_FragCoord.xy/u_pixel-sizePx()*.5;
  float cell=max(4.,u_spacing*u_scale);
  vec2 q=mod(p+cell*.5,cell)-cell*.5;
  vec2 center=p-q;
  vec2 delta=(u_mouse-.5)*sizePx()-center;
  float d=length(delta);
  float influence=(1.-smoothstep(0.,u_radius,d))*u_live;
  float phase=dot(center,vec2(.019,.013));
#ifdef MODE_Breathe
  influence=max(influence,.68*pow(.5+.5*sin(u_time*1.4+phase+sin(center.y*.035)),2.));
#elif defined(MODE_Ripple)
  influence*=.5+.5*cos(d*.085-u_time*4.);
#elif defined(MODE_Trail)
  for(int i=0;i<6;i++){
    float l=length((u_path[i]-.5)*sizePx()-center);
    influence=max(influence,u_live*(1.-float(i)/6.)*(1.-smoothstep(0.,u_radius*.52,l)));
  }
#endif
  float hot=clamp(influence*u_strength,0.,1.);
  float w=.65/u_pixel;
  float shape;
#if defined(MODE_Cross) || defined(MODE_Vector)
  float angle;
#ifdef MODE_Vector
  angle=atan(delta.y,delta.x+.0001)*hot;
#else
  angle=.785398*hot;
#endif
  vec2 v=abs(mat2(cos(angle),-sin(angle),sin(angle),cos(angle))*q);
#ifdef MODE_Cross
  v=vec2(max(v.x,v.y),min(v.x,v.y));
#endif
  float dist=max(v.x-min(cell*.45,u_length*.5*u_scale),v.y-u_line*.5*u_scale);
  shape=1.-smoothstep(-w,w,dist);
#else
  float radius=min(cell*.44,mix(u_dot,u_big,hot)*.5*u_scale);
  float shift=min(cell*.31,cell*.48-radius)*hot;
#ifdef MODE_Magnetic
  q-=delta/max(d,1.)*shift;
#elif defined(MODE_Displace)
  q+=delta/max(d,1.)*shift;
#elif defined(MODE_Orbit)
  q-=vec2(cos(phase+u_time),sin(phase+u_time))*shift;
#endif
  shape=1.-smoothstep(radius-w,radius+w,length(q));
#ifdef MODE_Connect
  shape=max(shape,hot*.55*(1.-smoothstep(0.,1./u_pixel,min(abs(q.x),abs(q.y)))));
#endif
#endif
  paint(mix(u_color,u_accent,hot),shape*mix(u_idle,u_hot,hot));
}`;
  }

  const topography=textureBase+`
// @tk slider u_density 2 25 1 9 | Contour density
// @tk slider u_weight 0.3 4 0.1 1 | Line thickness
// @tk slider u_radius 50 800 10 260 | Influence radius
// @tk slider u_idle 0 1 0.01 0.13 | Resting opacity
// @tk slider u_hot 0 1 0.01 0.36 | Active opacity
float terrain(vec2 p){
  float t=u_time*.21;
  vec2 uv=p/(150.*u_scale);
  return .52*sin(uv.x+sin(uv.y+t))+.36*cos(uv.y*1.7-t+.6*cos(uv.x*1.3))
    +.19*sin(2.2*uv.x+1.4*uv.y+t)+.08*cos(uv.y*3.3-uv.x*2.);
}
void main(){
  vec2 p=gl_FragCoord.xy/u_pixel;
  float hot=clamp((1.-smoothstep(0.,u_radius,length(p-u_mouse*sizePx())))*u_live*u_strength,0.,1.);
  float z=terrain(p);
  vec2 slope=vec2(terrain(p+vec2(1.,0.)),terrain(p+vec2(0.,1.)))-z;
  float dist=abs(fract(z*u_density+.5)-.5)/max(.0001,length(slope)*u_density);
  float w=.65/u_pixel;
  float line=1.-smoothstep(-w,w,dist-u_weight*.5);
  paint(mix(u_color,u_accent,hot),line*mix(u_idle,u_hot,hot));
}`;

  const edgeGlow=textureBase+`
// @tk slider u_width 4 240 1 48 | Glow width (px)
// @tk slider u_rim 0 8 0.5 1.5 | Rim thickness
// @tk slider u_haze 0 1 0.01 0.42 | Haze opacity
// @tk slider u_pulse 0 1 0.01 0.35 | Pulse
uniform vec4 u_corners;
uniform sampler2D u_ramp;
void main(){
  vec2 halfSize=sizePx()*.5;
  vec2 p=gl_FragCoord.xy/u_pixel-halfSize;
  float corner=p.y>0.?(p.x<0.?u_corners.x:u_corners.y):(p.x<0.?u_corners.w:u_corners.z);
  float r=min(corner,min(halfSize.x,halfSize.y));
  vec2 q=abs(p)-halfSize+r;
  float d=max(0.,r-length(max(q,0.))-min(max(q.x,q.y),0.));
  float t=u_time*.65;
  float phase=atan(p.y/halfSize.y,p.x/halfSize.x+.00001);
  float wave=.5+.5*sin(phase*3.-t*2.+sin(phase*2.+t));
  float focus=u_live*(1.-smoothstep(0.,.45,length((gl_FragCoord.xy/u_resolution-u_mouse))));
  float width=min(min(halfSize.x,halfSize.y),u_width*u_scale*(1.+focus*.75)*(1.-u_pulse*(1.-wave)));
  float haze=pow(1.-smoothstep(0.,max(width,.1),d),2.)*u_haze;
  float rim=clamp(u_rim+.5-d,0.,1.)*step(.01,u_rim);
  vec4 tint=texture2D(u_ramp,vec2(.5+.5*sin(phase-t+wave*.8),.5));
  paint(tint.rgb,tint.a*max(haze,rim)*(.72+.28*wave+.35*focus)*u_strength);
}`;
  const shaderCode=r=>r.effect==='edgeGlow'?edgeGlow:r.effect==='topography'?topography:
    textures.includes(r.effect)?gridShader(r):r.effect==='drafting'?drafting:r.effect==='grainWaves'?grainWaves:r.shader;
  const paramKey=r=>textures.includes(r.effect)?r.effect+'Params':r.effect==='drafting'?'gridParams':r.effect==='grainWaves'?'waveParams':'params';
  function paletteFor(r){
    if(r.palette?.length>=2)return r.palette;
    if(r.effect==='edgeGlow')return ['#8268ff','#66eddb','#ff9ec7','#8c7fff'];
    if(r.effect==='grainWaves')return ['#001811','#145aff','#ffffff'];
    if(['waves','bloom'].includes(r.effect))return [r.base,r.color,r.accent];
    return [r.color,r.accent];
  }
  function stopColour(colour,opacity=100){
    return opacity===100?colour:'color-mix(in srgb, '+colour+' '+opacity+'%, transparent)';
  }
  function stops(grad,colors,positions,lo=0,hi=1){
    colors.forEach((c,i)=>{
      const fraction=positions ? positions[i]/100 : i/(colors.length-1);
      grad.addColorStop(lo+(hi-lo)*fraction,c);
    });
  }
  const example=`// @tk slider u_bands 1 20 0.5 8 | Wave frequency
// @tk color u_highlight #f5dd94 | Highlight
// @tk toggle u_glow true | Show highlights
void main(){
  vec2 uv = gl_FragCoord.xy / u_resolution;
  float t = u_time * 0.6;
  float d = length(uv - u_mouse);
  float wave = sin(uv.x * u_bands * u_scale + t + sin(uv.y * 7.0 - t) + u_strength * d * 3.0);
  vec3 color = mix(u_color, u_accent, 0.5 + 0.5 * wave);
  if (u_glow) color = mix(color, u_highlight, 0.4 * smoothstep(0.75, 1.0, wave));
  gl_FragColor = vec4(color, 1.0);
}`;
  const defaults=kind=>kind==='borders'?{
    ...defaults('backgrounds'),kind,effect:'profile',edges:'inner',axes:'both',lineWidth:1,lineColor:'var(--color-ink, #888888)',lineStyle:'solid',subgrids:true,blur:22,offsetX:0,offsetY:0,glowAngle:115,
    follow:false,breathe:true,period:4,hoverOnly:false,opacity:.75,
    palette:['var(--color-accent, #67d8ff)','#a787ff']
  }:kind==='sticky'?{kind,name:'',selector:'',published:false,screen:'mobileDown',effect:'fixed'}:({kind,name:'',selector:'',published:false,screen:'all',effect:kind==='buttons'?'sweep':'mesh',
    source:'',color:kind==='buttons'?'#b2f378':'#6048eb',accent:'#64edbe',base:'#171b25',text:'#ffffff',forceColor:false,
    opacity:1,speed:1,scale:1,strength:1,radius:180,duration:.5,fps:30,quality:1,blend:'normal',direction:'left',
    arrowSide:'after',arrowSize:'medium',hoverLabel:'',trigger:'pointer',texture:'generated',image:'',shader:example});
  function layer(host,type){
    const node=document.createElement('span');
    node.dataset.tkeLayer=type;
    node.setAttribute('aria-hidden','true');
    host.append(node);
    return node;
  }
  function iconSvg(markup){
    const ns='http://www.w3.org/2000/svg';
    const root=document.createElementNS(ns,'svg');
    root.setAttribute('focusable','false');
    root.setAttribute('aria-hidden','true');
    if(!markup){
      root.setAttribute('viewBox','0 0 24 24');
      const path=document.createElementNS(ns,'path');
      path.setAttribute('d','M3 12H21M13 4L21 12L13 20');
      root.append(path);return root;
    }
    if(markup.length>16000||/<!DOCTYPE/i.test(markup))throw Error('Use a simple SVG under 16,000 characters.');
    const src=new DOMParser().parseFromString(markup,'image/svg+xml').documentElement;
    if(src.localName!=='svg')throw Error('Paste a valid SVG including its <svg> tag.');
    const view=src.getAttribute('viewBox')||('0 0 '+(parseFloat(src.getAttribute('width'))||24)+' '+(parseFloat(src.getAttribute('height'))||24));
    if(!/^[\d\s.,+eE-]+$/.test(view))throw Error('Invalid SVG viewBox.');
    root.setAttribute('viewBox',view);
    root.dataset.custom='';
    function copy(from,to){
      for(const {name,value} of from.attributes){
        if(['fill','stroke'].includes(name))to.setAttribute(name,value==='none'?'none':'currentColor');
        else if(/^(d|points|transform|x[12]?|y[12]?|cx|cy|r|rx|ry|opacity|fill-rule|stroke-width|stroke-linecap|stroke-linejoin|stroke-opacity|fill-opacity)$/.test(name)
          || (from!==src && ['width','height'].includes(name)))to.setAttribute(name,value);
      }
      for(const el of from.children){
        if(!/^(g|path|circle|rect|ellipse|line|polyline|polygon)$/.test(el.localName))continue;
        const next=document.createElementNS(ns,el.localName);
        copy(el,next);to.append(next);
      }
    }
    copy(src,root);
    if(!root.querySelector('path,circle,rect,ellipse,line,polyline,polygon'))throw Error('Use SVG paths or basic shapes, not image or symbol references.');
    return root;
  }
  function arrowOptions(r){
    const circle=r.effect==='arrowCircle',box=r.effect==='arrowBox';
    const motion=({arrowDrop:'drop',arrowDouble:'double',arrowLong:'extend',arrowRotate:'rotate',arrowSwitch:'rotate'})[r.effect]||'slide';
    return {motion,layout:circle||box?'inset':'inline',shape:box?'rounded':'circle',gap:8,
      iconPx:({small:14,medium:18,large:22})[r.arrowSize]||18,badgePx:0,strokePx:0,
      badgeColor:r.color,iconColor:r.accent,badgeHover:r.accent,iconHover:r.color,borderColor:'currentColor',
      angle:r.effect==='arrowUp'?-45:0,hoverAngle:({arrowUp:-45,arrowCircle:-45,arrowSwitch:180,arrowRotate:90})[r.effect]||0,
      swap:false,svg:'',ease:'expo.out',...r};
  }
  function layoutArrow(host,arrow,r,set,clean){
    const before=r.arrowSide==='before';
    const external=!['inline','inset'].includes(r.layout);
    const body=document.createElement('span');
    body.dataset.tkeBody='';
    const children=[...host.childNodes].filter(n=>n!==arrow && !n.hasAttribute?.('data-tke-layer'));
    host.insertBefore(body,children[0]||arrow);
    body.append(...children);
    if(before)host.prepend(arrow);else host.append(arrow);
    const style=getComputedStyle(host);
    // Transfer the native paint to the label only for two-piece layouts.
    function syncPaint(){
      if(!external)return;
      host.removeAttribute('data-tke-outer');
      for(const prop of ['background','padding','border','borderRadius','boxShadow']){
        body.style[prop]=style[prop];
      }
      for(const side of ['Top','Bottom','Left','Right']){
        body.style['border'+side]=style['border'+side];
      }
      if(r.layout==='overlap'){
        const extra='calc(var(--tke-diameter, 0px) * .4)';
        body.style.paddingInlineEnd='calc('+style.paddingInlineEnd+' + '+extra+')';
        body.style.paddingInlineStart='calc('+style.paddingInlineStart+' + '+extra+')';
      }
      host.dataset.tkeOuter='';
    }
    syncPaint();
    const easing={'expo.out':'cubic-bezier(.16,1,.3,1)','power2.out':'cubic-bezier(.33,1,.68,1)','sine.inOut':'cubic-bezier(.37,0,.63,1)',linear:'linear',back:'cubic-bezier(.34,1.56,.64,1)'};
    const vars={size:r.iconPx+'px',radius:{circle:'50%',rounded:'.4em',square:'0'}[r.shape],
      gap:(r.layout==='attached'?0:r.gap)+'px',badge:r.badgeColor,glyph:r.iconColor,
      'badge-hover':r.badgeHover,'glyph-hover':r.iconHover,stroke:r.strokePx+'px solid '+r.borderColor,
      angle:r.angle+'deg','hover-angle':r.hoverAngle+'deg',ease:easing[r.ease]||easing['expo.out']};
    for(const [k,v] of Object.entries(vars))set('--tke-'+k,v);
    host.dataset.tkeLayout=r.layout;
    host.dataset.tkeMotion=r.motion;
    if(external)window.addEventListener('resize',syncPaint);
    if(before)host.dataset.tkeBefore='';
    if(r.swap)host.dataset.tkeSwap='';
    const measure=()=>{
      const badge=r.badgePx|| (external?body.offsetHeight:Math.round(r.iconPx*1.72));
      const size=r.layout==='inline'?r.iconPx:badge;
      const gap=r.layout==='overlap'?-size*.4:r.layout==='attached'?0:r.gap;
      const sign=(before?1:-1)*(style.direction==='rtl'?-1:1);
      set('--tke-diameter',size+'px');
      set('--tke-gap',gap+'px');
      set('--tke-across',sign*(body.offsetWidth+gap)+'px');
      set('--tke-shift',-sign*(size+gap)+'px');
    };
    const resize=new ResizeObserver(measure);
    resize.observe(body);measure();
    clean.push(()=>{
      resize.disconnect();
      window.removeEventListener('resize',syncPaint);
      if(body.parentNode)body.replaceWith(...body.childNodes);
      for(const attr of ['layout','outer','before','swap','motion'])host.removeAttribute('data-tke-'+attr);
    });
  }
  function button(host,r,clean){
    const old=new Map();
    const set=(key,value)=>{
      if(!old.has(key))old.set(key,host.style.getPropertyValue(key));
      host.style.setProperty(key,value);
    };
    const customIcon=r.effect.startsWith('arrow')&&r.effect!=='arrow'?iconSvg(r.svg):null;
    host.dataset.tkeButton=r.effect;
    if(r.forceColor)host.dataset.tkePaint='';
    const props={time:r.duration+'s',color:r.color,ink:r.accent||'inherit',base:r.base,text:r.text,
      distance:6*r.strength+'px',press:1-.055*r.strength,start:{left:'-101% 0',right:'101% 0',top:'0 -101%',bottom:'0 101%'}[r.direction]};
    for(const [k,v] of Object.entries(props))set('--tke-'+k,v);
    if(['ripple','sweep','shine','outline'].includes(r.effect)){
      const node=layer(host,r.effect);
      node.append(document.createElement('i'));
      clean.push(()=>node.remove());
    }
    const type=r.effect;
    if(r.keepInk)host.dataset.tkeKeepInk='';
    const dirs={left:[0,50],right:[100,50],top:[50,0],bottom:[50,100]};
    const [ox,oy]=dirs[r.direction]||dirs.left;
    set('--tke-ox',ox+'%');set('--tke-oy',oy+'%');
    function decorate(name){
      const node=document.createElement('span');
      node.dataset.tkePart=name;
      node.setAttribute('aria-hidden','true');
      host.append(node);
      clean.push(()=>node.remove());
      return node;
    }
    if(type.startsWith('arrow') && type!=='arrow'){
      const opts=arrowOptions(r);
      const icon=customIcon;
      const arrow=decorate('arrow');
      const track=document.createElement('span');
      arrow.append(track);track.append(icon,icon.cloneNode(true));
      layoutArrow(host,arrow,opts,set,clean);
      // Preserve author icons and their event listeners while the preset supplies its own.
      for(const icon of host.querySelectorAll('svg,i,img')){
        if(icon.closest('[data-tke-part],[data-tke-layer]'))continue;
        icon.dataset.tkeOriginal='';
        clean.push(()=>delete icon.dataset.tkeOriginal);
      }
    }
    if(groups.Type[type] || type==='mask'){
      const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT);
      const texts=[];
      while(walker.nextNode()){
        const node=walker.currentNode;
        if(node.data.trim()&&!node.parentElement.closest('svg,i,script,style,[aria-hidden=true],[data-tke-layer],[data-tke-part]'))texts.push(node);
      }
      const node=texts.find(n=>n.parentElement===host)||texts[0];
      if(node){
        const wrap=document.createElement('span');
        wrap.dataset.tkeLabel=type;
        const original=document.createElement('span');
        node.replaceWith(wrap);original.append(node);wrap.append(original);
        const alternate=document.createElement('span');
        alternate.setAttribute('aria-hidden','true');
        alternate.textContent=r.hoverLabel||node.data;
        wrap.append(alternate);
        clean.push(()=>{if(wrap.parentNode)wrap.replaceWith(...original.childNodes);});
      }
    }
    const fills={edge:1,center:1,twin:2,wave:1,rings:3,bubble:7,dot:1,dotGrow:1,dotswap:3,mask:1,anyside:1,pixels:40,stripes:9,strip:1,layers:3,rainbow:1,crystal:1,micro:10};
    if(fills[type]){
      const node=layer(host,type);
      clean.push(()=>node.remove());
      for(let i=0;i<fills[type];i++){
        const piece=document.createElement('i');
        piece.style.setProperty('--i',i);
        piece.style.setProperty('--delay',(type==='pixels'?i*17%40:i)/fills[type]);
        node.append(piece);
      }
    }
    if(type==='anyside'){
      const enter=e=>{
        const b=host.getBoundingClientRect();
        const x=(e.clientX-b.left)/b.width-.5,y=(e.clientY-b.top)/b.height-.5;
        const horizontal=Math.abs(x)>Math.abs(y);
        const start=horizontal?(x<0?'-101% 0':'101% 0'):(y<0?'0 -101%':'0 101%');
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
          host.querySelector('[data-tke-layer=anyside] i').animate([{translate:start},{translate:'0 0'}],{duration:r.duration*1000,easing:'ease-out'});
      };
      host.addEventListener('pointerenter',enter);
      clean.push(()=>host.removeEventListener('pointerenter',enter));
    }
    function move(e){
      if(host.matches(':disabled,[aria-disabled=true]'))return;
      const box=host.getBoundingClientRect();
      const x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height;
      if(r.effect==='magnet'){
        set('--tke-mx',(x-.5)*24*r.strength+'px');set('--tke-my',(y-.5)*20*r.strength+'px');
      }else{
        set('--tke-x',x*100+'%');set('--tke-y',y*100+'%');
      }
    }
    const leave=()=>{set('--tke-mx','0px');set('--tke-my','0px');};
    const event=r.effect==='magnet'?'pointermove':'pointerenter';
    if(['magnet','ripple'].includes(r.effect)){
      host.addEventListener(event,move);host.addEventListener('pointerleave',leave);
    }
    clean.push(()=>{
      host.removeEventListener(event,move);host.removeEventListener('pointerleave',leave);
      delete host.dataset.tkeKeepInk;delete host.dataset.tkeButton;delete host.dataset.tkePaint;
      old.forEach((v,k)=>host.style.setProperty(k,v));
    });
  }

  function shader(canvas,code,row,resolve){
    const params=controls(code);
    const declarations=params.map(c=>'uniform '+({slider:'float',color:'vec3',toggle:'bool'})[c.type]+' '+c.name+';').join('\n');
    const gl=canvas.getContext('webgl',{alpha:true,antialias:false,preserveDrawingBuffer:true});
    if(!gl)throw Error('WebGL unavailable. The original background is preserved.');
    const program=gl.createProgram();
    function compile(type,src){
      const part=gl.createShader(type);
      gl.shaderSource(part,src);gl.compileShader(part);
      if(!gl.getShaderParameter(part,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(part));
      gl.attachShader(program,part);gl.deleteShader(part);
    }
    compile(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
    compile(gl.FRAGMENT_SHADER,'precision highp float; uniform vec2 u_resolution,u_mouse; uniform float u_time,u_scale,u_strength; uniform vec3 u_color,u_accent;\n'+declarations+'\n'+code);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const p=gl.getAttribLocation(program,'p');
    gl.enableVertexAttribArray(p);gl.vertexAttribPointer(p,2,gl.FLOAT,false,0,0);
    const loc=Object.fromEntries(['resolution','mouse','time','scale','strength','color','accent'].map(k=>[k,gl.getUniformLocation(program,'u_'+k)]));
    const pixel=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    function rgb(value){
      pixel.fillStyle=value;pixel.fillRect(0,0,1,1);
      return Array.from(pixel.getImageData(0,0,1,1).data).slice(0,3).map(v=>v/255);
    }
    for(const c of params)c.location=gl.getUniformLocation(program,c.name);
    let palette;
    // A sampled colour ramp avoids WebGL's small uniform array limits.
    let ramp,previousRamp;
    if(row.effect==='drafting')gl.uniform1i(gl.getUniformLocation(program,'u_entireGrid'),row.trigger==='always'?1:0);
    const texture=textures.includes(row.effect);
    if(texture)for(const key of ['pixel','live','path[0]','corners'])loc[key]=gl.getUniformLocation(program,'u_'+key);
    const history=new Float32Array(12);
    if(row.effect==='grainWaves'||row.effect==='edgeGlow'){
      ramp=document.createElement('canvas').getContext('2d');
      ramp.canvas.width=1024;ramp.canvas.height=1;
      gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    }
    return (t,x,y,a,b,s,f,colors,ratio,live,corners)=>{
      if(texture){
        gl.uniform1f(loc.pixel,ratio);
        gl.uniform1f(loc.live,live);
        if(loc.corners)gl.uniform4fv(loc.corners,corners);
        if(loc['path[0]']){
          history.copyWithin(2,0,10);
          history[0]=x;history[1]=1-y;
          gl.uniform2fv(loc['path[0]'],history);
        }
      }
      const rampKey=ramp && JSON.stringify([colors,row.stopPositions]);
      if(ramp && previousRamp!==rampKey){
        const grad=ramp.createLinearGradient(0,0,ramp.canvas.width,0);
        stops(grad,colors,row.stopPositions);
        ramp.clearRect(0,0,ramp.canvas.width,1);
        ramp.fillStyle=grad;ramp.fillRect(0,0,ramp.canvas.width,1);
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,ramp.canvas);
        previousRamp=rampKey;
      }
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.uniform2f(loc.resolution,canvas.width,canvas.height);gl.uniform2f(loc.mouse,x,1-y);
      gl.uniform1f(loc.time,t);gl.uniform1f(loc.scale,s);gl.uniform1f(loc.strength,f);
      if(palette!==a+b){gl.uniform3fv(loc.color,rgb(a));gl.uniform3fv(loc.accent,rgb(b));palette=a+b;}
      for(const c of params){
        const raw=controlValue(c,row[paramKey(row)]);
        const v=c.type==='color'?resolve(c.name,raw):raw;
        if(c.previous===v)continue;
        c.previous=v;
        if(c.type==='toggle')gl.uniform1i(c.location,v?1:0);
        else if(c.type==='color')gl.uniform3fv(c.location,rgb(v));
        else gl.uniform1f(c.location,v);
      }
      gl.drawArrays(gl.TRIANGLES,0,3);
    };
  }
  function drawTiles(ctx,r,trail,w,h,px,py,active,t,now,s,f,a,b,mini){
    const cube=r.effect==='cubes',angled=cube||r.effect==='diamond';
    const size=Math.max((mini?19:r.tileSize??42)*s,Math.sqrt(w*h/(cube?650:2200)),8);
    const gap=Math.min(size*.8,r.tileGap??2),half=(size-gap)/2;
    const sx=angled ? Math.SQRT1_2 : 1,sy=cube ? .36 : sx;
    const countX=Math.ceil(w/(size*sx)/2)+2,countY=Math.ceil(h/(size*sy)/2)+(cube?6:2);
    const time=(r.trailTime??1.2)*1000,frequency=r.frequency??1;
    const radius=mini?40:r.radius;
    for(let j=-countY;j<=countY;j++)for(let i=-countX;i<=countX;i++){
      if(angled && (i+j)%2)continue;
      const cx=w/2+i*size*sx,cy=h/2+j*size*sy;
      const dx=Math.abs(cx-px),dy=Math.abs(cy-py),distance=Math.hypot(dx,dy);
      const hit=angled?dx/sx+dy/sy<size:Math.max(dx,dy)<size/2;
      const key=j*(2*countX+1)+i;
      if(active&&hit)trail.set(key,now);
      const fade=Math.max(0,1-(now-(trail.get(key)??-Infinity))/time);
      if(!fade)trail.delete(key);
      const wave=.5+.5*Math.cos(distance/size*.8*frequency-t*2);
      const near=Math.max(0,1-distance/radius);
      const energy=Math.min(1,f*Math.max(fade,(cube||r.effect==='pulse')?near*wave:0));
      ctx.save();
      ctx.translate(cx,cy);
      if(angled){
        const X=half*sx*2,Y=half*sy*2;
        if(cube){
          const lift=size*(.12+energy*.9+.09*Math.sin(i*.7+j*.5-t));
          ctx.translate(0,-lift);
          for(const side of [-1,1]){
            ctx.fillStyle=side<0?a:b;
            ctx.globalAlpha=.35+.35*energy;
            ctx.beginPath();ctx.moveTo(side*X,0);ctx.lineTo(0,Y);
            ctx.lineTo(0,Y+lift);ctx.lineTo(side*X,lift);ctx.closePath();ctx.fill();
          }
        }
        ctx.scale(sx*2/Math.SQRT2,sy*2/Math.SQRT2);ctx.rotate(Math.PI/4);
      }
      ctx.fillStyle=a;ctx.globalAlpha=cube ? .75 : .08;
      ctx.fillRect(-half,-half,half*2,half*2);
      if(energy){
        ctx.globalAlpha=energy;
        ctx.fillStyle=r.effect==='diamond'&&Math.sin(i*31+j*17)>0?a:b;
        ctx.fillRect(-half,-half,half*2,half*2);
      }
      if(!cube){
        ctx.globalAlpha=.25;ctx.strokeStyle=a;
        ctx.strokeRect(-half,-half,half*2,half*2);
      }
      ctx.restore();
    }
  }
  // Cut the original silhouette out of the blurred image. Only the light
  // outside the alpha contour remains; Bricks paints the actual image.
  // Measure laid-out neighbours, not nth-child: spanning items, subgrids
  // and incomplete rows need separators only where two cells actually meet.
  function gridBorders(host,r,clean){
    const node=layer(host,'grid-lines');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    const path=document.createElementNS(svg.namespaceURI,'path');
    svg.append(path);node.append(svg);
    Object.assign(svg.style,{display:'block',width:'100%',height:'100%',fill:'none',stroke:r.lineColor,
      strokeWidth:String(r.lineWidth),opacity:String(r.opacity)});
    if(r.lineStyle==='dashed')path.setAttribute('stroke-dasharray',4*r.lineWidth+' '+3*r.lineWidth);
    if(r.lineStyle==='dotted'){
      path.setAttribute('stroke-linecap','round');
      path.setAttribute('stroke-dasharray','.01 '+3*r.lineWidth);
    }
    let frame;
    const observed=new Set();
    const resize=new ResizeObserver(schedule);
    function draw(){
      frame=0;
      const base=node.getBoundingClientRect();
      const width=node.clientWidth,height=node.clientHeight;
      if(!base.width||!base.height)return;
      const x=n=>(n-base.left)*width/base.width,y=n=>(n-base.top)*height/base.height;
      const watch=new Set([host]),lines=new Set();
      const vertical=r.axes!=='horizontal',horizontal=r.axes!=='vertical';
      const inset=r.lineWidth/2;
      if(r.edges!=='inner'){
        for(const a of [inset,width-inset])if(vertical)lines.add('M'+a+' 0V'+height);
        for(const b of [inset,height-inset])if(horizontal)lines.add('M0 '+b+'H'+width);
      }
      function visit(grid){
        const cells=[];
        for(const el of grid.children){
          if(el.hasAttribute('data-tke-layer'))continue;
          const css=getComputedStyle(el);
          if(css.position==='absolute'||css.position==='fixed')continue;
          watch.add(el);
          const rect=el.getBoundingClientRect();
          if(!rect.width||!rect.height)continue;
          cells.push({l:x(rect.left),t:y(rect.top),r:x(rect.right),b:y(rect.bottom)});
          if(r.subgrids&&(css.gridTemplateRows.startsWith('subgrid')||css.gridTemplateColumns.startsWith('subgrid')))visit(el);
        }
        // Walk outward from each edge, consuming only the overlapping
        // intervals. A wide cell may have several narrower neighbours.
        function divide(v){
          const [start,end,lo,hi]=v?['l','r','t','b']:['t','b','l','r'];
          cells.sort((a,b)=>a[start]-b[start]);
          for(const cell of cells){
            let open=[[cell[lo],cell[hi]]];
            for(const other of cells){
              if(other===cell||other[start]<cell[end]-.5)continue;
              const mid=(cell[end]+other[start])/2;
              const next=[];
              for(const [a,b] of open){
                const from=Math.max(a,other[lo]),to=Math.min(b,other[hi]);
                if(to-from<.5){next.push([a,b]);continue;}
                lines.add(v?'M'+mid+' '+from+'V'+to:'M'+from+' '+mid+'H'+to);
                if(from>a+.5)next.push([a,from]);
                if(to<b-.5)next.push([to,b]);
              }
              open=next;
              if(!open.length)break;
            }
          }
        }
        if(vertical)divide(true);
        if(horizontal)divide(false);
      }
      if(r.edges!=='outer')visit(host);
      for(const el of observed)if(!watch.has(el)){resize.unobserve(el);observed.delete(el);}
      for(const el of watch)if(!observed.has(el)){resize.observe(el);observed.add(el);}
      path.setAttribute('d',[...lines].join(' '));
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
    const changes=new MutationObserver(schedule);
    changes.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','style']});
    window.addEventListener('resize',schedule);
    resize.observe(host);observed.add(host);draw();
    clean.push(()=>{changes.disconnect();resize.disconnect();cancelAnimationFrame(frame);window.removeEventListener('resize',schedule);node.remove();});
  }
  function border(host,r,clean){
    if(r.effect==='grid')return gridBorders(host,r,clean);
    // Keep the oversized mask out of the page's scrollable area.
    const wrapper=layer(host,'border-clip');
    const node=layer(wrapper,'border');
    const shadow=document.createElement('span'),ink=document.createElement('span');
    node.append(shadow);shadow.append(ink);
    const image=r.effect==='profile';
    const pad=Math.ceil(3*r.blur+Math.max(Math.abs(r.offsetX),Math.abs(r.offsetY))+32);
    node.style.inset='0';
    node.style.opacity=r.opacity;
    shadow.style.filter='blur('+r.blur+'px)';
    shadow.style.transform='translate('+r.offsetX+'px,'+r.offsetY+'px)';
    const colours=paletteFor(r).map((c,i)=>stopColour(c,r.stopOpacity?.[i])+' '+
      (r.stopPositions?.[i]??100*i/(paletteFor(r).length-1))+'%');
    ink.style.background='linear-gradient('+r.glowAngle+'deg,'+colours.join(',')+')';
    const controller=new AbortController();
    const opts={signal:controller.signal,passive:true};
    const source=r.source?document.querySelector(r.source):host;
    const reduced=matchMedia('(prefers-reduced-motion:reduce)');
    function sync(){
      const css=getComputedStyle(host);
      const rect=host.getBoundingClientRect();
      const right=Math.max(0,Math.min(pad,Math.floor(document.documentElement.clientWidth-rect.right)));
      const left=Math.max(0,Math.min(pad,Math.floor(rect.left)));
      wrapper.style.inset=[-pad,-right,-pad,-left].map(v=>v+'px').join(' ');
      node.style.padding=[pad,right,pad,left].map(v=>v+'px').join(' ');
      const url=image?css.backgroundImage:'linear-gradient(black,black)';
      node.hidden=image&&!/^url\(/.test(url);
      if(node.hidden)return;
      const position=image?css.backgroundPosition:'0% 0%';
      const size=image?css.backgroundSize:'100% 100%';
      const repeat=image?css.backgroundRepeat:'no-repeat';
      node.style.maskImage='linear-gradient(black,black),'+url;
      node.style.maskPosition='center,'+position;
      node.style.maskSize='100% 100%,'+size;
      node.style.maskRepeat='no-repeat,'+repeat;
      ink.style.maskImage=url;
      ink.style.maskSize=size;ink.style.maskPosition=position;
      ink.style.maskRepeat=repeat;
      for(const edge of ['TopLeft','TopRight','BottomLeft','BottomRight']){
        const key='border'+edge+'Radius';
        const v=css[key];
        ink.style[key]=v;
        node.style[key]='calc('+Math.min(pad,edge.endsWith('Right')?right:left)+'px + '+v+')';
      }
    }
    function motion(){
      shadow.style.animation=r.breathe&&!reduced.matches?'tk-breathe '+r.period+'s ease-in-out infinite':'none';
    }
    function leave(){
      node.style.opacity=r.hoverOnly?0:r.opacity;
      shadow.style.translate='0px 0px';
    }
    if(source&&(r.follow||r.hoverOnly)){
      source.addEventListener('pointerenter',()=>{node.style.opacity=r.opacity;},opts);
      source.addEventListener('pointerleave',leave,opts);
      source.addEventListener('pointercancel',leave,opts);
      if(r.follow)source.addEventListener('pointermove',e=>{
        if(reduced.matches)return;
        const b=source.getBoundingClientRect();
        if(b.width&&b.height)shadow.style.translate=((e.clientX-b.left)/b.width-.5)*48+'px '+((e.clientY-b.top)/b.height-.5)*48+'px';
      },opts);
    }
    reduced.addEventListener('change',motion,opts);
    window.addEventListener('resize',sync,opts);
    const resize=new ResizeObserver(sync);resize.observe(host);
    const observer=new MutationObserver(sync);
    observer.observe(host,{attributes:true,attributeFilter:['class','style']});
    sync();motion();leave();
    clean.push(()=>{controller.abort();resize.disconnect();observer.disconnect();wrapper.remove();});
  }
  function background(host,r,clean,report,mini=false){
    const node=layer(host,r.effect);
    const canvas=document.createElement('canvas');
    node.append(canvas);node.style.mixBlendMode=r.blend;
    const reduced=matchMedia('(prefers-reduced-motion:reduce)');
    let w,h,ratio,raf,last=0,time=0,visible=false,disposed=false;
    let x=.5,y=.5,tx=.5,ty=.5,img=null;
    const source=r.source?document.querySelector(r.source):host;
    const reveal=!mini && r.trigger==='pointer' && (r.hideOnLeave??r.effect==='drafting');
    let inside=!reveal;
    if(reveal){
      canvas.style.opacity='0';
      canvas.style.transition='opacity 180ms ease-out';
    }
    const texture=textures.includes(r.effect);
    let live=0;
    const corners=new Float32Array(4);
    const glEffect=texture||r.effect==='shader'||r.effect==='drafting'||r.effect==='grainWaves';
    const controller=new AbortController();
    const options={signal:controller.signal,passive:true};
    clean.push(()=>{
      disposed=true;controller.abort();cancelAnimationFrame(raf);node.remove();
      if(glEffect)canvas.getContext('webgl')?.getExtension('WEBGL_lose_context')?.loseContext();
    });
    // Independent inherited colours: read the live computed style without
    // rewriting a shared probe (and forcing style recalculation) every frame.
    const probes=new Map();
    function resolve(key,value){
      if(/^#[\da-f]{3,8}$/i.test(value))return value;
      if(!probes.has(key)){
        const span=document.createElement('span');
        span.hidden=true;node.append(span);
        probes.set(key,{span,style:getComputedStyle(span)});
      }
      const p=probes.get(key);
      if(p.raw!==value){p.span.style.color=value;p.raw=value;}
      return p.style.color;
    }
    const renderGL=glEffect?shader(canvas,shaderCode(r),r,resolve):null;
    const ctx=renderGL?null:canvas.getContext('2d');
    const read=getComputedStyle(host);
    const value=(k,d)=>{
      const n=parseFloat(read.getPropertyValue('--tk-'+k));
      return Number.isFinite(n)?n:d;
    };
    const trail=new Map();
    if(!mini){
      const changes=new MutationObserver(start);
      function observeTheme(){
        changes.disconnect();
        if(reduced.matches)for(let parent=host;parent;parent=parent.parentElement)
          changes.observe(parent,{attributes:true,attributeFilter:['class','style','data-theme']});
      }
      observeTheme();
      reduced.addEventListener('change',observeTheme,options);
      clean.push(()=>changes.disconnect());
    }
    function resize(){
      w=node.clientWidth;h=node.clientHeight;
      ratio=Math.min(r.quality,2048/Math.max(1,w,h));
      if(r.effect==='grain')ratio=Math.min(ratio,.5/r.scale,640/Math.max(w,h,1));
      canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
      if(r.effect==='edgeGlow'){
        ['TopLeft','TopRight','BottomRight','BottomLeft'].forEach((side,i)=>{
          const radius=read['border'+side+'Radius'];
          corners[i]=parseFloat(radius)*(radius.includes('%')?Math.min(w,h)/100:1);
        });
      }
      trail.clear();
      if(visible)start();
    }
    function start(){
      if(!raf && inside && visible && !document.hidden && !disposed)raf=requestAnimationFrame(draw);
    }
    const size=new ResizeObserver(resize);size.observe(node);
    const view=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;last=0;start();});
    view.observe(node);
    clean.push(()=>{size.disconnect();view.disconnect();});
    window.addEventListener('tk:shader-change',start,options);
    function leave(){
      if(!reveal){tx=ty=.5;start();return;}
      inside=false;canvas.style.opacity='0';
      cancelAnimationFrame(raf);raf=last=0;
    }
    reduced.addEventListener('change',()=>reveal && reduced.matches?leave():start(),options);
    document.addEventListener('visibilitychange',start,options);
    function point(e){
      if(reduced.matches)return;
      const rect=source.getBoundingClientRect();
      if(!rect.width||!rect.height)return;
      tx=(e.clientX-rect.left)/rect.width;ty=(e.clientY-rect.top)/rect.height;
      if(!inside){inside=true;x=tx;y=ty;}
      start();
    }
    let hovering=false;
    if(!mini && source && r.trigger!=='always'){
      source.addEventListener('pointermove',()=>{hovering=true;},options);
      source.addEventListener('pointerleave',()=>{hovering=false;},options);
      if(r.trigger==='pointer'){
        source.addEventListener('pointermove',point,options);
        source.addEventListener('pointerleave',leave,options);
        if(reveal){
          source.addEventListener('pointerenter',point,options);
          source.addEventListener('pointercancel',leave,options);
          source.addEventListener('pointerup',e=>{if(e.pointerType==='touch')leave();},options);
          window.addEventListener('blur',leave,options);
        }
      }else if(r.trigger==='click')source.addEventListener('click',point,options);
    }
    if(r.effect==='glass' && r.texture!=='generated'){
      let url=r.image;
      if(r.texture==='background')url=read.backgroundImage.match(/url\(["']?([^"')]+)["']?\)/)?.[1];
      if(r.texture==='image'){
        const image=document.querySelector(r.image);
        url=image?.currentSrc||image?.src;
      }
      if(url){
        const asset=new Image();
        asset.onload=()=>{img=asset;start();};
        asset.onerror=()=>{if(!disposed)report('Could not load the glass source image.');};
        asset.src=url;
      }else report('No image found. Showing generated glass.');
    }
    const points=Array.from({length:mini?16:65},(_,i)=>[Math.sin(i*23)*.45+.5,Math.cos(i*47)*.45+.5]);
    function draw(now){
      raf=0;
      if(!visible||document.hidden||disposed||!w||!h)return;
      if(last && now-last<1000/r.fps-1){start();return;}
      time+=Math.min(.1,(now-(last||now))/1000)*value('speed',r.speed);
      last=now;
      if(!reduced.matches)start();
      const t=reduced.matches?0:time;
      if(r.trigger==='ambient' || mini){tx=.5+.32*Math.sin(t);ty=.5+.32*Math.cos(t);}
      if(r.trigger==='scroll'&&!reduced.matches){
        const rect=(source||host).getBoundingClientRect();
        tx=Math.min(1,Math.max(0,(innerHeight-rect.top)/(innerHeight+rect.height)));ty=1-tx;
      }
      x+=(tx-x)*.17;y+=(ty-y)*.17;
      const s=Math.max(.1,value('scale',r.scale)),f=value('strength',r.strength);
      const px=w*x,py=h*y,R=r.radius;
      const a=resolve('primary',r.color),b=resolve('accent',r.accent);
      const opacity=String(value('opacity',r.opacity));
      if(node.style.opacity!==opacity)node.style.opacity=opacity;
      if(reveal && canvas.style.opacity!=='1')canvas.style.opacity='1';
      const colors=(r.effect==='grainWaves'||r.effect==='edgeGlow'||r.palette?.length>=2)
        ?paletteFor(r).map((v,i)=>stopColour(resolve('stop'+i,v),r.stopOpacity?.[i])):null;
      if(renderGL){
        const active=mini||(!['pointer','always'].includes(r.trigger))||hovering||reveal;
        live=reduced.matches?0:live+((active?1:0)-live)*.28;
        return renderGL(t,x,y,a,b,s,f,colors,ratio,live,corners);
      }
      ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);ctx.globalAlpha=1;
      const fill=(c)=>{ctx.fillStyle=c;ctx.fillRect(0,0,w,h);};
      function glow(u,v,radius,c){
        const grad=ctx.createRadialGradient(u,v,0,u,v,radius);
        grad.addColorStop(0,c);grad.addColorStop(1,'transparent');fill(grad);
      }
      function mesh(){
        if(colors){
          const grad=ctx.createLinearGradient(0,0,w,h);
          stops(grad,colors,r.stopPositions);fill(grad);
          glow(w*(.5+.3*Math.sin(.6*t)+(x-.5)*f),h*(.45+.35*Math.cos(.9*t)+(y-.5)*f),Math.max(w,h)*.8*s,colors.at(-1));
          glow(w*(.8+.2*Math.sin(t)),h*.85,h*s,colors[0]);
          return;
        }
        fill(a);
        glow(w*(.5+.3*Math.sin(.6*t)+(x-.5)*f),h*(.45+.35*Math.cos(.9*t)+(y-.5)*f),Math.max(w,h)*.8*s,b);
        glow(w*(.8+.2*Math.sin(t)),h*.85,h*s,a);
      }
      const frequency=r.frequency??1;
      switch(r.effect){
        case 'bloom':{
          const size=Math.max(w,h)*s*.65;
          if(colors && r.stopPositions){
            // Map the palette from the centre of each moving bloom to its rim.
            for(let i=0;i<3;i++){
              const u=t*.32+i*2.4;
              const cx=w*(.5+.41*Math.cos(u)+(x-.5)*f*.32);
              const cy=h*(.5+.38*Math.sin(u*1.63)+(y-.5)*f*.32);
              const grad=ctx.createRadialGradient(cx,cy,0,cx,cy,size);
              stops(grad,colors,r.stopPositions);
              ctx.globalAlpha=1/(i+1);fill(grad);
            }
            ctx.globalAlpha=1;
            break;
          }
          fill(colors?colors[0]:resolve('base',r.base));
          for(let i=0;i<Math.max(5,(colors?.length??0)-1);i++){
            const u=t*.32+i*2.4;
            glow(w*(.5+.41*Math.cos(u)+(x-.5)*f*.32),h*(.5+.38*Math.sin(u*1.63)+(y-.5)*f*.32),size,colors?colors[1+i%(colors.length-1)]:i%2?a:b);
          }
          break;
        }
        case 'waves':{
          const base=resolve('base',r.base);
          const reverse=colors?.slice().reverse();
          const mirrored=r.stopPositions?.map(v=>100-v).reverse();
          const stride=Math.max(2,Math.ceil(w/420));
          for(let i=0;i<w;i+=stride){
            const u=i/w*frequency/s;
            const shift=.26*Math.sin(6*u+t*.52)+.12*Math.sin(11*u-t*.75);
            const centre=h*(.5+shift+f*(y-.5)*Math.exp(-12*(i/w-x)**2));
            const spread=h*(.46+.17*Math.cos(7*u+t*.4));
            const grad=ctx.createLinearGradient(0,centre-spread,0,centre+spread);
            if(colors){
              stops(grad,colors,r.stopPositions,0,.5);
              stops(grad,reverse,mirrored,.5,1);
            }else [base,a,b,a,base].forEach((c,j)=>grad.addColorStop([0,.36,.51,.69,1][j],c));
            ctx.fillStyle=grad;ctx.fillRect(i,0,stride,h);
          }
          break;
        }
        case 'beam':
        case 'rays':{
          const rays=r.effect==='rays',n=rays?Math.ceil(22*frequency):2;
          const size=mini?Math.min(w,h):R*s;
          for(let i=0;i<n;i++){
            const angle=(i/(n-1)-.5)*(rays?1.55:.42)+.1*Math.sin(t*.55+i*7);
            ctx.save();
            ctx.translate(w*(.5+(x-.5)*.55),-h*.1);
            ctx.rotate(angle-(x-.5)*.8);
            ctx.scale(size*(rays ? .22 : .74),h*(1.1+y));
            ctx.globalAlpha=Math.min(1,f*(rays ? .18+.12*Math.cos(i*4+t) : .75));
            const grad=ctx.createRadialGradient(0,0,0,0,0,1);
            grad.addColorStop(0,i%2?a:b);grad.addColorStop(1,'transparent');
            ctx.fillStyle=grad;ctx.fillRect(-1,0,2,1);
            ctx.restore();
          }
          break;
        }
        case 'tiles':case 'diamond':case 'pulse':case 'cubes':
          drawTiles(ctx,r,trail,w,h,px,py,mini||hovering||!['pointer','always'].includes(r.trigger),t,now,s,f,a,b,mini);
          break;
        case 'mesh':mesh();break;
        case 'spotlight':glow(px,py,R*s*(1+.045*Math.sin(t*2)*f),a);break;
        case 'aurora':
          for(let i=0;i<w;i+=3){
            const cy=h*(.52+.17*Math.sin(i/w*6*s+t)+.09*Math.sin(i/w*12-t*.6))+(py-h/2)*f*Math.exp(-Math.abs(i-px)/R);
            const grad=ctx.createLinearGradient(0,cy-h*.6,0,cy+h*.22);
            grad.addColorStop(0,'transparent');if(colors)stops(grad,colors,r.stopPositions,.36,.82);
            else {grad.addColorStop(.66,a);grad.addColorStop(.8,b);}
            grad.addColorStop(1,'transparent');
            ctx.fillStyle=grad;ctx.globalAlpha=.62+.28*Math.sin(i*.026+t);ctx.fillRect(i,0,3,h);
          }
          break;
        case 'dots':{
          const gap=Math.max(8,22*s,Math.sqrt(w*h/5000));
          for(let i=gap/2;i<w;i+=gap)for(let j=gap/2;j<h;j+=gap){
            const k=Math.max(0,1-Math.hypot(i-px,j-py)/R);
            ctx.fillStyle=k>.4?b:a;ctx.globalAlpha=.65+.3*Math.sin(i*.02+j*.02-t*2);
            ctx.beginPath();ctx.arc(i,j,gap*(.075+.1*k*f),0,Math.PI*2);ctx.fill();
          }
          break;
        }
        case 'lines':
          for(let j=0;j<h+24;j+=Math.max(7,16*s,h/90)){
            ctx.strokeStyle=j>py?a:b;ctx.beginPath();
            for(let i=0;i<=w+8;i+=8){
              const k=Math.max(0,1-Math.hypot(i-px,j-py)/R);
              ctx.lineTo(i,j+Math.sin(i*.012+t+j*.02)*7+(j-py)*k*k*f);
            }
            ctx.stroke();
          }
          break;
        case 'particles':{
          const pts=points.map(([u,v],i)=>[w*(u+.06*Math.cos(t*.42+i)),h*(v+.06*Math.sin(t*.54+i))]);
          pts.push([px,py]);
          pts.forEach(([u,v],i)=>{
            ctx.fillStyle=b;ctx.globalAlpha=1;ctx.beginPath();ctx.arc(u,v,1.8*s,0,Math.PI*2);ctx.fill();
            for(let j=0;j<i;j++){
              const [l,m]=pts[j],d=Math.hypot(l-u,m-v);
              if(d>R)continue;
              ctx.globalAlpha=Math.min(1,(1-d/R)*f*.5);ctx.strokeStyle=a;
              ctx.beginPath();ctx.moveTo(u,v);ctx.lineTo(l,m);ctx.stroke();
            }
          });
          break;
        }
        case 'grain':{
          const noise=ctx.createImageData(canvas.width,canvas.height);
          for(let i=0;i<noise.data.length;i+=4){
            noise.data[i]=noise.data[i+1]=noise.data[i+2]=Math.random()*255;noise.data[i+3]=Math.min(255,65*f);
          }
          ctx.putImageData(noise,0,0);break;
        }
        case 'glass':{
          const stride=Math.max(5,32*s);
          if(!img)mesh();
          const zoom=img?Math.max(w/img.width,h/img.height):1;
          for(let i=0;i<w;i+=stride){
            if(img){
              const u=(img.width-w/zoom)/2+(i+stride*.18+Math.sin(i*.01+t+(x-.5)*4)*stride*.15*f)/zoom;
              ctx.drawImage(img,Math.max(0,u),(img.height-h/zoom)/2,stride*.64/zoom,h/zoom,i,0,stride+1,h);
            }
            const grad=ctx.createLinearGradient(i,0,i+stride,0);
            grad.addColorStop(0,'#fff7');grad.addColorStop(.22,'#fff1');grad.addColorStop(.82,'#0001');grad.addColorStop(1,'#0005');
            ctx.fillStyle=grad;ctx.fillRect(i,0,stride,h);
          }
          break;
        }
      }
    }
    resize();
  }
  function stickyBackground(el,clean,rule){
    // Clip only the decorative layer: Bricks owns the section's pseudo-elements.
    const node=layer(el,'fixed');
    node.dataset.tkeHeight=rule.viewportHeight==='svh'?'svh':'lvh';
    let frame;
    function refresh(){
      frame=null;
      delete el.dataset.tkeFixed;
      const image=getComputedStyle(el).backgroundImage;
      node.style.setProperty('--tke-fixed-image',image);
      if(image!=='none')el.dataset.tkeFixed='';
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(refresh);}
    const observer=new MutationObserver(schedule);
    observer.observe(el,{attributes:true,attributeFilter:['class','style']});
    window.addEventListener('resize',schedule);
    refresh();
    clean.push(()=>{
      observer.disconnect();
      window.removeEventListener('resize',schedule);
      cancelAnimationFrame(frame);
      delete el.dataset.tkeFixed;
      node.remove();
    });
  }
  let dispose;
  function reset(){dispose?.();dispose=null;}
  function apply(rows,report=console.warn){
    reset();
    const active=new Map();
    const queries=rows.map(r=>matchMedia(screens[r.screen]));
    let scheduled;
    function scan(){
      scheduled=null;
      const matches=new Map();
      rows.forEach((r,i)=>{
        if(!queries[i].matches || !r.selector)return;
        let list;
        try{list=document.querySelectorAll(r.selector);}catch{report('Invalid selector: '+r.selector);return;}
        for(const el of list){
          if(!(el instanceof HTMLElement)||el.closest('[data-tke-layer]')||el.matches('html,body,input,img,textarea,video,canvas,select,br,hr'))continue;
          if(!matches.has(el))matches.set(el,[]);
          matches.get(el).push(r);
        }
      });
      for(const [el,state] of active){
        const next=matches.get(el);
        if(next && next.length===state.rows.length && next.every((r,i)=>r===state.rows[i]))continue;
        state.stop();active.delete(el);
      }
      for(const [el,group] of matches){
        if(active.has(el))continue;
        const clean=[];
        el.dataset.tkeHost=getComputedStyle(el).position;
        active.set(el,{rows:group,stop(){clean.reverse().forEach(fn=>fn());delete el.dataset.tkeHost;}});
        const sticky=group.find(r=>r.kind==='sticky');
        if(sticky)stickyBackground(el,clean,sticky);
        for(const row of group){
          if(row.kind==='sticky')continue;
          try{
            if(row.kind==='borders')border(el,row,clean);
            else if(row.kind==='backgrounds')background(el,row,clean,report);
            else if(!el.dataset.tkeButton)button(el,row,clean);
          }catch(e){report(e.message);}
        }
      }
      return matches.size;
    }
    function schedule(){if(!scheduled)scheduled=requestAnimationFrame(scan);}
    const observer=new MutationObserver(records=>{
      if(records.some(record=>[...record.addedNodes,...record.removedNodes].some(n=>n.nodeType===1&&!n.hasAttribute('data-tke-layer'))))schedule();
    });
    queries.forEach(q=>q.addEventListener('change',schedule));
    observer.observe(document.body,{childList:true,subtree:true});
    dispose=()=>{
      observer.disconnect();cancelAnimationFrame(scheduled);
      queries.forEach(q=>q.removeEventListener('change',schedule));
      active.forEach(state=>state.stop());active.clear();
    };
    return scan();
  }
  function sample(host,kind,effect){
    const clean=[],r={...defaults(kind),effect,quality:.5,radius:45,fps:16,scale:.5};
    host.dataset.tkeHost='static';
    if(kind==='buttons')button(host,{...r,iconPx:13,gap:4,accent:'#ffffff',color:'#43652c',hoverLabel:'Hello'},clean);
    else background(host,r,clean,()=>{},true);
    return ()=>clean.forEach(fn=>fn());
  }
  window.TVKitEffects={textures,dotModes,apply,reset,controls,validColour,controlValue,shaderCode,paramKey,iconSvg,arrowOptions,types,groups,screens,defaults,sample,paletteFor,stopColour};
  if(window.TVKitEffectsConfig?.length)apply(window.TVKitEffectsConfig);
})();
