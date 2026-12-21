(() => {
  'use strict';
  const keys=['desktop','tablet','landscape','portrait'];
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const exitTime=.2,enterTime=.38;
  const SplitText=window.SplitText;
  if(SplitText)gsap.registerPlugin(SplitText);
  const ruleFor=map=>{
    const i=matchMedia('(min-width:992px)').matches?0:matchMedia('(min-width:768px)').matches?1:matchMedia('(min-width:478px)').matches?2:3;
    return keys.slice(0,i+1).reverse().map(k=>map.rules[k]).find(Boolean);
  };
  function source(el) {
    const css=getComputedStyle(el);
    const match=css.backgroundImage.match(/^url\("([^"]+)"\)$/);
    if(!match || css.backgroundAttachment!=='scroll')throw Error('Use a single background image on the container with scroll attachment.');
    return match[1];
  }
  // Percent positions apply to the spare space, which is negative for a cover crop.
  function length(value,space) {
    const s=value.replace(/^calc\((.*)\)$/,'$1').replace(/\s/g,'');
    if(!/^(?:[+-]?(?:\d*\.)?\d+(?:px|%))+$/.test(s))throw Error('Use a percentage or pixel background position.');
    return s.match(/[+-]?(?:\d*\.)?\d+(?:px|%)/g).reduce((sum,v)=>sum+parseFloat(v)*(v.endsWith('%')?space/100:1),0);
  }
  function geometry(el,img) {
    const css=getComputedStyle(el), px=k=>parseFloat(css[k])||0;
    const origin=css.backgroundOrigin;
    const inset=side=>origin==='content-box'?px('padding'+side):origin==='border-box'?-px('border'+side+'Width'):0;
    const left=inset('Left'),top=inset('Top');
    const w=el.clientWidth-left-inset('Right'),h=el.clientHeight-top-inset('Bottom');
    const iw=img.naturalWidth,ih=img.naturalHeight;
    const size=css.backgroundSize;
    let width,height;
    if(size==='cover'||size==='contain'){
      const scale=(size==='cover'?Math.max:Math.min)(w/iw,h/ih);
      width=iw*scale;height=ih*scale;
    }else{
      const [a,b='auto']=size.split(' ');
      width=a==='auto'?null:length(a,w);
      height=b==='auto'?null:length(b,h);
      width??=height===null?iw:height*iw/ih;
      height??=width*ih/iw;
    }
    const x=length(css.backgroundPositionX,w-width),y=length(css.backgroundPositionY,h-height);
    return {w,h,left,top,base:{width,height,x,y}};
  }
  function focus(box,p,rule) {
    const {w,h,base}=box;
    const width=base.width*p.zoom,height=base.height*p.zoom;
    const offset=(area,size,percent,target)=>clamp((area*target-size*percent)/100,Math.min(0,area-size),Math.max(0,area-size));
    return {width,height,x:offset(w,width,p.x,p.focusX??rule.focusX??50),
      y:offset(h,height,p.y,p.focusY??rule.focusY??50)};
  }
  function mount(el,r,img,preview,id) {
    let box=geometry(el,img), camera={...box.base}, index=-1, timer, tween, start, visible=false;
    let playing=r.autoplay&&!reduced.matches, entered=false;
    const controller=new AbortController();
    const on=(node,type,fn,opts={})=>node.addEventListener(type,fn,{...opts,signal:controller.signal});
    const saved=new Map();
    function set(key,value){
      if(!saved.has(key))saved.set(key,[el.style.getPropertyValue(key),el.style.getPropertyPriority(key)]);
      el.style.setProperty(key,value,'important');
    }
    function restore(){
      for(const [key,[v,priority]] of saved)el.style.setProperty(key,v,priority);
      saved.clear();
    }
    function prepare(){
      if(getComputedStyle(el).position==='static')set('position','relative');
      // Keep negative pin stacking above this container's own background.
      set('isolation','isolate');
      if(r.swipe)set('touch-action','pan-y pinch-zoom');
    }
    prepare();
    function add(parent,tag,cls,text=''){
      const node=document.createElement(tag);
      node.className='tk-hs-'+cls;node.textContent=text;parent.append(node);return node;
    }
    const layer=add(el,'div','layer');
    const pinPlane=add(layer,'div','pins');
    const rail=add(layer,'div','rail');
    const card=add(rail,'div','card');
    card.setAttribute('aria-live','polite');card.hidden=true;
    const title=add(card,'strong','title'),copy=add(card,'div','copy');
    const bar=r.progress?add(layer,'div','progress'):null;
    if(bar){
      if(r.barPosition==='top')bar.style.inset='0 0 auto';
      bar.style.backgroundColor=r.color||'#ffffff';
      bar.style.height=(r.thickness||2)+'px';
      bar.setAttribute('aria-hidden','true');
    }
    // Keep the Bricks elements, their styling and the actual original child nodes.
    function slot(key){
      const node=el.querySelector('#'+CSS.escape(id+'-'+key));
      if(!node)return null;
      const original=[...node.childNodes];
      let overview=true;
      return {
        node,
        show(value){overview=false;node.textContent=value;},
        restore(){overview=true;node.replaceChildren(...original);},
        // SplitText can empty or move the original text nodes. Only split disposable copies.
        prepareSplit(){
          if(overview)node.replaceChildren(...original.map(child=>child.cloneNode(true)));
        },
        finishSplit(){if(overview)node.replaceChildren(...original);}
      };
    }
    const heading=slot('title'),caption=slot('caption');
    const fields=[heading?.node||title,caption?.node||copy];
    // Animate the changing rows so auto-height Bricks parents and their gaps
    // follow naturally, without scaling the text or fixing the section height.
    const rows=[heading?.node,caption?.node,!heading&&!caption?card:null].filter(Boolean);
    const heights=new Map();
    function measureRows(){
      return rows.map(node=>parseFloat(getComputedStyle(node).height));
    }
    function resetRows(){
      for(const tween of heights.values())tween.revert();
      heights.clear();
    }
    function resizeRows(before){
      const after=measureRows();
      rows.forEach((node,k)=>{
        if(!Number.isFinite(before[k]+after[k])||Math.abs(before[k]-after[k])<1)return;
        const size=gsap.fromTo(node,{height:before[k],overflow:'clip'},{
          height:after[k],duration:enterTime,ease:'power2.out',
          onComplete(){heights.delete(node);size.revert();}
        });
        heights.set(node,size);
      });
    }
    let splits=[],textTween;
    function clearText(){
      textTween?.kill();textTween=null;
      for(const split of splits)split.revert();
      if(splits.length){heading?.finishSplit();caption?.finishSplit();}
      splits=[];
    }
    function lines(){
      if(!SplitText)return [];
      // Reuse the in-flight lines on quick reversals, then restore natural wrapping at rest.
      if(!splits.length){
        for(const field of fields){
          if(!field.textContent.trim()||!field.getClientRects().length)continue;
          if(field===heading?.node)heading.prepareSplit();
          if(field===caption?.node)caption.prepareSplit();
          splits.push(SplitText.create(field,{
            type:'lines',mask:'lines',tag:'span',linesClass:'tk-hs-line',aria:'auto'
          }));
        }
      }
      return splits.flatMap(split=>split.lines);
    }
    const points=r.points;
    const cleanups=[],toggles=[],playButtons=[],arrows=[];
    function controls(nodes){
      let motion,hidden=false;
      // A dedicated flex row would otherwise keep an empty gap even if all
      // the buttons inside it were display:none.
      const targets=new Set(nodes);
      for(const node of nodes){
        const parent=node.parentElement;
        if(parent&&parent!==el&&el.contains(parent)&&[...parent.childNodes].every(child=>
          child.nodeType===1?nodes.includes(child):child.nodeType!==3||!child.textContent.trim()
        ))targets.add(parent);
      }
      const display=[...targets].map(node=>[node,node.style.display,node.style.getPropertyPriority('display')]);
      function collapse(){
        if(hidden)for(const [node] of display)node.style.setProperty('display','none','important');
      }
      function restore(){
        for(const [node,value,priority] of display)node.style.setProperty('display',value,priority);
        motion?.revert();motion=null;
        nodes.forEach(node=>node.removeAttribute('inert'));
      }
      cleanups.push(restore);
      function showControls(show,animate){
        if(!nodes.length||hidden===!show)return;
        restore();
        hidden=!show;
        if(hidden){
          nodes.forEach(node=>node.setAttribute('inert',''));
          motion=gsap.to(nodes,{autoAlpha:0,y:'-=12',duration:animate?exitTime:0,ease:'power2.in'});
        }else if(animate){
          motion=gsap.from(nodes,{autoAlpha:0,y:'+=12',duration:enterTime,ease:'expo.out',onComplete:restore});
        }
      }
      return {show:showControls,collapse};
    }
    function bind(node,label,activate){
      on(node,'click',e=>{e.preventDefault();e.stopPropagation();activate();});
      if(node.matches('button,a[href],input'))return;
      for(const [attr,value] of [['role','button'],['tabindex','0'],['aria-label',label]]){
        if(node.hasAttribute(attr))continue;
        node.setAttribute(attr,value);
        cleanups.push(()=>node.removeAttribute(attr));
      }
      on(node,'keydown',e=>{
        if(['Enter',' '].includes(e.key)){e.preventDefault();activate();}
      });
    }
    for(const [key,prop] of [['innerColor','color'],['outerColor','outer'],['numberColor','text']]){
      if(r[key])layer.style.setProperty('--tk-pin-'+prop,r[key]);
    }
    layer.style.setProperty('--tk-pin-inner-size',(r.innerSize??36)+'px');
    layer.style.setProperty('--tk-pin-outer-size',(r.outerSize??48)+'px');
    layer.style.setProperty('--tk-pin-opacity',String((r.outerOpacity??32)/100));
    const activeVars=new Map();
    if(r.activeStyle){
      layer.dataset.tkActiveStyle='';
      for(const [key,prop,unit] of [['activeInnerColor','color',''],['activeOuterColor','outer',''],
        ['activeInnerSize','inner-size','px'],['activeOuterSize','outer-size','px'],['activeOuterOpacity','opacity','']]){
        if(r[key]!=null)activeVars.set('--tk-pin-'+prop,prop==='opacity'?String(r[key]/100):r[key]+unit);
      }
    }
    const rings=[];
    const pins=points.map((p,i)=>{
      const pin=add(pinPlane,'span','pin');
      bind(pin,p.title||'Point '+(i+1),()=>manual(i===index?-1:i));
      rings.push(add(pin,'span','ring'));
      add(pin,'span','dot',r.numbers===false?'':i+1);
      return pin;
    });
    let pulse;
    function syncPulse(){
      if(!r.pulse)return;
      if(reduced.matches){
        pulse?.revert();pulse=null;
      }else if(visible){
        pulse??=gsap.to(rings,{scale:1.28,duration:1.1,repeat:-1,yoyo:true,ease:'sine.inOut'});
        pulse.resume();
      }else pulse?.pause();
    }
    on(reduced,'change',syncPulse);
    const pinControls=[];
    for(const node of el.querySelectorAll('[data-hotspot-active="'+CSS.escape(id)+'"][data-hotspot-active-pin]')){
      const number=node.dataset.hotspotActivePin;
      if(!/^[1-9]\d*$/.test(number)||Number(number)>points.length)continue;
      const target=Number(number)-1;
      const originalActive=node.classList.contains('active');
      const pressed=node.getAttribute('aria-pressed');
      pinControls.push({node,target});
      bind(node,node.textContent.trim()||points[target].title||'Point '+number,()=>{
        if(target!==index)manual(target);
        else playback(false);
      });
      cleanups.push(()=>{
        node.classList.toggle('active',originalActive);
        if(pressed===null)node.removeAttribute('aria-pressed');
        else node.setAttribute('aria-pressed',pressed);
      });
    }
    function playback(value){
      if(value===playing)return;
      entered=true;playing=value;syncPlay();
      if(playing&&index<0)go(0);
      else if(playing)schedule();
    }
    const actions={
      prev:['Previous hotspot',()=>step(-1)],next:['Next hotspot',()=>step(1)],
      play:['Play tour',()=>playback(true)],pause:['Pause tour',()=>playback(false)],
      toggle:['Play or pause tour',()=>playback(!playing)],overview:['Return to overview',()=>manual(-1)]
    };
    for(const [key,[label,activate]] of Object.entries(actions)){
      for(const node of document.querySelectorAll('[data-hotspot-'+key+'="'+CSS.escape(id)+'"]')){
        if(!el.contains(node)&&document.querySelector('[data-tk-hotspot="'+CSS.escape(id)+'"]'))continue;
        bind(node,label,activate);
        if(key==='play'&&!node.hasAttribute('inert'))playButtons.push(node);
        if((key==='prev'||key==='next')&&!node.hasAttribute('inert'))arrows.push(node);
        if(key==='toggle'){
          const old=node.getAttribute('aria-pressed');
          toggles.push(node);
          cleanups.push(()=>old===null?node.removeAttribute('aria-pressed'):node.setAttribute('aria-pressed',old));
        }
      }
    }
    layer.dataset.tkHotspot=id;
    const playGroup=controls(playButtons),arrowGroup=controls(playButtons.length?arrows:[]);
    function cancelTimer(){
      timer?.kill();timer=null;
      if(bar)gsap.set(bar,{scaleX:0});
    }
    function syncPlay(){
      cancelTimer();
      for(const toggle of toggles)toggle.setAttribute('aria-pressed',String(playing));
    }
    function schedule(){
      cancelTimer();
      if(!visible||!playing||tween||textTween)return;
      const next=()=>index===points.length-1?manual(-1):go(index+1);
      timer=bar&&!reduced.matches
        ?gsap.to(bar,{scaleX:1,duration:r.hold,ease:'none',onComplete:next})
        :gsap.delayedCall(r.hold,next);
    }
    function paint(){
      layer.style.setProperty('--tk-hs-room',Math.max(44,el.clientHeight-80)+'px');
      const {width,height,x,y}=camera;
      if(r.pan&&(index>=0||tween)){
        set('background-size',width+'px '+height+'px');
        set('background-position',x+'px '+y+'px');
      }
      pins.forEach((node,i)=>{
        const cx=box.left+x+width*points[i].x/100,cy=box.top+y+height*points[i].y/100;
        node.hidden=cx<0||cy<0||cx>el.clientWidth||cy>el.clientHeight;
        node.style.left=cx+'px';node.style.top=cy+'px';
      });
    }
    function cameraDone(){
      tween=null;
      if(index<0){restore();prepare();}
      schedule();
    }
    function reveal(animate){
      const before=animate?measureRows():null;
      resetRows();
      clearText();
      // Swap layout participation in the same frame as the caption change.
      if(index<0){
        arrowGroup.collapse();playGroup.show(true,animate);
        heading?.restore();caption?.restore();card.hidden=true;
      }
      if(index>=0){
        playGroup.collapse();arrowGroup.show(true,animate);
        const p=points[index];
        heading?.show(p.title);caption?.show(p.caption);
        title.textContent=heading?'':p.title;copy.textContent=caption?'':p.caption;
        card.hidden=!title.textContent&&!copy.textContent;
        rail.classList.toggle('tk-hs-top',parseFloat(pins[index].style.top)>el.clientHeight*.45);
      }
      const incoming=animate?lines():[];
      if(before)resizeRows(before);
      if(incoming.length){
        textTween=gsap.fromTo(incoming,{yPercent:55,opacity:0},{yPercent:0,opacity:1,duration:enterTime,ease:'expo.out',
          stagger:{amount:Math.min(.09,(incoming.length-1)*.03)},
          onComplete(){clearText();schedule();}
        });
        return;
      }
      schedule();
    }
    function go(i,animate=true){
      cancelTimer();tween?.kill();tween=null;textTween?.kill();
      const moving=animate&&r.duration&&!reduced.matches;
      if(i<0)arrowGroup.show(false,moving);
      else playGroup.show(false,moving);
      index=i;
      for(const {node,target} of pinControls){
        node.classList.toggle('active',target===i);
        node.setAttribute('aria-pressed',String(target===i));
      }
      pins.forEach((node,k)=>{
        node.setAttribute('aria-pressed',String(i===k));
        for(const [key,value] of activeVars){
          if(i===k)node.style.setProperty(key,value);
          else node.style.removeProperty(key);
        }
      });
      const dest=i<0||!r.pan?box.base:focus(box,points[i],r);
      if(!moving){
        Object.assign(camera,dest);paint();reveal(false);cameraDone();return;
      }
      // Swap text as soon as the exit finishes, independently of camera travel.
      if(r.pan)tween=gsap.to(camera,{...dest,duration:r.duration,ease:'expo.out',onUpdate:paint,onComplete:cameraDone});
      const outgoing=lines();
      if(!outgoing.length){reveal(true);return;}
      textTween=gsap.to(outgoing,{yPercent:-55,opacity:0,duration:exitTime,ease:'power2.in',
        onComplete:()=>reveal(true)});
    }
    function manual(i){
      entered=true;playing=false;syncPlay();go(i);
    }
    function step(dir){
      // Manual navigation continues in either direction from overview (-1).
      const next=index+dir;
      manual(next < -1 ? points.length-1 : next===points.length ? -1 : next);
    }
    if(r.swipe){
      on(el,'touchstart',e=>{
        start=e.touches.length===1&&!e.target.closest('button,a,input,textarea,select,[contenteditable],[role=button]')?e.touches[0]:null;
      },{passive:true});
      on(el,'touchcancel',()=>{start=null;});
      on(el,'touchend',e=>{
        if(!start)return;
        const end=e.changedTouches[0],dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
        start=null;
        if(Math.abs(dx)>35&&Math.abs(dx)>Math.abs(dy)*1.3)step(dx<0?1:-1);
      },{passive:true});
    }
    syncPlay();
    pins.forEach((node,i)=>node.setAttribute('aria-pressed','false'));
    function layout(){
      restore();box=geometry(el,img);prepare();
      go(index,false);
    }
    const observer=new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      syncPulse();
      if(!visible){cancelTimer();return;}
      if(!entered){
        entered=true;
        if((r.enter||playing)&&!reduced.matches){go(0);return;}
      }
      schedule();
    });
    observer.observe(el);
    go(-1,false);
    if(preview>=0&&points[preview])manual(preview);
    return {el,layout,select:manual,stop(){
      observer.disconnect();controller.abort();cancelTimer();pulse?.kill();
      tween?.kill();resetRows();clearText();
      cleanups.forEach(fn=>fn());heading?.restore();caption?.restore();
      layer.remove();restore();
    }};
  }

  const records=new Map();
  let maps=[],preview=-1,report,frame;
  function remove(el){
    const rec=records.get(el);
    rec?.instance?.stop();rec?.resize.disconnect();records.delete(el);
  }
  function refresh(relayout=true){
    const seen=new Set();
    for(const [number,map] of maps.entries()){
      const rule=ruleFor(map);
      if(!rule?.enabled||!rule.points.length)continue;
      let targets;
      try { targets=document.querySelectorAll(map.selector); }
      catch { report?.('Invalid hotspot selector.');continue; }
      for(const el of targets){
        if(seen.has(el))continue;
        seen.add(el);
        try {
          // Bricks removes its lazy-load class only when the section approaches view.
          if(getComputedStyle(el).backgroundImage==='none'){
            if(records.get(el)?.waiting)continue;
            remove(el);
            const wait=new MutationObserver(()=>{
              if(getComputedStyle(el).backgroundImage!=='none')refresh(false);
            });
            wait.observe(el,{attributes:true,attributeFilter:['class','style']});
            records.set(el,{waiting:true,resize:wait});
            report?.('Waiting for the container background image.');
            continue;
          }
          const url=source(el);
          const prior=records.get(el);
          if(prior?.rule===rule&&prior.url===url){if(relayout)prior.instance?.layout();continue;}
          remove(el);
          const img=new Image();
          let size;
          const dimensions=()=>el.clientWidth+':'+el.clientHeight;
          const rec={rule,url,resize:new ResizeObserver(()=>{
            if(size===dimensions())return;
            size=dimensions();
            rec.instance?.layout();
          })};
          records.set(el,rec);
          img.onload=()=>{
            if(records.get(el)!==rec)return;
            try {
              rec.instance=mount(el,rule,img,preview,map.id||'hotspot-'+(number+1));
              size=dimensions();
              rec.resize.observe(el);
            } catch(e){remove(el);report?.(e.message);}
          };
          img.onerror=()=>{if(records.get(el)===rec){remove(el);report?.('Unable to load background.');}};
          img.src=url;
        } catch(e){remove(el);report?.(e.message);}
      }
    }
    for(const el of records.keys())if(!seen.has(el))remove(el);
  }
  function reset(){
    cancelAnimationFrame(frame);
    for(const el of records.keys())remove(el);
    maps=[];report=null;preview=-1;
  }
  function apply(items,i=-1,notify){
    reset();maps=items;preview=i;report=notify;refresh();
  }
  window.TVKitHotspots={apply,reset,source,select(i){
    preview=i;
    for(const rec of records.values())rec.instance?.select(i);
  }};
  window.addEventListener('resize',()=>{
    if(!maps.length)return;
    cancelAnimationFrame(frame);frame=requestAnimationFrame(refresh);
  });
  window.addEventListener('load',()=>{if(maps.length)refresh(false);},{once:true});
  apply(window.TVKitHotspotConfig||[]);
})();
