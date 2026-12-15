(() => {
  'use strict';
  const breakpoint = () => innerWidth >= 992 ? 'desktop' : innerWidth >= 768 ? 'tablet' : innerWidth >= 478 ? 'landscape' : 'portrait';
  const order = ['desktop','tablet','landscape','portrait'];
  const pixels = value => parseFloat(value) || 0;
  const active = new Map();
  let configs = [], frame, observer;
  const points = (element, cards, rtl, start) => {
    const box = element.getBoundingClientRect();
    const max = element.scrollWidth - element.clientWidth;
    const stops = [0];
    for (const card of cards) {
      const rect = card.getBoundingClientRect();
      const distance = rtl ? box.right-rect.right : rect.left-box.left;
      const value = Math.min(max, Math.abs(element.scrollLeft)+distance-start);
      if(value > stops.at(-1)+1) stops.push(value);
    }
    if(max>stops.at(-1)+1) stops.push(max);
    return stops;
  };
  function mount(el, config, rule) {
    const saved = [];
    const events = new AbortController();
    const on = (node,type,fn,options={})=>node.addEventListener(type,fn,{...options,signal:events.signal});
    function attr(node,key,value='') {
      const old = node.getAttribute(key);
      saved.push(()=>old===null?node.removeAttribute(key):node.setAttribute(key,old));
      node.setAttribute(key,value);
    }
    function variable(key,value) {
      const old = el.style.getPropertyValue(key);
      saved.push(()=>el.style.setProperty(key,old));
      el.style.setProperty(key,value);
    }
    const cards = Array.from(el.children).filter(c=>!c.matches('script,style,template,link,[hidden],.bricks-pagination,.brx-query-trail') && getComputedStyle(c).display!=='none');
    if(!cards.length || !el.clientWidth || getComputedStyle(el).display==='none')return;
    const style=getComputedStyle(el);
    const rtl=style.direction==='rtl';
    const sign=rtl?-1:1;
    const box=el.getBoundingClientRect();
    const left=['left','both'].includes(rule.edge)?Math.max(0,box.left):0;
    const right=['right','both'].includes(rule.edge)?Math.max(0,document.documentElement.clientWidth-box.right):0;
    const pl=pixels(style.paddingLeft)+left, pr=pixels(style.paddingRight)+right;
    const start=rtl?pr:pl;
    const border=pixels(rtl?style.borderRightWidth:style.borderLeftWidth);
    const oldScroll=el.scrollLeft;
    if(left || right) {
      const values={width:box.width+left+right,ml:pixels(style.marginLeft)-left,mr:pixels(style.marginRight)-right,pl,pr};
      for(const [key,value] of Object.entries(values))variable('--tk-'+key,value+'px');
      attr(el,'data-tk-bleed');
    }
    variable('--tk-start',start+'px');
    variable('--tk-end',(rtl?pl:pr)+'px');
    if(!rule.auto) {
      // 1.2 cards means one whole gap; 2 cards also means one gap.
      const count=rule.count;
      const gaps=Math.ceil(count)-1;
      const gap=style.columnGap.endsWith('%')?style.columnGap:pixels(style.columnGap)+'px';
      variable('--tk-basis','calc((100% - '+gaps+' * '+gap+') / '+count+')');
      attr(el,'data-tk-fixed');
    }
    if(rule.snap)attr(el,'data-tk-snap');
    const manualSwipe=rule.touch && rule.snap && rule.jsSwipe===true;
    if(manualSwipe)attr(el,'data-tk-manual-swipe');
    if(!rule.bar)attr(el,'data-tk-hide');
    if(!rule.touch)attr(el,'data-tk-no-touch');
    if(rule.mouse)attr(el,'data-tk-mouse');
    if(!el.hasAttribute('tabindex'))attr(el,'tabindex','0');
    if(el.tagName==='DIV'&&!el.hasAttribute('role'))attr(el,'role','group');
    if(!el.hasAttribute('aria-label')&&!el.hasAttribute('aria-labelledby'))attr(el,'aria-label',config.name);
    cards.forEach(c=>attr(c,'data-tk-slide'));
    attr(el,'data-tk-track',config.id);
    variable('--tk-slider-progress','0');
    const prior = cards.map(c=>c.getAttribute('data-slide-active'));
    const controls = key=>Array.from(document.querySelectorAll('[data-slider-'+key+'="'+CSS.escape(config.id)+'"]'));
    const prev=controls('prev'), next=controls('next');
    const dots=rule.dots?controls('dots'):[];
    let stops, buttons=[], lastIndex=-1, scrollFrame, drag, suppress=false;
    const position=()=>Math.abs(el.scrollLeft);
    let settleFrame, settleTarget;
    const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
    function settle(target) {
      // Keep native snap disabled until we arrive, or it snaps back before the glide.
      cancelAnimationFrame(settleFrame);
      settleTarget=target;
      const from=position(), distance=target-from, startTime=performance.now();
      const duration=reduced() || Math.abs(distance)<1 ? 0 : 260;
      function tick(now) {
        const t=duration?Math.min(1,Math.max(0,(now-startTime)/duration)):1;
        el.scrollLeft=sign*(target-distance*(1-t)**3);
        if(t<1)settleFrame=requestAnimationFrame(tick);
        else {
          settleFrame=undefined;
          settleTarget=undefined;
          delete el.dataset.tkDrag;
        }
      }
      tick(startTime);
    }
    function go(x) {
      if(settleFrame!==undefined)return settle(x);
      el.scrollTo({left:sign*x,behavior:reduced()?'instant':'smooth'});
    }
    // Only wrap a gesture that started at the boundary, never its momentum.
    function atEdge(from,dir){
      return rule.loop&&stops.length>1&&((dir<0&&from<=1)||(dir>0&&from>=stops.at(-1)-1));
    }
    function wrap(from,dir) {
      if(!atEdge(from,dir))return false;
      const max=stops.at(-1);
      cancelAnimationFrame(settleFrame);
      settleFrame=settleTarget=undefined;
      el.scrollTo({left:dir>0?0:sign*max,behavior:'instant'});
      delete el.dataset.tkDrag;
      update();
      return true;
    }
    function move(dir) {
      const x=position();
      if(wrap(x,dir))return;
      go(dir>0?stops.find(v=>v>x+1)??stops.at(-1):[...stops].reverse().find(v=>v<x-1)??0);
    }
    function update() {
      const x=position(),max=stops.at(-1);
      el.style.setProperty('--tk-slider-progress',String(max?Math.min(1,x/max):0));
      const current=stops.reduce((best,n,i)=>Math.abs(x-n)<Math.abs(x-stops[best])?i:best,0);
      if(current!==lastIndex) {
        cards.forEach((card,i)=>card.toggleAttribute('data-slide-active',current===i));
        buttons.forEach((button,i)=>button.setAttribute('aria-current',String(i%stops.length===current)));
        lastIndex=current;
      }
      const looping=rule.loop&&stops.length>1;
      for(const node of prev)node.setAttribute('aria-disabled',String(!looping&&x<=1));
      for(const node of next)node.setAttribute('aria-disabled',String(!looping&&x>=max-1));
    }
    function measure() {
      stops=points(el,cards,rtl,start+border);
      buttons.forEach(b=>b.remove());buttons=[];lastIndex=-1;
      if(stops.length>1)for(const container of dots)stops.forEach((value,i)=>{
        const b=document.createElement('button');
        b.type='button';b.dataset.tkDot='';b.setAttribute('aria-label','Go to position '+(i+1));
        b.onclick=()=>go(value);
        container.append(b);buttons.push(b);
      });
      update();
    }
    for(const node of [...prev,...next]) {
      const dir=prev.includes(node)?-1:1;
      attr(node,'aria-disabled','false');
      if(!node.matches('button,a[href],input')) {
        attr(node,'role','button');attr(node,'tabindex','0');
        on(node,'keydown',e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();move(dir);}});
      }
      on(node,'click',e=>{e.preventDefault();move(dir);});
    }
    on(el,'keydown',e=>{
      if(e.target!==el)return;
      if(['ArrowRight','ArrowLeft','End','Home'].includes(e.key)) {
        e.preventDefault();
        if(e.key==='Home'||e.key==='End')go(e.key==='Home'?0:stops.at(-1));
        else move(e.key==='ArrowRight'?sign:-sign);
      }
    });
    on(el,'scroll',()=>{cancelAnimationFrame(scrollFrame);scrollFrame=requestAnimationFrame(update);},{passive:true});
    if(rule.loop&&rule.touch&&!manualSwipe){
      let startTouch;
      on(el,'touchstart',e=>{
        const t=e.touches[0];
        startTouch=e.touches.length===1&&!e.target.closest('input,textarea,select,[contenteditable]')
          ?{x:t.clientX,y:t.clientY,from:position()}:null;
      },{passive:true});
      // Block momentum only for outward gestures that would otherwise hit the end.
      on(el,'touchmove',e=>{
        if(!startTouch||!e.cancelable||e.touches.length!==1)return;
        const t=e.touches[0],dx=sign*(startTouch.x-t.clientX);
        if(atEdge(startTouch.from,dx)&&Math.abs(dx)>Math.abs(startTouch.y-t.clientY)*1.25)e.preventDefault();
      },{passive:false});
      on(el,'touchcancel',()=>{startTouch=null;});
      on(el,'touchend',e=>{
        if(!startTouch)return;
        const {x,y,from}=startTouch;
        startTouch=null;
        const t=e.changedTouches[0],dx=sign*(x-t.clientX);
        if(Math.abs(dx)<=Math.max(25,Math.abs(y-t.clientY)*1.25))return;
        wrap(from,Math.sign(dx));
      },{passive:true});
    }
    if(rule.mouse || manualSwipe) {
      on(el,'dragstart',e=>{if(drag)e.preventDefault();});
      on(el,'pointerdown',e=>{
        const allowed=e.pointerType==='mouse'?rule.mouse:manualSwipe;
        if(!allowed||!e.isPrimary||e.button!==0||e.target.closest('input,textarea,select,[contenteditable]'))return;
        suppress=false;
        // A second swipe should advance from the pending card, not the nearest frame.
        const from=settleTarget??position();
        const index=stops.reduce((best,n,i)=>Math.abs(from-n)<Math.abs(from-stops[best])?i:best,0);
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:el.scrollLeft,from,index,active:false};
      });
      on(window,'pointermove',e=>{
        if(!drag||drag.id!==e.pointerId)return;
        const dx=e.clientX-drag.x;
        if(!drag.active) {
          // Wait through initial diagonal jitter. Native pan-y cancels vertical gestures.
          if(Math.abs(dx)<6||Math.abs(e.clientY-drag.y)>Math.abs(dx))return;
          if(settleFrame!==undefined){
            cancelAnimationFrame(settleFrame);
            settleFrame=undefined;
            settleTarget=undefined;
          }
          drag.left=el.scrollLeft;
          drag.active=true;
          // A quick release can retire the pointer before capture. Window listeners still finish it.
          try { el.setPointerCapture(e.pointerId); }
          catch(error) { if(error.name!=='NotFoundError')throw error; }
          el.dataset.tkDrag='';suppress=true;
        }
        let target=sign*(drag.left-dx);
        if(rule.snap)target=Math.max(stops[drag.index-1]??0,Math.min(stops[drag.index+1]??stops.at(-1),target));
        el.scrollLeft=sign*target;
      });
      const finish=e=>{
        if(!drag||drag.id!==e.pointerId)return;
        const {index,x,y,active,from}=drag;
        drag=null;
        // The release can arrive ahead of the last pointermove on a quick flick.
        const delta=sign*(x-e.clientX);
        if(!active){
          if(!rule.snap||e.type!=='pointerup'||Math.abs(delta)<6||Math.abs(delta)<Math.abs(e.clientY-y))return;
          el.dataset.tkDrag='';suppress=true;
        }
        const wrapped=e.type==='pointerup'&&Math.abs(delta)>25&&wrap(from,Math.sign(delta));
        if(rule.snap&&!wrapped){
          const direction=Math.sign(delta);
          const adjacent=stops[index+direction]??stops[index];
          const threshold=Math.min(25,Math.abs(adjacent-stops[index])/3);
          settle(e.type==='pointerup' && Math.abs(delta)>threshold?adjacent:stops[index]);
        }else delete el.dataset.tkDrag;
        setTimeout(()=>{suppress=false;},0);
      };
      on(window,'pointerup',finish);on(window,'pointercancel',finish);
      on(el,'click',e=>{if(suppress){e.preventDefault();e.stopImmediatePropagation();}},{capture:true});
    }
    measure();
    active.set(el,()=>{
      events.abort();cancelAnimationFrame(scrollFrame);
      cancelAnimationFrame(settleFrame);
      delete el.dataset.tkDrag;
      buttons.forEach(b=>b.remove());
      cards.forEach((card,i)=>prior[i]===null?card.removeAttribute('data-slide-active'):card.setAttribute('data-slide-active',prior[i]));
      saved.reverse().forEach(restore=>restore());
      el.scrollLeft=oldScroll;
    });
  }

  function clear() {
    observer?.disconnect();
    cancelAnimationFrame(frame);
    Array.from(active.values()).reverse().forEach(cleanup=>cleanup());
    active.clear();
  }
  function refresh() {
    const positions = new Map([...active.keys()].map(el=>[el,el.scrollLeft]));
    clear();
    if(!configs.length)return;
    const bp=breakpoint();
    for(const config of configs) {
      const rule=order.slice(0,order.indexOf(bp)+1).reverse().map(k=>config.rules[k]).find(Boolean);
      if(!rule?.enabled || !config.selector)continue;
      let nodes;
      try { nodes=document.querySelectorAll(config.selector); } catch { continue; }
      for(const el of nodes) {
        if(active.has(el) || !(el instanceof HTMLElement) || el===document.body || el===document.documentElement)continue;
        mount(el,config,rule);
        if(active.has(el)&&positions.has(el))el.scrollLeft=positions.get(el);
      }
    }
    observer ||= new MutationObserver(records=>{
      if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(node=>{
        if(node.nodeType!==1 || node.hasAttribute('data-tk-dot'))return false;
        if(active.has(r.target)||node.matches('[data-slider-next],[data-slider-prev],[data-slider-dots]'))return true;
        return configs.some(config=>{
          try {return r.target.matches?.(config.selector)||node.matches(config.selector)||node.querySelector(config.selector);}catch{return false;}
        });
      })))schedule();
    });
    observer.observe(document.body,{childList:true,subtree:true});
  }
  function schedule(){
    cancelAnimationFrame(frame);frame=requestAnimationFrame(refresh);
  }
  window.TVKitSliders = {
    apply(items) { configs=items;refresh(); },
    reset(){configs=[];clear();},
    refresh:schedule
  };
  let width=innerWidth;
  window.addEventListener('resize',()=>{
    if(innerWidth===width)return;
    width=innerWidth;
    if(configs.length)schedule();
  });
  const boot=()=>window.TVKitSliders.apply(window.TVKitSliderConfig || []);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else boot();
})();
