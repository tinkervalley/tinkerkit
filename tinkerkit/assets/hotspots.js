(() => {
  'use strict';
  const keys=['desktop','tablet','landscape','portrait'];
  const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const SplitText=window.SplitText;
  if(SplitText)gsap.registerPlugin(SplitText);
  const ruleFor=map=>{
    const i=innerWidth>=992?0:innerWidth>=768?1:innerWidth>=478?2:3;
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
  function focus(box,p) {
    const {w,h,base}=box;
    const width=base.width*p.zoom,height=base.height*p.zoom;
    const offset=(area,size,percent)=>clamp(area/2-size*percent/100,Math.min(0,area-size),Math.max(0,area-size));
    return {width,height,x:offset(w,width,p.x),y:offset(h,height,p.y)};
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
      if(r.swipe)set('touch-action','pan-y pinch-zoom');
    }
    prepare();
    function add(parent,tag,cls,text=''){
      const node=document.createElement(tag);
      node.className='tk-hs-'+cls;node.textContent=text;parent.append(node);return node;
    }
    const layer=add(el,'div','layer');
    const rail=add(layer,'div','rail');
    const card=add(rail,'div','card');
    card.setAttribute('aria-live','polite');card.hidden=true;
    const title=add(card,'strong','title'),copy=add(card,'div','copy');
    const nav=add(layer,'div','nav');
    const bar=r.autoplay&&r.progress?add(layer,'div','progress'):null;
    if(bar){
      bar.style.backgroundColor=r.color||'#ffffff';
      bar.style.height=(r.thickness||2)+'px';
      bar.setAttribute('aria-hidden','true');
    }
    // Keep the Bricks elements, their styling and the actual original child nodes.
    function slot(key){
      const node=el.querySelector('#'+CSS.escape(id+'-'+key));
      if(!node)return null;
      const original=[...node.childNodes];
      return {node,show(value){node.textContent=value;},restore(){node.replaceChildren(...original);}};
    }
    const heading=slot('title'),caption=slot('caption');
    const fields=[heading?.node||title,caption?.node||copy];
    let splits=[],textTween;
    function clearText(){
      textTween?.kill();textTween=null;
      for(const split of splits)split.revert();
      splits=[];
    }
    function lines(){
      if(!SplitText)return [];
      // Reuse the in-flight lines on quick reversals, then restore natural wrapping at rest.
      if(!splits.length){
        for(const field of fields){
          if(!field.textContent.trim()||!field.getClientRects().length)continue;
          splits.push(SplitText.create(field,{
            type:'lines',mask:'lines',tag:'span',linesClass:'tk-hs-line',aria:'auto'
          }));
        }
      }
      return splits.flatMap(split=>split.lines);
    }
    function button(parent,cls,label,text,fn){
      const node=add(parent,'button',cls,text);
      node.type='button';node.setAttribute('aria-label',label);
      on(node,'click',e=>{e.preventDefault();e.stopPropagation();fn();});
      return node;
    }
    const points=r.points;
    const pins=points.map((p,i)=>button(layer,'pin',p.title||'Point '+(i+1),i+1,()=>manual(i===index?-1:i)));
    if(r.buttons){
      button(nav,'prev','Previous hotspot','←',()=>step(-1));
      button(nav,'next','Next hotspot','→',()=>step(1));
    }
    const cleanups=[];
    for(const [key,dir] of [['prev',-1],['next',1]]){
      for(const node of document.querySelectorAll('[data-hotspot-'+key+'="'+CSS.escape(id)+'"]')){
        if(!el.contains(node)&&document.querySelector('[data-tk-hotspot="'+CSS.escape(id)+'"]'))continue;
        on(node,'click',e=>{e.preventDefault();step(dir);});
        if(!node.matches('button,a[href],input')){
          for(const [attr,value] of [['role','button'],['tabindex','0'],['aria-label',dir<0?'Previous hotspot':'Next hotspot']]){
            if(node.hasAttribute(attr))continue;
            node.setAttribute(attr,value);
            cleanups.push(()=>node.removeAttribute(attr));
          }
          on(node,'keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();step(dir);}});
        }
      }
    }
    layer.dataset.tkHotspot=id;
    const overview=button(nav,'reset','Return to overview','×',()=>manual(-1));
    overview.hidden=true;
    const play=r.autoplay?button(nav,'play','Play tour','Play',()=>{
      playing=!playing;syncPlay();
      if(playing){entered=true;go((index+1)%points.length);}
    }):null;
    function cancelTimer(){
      timer?.kill();timer=null;
      if(bar)gsap.set(bar,{scaleX:0});
    }
    function syncPlay(){
      cancelTimer();
      if(play){
        play.textContent=playing?'Pause':'Play';
        play.setAttribute('aria-label',playing?'Pause tour':'Play tour');
      }
    }
    function schedule(){
      cancelTimer();
      if(!visible||!playing||tween||textTween)return;
      const next=()=>go((index+1)%points.length);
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
    function reveal(animate){
      tween=null;
      clearText();
      if(index<0){restore();prepare();heading?.restore();caption?.restore();card.hidden=true;}
      if(index>=0){
        const p=points[index];
        heading?.show(p.title);caption?.show(p.caption);
        title.textContent=heading?'':p.title;copy.textContent=caption?'':p.caption;
        card.hidden=!title.textContent&&!copy.textContent;
        rail.classList.toggle('tk-hs-top',parseFloat(pins[index].style.top)>el.clientHeight*.45);
      }
      const incoming=animate?lines():[];
      if(incoming.length){
        textTween=gsap.fromTo(incoming,{yPercent:105},{yPercent:0,duration:.62,ease:'expo.out',
          stagger:{amount:Math.min(.32,(incoming.length-1)*.065)},
          onComplete(){clearText();schedule();}
        });
        return;
      }
      schedule();
    }
    function go(i,animate=true){
      cancelTimer();tween?.kill();textTween?.kill();
      index=i;
      overview.hidden=i<0;
      pins.forEach((node,k)=>node.setAttribute('aria-pressed',String(i===k)));
      const dest=i<0||!r.pan?box.base:focus(box,points[i]);
      if(!animate||!r.duration||reduced.matches){
        Object.assign(camera,dest);paint();reveal(false);return;
      }
      const outgoing=lines();
      if(!r.pan&&!outgoing.length){reveal(true);return;}
      const exit=Math.min(.28,r.duration);
      tween=gsap.timeline({onComplete:()=>reveal(true)});
      if(outgoing.length){
        tween.to(outgoing,{yPercent:-105,duration:exit*.8,ease:'power2.in',
          stagger:{amount:exit*.2},onComplete(){card.hidden=true;}},0);
      }
      if(r.pan)tween.to(camera,{...dest,duration:r.duration,ease:'expo.out',onUpdate:paint},0);
    }
    function manual(i){
      entered=true;playing=false;syncPlay();go(i);
    }
    function step(dir){
      manual(index<0?(dir>0?0:points.length-1):(index+dir+points.length)%points.length);
    }
    if(r.swipe){
      on(el,'touchstart',e=>{
        start=e.touches.length===1&&!e.target.closest('button,a,input,textarea,select,[contenteditable],[data-hotspot-next],[data-hotspot-prev]')?e.touches[0]:null;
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
      observer.disconnect();controller.abort();cancelTimer();
      tween?.kill();clearText();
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
