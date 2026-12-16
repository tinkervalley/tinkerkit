(() => {
  'use strict';
  const gsap=window.gsap;
  let dispose;
  function properties(text){
    const vars={};
    for(const line of text.split('\n')){
      if(!line.trim())continue;
      const pair=line.match(/^\s*([a-zA-Z][\w-]*|--[\w-]+)\s*:\s*(.+)$/);
      if(!pair)throw Error('Use one header property per line: '+line);
      const name=pair[1], value=pair[2].trim().replace(/;$/,'').replace(/^(['"])(.*)\1$/,'$2');
      const css=name.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
      if(!value || !(CSS.supports(css,'initial') || ['autoAlpha','x','y','xPercent','yPercent','scaleX','scaleY','rotation','rotationX','rotationY','skewX','skewY'].includes(name))){
        throw Error('Check header property: '+name);
      }
      if(name==='translate')throw Error('Use x or y instead of translate. Hide on scroll uses translate.');
      vars[name]=Number.isFinite(Number(value))?Number(value):value;
    }
    return vars;
  }
  function reset(){dispose?.();dispose=null;}
  function apply(config,linked,hideConfig,wasHidden=false){
    reset();
    const top=properties(config.top), scrolled=properties(config.scrolled);
    const nodes=Array.from(document.querySelectorAll(config.selector)).filter(el=>el instanceof HTMLElement && el!==document.body && el!==document.documentElement);
    if(!nodes.length)return 0;
    const events=new AbortController();
    const options={signal:events.signal,passive:true};
    const widths=[992,768,478].map(width=>matchMedia('(min-width: '+width+'px)'));
    const viewport=()=>['desktop','tablet','mobileLandscape','mobilePortrait'][widths.filter(m=>!m.matches).length];
    const current=viewport();
    const offsets=config.offsets?.[current];
    const offset=offsets?.offset??config.offset;
    const hideOffset=offsets?.hideOffset??config.hideOffset;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const ease=config.ease||'expo.out';
    const duration=()=>reduced.matches?0:config.duration;
    const position=()=>Math.max(0,Math.min(window.scrollY,document.documentElement.scrollHeight-innerHeight));
    const pinned=()=>document.body.hasAttribute('data-menu-active') || nodes.some(el=>el.matches(':focus-within'));
    let last=position(), hidden=wasHidden && last>hideOffset && !pinned(), past=last>offset, frame;
    const controllers=nodes.map(el=>{
      const original=el.style.translate;
      const progress={hide:0};
      let state, motion, slide;
      const context=gsap.context(()=>{
        if(config.sticky && !['sticky','fixed'].includes(getComputedStyle(el).position)){
          gsap.set(el,{position:'sticky',top:'var(--wp-admin--admin-bar--height, 0px)',zIndex:100});
        }
      });
      const timeline=window.TVGSAP?.headerTimeline?.(el,true,linked);
      if(timeline){
        timeline.pause().totalProgress(past?1:0);
      }else context.add(()=>{
        if(Object.keys(top).length)gsap.set(el,top);
        if(Object.keys(scrolled).length){
          state=gsap.to(el,{...scrolled,paused:true,duration:1,ease:'none',lazy:false});
          state.progress(past?1:0);
        }
      });
      const hideTimeline=config.hide && window.TVGSAP?.headerTimeline?.(el,'hide',hideConfig);
      function drive(tl,forward){
        if(reduced.matches)tl.pause().totalProgress(forward?1:0);
        else if(forward)tl.play();
        else tl.reverse();
      }
      function renderSlide(){
        el.style.translate=progress.hide?'0 calc(-'+(100*progress.hide)+'% - '+(progress.hide*(parseFloat(getComputedStyle(el).top)||0))+'px)':original;
      }
      if(hidden){
        if(hideTimeline)hideTimeline.pause().totalProgress(1);
        else if(!config.visualHide){progress.hide=1;renderSlide();}
      }
      return {
        change(){
          if(timeline)return drive(timeline,past);
          if(!state)return;
          motion?.kill();
          motion=gsap.to(state,{progress:past?1:0,duration:duration(),ease});
        },
        move(){
          if(hideTimeline)return drive(hideTimeline,hidden);
          // Preserve pre-timeline beta headers until their first published hide animation.
          if(config.visualHide)return;
          slide?.kill();
          slide=gsap.to(progress,{hide:hidden?1:0,duration:duration(),ease,onUpdate:renderSlide});
        },
        stop(){
          motion?.kill();slide?.kill();
          for(const tl of [hideTimeline,timeline]){
            if(!tl)continue;
            tl.revert();
            tl.data.releaseFlips();
            tl.data.splits.forEach(split=>split.revert());
          }
          context.revert();
          if(config.hide)el.style.translate=original;
        }
      };
    });
    function update(){
      frame=null;
      const y=position();
      if(past!==(y>offset)){
        past=!past;
        controllers.forEach(c=>c.change());
      }
      const delta=y-last;
      const visible=pinned();
      const next=config.hide && !visible && y>hideOffset && (Math.abs(delta)<4?hidden:delta>0);
      if(Math.abs(delta)>=4 || visible || y<=hideOffset)last=y;
      if(next!==hidden){
        hidden=next;
        controllers.forEach(c=>c.move());
      }
    }
    function schedule(){if(frame==null)frame=requestAnimationFrame(update);}
    // Rebuild only across width boundaries, never on mobile toolbar height changes.
    function switchViewport(){
      if(current!==viewport())apply(config,linked,hideConfig,hidden);
    }
    widths.forEach(m=>m.addEventListener('change',switchViewport,options));
    window.addEventListener('scroll',schedule,options);
    window.addEventListener('pageshow',schedule,options);
    document.addEventListener('focusin',schedule,options);
    const menu=new MutationObserver(schedule);
    menu.observe(document.body,{attributes:true,attributeFilter:['data-menu-active']});
    dispose=()=>{
      events.abort();menu.disconnect();cancelAnimationFrame(frame);
      controllers.forEach(c=>c.stop());
    };
    return nodes.length;
  }
  window.TVKitHeader={apply,reset,properties};
  if(window.TVKitHeaderConfig?.published){
    try{apply(window.TVKitHeaderConfig);}catch(error){console.warn('TinkerKit header:',error.message);}
  }
})();
