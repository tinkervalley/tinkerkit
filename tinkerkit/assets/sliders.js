(() => {
  'use strict';
  const order = ['desktop','tablet','landscape','portrait'];
  // Mobile Chromium can include overflowing content in innerWidth.
  const breakpoints = [992,768,478].map(min=>matchMedia('(min-width: '+min+'px)'));
  const breakpoint = () => order[breakpoints.findIndex(query=>query.matches)] || 'portrait';
  const pixels = value => parseFloat(value) || 0;
  const active = new Map();
  // Only style properties belong in the From field, never tween controls or callbacks.
  function inactiveStyles(source){
    const styles={};
    const aliases=['autoAlpha','x','y','z','xPercent','yPercent','scale','scaleX','scaleY','rotation','rotationX','rotationY','skewX','skewY'];
    for(const line of (source||'').split('\n')){
      const match=line.match(/^\s*([a-zA-Z][\w-]*|--[\w-]+)\s*:\s*(.+)$/);
      if(!match)continue;
      const [,name,raw]=match;
      const value=raw.trim().replace(/^(['"])(.*)\1$/,'$2');
      const cssName=name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
      if(value && (aliases.includes(name)||CSS.supports(cssName,value)||CSS.supports(cssName,'initial'))){
        styles[name]=Number.isFinite(Number(value))?Number(value):value;
      }
    }
    return styles;
  }
  // Bricks generates ID selectors even for nested grid, typography and overlay
  // styles. Mirror those rules without giving the copies duplicate DOM IDs.
  function copyStyles(copies){
    const ids=new Set();
    for(const copy of copies){
      for(const node of [copy,...copy.querySelectorAll('[data-tk-source-id]')]){
        if(node.dataset.tkSourceId)ids.add(node.dataset.tkSourceId);
      }
    }
    if(!ids.size)return;
    function collect(rules){
      let css='';
      for(const rule of rules){
        if(rule.selectorText){
          // Only copy matching selector groups. Keep pseudo-elements outside
          // :is() and preserve the ID's specificity without matching the original.
          if(!rule.selectorText.includes('#'))continue;
          for(const part of rule.selectorText.split(/,(?![^()]*\))/)){
            const selector=part.replace(/#([\w-]+)/g,(token,id)=>
              ids.has(id)?':is('+token+',[data-tk-source-id="'+id+'"]):where([data-tk-source-id="'+id+'"])':token);
            if(selector!==part)css+=selector+'{'+rule.style.cssText+'}';
          }
        }else if(rule.cssRules && /^@(media|supports|layer|container)\b/.test(rule.cssText)){
          const inner=collect(rule.cssRules);
          if(inner)css+=rule.cssText.split('{')[0]+'{'+inner+'}';
        }
      }
      return css;
    }
    const style=document.createElement('style');
    style.dataset.tkSliderStyles='';
    for(const sheet of document.styleSheets){
      if(sheet.disabled||sheet.ownerNode?.hasAttribute('data-tk-slider-styles'))continue;
      let rules;
      try {rules=sheet.cssRules;} catch {continue;}
      const css=collect(rules);
      if(css)style.append(sheet.media.mediaText?'@media '+sheet.media.mediaText+'{'+css+'}':css);
    }
    document.head.append(style);
    return style;
  }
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
  function mount(el, config, rule, previous, viewport) {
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
    const cards = Array.from(el.children).filter(c=>!c.matches('script,style,template,link,[hidden],[data-tke-layer],.bricks-pagination,.brx-query-trail') && getComputedStyle(c).display!=='none');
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
    const ticker=rule.loop && (rule.ticker || rule.scrubTicker) && cards.length>1;
    if(ticker)rule={...rule,snap:false};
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
    const controls = key=>Array.from(document.querySelectorAll('[data-slider-'+key+'="'+CSS.escape(config.id)+'"]')).filter(node=>!node.closest('[data-tk-copy]'));
    const prev=controls('prev'), next=controls('next');
    const dots=rule.dots?controls('dots'):[];
    let stops, buttons=[], lastIndex=-1, scrollFrame, drag, suppress=false;
    const position=()=>Math.abs(el.scrollLeft);
    let settleFrame, settleTarget, idle;
    const looping=ticker || rule.loop && cards.length>1 && el.scrollWidth>el.clientWidth+1;
    const copies=[];
    let origin=0,period=0,logicalStops;
    // Keep native scrolling across the seam. Only reset to the identical middle
    // copy after momentum stops, never while a finger is moving the rail.
    function recenter(){
      if(!looping||drag||settleFrame!==undefined)return;
      const x=position();
      if(x<origin-1 || x>=origin+period-1){
        const target=x+(x<origin-1?period:-period);
        el.scrollTo({left:sign*target,behavior:'instant'});
      }
    }
    function duplicate(card){
      const copy=card.cloneNode(true);
      copy.querySelectorAll('[data-tke-layer],[data-tke-part]').forEach(layer=>layer.remove());
      copy.querySelectorAll('[data-tke-body]').forEach(body=>body.replaceWith(...body.childNodes));
      copy.querySelectorAll('[data-tke-label]').forEach(label=>label.replaceWith(...label.firstElementChild.childNodes));
      copy.querySelectorAll('[data-tke-original]').forEach(icon=>delete icon.dataset.tkeOriginal);
      for(const el of [copy,...copy.querySelectorAll('[data-tke-host]')]){
        for(const name of ['data-tke-host','data-tke-button','data-tke-paint','data-tke-keep-ink','data-tke-layout','data-tke-outer','data-tke-before','data-tke-swap','data-tke-motion'])el.removeAttribute(name);
      }
      copy.dataset.tkCopy='';
      copy.setAttribute('aria-hidden','true');
      // A preview can be clicked, but must not create extra tab stops or form fields.
      const originals=[card,...card.querySelectorAll('*')].filter(el=>!el.hasAttribute('data-tke-body')&&!el.closest('[data-tke-layer],[data-tke-part],[data-tke-label]'));
      const mirrors=[copy,...copy.querySelectorAll('*')];
      mirrors.forEach(node=>{
        if(node.id){
          node.dataset.tkSourceId=node.id;
          node.removeAttribute('id');
        }
        if(node.matches('a,button,input,select,textarea,[tabindex],[contenteditable]'))node.setAttribute('tabindex','-1');
        if(node.matches('input,select,textarea,button'))node.removeAttribute('name');
        if(node.matches('script'))node.remove();
      });
      on(copy,'click',event=>{
        const original=originals[mirrors.indexOf(event.target)];
        event.preventDefault();event.stopPropagation();
        if(original)original.dispatchEvent(new MouseEvent('click',{
          bubbles:true,cancelable:true,view:window,ctrlKey:event.ctrlKey,metaKey:event.metaKey,shiftKey:event.shiftKey
        }));
      },{capture:true});
      copies.push(copy);
      return copy;
    }
    function nearest(x){
      return stops.reduce((best,n,i)=>Math.abs(x-n)<Math.abs(x-stops[best])?i:best,0);
    }
    const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
    const factory=rule.inactive && window.TVGSAP?.sliderFactory?.(config.id,viewport);
    const timelines=new Map();
    const from=rule.inactive && !factory && window.gsap ? inactiveStyles(rule.inactiveFrom) : {};
    const animate=Object.keys(from).length>0;
    const effects=new Map();
    function updateCard(card,index,current){
      const selected=index===current;
      card.toggleAttribute('data-slide-active',selected);
      if(factory){
        if(!selected && lastIndex!==-1 && index!==lastIndex)return;
        if(!timelines.has(card))timelines.set(card,factory(card));
        const tl=timelines.get(card);
        if(lastIndex<0 || reduced())tl.pause().progress(selected?1:0);
        else if(selected)tl.play();
        else tl.reverse();
        return;
      }
      if(!animate || (!selected && lastIndex!==-1 && index!==lastIndex))return;
      let effect=effects.get(card);
      if(!effect){
        if(selected)return;
        // A reversible style tween preserves the original inline values. Drive
        // its progress separately so both directions use the chosen ease.
        effect={style:window.gsap.to(card,{...from,paused:true,duration:1,ease:'none',lazy:false})};
        effects.set(card,effect);
      }
      effect.motion?.kill();
      const duration=lastIndex<0 || reduced()?0:rule.inactiveDuration??0.5;
      const finish=()=>{
        if(selected){
          effect.style.revert();
          effects.delete(card);
        }
      };
      if(!duration){
        effect.style.progress(selected?0:1);
        finish();
      }else{
        effect.motion=window.gsap.to(effect.style,{
          progress:selected?0:1,duration,ease:rule.inactiveEase||'expo.out',onComplete:finish
        });
      }
    }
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
          recenter();
        }
      }
      tick(startTime);
    }
    function go(x) {
      if(settleFrame!==undefined)return settle(x);
      el.scrollTo({left:sign*x,behavior:reduced()?'instant':'smooth'});
    }
    function move(dir) {
      const x=settleTarget??position();
      go(dir>0?stops.find(v=>v>x+1)??stops.at(-1):[...stops].reverse().find(v=>v<x-1)??0);
    }
    function update() {
      const x=position(),max=logicalStops.at(-1)-origin;
      const current=nearest(x)%logicalStops.length;
      const offset=looping?logicalStops[current]-origin:x;
      el.style.setProperty('--tk-slider-progress',String(max?Math.min(1,offset/max):0));
      if(current!==lastIndex) {
        cards.forEach((card,i)=>updateCard(card,i,current));
        copies.forEach((card,i)=>updateCard(card,i%cards.length,current));
        buttons.forEach((button,i)=>button.setAttribute('aria-current',String(i%logicalStops.length===current)));
        lastIndex=current;
      }
      for(const node of prev)node.setAttribute('aria-disabled',String(!looping&&x<=1));
      for(const node of next)node.setAttribute('aria-disabled',String(!looping&&x>=max-1));
    }
    function measure() {
      if(looping){
        const before=cards.map(duplicate),after=cards.map(duplicate);
        // Short logo strips can fit entirely within the viewport. Populate enough
        // trailing copies to keep the last frame before the wrap filled.
        if(ticker){
          const span=cards.reduce((sum,card)=>sum+card.offsetWidth,0);
          const repeats=Math.min(32,Math.ceil(el.clientWidth/Math.max(1,span)));
          for(let n=1;n<repeats;n++)after.push(...cards.map(duplicate));
        }
        const styles=copyStyles(copies);
        if(styles)saved.push(()=>styles.remove());
        function prepare(card){
          card.classList.remove('bricks-lazy-hidden');
          card.querySelectorAll('.bricks-lazy-hidden').forEach(node=>node.classList.remove('bricks-lazy-hidden'));
          for(const image of [card,...card.querySelectorAll('source,img')]){
            if(!image.matches('source,img'))continue;
            if(card.hasAttribute('data-tk-copy') && image.matches('img'))image.loading='eager';
            for(const key of ['sizes','srcset','src']){
              if(image.dataset[key]&&image.getAttribute(key)!==image.dataset[key])image.setAttribute(key,image.dataset[key]);
            }
          }
        }
        // A rail-relative observer can't tell if the entire slider is below
        // the fold. Leave Bricks lazy markers intact until the rail is near.
        const ahead=new IntersectionObserver(entries=>{
          for(const entry of entries)if(entry.isIntersecting){
            prepare(entry.target);
            ahead.unobserve(entry.target);
          }
        },{root:el,rootMargin:'0px '+el.clientWidth+'px'});
        const nearby=new IntersectionObserver(entries=>{
          if(!entries.some(entry=>entry.isIntersecting))return;
          nearby.disconnect();
          const buffer=Math.ceil(rule.auto?1:rule.count)+1;
          for(const group of [before,cards,after])group.forEach((card,i)=>{
            if(i<buffer||i>=cards.length-buffer)prepare(card);
            else ahead.observe(card);
          });
        },{rootMargin:'600px 0px'});
        nearby.observe(el);
        saved.push(()=>{nearby.disconnect();ahead.disconnect();});
        el.prepend(...before);el.append(...after);
        const rail=el.getBoundingClientRect();
        stops=[...before,...cards,...after].map(card=>{
          const rect=card.getBoundingClientRect();
          return position()+(rtl?rail.right-rect.right:rect.left-rail.left)-start-border;
        });
        logicalStops=stops.slice(cards.length,2*cards.length);
        origin=logicalStops[0];
        period=origin-stops[0];
        if(previous==null)previous=0;
      }else{
        logicalStops=stops=points(el,cards,rtl,start+border);
      }
      if(previous!=null)el.scrollTo({left:sign*(origin+previous),behavior:'instant'});
      buttons.forEach(b=>b.remove());buttons=[];lastIndex=-1;
      if(logicalStops.length>1)for(const container of dots)logicalStops.forEach((value,i)=>{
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
        if(e.key==='Home'||e.key==='End')go(e.key==='Home'?origin:logicalStops.at(-1));
        else move(e.key==='ArrowRight'?sign:-sign);
      }
    });
    on(el,'scroll',()=>{
      cancelAnimationFrame(scrollFrame);scrollFrame=requestAnimationFrame(update);
      if(looping && !ticker){
        clearTimeout(idle);
        idle=setTimeout(recenter,160);
      }
    },{passive:true});
    if(looping&&!ticker)on(el,'scrollend',recenter);
    if(rule.mouse || manualSwipe) {
      on(el,'dragstart',e=>{if(drag)e.preventDefault();});
      on(el,'pointerdown',e=>{
        const allowed=e.pointerType==='mouse'?rule.mouse:manualSwipe;
        if(!allowed||!e.isPrimary||e.button!==0||e.target.closest('input,textarea,select,[contenteditable]'))return;
        suppress=false;
        // A second swipe should advance from the pending card, not the nearest frame.
        const from=settleTarget??position();
        const index=nearest(from);
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:el.scrollLeft,index,active:false};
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
        const {index,x,y,active}=drag;
        drag=null;
        // The release can arrive ahead of the last pointermove on a quick flick.
        const delta=sign*(x-e.clientX);
        if(!active){
          if(!rule.snap||e.type!=='pointerup'||Math.abs(delta)<6||Math.abs(delta)<Math.abs(e.clientY-y))return;
          el.dataset.tkDrag='';suppress=true;
        }
        if(rule.snap){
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
    if(ticker && looping && period>0){
      // Keep fractional progress separately: many browsers round scrollLeft.
      const motion=matchMedia('(prefers-reduced-motion: reduce)');
      let raf,last,cursor=position(),written=cursor,visible=false,hover=false,held=false,paused=false,until=0;
      const direction=rule.reverseTicker?-1:1;
      const speed=rule.ticker?(rule.tickerSpeed??40):0;
      let travel=1,pending=0;
      const canRun=()=>visible && !document.hidden && !motion.matches && !paused && !hover && !held && !(el.contains(document.activeElement)&&document.activeElement.matches(':focus-visible'));
      function run(now){
        raf=null;
        if(!canRun()){last=null;pending=0;return;}
        const x=position();
        if(Math.abs(x-written)>1 || drag || now<until){
          cursor=x;
          if(Math.abs(x-written)>1)until=Math.max(until,now+200);
        }else{
          cursor+=direction*(pending+travel*speed*Math.min(now-(last??now),80)/1000);
          cursor=origin+((cursor-origin)%period+period)%period;
          el.scrollTo({left:sign*cursor,behavior:'instant'});
        }
        pending=0;written=position();last=now;
        if(speed)raf=requestAnimationFrame(run);
      }
      function resume(){
        last=null;pending=0;
        if(speed && !raf && canRun())raf=requestAnimationFrame(run);
      }
      function interrupt(){until=performance.now()+650;resume();}
      const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;resume();});
      observer.observe(el);
      saved.push(()=>{observer.disconnect();cancelAnimationFrame(raf);});
      on(document,'visibilitychange',resume);
      on(motion,'change',resume);
      on(el,'focusout',()=>queueMicrotask(()=>{if(!events.signal.aborted)resume();}));
      const linked=rule.scrubTicker || (rule.ticker && rule.followScroll);
      if(linked){
        // Ignore elastic overscroll at either end of the page.
        const pageY=()=>Math.max(0,Math.min(scrollY,document.scrollingElement.scrollHeight-innerHeight));
        let previousY=pageY();
        on(window,'scroll',()=>{
          const y=pageY(),dy=y-previousY;
          previousY=y;
          if(!dy || document.hidden || motion.matches)return;
          if(rule.followScroll)travel=Math.sign(dy);
          if(!rule.scrubTicker || !canRun() || drag || performance.now()<until)return;
          pending+=dy*(rule.scrubRatio??0.5);
          if(!raf)raf=requestAnimationFrame(run);
        },{passive:true});
      }
      on(el,'wheel',e=>{if(!linked || e.shiftKey || Math.abs(e.deltaX)>Math.abs(e.deltaY))interrupt();},{passive:true});
      on(el,'pointerdown',e=>{if(!linked || e.pointerType!=='touch')held=true;});
      const release=()=>{if(held){held=false;interrupt();}};
      on(window,'pointerup',release);on(window,'pointercancel',release);
      let touch;
      on(el,'touchstart',e=>{touch=e.touches[0];held=!linked;},{passive:true});
      if(linked)on(el,'touchmove',e=>{
        if(!touch || held)return;
        const dx=Math.abs(e.touches[0].clientX-touch.clientX);
        const dy=Math.abs(e.touches[0].clientY-touch.clientY);
        if(Math.max(dx,dy)>5){held=dx>dy;touch=null;}
      },{passive:true});
      if(!speed)on(el,'scroll',()=>{
        if(Math.abs(position()-written)>1)cursor=written=position();
      },{passive:true});
      on(el,'touchend',release,{passive:true});
      on(el,'touchcancel',release);
      for(const node of [...prev,...next,...buttons])on(node,'click',interrupt);
      if(rule.pauseHover){
        on(el,'pointerenter',e=>{if(e.pointerType==='mouse')hover=true;});
        on(el,'pointerleave',()=>{hover=false;resume();});
      }
      for(const control of controls('pause')){
        attr(control,'aria-pressed','false');
        on(control,'click',e=>{
          e.preventDefault();paused=!paused;
          controls('pause').forEach(c=>c.setAttribute('aria-pressed',String(paused)));
          resume();
        });
      }
    }

    function offset(){
      if(!looping)return position();
      const x=((position()-origin)%period+period)%period;
      return period-x<1?0:x;
    }
    active.set(el,{offset,stop(){
      for(const tl of timelines.values()){
        tl.revert();
        tl.data.releaseFlips();
        tl.data.splits.forEach(split=>split.revert());
      }
      timelines.clear();
      for(const effect of effects.values()){
        effect.motion?.kill();
        effect.style.revert();
      }
      effects.clear();
      clearTimeout(idle);
      events.abort();cancelAnimationFrame(scrollFrame);
      cancelAnimationFrame(settleFrame);
      delete el.dataset.tkDrag;
      buttons.forEach(b=>b.remove());
      cards.forEach((card,i)=>prior[i]===null?card.removeAttribute('data-slide-active'):card.setAttribute('data-slide-active',prior[i]));
      copies.forEach(copy=>copy.remove());
      saved.reverse().forEach(restore=>restore());
      el.scrollLeft=oldScroll;
    }});
  }

  function clear() {
    observer?.disconnect();
    cancelAnimationFrame(frame);
    Array.from(active.values()).reverse().forEach(instance=>instance.stop());
    active.clear();
  }
  function refresh() {
    const positions = new Map([...active].map(([el,instance])=>[el,instance.offset()]));
    clear();
    if(!configs.length)return;
    const bp=breakpoint();
    for(const config of configs) {
      const viewport=order.slice(0,order.indexOf(bp)+1).reverse().find(k=>config.rules[k]);
      const rule=config.rules[viewport];
      if(!rule?.enabled || !config.selector)continue;
      let nodes;
      try { nodes=document.querySelectorAll(config.selector); } catch { continue; }
      for(const el of nodes) {
        if(active.has(el) || !(el instanceof HTMLElement) || el===document.body || el===document.documentElement || el.closest('[data-tk-copy]'))continue;
        mount(el,config,rule,positions.get(el),viewport);
      }
    }
    observer ||= new MutationObserver(records=>{
      if(records.some(r=>[...r.addedNodes,...r.removedNodes].some(node=>{
        if(node.nodeType!==1 || node.hasAttribute('data-tk-dot') || r.target.closest?.('[data-tk-copy]'))return false;
        if(active.has(r.target)||node.matches('[data-slider-next],[data-slider-prev],[data-slider-dots],[data-slider-pause]'))return true;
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
    inactiveStyles,
    apply(items) { configs=items;refresh(); },
    reset(){configs=[];clear();},
    refresh:schedule
  };
  for(const query of breakpoints)query.addEventListener('change',schedule);
  let width=document.documentElement.clientWidth;
  window.addEventListener('resize',()=>{
    if(document.documentElement.clientWidth===width)return;
    width=document.documentElement.clientWidth;
    if(configs.length)schedule();
  });
  const boot=()=>window.TVKitSliders.apply(window.TVKitSliderConfig || []);
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});
  else if(!window.TVGSAP && window.TVGSAP_CONFIG?.some(c=>c.sliderCard))document.addEventListener('tv-gsap:ready',boot,{once:true});
  else boot();
})();
