(function (window, document) {
  'use strict';

  const gsap = window.gsap;
  if (!gsap) return;

  const ScrollTrigger = window.ScrollTrigger;
  const SplitText = window.SplitText;
  const Flip = window.Flip;
  if (Flip) gsap.registerPlugin(Flip);
  if (ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
  if (SplitText) gsap.registerPlugin(SplitText);

  const registry = new Map();
  const triggerUpdates = new Set();
  const mediaContexts = [];
  let mutationObserver = null;
  let scanTimer = null;
  let rebuilding = false;
  const configs = Array.isArray(window.TVGSAP_CONFIG) ? window.TVGSAP_CONFIG : [];
  const editor = window.TVGSAP_VISUAL_PREVIEW && window.parent !== window;
  let live = false, scanFrame;
  const scopes = new Set(['document', 'trigger', 'eventTarget', 'children', 'directChildren', 'parent', 'closest', 'siblings']);

  function safeQuery(root, selector, all = true) {
    if (!root || !selector) return [];
    try { return all ? Array.from(root.querySelectorAll(selector)) : [root.querySelector(selector)].filter(Boolean); }
    catch (error) { console.warn('[TV GSAP] Invalid selector:', selector, error); return []; }
  }

  function unique(items) { return Array.from(new Set(items.filter(Boolean))); }

  function contextValue(source, property, context) {
    const element = source === 'eventTarget' ? (context.event?.target || context.trigger) : context.trigger;
    if (!element) return '';
    if (property.startsWith('attr:')) return element.getAttribute(property.slice(5)) || '';
    return element.dataset?.[property] ?? element.getAttribute(property) ?? '';
  }

  function expandSelector(selector, context) {
    if (typeof selector !== 'string') return selector;
    let expanded = selector.replace(/\{(trigger|eventTarget)\.([^}]+)\}/g, (_, source, property) => CSS.escape(String(contextValue(source, property, context))));
    expanded = expanded.replace(/(["'])((?:trigger|eventTarget))\.([A-Za-z][\w-]*)\1/g, (_, quote, source, property) => `${quote}${CSS.escape(String(contextValue(source, property, context)))}${quote}`);
    return expanded;
  }

  // Split before expanding attributes so data values never become operators.
  function targetPath(selector) {
    const parts = [];
    let start = 0, quote = '';
    for (let i = 0; i < selector.length; i++) {
      const char = selector[i];
      if (char === '\\') { i++; continue; }
      if (quote) {
        if (char === quote) quote = '';
      } else if (char === '"' || char === "'") {
        quote = char;
      } else if (char === '>' && selector[i + 1] === '>') {
        parts.push(selector.slice(start, i).trim());
        start = i + 2;
        i++;
      }
    }
    parts.push(selector.slice(start).trim());
    return parts;
  }

  function resolveDefinition(definition, context) {
    try { return resolvePath(definition, context); }
    catch (error) {
      if (error.name !== 'SyntaxError') throw error;
      console.warn('[TV GSAP] Invalid target:', definition, error);
      return [];
    }
  }

  function resolvePath(definition, context) {
    if (typeof definition === 'string') definition = {scope: 'document', selector: definition};
    const scope = scopes.has(definition.scope) ? definition.scope : 'document';
    if (definition.selector === '' && !['trigger','eventTarget'].includes(scope)) return [];
    const path = targetPath(definition.selector || '*');
    if (path.some(part => !part)) return [];
    const selector = expandSelector(path.shift(), context);
    const trigger = context.trigger;
    let targets = [];

    switch (scope) {
      case 'trigger':
        targets = !definition.selector || selector === '&' ? [trigger] : safeQuery(trigger, selector);
        break;
      case 'eventTarget': {
        const target = context.event?.target || trigger;
        targets = !definition.selector || selector === '&' ? [target] : (target.matches?.(selector) ? [target] : safeQuery(target, selector));
        break;
      }
      case 'children': targets = safeQuery(trigger, selector); break;
      case 'directChildren': targets = Array.from(trigger?.children || []).filter((item) => selector === '*' || item.matches(selector)); break;
      case 'parent': {
        const parent = trigger?.parentElement;
        targets = parent && (selector === '*' || parent.matches(selector)) ? [parent] : [];
        break;
      }
      case 'closest': targets = trigger?.closest ? [trigger.closest(selector)].filter(Boolean) : []; break;
      case 'siblings': targets = Array.from(trigger?.parentElement?.children || []).filter((item) => item !== trigger && (selector === '*' || item.matches(selector))); break;
      default: targets = safeQuery(document, selector, definition.all !== false); break;
    }

    for (const part of path) {
      const inner = expandSelector(part, context);
      targets = unique(targets.flatMap(root => safeQuery(root, inner)));
    }
    if (definition.exclude) {
      const exclude = expandSelector(definition.exclude, context);
      targets = targets.filter((item) => !item.matches(exclude));
    }
    return targets;
  }

  function resolveTargets(definitions, context) {
    const list = Array.isArray(definitions) ? definitions : [definitions || {scope: 'trigger', selector: '&'}];
    return unique(list.flatMap((definition) => resolveDefinition(definition, context)));
  }

  function splitTargets(targets, options, context) {
    if (!options?.enabled || !SplitText) return targets;
    const property = ['chars', 'words', 'lines'].includes(options.target) ? options.target : 'chars';
    const types = new Set(String(options.type || 'words,chars').split(',').map((type) => type.trim()).filter(Boolean));
    // Keep exported configurations resilient when Animate or Mask requests a
    // collection omitted from Split type (for example target lines + words,chars).
    types.add(property);
    if (['chars', 'words', 'lines'].includes(options.mask)) types.add(options.mask);
    const type = Array.from(types).join(',');
    const instances = targets.map((target) => SplitText.create(target, {
      type,
      autoSplit: Boolean(options.autoSplit),
      mask: options.mask || undefined,
      aria: options.aria || 'auto'
    }));
    context.splits.push(...instances);
    return instances.flatMap((instance) => instance[property] || []);
  }

  // Let the browser resolve both ends of a CSS animation against the live
  // cascade. Only GSAP advances its clock (including stagger, seek and reverse).
  gsap.registerPlugin({
    name: 'tkLiveCSS',
    rawVars: true,
    init(target, spec) {
      if (typeof spec?.apply !== 'function') return false;
      this.apply = spec.apply;
      this.target = target;
      this.start = spec.start;
      return true;
    },
    render(ratio, data) {
      data.apply(data.target, data.start ? 0 : ratio);
    }
  });

  const originModes=new Set(['click','clickCenter','triggerCenter','previousClick']);
  const originKey='tk:previous-click';
  const viewport=()=>[document.documentElement.clientWidth,document.documentElement.clientHeight];
  const middle=()=>viewport().map(size=>size/2);
  function center(el){
    if(!el || el===document.documentElement)return middle();
    const box=el.getBoundingClientRect();
    return [box.left+box.width/2,box.top+box.height/2];
  }
  function interaction(event,trigger){
    const control=event?.target?.closest?.('a[href],button,input,[role="button"],[role="link"]');
    const clickCenter=center(control || trigger || event?.target);
    const pointer=Number.isFinite(event?.clientX) && Number.isFinite(event?.clientY) &&
      !(event.detail===0 && !event.clientX && !event.clientY && !event.pointerType);
    return {click:pointer?[event.clientX,event.clientY]:clickCenter,clickCenter,triggerCenter:control===trigger?clickCenter:center(trigger)};
  }
  function previousPoint(){
    if(editor)return;
    try{
      const saved=JSON.parse(sessionStorage.getItem(originKey));
      sessionStorage.removeItem(originKey);
      if(saved?.url===location.href && Date.now()-saved.time<60000 &&
        performance.getEntriesByType('navigation')[0]?.type==='navigate' &&
        Array.isArray(saved.point) && saved.point.length===2 && saved.point.every(Number.isFinite))return saved.point;
    }catch{}
  }
  const previous=previousPoint();
  function navigationPoint(event,link){
    const size=viewport();
    return interaction(event,link).click.map((v,i)=>v/(size[i]||1));
  }
  function rememberPoint(url,point){
    if(editor)return;
    try{
      sessionStorage.setItem(originKey,JSON.stringify({url,time:Date.now(),point}));
    }catch{}
  }
  function localOrigin(target,mode,context){
    const point=mode==='previousClick'?viewport().map((size,i)=>size*(previous?.[i]??.5)):
      context.points?.[mode] || center(context.trigger);
    const box=target.getBoundingClientRect();
    const x=(point[0]-box.left)*(box.width && target.offsetWidth?target.offsetWidth/box.width:1);
    const y=(point[1]-box.top)*(box.height && target.offsetHeight?target.offsetHeight/box.height:1);
    return x+'px '+y+'px';
  }
  // A pivot is fixed for the entire tween, not interpolated from the old origin.
  // Recompute on a new interaction, never against the changing box on each frame.
  gsap.registerPlugin({
    name:'tkOrigin',rawVars:true,priority:10,
    init(target,spec){
      if(!target.style || !spec?.resolve)return false;
      this.target=target;
      this.spec=spec;
      this.value=spec.resolve(target);
      this.version=spec.version();
      this.old=target.style.transformOrigin;
      this.priority=target.style.getPropertyPriority('transform-origin');
      return true;
    },
    render(ratio,data){
      const {target,spec}=data;
      if(gsap.core.reverting()){
        target.style.setProperty('transform-origin',data.old,data.priority);
        return;
      }
      const version=spec.version();
      if(data.version!==version || !data.value){
        data.version=version;
        data.value=spec.resolve(target);
      }
      target.style.transformOrigin=data.value;
    }
  });
  function applyOrigins(from,to,context){
    const mode=[to.transformOrigin,to['transform-origin'],from.transformOrigin,from['transform-origin']].find(value=>originModes.has(value));
    if(!mode)return;
    context.dynamic=true;
    for(const vars of [from,to]){
      delete vars.transformOrigin;
      delete vars['transform-origin'];
    }
    to.tkOrigin={version:()=>context.points,resolve:target=>localOrigin(target,mode,context)};
  }

  function liveStyles(method, from, to, context) {
    if (method === 'set' || !window.Element.prototype.animate) return;
    const explicit = method === 'fromTo';
    const first = {offset:0}, last = {offset:1};
    for (const key of Object.keys(to)) {
      const start = explicit ? from[key] : undefined;
      if (![start,to[key]].some(v => typeof v === 'string' && v.includes('var('))) continue;
      // Custom properties can swap each other; keep their atomic snapshot.
      // GSAP aliases (x, y, scale, etc.) must stay with its transform engine.
      if (key.startsWith('--') || ['transform','translate','rotate','scale','x','y'].includes(key)) continue;
      const property = key.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      if (!(property in document.documentElement.style) || ['offset','easing','composite'].includes(property)) continue;
      const cssValue = v => typeof v === 'number' ? v + (gsap.config().units[property] || '') : v;
      if (start != null) first[property] = cssValue(start);
      last[property] = cssValue(to[key]);
      delete from[key];
      delete to[key];
    }
    if (Object.keys(last).length === 1) return;
    const players = new Map();
    const implicit = Object.keys(first).length === 1;
    function apply(target, ratio) {
      let player = players.get(target);
      if ((implicit && ratio === 0) || gsap.core.reverting()) {
        player?.cancel();
        players.delete(target);
        return;
      }
      if (!player) {
        player = target.animate([first,last], {duration:1000,fill:'both'});
        player.pause();
        players.set(target,player);
      }
      player.currentTime = ratio * 1000;
    }
    to.tkLiveCSS = {apply};
    if (explicit) from.tkLiveCSS = {apply,start:true};
    context.stepCleanups.push(() => {
      players.forEach(player => player.cancel());
      players.clear();
    });
  }

  function normalizeVars(vars, method) {
    const output = Object.assign({}, vars || {});
    // GSAP treats var() on a custom property as a discrete string. Read the
    // actual value at tween initialization, separately for each target.
    if (method !== 'set') {
      for (const [key, value] of Object.entries(output)) {
        if (!key.startsWith('--') || typeof value !== 'string') continue;
        const ref = value.trim().match(/^var\(\s*(--[\w-]+)\s*(?:,\s*([^()]+))?\)$/);
        if (!ref) continue;
        output[key] = (_, target) =>
          getComputedStyle(target).getPropertyValue(ref[1]).trim() || ref[2]?.trim() || value;
      }
    }
    if (output.stagger && typeof output.stagger === 'string' && output.stagger.trim().startsWith('{')) {
      try { output.stagger = JSON.parse(output.stagger); } catch (_) {}
    }
    return output;
  }

  function conditionMatches(condition, matches) {
    return !condition || condition === 'all' || Boolean(matches?.[condition]);
  }

  // Adjacent Flip steps at "<" share one before/after measurement.
  function groupSteps(steps, matches) {
    const groups = [];
    for (const step of steps) {
      if (!conditionMatches(step.condition, matches)) continue;
      const previous = groups[groups.length - 1];
      if (step.method === 'flip' && previous?.[0].method === 'flip' &&
          (step.position === '<' || (step.position != null && step.position !== '' &&
           Number(step.position) === Number(previous[0].position)))) {
        previous.push(step);
      } else groups.push([step]);
    }
    return groups;
  }

  function cssChanges(vars) {
    // Let the browser expand shorthands so reversing restores each longhand.
    const style = document.createElement('div').style;
    for (const [key, value] of Object.entries(vars)) {
      if (['duration', 'delay', 'ease', 'easeReverse', 'stagger'].includes(key)) continue;
      const property = key.startsWith('--') ? key : key.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
      style.setProperty(property, String(value));
    }
    return Array.from(style, key => [key, style.getPropertyValue(key)]);
  }

  const flipOwners = new WeakMap();
  function addFlip(timeline, group, context, position) {
    if (!Flip) { console.warn('[TV GSAP] Flip is unavailable.'); return; }
    const changes = new Map();
    for (const step of group) {
      const properties = cssChanges(step.toVars || {});
      const mode=step.toVars?.transformOrigin ?? step.toVars?.['transform-origin'];
      if(originModes.has(mode)){
        context.dynamic=true;
        properties.push(['transform-origin',target=>localOrigin(target,mode,context)]);
      }
      for (const target of resolveTargets(step.targets, context)) {
        if (!target.style) continue;
        if (!changes.has(target)) changes.set(target, []);
        changes.get(target).push(...properties);
      }
    }
    const targets = Array.from(changes.keys());
    if (!targets.length) return;
    context.animationTargets.push(...targets);
    let animation, previous = 0;
    const saved = [];
    let dimensions = [];
    const restoreDimensions = () => dimensions.forEach(([style, key, value, priority]) => style.setProperty(key, value, priority));
    const release = () => {
      if (!animation) return;
      animation.progress(1).kill();
      restoreDimensions();
      animation = null;
      saved.reverse().forEach(([style, key, value, priority]) => style.setProperty(key, value, priority));
      saved.length = 0;
      targets.forEach(target => {
        if (flipOwners.get(target)?.release === release) flipOwners.delete(target);
      });
    };
    context.stepCleanups.push(release);
    const proxy = {get amount() { return 0; }, set amount(value) {
      const reversing = value < previous;
      previous = value;
      if (value <= 0) return release();
      if (!animation) {
        if (reversing) return;
        const state = Flip.getState(targets, {kill: false});
        // Interrupt other triggers only after measuring the in-flight layout.
        for (const target of targets) {
          const owner = flipOwners.get(target);
          if (owner && owner.context !== context) owner.release();
        }
        changes.forEach((properties, target) => {
          const style = target.style;
          for (const [key, next] of properties) {
            saved.push([style, key, style.getPropertyValue(key), style.getPropertyPriority(key)]);
            style.setProperty(key, typeof next==='function'?next(target):next);
          }
          flipOwners.set(target, {context, release});
        });
        // Flip parses inline dimensions numerically. Measure CSS expressions
        // in pixels, then restore the responsive declaration immediately.
        dimensions = [];
        targets.forEach(target => {
          for (const key of ['width', 'height']) {
            const value = target.style[key];
            if (value && !value.endsWith('px')) {
              dimensions.push([target.style, key, value, target.style.getPropertyPriority(key), getComputedStyle(target)[key]]);
            }
          }
        });
        dimensions.forEach(([style, key, , priority, px]) => style.setProperty(key, px, priority));
        try {
          animation = Flip.from(state, {paused: true, scale: true, duration: 1, ease: 'none'});
        } finally {
          restoreDimensions();
        }
      }
      animation.progress(value);
      if (value >= 1) restoreDimensions();
    }};
    const {duration = 0.6, delay = 0, ease = 'power2.out', easeReverse} = group[0].toVars || {};
    timeline.to(proxy, {amount: 1, duration, delay, ease, easeReverse, lazy: false}, position);
  }

  function buildTimeline(config, trigger, event, matches) {
    const context = {trigger, event, splits: [], animationTargets: [], stepCleanups: []};
    if(event)context.points=interaction(event,trigger);
    const timelineOptions = Object.assign({}, config.timeline || {});
    // Always construct non-scroll timelines while paused so all immediateRender
    // states exist before playback begins. This prevents zero-delay load flicker.
    timelineOptions.paused = config.trigger?.type !== 'scroll';

    if (config.trigger?.type === 'scroll' && ScrollTrigger) {
      timelineOptions.paused = false;
      timelineOptions.scrollTrigger = Object.assign({}, config.scrollTrigger || {}, {
        trigger: (config.scrollTrigger?.triggerSelector ? safeQuery(trigger || document, config.scrollTrigger.triggerSelector, false)[0] : trigger) || config.trigger.selector
      });
    }

    const timeline = gsap.timeline(timelineOptions);
    groupSteps(config.steps || [], matches).forEach(group => {
      const step = group[0];
      const position = step.position === '' || step.position == null ? '>' : step.position;
      if (step.method === 'flip') return addFlip(timeline, group, context, position);
      let targets = resolveTargets(step.targets, context);
      context.animationTargets.push(...targets);
      targets = splitTargets(targets, step.splitText, context);
      if (!targets.length) return;
      const fromVars = normalizeVars(step.fromVars, step.method);
      const toVars = normalizeVars(step.toVars, step.method);
      applyOrigins(fromVars,toVars,context);
      liveStyles(step.method, fromVars, toVars, context);
      if (step.method === 'fromTo') timeline.fromTo(targets, fromVars, toVars, position);
      else if (step.method === 'from') timeline.from(targets, toVars, position);
      else if (step.method === 'set') timeline.set(targets, toVars, position);
      else timeline.to(targets, toVars, position);
    });
    timeline.data = Object.assign({}, timeline.data, {tvGsap: true, configId: config.id, trigger, splits: context.splits, animationTargets: unique(context.animationTargets)});
    timeline.data.releaseFlips = () => context.stepCleanups.slice().reverse().forEach(cleanup => cleanup());
    timeline.data.activate=(event,source)=>{
      timeline.data.event=event;
      if(context.dynamic)context.points=interaction(event,source);
    };
    // Keep time-zero Set steps in force even while waiting for entrance progress.
    if(config.flashMode==='initial' && ['load','pageEntrance'].includes(config.trigger?.type)){
      timeline.render(0,true,true);
    }
    return timeline;
  }

  function triggerElements(config) {
    const selector = config.trigger?.selector;
    return selector ? safeQuery(document, selector) : [document.documentElement];
  }

  function bindInteractive(config, trigger, timeline) {
    const type = config.trigger.type;
    const reverse = () => config.trigger.reverseOnLeave && timeline.reverse();
    const play = (event) => { timeline.data.activate(event,trigger); timeline.play(); };
    const toggle = (event) => {
      if(timeline.reversed() || timeline.progress()===0)play(event);
      else timeline.reverse();
    };
    const playThenFollowLink = (event) => {
      if (event.defaultPrevented || event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = event.target?.closest?.('a[href]') || trigger.closest?.('a[href]') || trigger.querySelector?.('a[href]');
      if (!link || !link.href) { play(event); return; }
      event.preventDefault();
      timeline.data.activate(event,trigger);
      const destination = link.href;
      const point=navigationPoint(event,link);
      const target = link.getAttribute('target') || '_self';
      timeline.eventCallback('onComplete', () => {
        timeline.eventCallback('onComplete', null);
        if (target === '_self') {
          if(link.origin===location.origin)rememberPoint(destination,point);
          window.location.assign(destination);
        }
        else window.open(destination, target);
      });
      timeline.restart();
    };
    const listeners = [];
    const on = (eventName, handler, options) => { trigger.addEventListener(eventName, handler, options); listeners.push(() => trigger.removeEventListener(eventName, handler, options)); };
    const onElement = (element, eventName, handler, options) => { element.addEventListener(eventName, handler, options); listeners.push(() => element.removeEventListener(eventName, handler, options)); };

    const useHoverClickFallback = () => {
      const fallback = config.trigger.hoverFallback || 'none';
      if (fallback === 'mobileDown') return window.matchMedia('(max-width: 767px)').matches;
      if (fallback === 'tabletDown') return window.matchMedia('(max-width: 991px)').matches;
      if (fallback === 'touch') return window.matchMedia('(hover: none), (pointer: coarse)').matches;
      return false;
    };

    const restart = (event) => { timeline.data.activate(event,trigger); timeline.restart(); };
    const clickHandler = config.trigger.continueLink ? playThenFollowLink : (config.trigger.clickToggleReverse ? toggle : (config.trigger.clickRestart ? restart : play));
    if (type === 'hover') {
      if (useHoverClickFallback()) on('click', clickHandler);
      else { on('mouseenter', play); on('mouseleave', reverse); }
    }
    else if (type === 'click') { on('click', clickHandler); if (config.trigger.reverseOnLeave) on('mouseleave', reverse); }
    else if (type === 'dblclick') on('dblclick', play);
    else if (type === 'focus') { on('focusin', play); on('focusout', reverse); }
    else if (type === 'custom') on(config.trigger.eventName || 'tv-gsap:play', play);

    const clickCapable = type === 'click' || (type === 'hover' && useHoverClickFallback());
    if (clickCapable && config.trigger.reverseSelector) {
      const reverseSelector = expandSelector(config.trigger.reverseSelector, {trigger, event: null});
      safeQuery(document, reverseSelector).forEach((element) => onElement(element, 'click', (event) => {
        event.preventDefault();
        timeline.reverse();
      }));
    }
    if (clickCapable && config.trigger.clickOutsideReverse) {
      onElement(document, 'click', (event) => {
        // Ignore the activation click even when the trigger sits outside the animated panel.
        if (trigger.contains(event.target)) return;
        const animatedTargets = timeline.data?.animationTargets || [];
        const clickedInsideAnimation = animatedTargets.some((target) => target === event.target || target.contains?.(event.target));
        if (!clickedInsideAnimation) timeline.reverse();
      });
    }
    return listeners;
  }

  function activePane(root) {
    return root.querySelector(':scope > .tab-content > .tab-pane.brx-open');
  }

  // Temporarily move the active fill behind the labels. Leave Bricks in
  // charge of text, focus, hover styles and the resting appearance.
  function tabIndicator(root,trigger){
    const menu=root.querySelector(':scope > .tab-menu');
    if(!menu)return null;
    const selected=()=>menu.querySelector(':scope > .tab-title.brx-open');
    let previous=selected(),restore=null,animation=null;
    const pill=document.createElement('span');
    pill.setAttribute('aria-hidden','true');
    pill.style.cssText='position:absolute;pointer-events:none;z-index:-1;box-sizing:border-box;margin:0;padding:0;left:0;top:0;';
    function finish(){
      animation?.kill();animation=null;
      pill.remove();
      restore?.();restore=null;
    }
    function move(){
      const next=selected();
      if(next===previous)return;
      const old=previous;
      previous=next;
      const start=(animation?pill:old)?.getBoundingClientRect();
      finish();
      if(!next||!start?.width||!menu.offsetWidth||!next.offsetWidth||trigger.titleDuration===0||
        matchMedia('(prefers-reduced-motion: reduce)').matches)return;
      const style=getComputedStyle(next);
      if(style.backgroundColor==='rgba(0, 0, 0, 0)'&&style.backgroundImage==='none')return;
      pill.style.background=style.background;
      pill.style.borderRadius=style.borderRadius;
      const undo=[];
      function override(el,key,value){
        const prior=el.style.getPropertyValue(key),priority=el.style.getPropertyPriority(key);
        undo.push(()=>el.style.setProperty(key,prior,priority));
        el.style.setProperty(key,value,'important');
      }
      restore=()=>undo.reverse().forEach(fn=>fn());
      if(getComputedStyle(menu).position==='static')override(menu,'position','relative');
      override(menu,'isolation','isolate');
      override(next,'background-color','transparent');
      override(next,'background-image','none');
      menu.append(pill);
      const rect=menu.getBoundingClientRect();
      const sx=menu.offsetWidth/rect.width,sy=menu.offsetHeight/rect.height;
      const box=r=>({left:(r.left-rect.left)*sx-menu.clientLeft+menu.scrollLeft,
        top:(r.top-rect.top)*sy-menu.clientTop+menu.scrollTop,width:r.width*sx,height:r.height*sy});
      animation=gsap.fromTo(pill,box(start),{...box(next.getBoundingClientRect()),
        duration:Math.max(0,trigger.titleDuration??.45),ease:trigger.titleEase||'expo.out',onComplete:finish});
    }
    window.addEventListener('resize',finish);
    return {move,stop(){window.removeEventListener('resize',finish);finish();}};
  }

  // Bricks owns selection, display and keyboard navigation. Observe its final
  // panel state rather than guessing the destination from a click or tab ID.
  const isTab=c=>['tabChange','tabExit'].includes(c.trigger?.type);
  function watchTabs(root, entries, matches) {
    const title=entries.find(c=>c.trigger.type==='tabChange'&&c.trigger.slideTitle);
    const indicator=title?tabIndicator(root,title.trigger):null;
    let current=activePane(root), display=current&&getComputedStyle(current).display;
    const playing=[],outgoing=[];
    let restore=null,pending,releaseNew,heightTween,resetHeight;
    function clear(list=playing){
      for(const timeline of list.splice(0).reverse()){
        timeline.revert();
        timeline.data.releaseFlips();
        timeline.data.splits.forEach(split=>split.revert());
      }
    }
    function stopHeight(){
      heightTween?.kill();heightTween=null;
      resetHeight?.();resetHeight=null;
    }
    function finishExit(){
      clear(outgoing);
      restore?.();restore=null;
    }
    function enter(){
      current=activePane(root);
      if(!current)return;
      display=getComputedStyle(current).display;
      for(const config of entries)if(config.trigger.type==='tabChange'){
        const tl=buildTimeline(config,current,null,matches);
        playing.push(tl);
        tl.play();
      }
    }
    function hold(el,value,key='display'){
      const before=el.style.getPropertyValue(key),priority=el.style.getPropertyPriority(key);
      el.style.setProperty(key,value,'important');
      return ()=>el.style.setProperty(key,before,priority);
    }
    function update(){
      indicator?.move();
      const next=activePane(root);
      if(restore&&releaseNew){
        if(next===current||!current.isConnected||!next){finishExit();return enter();}
        if(next!==pending){
          releaseNew();
          pending=next;
          releaseNew=hold(next,'none');
        }
        return;
      }
      if(next===current)return;
      finishExit();
      clear();
      const exits=entries.filter(c=>c.trigger.type==='tabExit');
      if(!exits.length||!current?.isConnected||!next){stopHeight();return enter();}
      const settings=exits[0].trigger;
      const fraction=settings.tabStart==='immediate'?0:settings.tabStart==='exitProgress'?
        Math.min(100,Math.max(0,Number(settings.tabPercent??50)))/100:1;
      const old=current,wasInert=old.inert;
      const wrap=old.parentElement;
      const releaseOld=hold(old,display&&display!=='none'?display:'block');
      old.inert=true;
      pending=next;
      releaseNew=hold(next,'none');
      const undo=[];
      restore=()=>{releaseNew?.();releaseNew=null;undo.reverse().forEach(fn=>fn());releaseOld();old.inert=wasInert;};
      function reveal(){
        if(!releaseNew)return;
        const start=parseFloat(getComputedStyle(wrap).height);
        stopHeight();
        // Take the outgoing panel out of flow at its original layout position.
        // Only the incoming panel then contributes to the new natural height.
        if(getComputedStyle(wrap).position==='static')undo.push(hold(wrap,'relative','position'));
        const left=old.offsetLeft,top=old.offsetTop,width=old.offsetWidth;
        undo.push(hold(old,'absolute','position'),hold(old,'0','margin'),
          hold(old,left+'px','left'),hold(old,top+'px','top'),
          hold(old,'border-box','box-sizing'),hold(old,width+'px','width'));
        releaseNew();releaseNew=null;
        const end=parseFloat(getComputedStyle(wrap).height);
        if(settings.tabHeight&&Number.isFinite(start+end)&&Math.abs(start-end)>1){
          const reset=hold(wrap,start+'px','height'),clip=hold(wrap,'clip','overflow');
          resetHeight=()=>{reset();clip();};
          const size={value:start};
          heightTween=gsap.to(size,{value:end,duration:.35,ease:'power2.out',
            onUpdate:()=>wrap.style.setProperty('height',size.value+'px','important'),onComplete:stopHeight});
        }
        enter();
      }
      try{
        for(const config of exits){
          const tl=buildTimeline(config,old,null,matches);
          // A looping exit must never keep the selected tab hidden.
          if(tl.repeat()<0)tl.repeat(0);
          outgoing.push(tl);
        }
        const active=outgoing.filter(t=>t.totalDuration()>0&&t.totalDuration()<1e9);
        let remaining=active.length;
        if(!remaining){finishExit();return enter();}
        const longest=active.reduce((a,b)=>a.totalDuration()+a.delay()>b.totalDuration()+b.delay()?a:b);
        if(fraction===0)reveal();
        else if(fraction<1)longest.eventCallback('onUpdate',()=>{
          if(longest.totalProgress()>=fraction)reveal();
        });
        for(const tl of active){
          tl.eventCallback('onComplete',()=>{if(!--remaining){reveal();finishExit();}});
          tl.play();
        }
      }catch(error){
        finishExit();
        enter();
        console.warn('[TinkerKit] Tab exit skipped',error);
      }
    }
    const observer=new MutationObserver(update);
    observer.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});
    return ()=>{observer.disconnect();indicator?.stop();clear();finishExit();stopHeight();};
  }

  function register(config,tabs=null) {
    if (config.respectReducedMotion !== false && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const media = gsap.matchMedia();
    mediaContexts.push(media);
    media.add({
      desktop: '(min-width: 992px)', aboveMobile: '(min-width: 768px)', tablet: '(min-width: 768px) and (max-width: 991px)',
      tabletDown: '(max-width: 991px)', mobileLandscape: '(min-width: 478px) and (max-width: 767px)',
      mobileDown: '(max-width: 767px)', mobilePortrait: '(max-width: 477px)'
    }, (mediaContext) => {
      const matches = mediaContext.conditions;
      if(tabs){
        const watchers=new Map();
          function syncTabs(){
          const groups=new Map();
          for(const c of tabs){
            if(!conditionMatches(c.condition,matches)||!c.trigger.selector)continue;
            if(c.respectReducedMotion!==false&&matchMedia('(prefers-reduced-motion: reduce)').matches)continue;
            for(const root of triggerElements(c)){
              if(!groups.has(root))groups.set(root,[]);
              groups.get(root).push(c);
            }
          }
          for(const [root,stop] of watchers)if(!groups.has(root)){stop();watchers.delete(root);}
          for(const [root,list] of groups)if(!watchers.has(root))watchers.set(root,watchTabs(root,list,matches));
        }
        syncTabs();
        triggerUpdates.add(syncTabs);
        return ()=>{triggerUpdates.delete(syncTabs);watchers.forEach(stop=>stop());};
      }
      if (!conditionMatches(config.condition, matches)) return;
      const separate = Boolean(config.trigger?.separate);
      const instances = [];
      const bindings=new Map();
      // Own each trigger's GSAP context independently of the breakpoint.
      // Later batches are created outside the original matchMedia callback.
      function create(trigger){
        let timeline,stopLoad;
        const context=gsap.context(()=>{
          timeline=buildTimeline(config,trigger,null,matches);
          if(config.trigger.type==='load')stopLoad=startLoad(timeline,config.trigger);
        });
        return {timeline,stop(){
          stopLoad?.();
          timeline.data.releaseFlips();
          context.revert();
        }};
      }
      let shared;
      function remove(trigger,binding){
        binding.listeners.forEach(stop=>stop());
        if(separate)binding.owner.stop();
        bindings.delete(trigger);
      }
      function sync(changed){
        if(changed&&!changed.has(config.trigger.selector))return;
        const triggers=triggerElements(config);
        const wanted=new Set(triggers);
        const replace=shared&&!wanted.has(shared.timeline.data.trigger);
        for(const [el,binding] of bindings)if(replace||!wanted.has(el))remove(el,binding);
        if(replace){shared.stop();shared=null;}
        for(const el of triggers){
          if(bindings.has(el))continue;
          const owner=separate?create(el):(shared??=create(el));
          const listeners=['load','scroll','manual'].includes(config.trigger.type)?[]:bindInteractive(config,el,owner.timeline);
          bindings.set(el,{owner,listeners});
        }
        instances.length=0;
        if(shared)instances.push(shared.timeline);
        else for(const el of triggers)instances.push(bindings.get(el).owner.timeline);
      }
      mediaContext.ignore(()=>sync());
      const guarded=config.trigger.type==='load'
        ? (config.flashMode ? config.flashMode!=='none' : config.preventFouc)
        : config.preventFouc;
      if(guarded)sync.guardSelector=config.trigger.selector;
      triggerUpdates.add(sync);
      registry.set(String(config.id), instances);
      if (config.name) registry.set(config.name, instances);
      return () => {
        triggerUpdates.delete(sync);
        for(const [el,binding] of bindings)remove(el,binding);
        shared?.stop();
        registry.delete(String(config.id));
        if (config.name) registry.delete(config.name);
      };
    });
  }

  // Build on demand: an inactive close or switch draft must never set initial styles.
  function registerMenus(entries) {
    if (!entries.length) return;
    const media = gsap.matchMedia();
    mediaContexts.push(media);
    media.add({
      desktop:'(min-width: 992px)',aboveMobile:'(min-width: 768px)',tablet:'(min-width: 768px) and (max-width: 991px)',
      tabletDown:'(max-width: 991px)',mobileLandscape:'(min-width: 478px) and (max-width: 767px)',
      mobileDown:'(max-width: 767px)',mobilePortrait:'(max-width: 477px)',reduced:'(prefers-reduced-motion: reduce)'
    }, ({conditions})=>{
      const mobile=!conditions.desktop;
      const set=mobile?'mobile':'desktop';
      const roles=new Map(entries.filter(c=>c.menuSet===set).map(c=>[c.menuRole,c]));
      const open=roles.get('open');
      if(!open)return;
      const selector=mobile?'[data-menu-panel]':'[data-menu-panel]:not([data-menu-root="1"])';
      const buttons = triggerElements(open).filter(b=>b.dataset.menuOpen);
      const panels = new Map(safeQuery(document,selector).map(p=>[p.dataset.menuPanel,p]));
      const backdrop = document.querySelector('[data-menu-backdrop]');
      const previewStyle=editor && document.createElement('style');
      if(previewStyle){
        previewStyle.textContent=selector+':not([data-tk-shown]),[data-menu-backdrop]:not([data-tk-shown]){display:none!important}';
        document.head.append(previewStyle);
      }
      const saved = new Map(), animations = new Map();
      const attr = (el,name,value)=>{
        if(!saved.has(el))saved.set(el,new Map());
        const attrs=saved.get(el);
        if(!attrs.has(name))attrs.set(name,el.getAttribute(name));
        if(value==null)el.removeAttribute(name);
        else el.setAttribute(name,value);
      };
      let active=null;
      const parents=[];
      const update = ()=>{
        for(const b of buttons){
          const panel=panels.get(b.dataset.menuOpen);
          if(!panel)continue;
          const on=active?.panel===panel || parents.some(p=>p.panel===panel);
          attr(b,'aria-expanded',String(on));
          attr(b,'data-active',String(on));
        }
        attr(document.body,'data-menu-active',active?.button.dataset.menuOpen);
      };
      for(const [key,panel] of panels){
        const id='tk-menu-'+key.replace(/[^a-zA-Z0-9_-]/g,'-');
        if(!panel.id || document.querySelectorAll('#'+CSS.escape(panel.id)).length>1)attr(panel,'id',id);
        attr(panel,'aria-hidden','true');
        attr(panel,'inert','');
        for(const b of buttons)if(b.dataset.menuOpen===key)attr(b,'aria-controls',panel.id);
      }
      update();
      function clear(el){
        const list=animations.get(el)||[];
        animations.delete(el);
        for(const t of list.reverse()){
          t.eventCallback('onComplete',null);
          t.eventCallback('onReverseComplete',null);
          t.revert();
          t.data.releaseFlips();
          t.data.splits.forEach(s=>s.revert());
        }
      }
      function run(el,button,role,finish,event){
        const config=roles.get(role);
        if(!config || !conditionMatches(config.condition,conditions) || (conditions.reduced && config.respectReducedMotion!==false)){
          finish?.();
          return;
        }
        const t=buildTimeline(config,button,event,conditions);
        if(!animations.has(el))animations.set(el,[]);
        animations.get(el).push(t);
        if(!t.duration()){t.progress(1);finish?.();return;}
        if(finish)t.eventCallback('onComplete',finish);
        t.play();
      }
      function hide(el){
        clear(el);
        attr(el,'data-tk-shown',null);
      }
      function close(switching=false,event){
        if(!active)return;
        const {panel,button}=active;
        active=null;
        for(const parent of parents.splice(0))hide(parent.panel);
        attr(panel,'inert','');
        attr(panel,'aria-hidden','true');
        attr(panel,'data-active','false');
        animations.get(panel)?.forEach(t=>t.pause());
        run(panel,button,'close',()=>hide(panel),event);
        if(switching)return;
        update();
        if(backdrop){
          const t=animations.get(backdrop)?.[0];
          if(t?.time()>0)t.eventCallback('onReverseComplete',()=>hide(backdrop)).reverse();
          else hide(backdrop);
        }
      }
      function show(button,panel,event){
        button.focus({preventScroll:true});
        const switching=!!active;
        const nested=active && active.panel.contains(button);
        if(nested){
          parents.push(active);
          attr(active.panel,'inert','');
          attr(active.panel,'aria-hidden','true');
          attr(active.panel,'data-active','false');
          if(!mobile)hide(active.panel);
        }else close(true,event);
        clear(panel);
        active={panel,button};
        update();
        attr(panel,'data-tk-shown','');
        attr(panel,'data-active','true');
        attr(panel,'aria-hidden','false');
        attr(panel,'inert',null);
        if(backdrop&&!switching){
          clear(backdrop);
          attr(backdrop,'data-tk-shown','');
          run(backdrop,button,'backdrop',null,event);
        }
        run(panel,button,mobile && switching && roles.has('submenu')?'submenu':switching&&roles.has('switch')?'switch':'open',null,event);
        if(nested)focusPanel(panel);
      }
      function focusPanel(panel){
        const first=panel.querySelector('a[href],button:not([disabled]),[tabindex="0"]');
        if(!first)attr(panel,'tabindex','-1');
        (first||panel).focus({preventScroll:true});
      }
      function dismiss(event){
        (parents[0]||active).button.focus({preventScroll:true});
        close(false,event);
      }
      function back(event){
        if(!parents.length)return dismiss(event);
        const {panel,button}=active;
        active=parents.pop();
        attr(active.panel,'data-tk-shown','');
        attr(active.panel,'data-active','true');
        attr(active.panel,'aria-hidden','false');
        attr(active.panel,'inert',null);
        button.focus({preventScroll:true});
        attr(panel,'inert','');
        attr(panel,'aria-hidden','true');
        attr(panel,'data-active','false');
        animations.get(panel)?.forEach(t=>t.pause());
        run(panel,button,roles.has('back')?'back':'close',()=>hide(panel),event);
        update();
      }
      function click(e){
        const b=e.target.closest?.('[data-menu-open]');
        const panel=b && panels.get(b.dataset.menuOpen);
        if(panel && buttons.includes(b)){
          e.preventDefault();
          if(active?.panel===panel || parents.some(p=>p.panel===panel))close(false,e);
          else show(b,panel,e);
        }else if(active && e.target.closest?.('[data-menu-back]')){
          e.preventDefault();
          back(e);
        }else if(active && e.target.closest?.('[data-menu-close]')){
          e.preventDefault();
          dismiss(e);
        }else if(active&&!active.panel.contains(e.target))close(false,e);
      }
      function keydown(e){
        if(e.key==='Escape'&&active){
          dismiss();
        }else if(e.key==='ArrowDown'&&active && active.button===e.target){
          e.preventDefault();
          focusPanel(active.panel);
        }
      }
      document.addEventListener('click',click);
      document.addEventListener('keydown',keydown);
      return ()=>{
        document.removeEventListener('click',click);
        document.removeEventListener('keydown',keydown);
        if(previewStyle)previewStyle.remove();
        animations.forEach((_,el)=>clear(el));
        saved.forEach((attrs,el)=>attrs.forEach((value,name)=>attr(el,name,value)));
      };
    });
  }
  const transition=window.TVKitTransitions;
  const navigationKey='tk:page-entrance';
  const isPhase=c=>['pageExit','pageEntrance'].includes(c.trigger?.type);
  let entrance, exit, initialized=false, navigating=false, recovery;
  const waiting=new Map();
  function startLoad(tl,trigger){
    const custom=trigger.start && trigger.start!=='inherit';
    const timing=custom?trigger:transition;
    const at=timing?.start==='complete'?1:timing?.start==='progress'?
      Math.max(0,Math.min(1,(Number(timing.progress)||0)/100)):0;
    let timer;
    const run=()=>{
      if(tl.delay()>0)timer=gsap.delayedCall(tl.delay(),()=>tl.play());
      else tl.play();
    };
    if(entrance && timing?.start!=='immediate' && (entrance.paused() || entrance.totalProgress()<at)){
      waiting.set(tl,{at,run});
    }else run();
    return ()=>{timer?.kill();waiting.delete(tl);};
  }
  function release(progress){
    for(const [tl,entry] of waiting){
      if(entry.at>progress)continue;
      waiting.delete(tl);
      entry.run();
    }
  }
  function enabledHere(){
    return !editor && transition?.enabled && conditionMatches(transition.screen,screenMatches()) &&
      !(transition.motion && matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function phase(type,event){
    const matches=screenMatches(), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
    const group=gsap.timeline({paused:true});
    const children=[];
    group.data={dispose(){
      group.revert();
      for(const child of children){
        child.data.releaseFlips();
        child.data.splits.forEach(split=>split.revert());
      }
    }};
    try{
      for(const config of configs){
        if(config.enabled===false || config.trigger?.type!==type || !conditionMatches(config.condition,matches) ||
          (reduced && config.respectReducedMotion!==false) || Number(config.timeline?.repeat)<0)continue;
        const nodes=triggerElements(config);
        for(const node of config.trigger.separate?nodes:nodes.slice(0,1)){
          const child=buildTimeline(config,node,event,matches);
          if(!child.getChildren().length){child.data.releaseFlips();child.kill();continue;}
          children.push(child);
          group.add(child,0);
          child.paused(false);
        }
      }
      if(children.length)return group;
    }catch(error){console.warn('[TinkerKit] Page transition skipped',error);}
    group.data.dispose();
    return null;
  }
  function onPageShow(event){
    if(event.persisted && navigating)restoreExit();
  }
  function restoreExit(){
    clearTimeout(recovery);
    exit?.data.dispose();
    exit=null;
    navigating=false;
    try{sessionStorage.removeItem(navigationKey);}catch{}
  }
  function follow(event){
    if(event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey)return;
    const link=event.target.closest?.('a[href]');
    if(!(link instanceof HTMLAnchorElement) || link.hasAttribute('download') || link.isContentEditable ||
       (link.target || document.querySelector('base[target]')?.target || '_self').toLowerCase()!=='_self')return;
    try{
      if(transition && (!link.closest(transition.links) || (transition.exclude && link.closest(transition.exclude))))return;
    }catch{return;}
    let url;
    try{url=new URL(link.href,location.href);}catch{return;}
    if(url.origin!==location.origin || !/^https?:$/.test(url.protocol) || url.hash ||
      url.href.split('#')[0]===location.href.split('#')[0] || /^\/(wp-admin(?:\/|$)|wp-login\.php)/.test(url.pathname))return;
    if(navigating){event.preventDefault();return;}
    const point=navigationPoint(event,link);
    if(!enabledHere()){rememberPoint(url.href,point);return;}
    if(entrance && entrance.totalProgress()<1)entrance.totalProgress(1);
    exit=phase('pageExit',event);
    const remember=()=>{
      rememberPoint(url.href,point);
      try{sessionStorage.setItem(navigationKey,JSON.stringify({url:url.href,time:Date.now()}));}catch{}
    };
    if(!exit){
      remember();
      return;
    }
    const navigate=()=>{
      remember();
      recovery=setTimeout(restoreExit,15000);
      location.assign(url.href);
    };
    navigating=true;
    event.preventDefault();
    if(!exit.totalDuration()){exit.totalProgress(1);navigate();return;}
    exit.eventCallback('onComplete',navigate);
    exit.play(0);
  }
  function setupNavigation(){
    if(initialized || editor)return;
    initialized=true;
    document.addEventListener('click',follow);
    if(!transition?.enabled)return;
    window.addEventListener('pageshow',onPageShow);
    let pending;
    try{
      pending=JSON.parse(sessionStorage.getItem(navigationKey));
      sessionStorage.removeItem(navigationKey);
    }catch{}
    if(!enabledHere())return;
    const nav=performance.getEntriesByType('navigation')[0];
    if(nav && nav.type!=='navigate')return;
    const incoming=pending?.url===location.href && Date.now()-pending.time<60000;
    if(!incoming && !(transition.direct && !document.referrer))return;
    entrance=phase('pageEntrance',null);
    if(entrance && !entrance.totalDuration()){
      entrance.totalProgress(1);
      entrance=null;
    }
  }
  function init() {
    // Reveal guarded roots and create GSAP's immediateRender states in the same task,
    // before the browser has an opportunity to paint the unanimated state.
    document.getElementById('tk-flash-styles')?.remove();
    document.documentElement.classList.remove('tv-gsap-loading');
    const enabled=configs.filter(config=>config && config.enabled!==false);
    setupNavigation();
    const tabs=enabled.filter(isTab);
    if(tabs.length)register({respectReducedMotion:false},tabs);
    enabled.filter(config=>!isTab(config)&&!isPhase(config) && !config.menuRole && !config.sliderCard && !config.stickyHeader).forEach(c=>register(c));
    if(entrance?.paused()){
      const current=entrance;
      current.eventCallback('onUpdate',()=>release(current.totalProgress()));
      current.eventCallback('onComplete',()=>{entrance=null;release(1);});
      release(0);
      current.play(0);
    }
    registerMenus(enabled.filter(config=>config.menuRole));
    startObserver();
    document.dispatchEvent(new CustomEvent('tv-gsap:ready', {detail: {registry}}));
  }

  function startObserver() {
    mutationObserver?.disconnect();
    // GSAP can temporarily reparent hidden elements to measure transforms.
    // Track actual trigger identities, not the wrappers added around them.
    const known = new Map();
    for (const config of configs) {
      const selector = config?.trigger?.selector;
      if (!selector || isPhase(config) || config.enabled === false || config.sliderCard || config.stickyHeader || known.has(selector)) continue;
      known.set(selector, new Set(safeQuery(document, selector)));
    }
    if (!known.size) return;
    function hasNewTrigger(node) {
      if (!(node instanceof Element)) return false;
      for (const [selector, seen] of known) {
        try {
          if (node.matches(selector) && node.isConnected!==seen.has(node)) return true;
          for (const child of node.querySelectorAll(selector)) if(child.isConnected!==seen.has(child))return true;
        } catch (_) { /* Ignore invalid selectors as in safeQuery. */ }
      }
      return false;
    }
    let queued=false;
    const early=new Set();
    const observer = new MutationObserver((records) => {
      if (rebuilding || !records.some(record => [...record.addedNodes,...record.removedNodes].some(hasNewTrigger))) return;
      // Install From states before the browser paints this batch. Keep the
      // settled scan for unguarded bindings, removals and ScrollTrigger refresh.
      if(!queued&&records.some(record=>record.addedNodes.length)){
        queued=true;
        queueMicrotask(()=>{
          queued=false;
          if(rebuilding||mutationObserver!==observer)return;
          const added=new Set();
          for(const update of triggerUpdates){
            const selector=update.guardSelector;
            const seen=known.get(selector);
            if(!seen)continue;
            if(!added.has(selector)&&safeQuery(document,selector).some(el=>!seen.has(el)))added.add(selector);
            if(added.has(selector)){
              early.add(update);
              update(added);
            }
          }
        });
      }
      window.clearTimeout(scanTimer);
      // A temporary measurement clone may already have disappeared.
      scanTimer = window.setTimeout(() => {
        const changed=new Set();
        for (const [selector, seen] of known) {
          const nodes=safeQuery(document,selector);
          if(nodes.length===seen.size&&nodes.every(node=>seen.has(node)))continue;
          known.set(selector,new Set(nodes));
          changed.add(selector);
        }
        // A transient trigger can disappear before the settled scan, leaving
        // the original node set unchanged but an early binding to dispose.
        for(const update of early)if(triggerUpdates.has(update)&&!changed.has(update.guardSelector))update();
        early.clear();
        if(!changed.size)return;
        for(const update of triggerUpdates)update(changed);
        ScrollTrigger?.refresh();
        document.dispatchEvent(new CustomEvent('tv-gsap:rescanned'));
      }, 120);
    });
    mutationObserver=observer;
    observer.observe(document.body, {childList: true, subtree: true});
  }

  window.TVGSAP = {
    headerTimeline(el,role,config=configs.find(c=>c.stickyHeader===role && c.enabled!==false)){
      if(!config)return null;
      return buildTimeline({...config,trigger:{...config.trigger,type:'manual'}},el,null,screenMatches());
    },
    // Slider owns card lifetimes, including loop copies and breakpoint rebuilds.
    sliderFactory(id,viewport){
      const config=configs.find(c=>c.enabled!==false && c.sliderCard?.id===id && c.sliderCard.viewport===viewport);
      if(!config)return null;
      const matches=screenMatches();
      return card=>buildTimeline(config,card,null,matches);
    },
    get(nameOrId, index = 0) { return registry.get(String(nameOrId))?.[index] || null; },
    getAll(nameOrId) { return registry.get(String(nameOrId)) || []; },
    play(nameOrId) { this.getAll(nameOrId).forEach((timeline) => timeline.play()); },
    reverse(nameOrId) { this.getAll(nameOrId).forEach((timeline) => timeline.reverse()); },
    restart(nameOrId) { this.getAll(nameOrId).forEach((timeline) => timeline.restart()); },
    refresh() { if (ScrollTrigger) ScrollTrigger.refresh(); },
    scan() {
      if (rebuilding) return;
      rebuilding = true;
      mutationObserver?.disconnect();
      this.destroy();
      scanFrame = window.requestAnimationFrame(() => {
        scanFrame = null;
        init();
        if (ScrollTrigger) ScrollTrigger.refresh();
        rebuilding = false;
        document.dispatchEvent(new CustomEvent('tv-gsap:rescanned'));
      });
    },
    destroy() {
      if(!rebuilding){
        if(initialized){
          document.removeEventListener('click',follow);
          window.removeEventListener('pageshow',onPageShow);
          if(navigating)restoreExit();
          initialized=false;
        }
        entrance?.data.dispose();entrance=null;waiting.clear();
      }
      if (scanFrame != null) {
        window.cancelAnimationFrame(scanFrame);
        scanFrame = null;
        rebuilding = false;
      }
      mutationObserver?.disconnect();
      mutationObserver = null;
      window.clearTimeout(scanTimer);
      mediaContexts.splice(0).reverse().forEach((media) => media.revert());
      new Set(registry.values()).forEach((timelines) => timelines.forEach((timeline) => {
        (timeline.data?.splits || []).forEach((split) => split.revert());
        timeline.revert ? timeline.revert() : timeline.kill();
      }));
      registry.clear();
    }
  };

  function screenMatches(){
    return {
      desktop: matchMedia('(min-width: 992px)').matches,
      aboveMobile: matchMedia('(min-width: 768px)').matches,
      tablet: matchMedia('(min-width: 768px) and (max-width: 991px)').matches,
      tabletDown: matchMedia('(max-width: 991px)').matches,
      mobileLandscape: matchMedia('(min-width: 478px) and (max-width: 767px)').matches,
      mobileDown: matchMedia('(max-width: 767px)').matches,
      mobilePortrait: matchMedia('(max-width: 477px)').matches
    };
  }
  if (editor) {
    let timelines = [];
    const preventNavigation = event => {
      if (event.target.closest?.('a[href]')) event.preventDefault();
    };
    const reset = () => {
      if (live) {
        live = false;
        window.TVKitSliders?.reset();
        window.TVKitHeader?.reset();
        document.removeEventListener('click',preventNavigation,true);
        window.TVGSAP.destroy();
        configs.length = 0;
      }
      timelines.reverse().forEach((timeline) => {
        timeline.revert();
        timeline.data.releaseFlips();
        timeline.data.splits.forEach((split) => split.revert());
      });
      timelines = [];
    };
    window.TVGSAPPreview = {
      activate(entries,sliders=[],header=null) {
        reset();
        live = true;
        document.addEventListener('click',preventNavigation,true);
        try {
          for (const entry of entries) {
            const config = structuredClone(entry);
            config.trigger.continueLink = false;
            configs.push(config);
          }
          if(sliders.length)window.TVKitSliders?.apply(structuredClone(sliders));
          if(header)window.TVKitHeader?.apply(structuredClone(header));
          init();
          window.TVGSAP.refresh();
        } catch (error) {
          reset();
          throw error;
        }
      },
      inspect(config, stepIndex, field) {
        const triggers = isTab(config)?triggerElements(config).map(activePane).filter(Boolean):triggerElements(config);
        const contexts = config.trigger?.separate ? triggers : triggers.slice(0, 1);
        if (field === 'trigger.selector') return triggers;
        if (field === 'trigger.reverseSelector') {
          return unique(contexts.flatMap((trigger) => safeQuery(document, expandSelector(config.trigger.reverseSelector, {trigger}))));
        }
        const step = config.steps?.[stepIndex];
        return step ? unique(contexts.flatMap((trigger) => resolveTargets(step.targets, {trigger}))) : [];
      },
      seek(seconds) {
        timelines.forEach(timeline => timeline.pause().totalTime(Math.max(0, seconds - timeline.delay()), false));
      },
      duration() {
        return Math.max(0, ...timelines.map(t => t.delay() + (t.repeat() < 0 ? t.duration() : t.totalDuration())));
      },
      play(config) {
        reset();
        const triggers = isTab(config)?triggerElements(config).map(activePane).filter(Boolean):triggerElements(config);
        const matches = screenMatches();
        if (!conditionMatches(config.condition, matches)) return 'The timeline is outside its configured screen size.';
        if (!triggers.length) return 'No trigger matches this page.';
        const manual = {...config, trigger: {...config.trigger, type: 'manual'}};
        // Expanding every flex item together hides the effect of a single hover.
        const single = config.sliderCard || config.menuRole || !config.trigger?.separate || config.trigger.type === 'hover';
        const previewTriggers = single ? triggers.slice(0, 1) : triggers;
        const seenTargets = new Set();
        previewTriggers.forEach((trigger) => {
          const flipTargets = (config.steps || []).filter(step => step.method === 'flip' && conditionMatches(step.condition, matches))
            .flatMap(step => resolveTargets(step.targets, {trigger}));
          if (flipTargets.some(target => seenTargets.has(target))) return;
          flipTargets.forEach(target => seenTargets.add(target));
          const timeline = buildTimeline(manual, trigger, null, matches);
          timelines.push(timeline);
          timeline.play();
        });
        return timelines.some((timeline) => timeline.getChildren().length) ? 'Playing unsaved timeline.' : 'No animations match this page and screen size.';
      },
      reverse() { timelines.forEach((timeline) => timeline.reverse()); },
      reset
    };
    return;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, {once: true});
  else init();
})(window, document);
