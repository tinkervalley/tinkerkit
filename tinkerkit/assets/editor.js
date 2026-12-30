(() => {
  'use strict';
  if (window !== window.top || document.querySelector('tv-tinkerkit')) return;
  const host = document.createElement('tv-tinkerkit');
  const root = host.attachShadow({mode:'open'});
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = TVKIT.css;
  root.append(css);
  if(TVKIT.effectsCss){
    const effectsCss=css.cloneNode();
    effectsCss.href=TVKIT.effectsCss;
    root.append(effectsCss);
  }
  const app = document.createElement('div');
  root.append(app);
  document.body.append(host);
  const $ = selector => app.querySelector(selector);
  const esc = v => String(v ?? '').replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const clone = value => JSON.parse(JSON.stringify(value));
  const screens = ['all','desktop','aboveMobile','tablet','tabletDown','mobileLandscape','mobileDown','mobilePortrait'];
  const methods = ['to','from','fromTo','set','flip'];
  const defaults = () => ({
    enabled:true, respectReducedMotion:true, condition:'all', preventFouc:false, flashMode:'none', foucSelector:'',
    trigger:{type:'load',selector:'',separate:false,reverseOnLeave:true,hoverFallback:'none',start:'inherit',progress:50,slideTitle:false,titleDuration:.45,titleEase:'expo.out'},
    timeline:{delay:0,repeat:0,repeatDelay:0,yoyo:false},
    scrollTrigger:{start:'top 80%',end:'bottom 20%',toggleActions:'play none none reverse',scrub:false}, steps:[]
  });
  const id = () => 'gv-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
  let library, item, selected = -1, dirty = false, busy = false, filter = '', zoom = 150;
  let seconds = 0, raf, preview, highlights = [], duration = 0, picking, drag;
  let live = false, liveTimer, liveApi;
  function syncLive() {
    clearTimeout(liveTimer);
    if (!live) return;
    reset();
    const api = canvas()?.contentWindow.TVGSAPPreview;
    if (!api?.activate) {
      message('Waiting for canvas. Reload Bricks if this persists.');
      liveTimer = setTimeout(syncLive,750);
      return;
    }
    const entries = library.items.filter(i=>i.config.enabled && matchesPage(i) && (i.status==='publish' || i===item))
      .map(i=>({...i.config,id:i.id,name:i.title}));
    try {
      api.activate(entries,library.sliders.filter(s=>entries.some(c=>c.sliderCard?.id===s.id)),entries.some(c=>c.stickyHeader)?library.header:null);
      liveApi = api;
      message(entries.length ? 'Live · published timelines and current selection' : 'No enabled timelines to preview.');
    } catch(error) {
      disableLive();
      message(error.message);
    }
  }
  function suspendLive() {
    clearTimeout(liveTimer);
    const api = liveApi;
    liveApi = null;
    if (api && api === canvas()?.contentWindow.TVGSAPPreview) api.reset();
  }
  function disableLive() {
    live = false;
    suspendLive();
    if ($('#live')) $('#live').checked = false;
    message('');
  }
  function queueLive() {
    if (!live) return;
    suspendLive();
    liveTimer = setTimeout(syncLive,350);
  }
  document.addEventListener('load',event=>{
    if (live && event.target.tagName==='IFRAME') queueLive();
  },true);
  const step = () => item?.config.steps[selected];
  function canvas() {
    for (const frame of document.querySelectorAll('iframe')) {
      try { if (frame.contentWindow?.TVGSAPPreview) return frame; } catch (_) {}
    }
  }
  const button = (action,label,style='') => `<button type="button" data-act="${action}" class="${style}">${label}</button>`;
  function message(text) { if ($('output')) $('output').textContent = text; }
  function mark() { dirty = true; if ($('[data-act=save]')) $('[data-act=save]').textContent = 'Save •'; queueLive(); }
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  async function request(save = false) {
    const body = new URLSearchParams({action:'tvkit_workspace',nonce:TVKIT.nonce});
    if (save) body.set('payload',JSON.stringify(library));
    const response = await fetch(TVKIT.ajax,{method:'POST',body});
    const data = await response.json();
    if (!data.success) throw Error(data.data || 'Workspace request failed');
    return data.data;
  }
  function clearHighlights() { highlights.forEach(el => el.remove()); highlights = []; }
  function stop() {
    cancelAnimationFrame(raf);
    raf = null;
    if ($('[data-act=play]')) $('[data-act=play]').textContent = '▶ Play';
  }
  function reset() {
    stop();
    clearHighlights();
    picking?.();
    try { preview?.reset(); } catch (_) {}
    preview = null;
    seconds = 0;
    clock();
  }
  function inspect() {
    clearHighlights();
    const frame = canvas();
    if (!frame) return message('Waiting for Bricks canvas. Reload the builder if needed.');
    try {
      const nodes = frame.contentWindow.TVGSAPPreview.inspect(item.config,selected,step() ? '' : 'trigger.selector');
      message(nodes.length + (nodes.length === 1 ? ' match' : ' matches') + ' on canvas');
      nodes.forEach(node => {
        const box = node.getBoundingClientRect();
        const el = frame.contentDocument.createElement('div');
        el.style.cssText = `position:fixed;pointer-events:none;z-index:2147483647;outline:2px solid #aaff68;left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`;
        frame.contentDocument.body.append(el);
        highlights.push(el);
      });
      const current = highlights;
      setTimeout(() => { if (highlights === current) clearHighlights(); },1800);
    } catch (e) { message(e.message); }
  }
  function pick(index,onSelect) {
    disableLive();
    reset();
    const doc = canvas()?.contentDocument;
    if (!doc) return message('Canvas not ready.');
    const choose = e => {
      e.preventDefault(); e.stopImmediatePropagation();
      const node = e.target;
      const cls = [...node.classList].find(c => c.startsWith('gsap-')) || [...node.classList].find(c => !c.startsWith('brx'));
      const selector = cls ? '.' + CSS.escape(cls) : node.id ? '#' + CSS.escape(node.id) : '';
      picking();
      if (!selector) return message('Add a class or ID to this element first.');
      if (onSelect) return onSelect(selector);
      if (step()) Object.assign(step().targets[index], {scope:'document',selector});
      else item.config.trigger.selector = selector;
      mark(); render(); inspect();
    };
    picking = () => { doc.removeEventListener('click',choose,true); picking = null; };
    doc.addEventListener('click',choose,true);
    message('Click an element to use its selector on the page.');
  }
  const labels={load:'Page Load',pageExit:'Page Exit',pageEntrance:'Page Entrance',inherit:'Inherit from Page Transitions',
    none:'None',hide:'Hide until ready',initial:'Apply initial styles',exitProgress:'At exit progress',exitComplete:'When exit completes',
    immediate:'Immediately',begin:'When page entrance begins',complete:'When page entrance completes',progress:'At entrance progress (%)'};
  function field(path,label,options,extra='') {
    const value = path.split('.').reduce((o,k)=>o?.[k],model());
    const attr = `data-path="${path}" ${extra}`;
    if (options === 'check') return `<label class="check"><input type="checkbox" ${attr} ${value?'checked':''}>${label}</label>`;
    const input = Array.isArray(options) ? `<select ${attr}>${options.map(v=>`<option value="${esc(v)}" ${value===v?'selected':''}>${esc(labels[v] || v || 'None')}</option>`).join('')}</select>`
      : `<input type="${options || 'text'}" step="any" ${attr} value="${esc(value)}">`;
    return `<label>${label}${input}</label>`;
  }
  const model = () => ({item,c:item?.config,t:item?.config.trigger,s:item&&step(),a:item?.config.timeline,r:item?.config.scrollTrigger,p:library.transitions});
  const check = (path,label) => field(path,label,'check');
  const num = (path,label) => field(path,label,'number');
  const scopes = {
    document:'Anywhere on the page, including panels outside the trigger.',
    trigger:'Use & for the trigger itself, or CSS to search inside it.',
    children:'All matching descendants, at any depth.',
    directChildren:'Only matching children one level down.',
    siblings:'Other matching elements with the same parent.',
    parent:'The immediate parent, if it matches. Use * for any parent.',
    closest:'The first match walking up from the trigger, including itself.',
    eventTarget:'Event target, falling back to the trigger when bound before playback.'
  };
  function dynamicHelp(){
    return `<details class="guide"><summary>Dynamic values &amp; shortcuts</summary>
      <h3>Transform origin</h3>
      <p>Enter one value in Properties. Each target gets its own pivot. Keep this on the same animation as scale or rotation.</p>
      <pre>transformOrigin: click
scale: 1.3</pre>
      <p><b>click</b> · Pointer or tap position. Keyboard activation uses the control centre.</p>
      <p><b>clickCenter</b> · Centre of the clicked button or link, even when you tap an icon inside it.</p>
      <p><b>triggerCenter</b> · Centre of the trigger, e.g. the whole card containing that button.</p>
      <p><b>previousClick</b> · Last internal navigation point, relative to the new viewport. Pair click on Page Exit with previousClick on Page Entrance.</p>
      <p>Without a pointer event, click and clickCenter use the trigger centre. A missing trigger or previous point uses the viewport centre. Test navigation on the frontend. Ordinary CSS values like 50% 100% still work.</p>
      <h3>Selector variables</h3>
      <p>Use in target, exclude and reverse selectors. For repeated cards enable Handle triggers separately. These tokens are not property values.</p>
      <pre>[data-menu="{trigger.menuOpen}"]
#{trigger.attr:aria-controls}
[data-id="{eventTarget.itemId}"]</pre>
      <p>data-menu-open becomes menuOpen. attr: reads the exact attribute. eventTarget is the originating node when built during an event (such as Page Exit), otherwise the trigger.</p>
      <p>Quoted shorthand also works: <code>[data-menu="trigger.menuOpen"]</code>. Use <code>{eventTarget.attr:aria-controls}</code> for a raw event target attribute. See Scopes &amp; data selectors for a nested menu example.</p>
      <p>Use &amp; in trigger scope for itself, * for any match, or chain a search inside matched siblings:</p>
      <pre>.card &gt;&gt; h3, span</pre>
      <h3>Property values</h3><pre>backgroundColor: var(--hover-bg)
autoAlpha: 0
x: +=40</pre>
      <p>CSS variables resolve on the animated element. autoAlpha controls opacity and visibility. += and -= change a numeric property relative to its starting value.</p>
      <h3>Position</h3><p>0 = timeline start. &lt; = previous start. &gt; = previous end. &lt;0.2 starts 0.2 seconds after the previous start. -=0.2 overlaps the timeline end by 0.2 seconds.</p>
    </details>`;
  }
  function selectorHelp() {
    return `<details class="guide"><summary>Scopes &amp; data selectors</summary>
      <p>Choose a scope, then enter only the selector. Use + Target for another group. Exclude filters the final matches.</p>
      ${Object.entries(scopes).map(([key,text])=>`<p><b>${key}</b> · ${esc(text)}</p>`).join('')}
      <h3>Inside other cards</h3>
      <p>Choose siblings and enter:</p><pre>.product-type-card &gt;&gt; span, h3</pre>
      <p>Both elements are found inside each other card. Use &gt;&gt; only in animation targets.</p>
      <h3>Nested navigation</h3>
      <p>In Bricks, give each opener, panel and Back button a shared key. For the first level:</p>
      <pre>Opener: data-target-menu="products"
Panel: data-menu="products"
Back: data-menu-back="products"</pre>
      <p>For a submenu, put another opener inside Products and repeat with “windows” on its opener, panel and Back button.</p>
      <p>Choose Click, turn on Handle triggers separately and turn off Reverse on leave. Trigger selector:</p>
      <pre>[data-target-menu]</pre>
      <p>Animation scope: document. Selector:</p>
      <pre>[data-menu="{trigger.targetMenu}"]</pre>
      <p>Timeline reverse selector:</p>
      <pre>[data-menu-back="{trigger.targetMenu}"]</pre>
      <p>Each Back button reverses only its own panel. Use unique keys across the page. Hover playback previews the first trigger. Test clicks on the frontend.</p>
      <p>data-target-menu becomes targetMenu. You can also read a raw attribute, e.g. <code>#{trigger.attr:aria-controls}</code>.</p>
    </details>`;
  }
  function targetRows(s) {
    return '<h3>Targets</h3>'+s.targets.map((target,i)=>{
      const path = 's.targets.'+i;
      return `<section class="target">
        ${field(path+'.scope','Scope',Object.keys(scopes))}
        <p>${esc(scopes[target.scope])}</p>
        ${field(path+'.selector','Selector')}
        <p>Use <code>&gt;&gt;</code> to search inside a match. With Closest, <code>.day &gt;&gt; .card</code> finds the nearest <code>.day</code> first, then targets each <code>.card</code> inside it.</p>
        <details ${target.exclude?'open':''}><summary>Exclude</summary>${field(path+'.exclude','CSS selector')}</details>
        ${button('pick:'+i,'⌖ Pick from canvas')}${button('removeTarget:'+i,'Remove','danger')}
      </section>`;
    }).join('')+button('target','+ Target')+button('inspect','Highlight')+selectorHelp();
  }
  const eases = ['none',...['power1','power2','power3','power4','expo','sine','back','elastic','circ','bounce'].flatMap(v=>['in','out','inOut'].map(m=>v+'.'+m))];
  const properties = 'x y xPercent yPercent scale scaleX scaleY rotation transformOrigin autoAlpha opacity color backgroundColor borderColor borderRadius filter clipPath width height gridColumn gridRow stagger display'.split(' ');
  function choice(key,label,values,value='',placeholder='Default') {
    const custom = value !== '' && !values.includes(value);
    return `<label>${label}<select data-choice="${key}">
      <option value="">${placeholder}</option>
      ${values.map(v=>`<option ${value===v?'selected':''}>${v}</option>`).join('')}
      <option value="__custom" ${custom?'selected':''}>Custom…</option>
      </select><input ${custom?'':'hidden'} ${key==='property'?'id="key"':'data-path="s.toVars.'+key+'"'} value="${esc(value)}" placeholder="Custom ${label.toLowerCase()}"></label>`;
  }
  const pageNames=new Map((TVKIT.pages||[]).map(p=>[p.id,(p.title||'Untitled')+' · #'+p.id+(p.status==='publish'?'':' · '+p.status)]));
  const pageModes={inherit:'Inherit from folder',all:'All pages',include:'Only selected pages',exclude:'All except selected pages'};
  const folderRule=name=>library.folderPages[name]||{mode:'all',ids:[]};
  const effectiveRule=i=>!i.config.pages || i.config.pages.mode==='inherit'?folderRule(i.folder):i.config.pages;
  const ruleLabel=r=>r.mode==='all'?'All pages':(r.mode==='include'?'Only ':'Except ')+(r.ids.length===1?(pageNames.get(r.ids[0])||'#'+r.ids[0]):r.ids.length+' pages');
  function matchesPage(i){
    const rule=effectiveRule(i);
    if(rule.mode==='all')return true;
    const selected=rule.ids.includes(TVKIT.pageId);
    return rule.mode==='include'?selected:!selected;
  }
  function pageOptions(rule,query=''){
    const choices=[...pageNames].filter(([id,name])=>!rule.ids.includes(id)&&name.toLowerCase().includes(query.toLowerCase()));
    return '<option value="">'+(choices.length?'Select a page…':'No matching pages')+'</option>'+
      choices.map(([id,name])=>`<option value="${id}">${esc(name)}</option>`).join('');
  }
  function pageFields(folder){
    const own=folder===undefined;
    const rule=own?item.config.pages:folderRule(folder);
    const inherited=own && rule.mode==='inherit';
    const actual=inherited?folderRule(item.folder):rule;
    const modes=Object.keys(pageModes).filter(m=>own||m!=='inherit');
    return `<div class="page-rule"><label>Run on<select data-page-mode>${modes.map(m=>`<option value="${m}" ${rule.mode===m?'selected':''}>${pageModes[m]}</option>`).join('')}</select></label>
      ${inherited?'<p>'+esc(item.folder||'Unfiled')+' · '+esc(ruleLabel(actual))+'</p>':''}
      ${!inherited && rule.mode!=='all'?'<input type="search" data-page-search placeholder="Search pages by title or ID" aria-label="Search pages"><select data-page-add aria-label="Add page">'+pageOptions(rule)+'</select>':''}
      ${actual.mode!=='all'?actual.ids.map(id=>`<div class="page-tag"><span>${esc(pageNames.get(id)||'Unavailable page #'+id)}</span>${inherited?'':`<button data-page-remove="${id}" aria-label="Remove page ${id}">×</button>`}</div>`).join(''):''}
      ${actual.mode==='include'&&!actual.ids.length?'<p>No pages selected. This will not run anywhere.</p>':''}
      ${!own?'<p>Applies to timelines set to inherit. Moving them to a different folder changes their rule.</p>':''}</div>`;
  }
  function updatePages(el,update){
    const section=el.closest('[data-folder]');
    const name=section?.dataset.folder;
    const rule=section?(library.folderPages[name]??={mode:'all',ids:[]}):item.config.pages;
    update(rule);mark();
    const box=el.closest('.page-rule');
    box.outerHTML=pageFields(name);
    if(section) section.querySelector('[data-folder-pages]').textContent=rule.mode==='all'?'Pages':(rule.mode==='include'?'Only ':'Except ')+rule.ids.length;
    else $('[data-page-summary]').textContent='Pages · '+ruleLabel(effectiveRule(item));
  }
  function flashSettings(t){
    if(t.type==='pageExit')return '';
    const c=item.config;
    if(!['load','pageEntrance'].includes(t.type))return check('c.preventFouc','Prevent flash')+field('c.foucSelector','Flash guard selector');
    return '<h3>Flash prevention</h3>'+field('c.flashMode','Before first paint',['none','hide','initial'])+
      (c.flashMode==='hide'?field('c.foucSelector','Flash guard selector')+'<p>Hide until GSAP initializes. Blank uses the trigger selector. Use regular CSS selectors.</p>':
      c.flashMode==='initial'?'<p>Uses From, FromTo starting values and Set steps at time 0. Use document selectors, trigger &amp; or children. For SplitText, dynamic selectors or complex transforms, use Hide until ready instead.</p>':'')+
      (t.type==='pageEntrance'?'<p>Only applied on visits where the entrance is enabled. Keep custom overlays hidden in your own CSS.</p>':'');
  }
  function settings() {
    const t = item.config.trigger;
    const click = t.type === 'click' || (t.type === 'hover' && t.hoverFallback && t.hoverFallback !== 'none');
    return field('item.title','Timeline name') +
      '<div class="pair">'+field('item.status','On save',['draft','publish'])+(item.config.menuRole||item.config.sliderCard||item.config.stickyHeader?'':field('c.condition','Screen',screens))+'</div>'+
      check('c.enabled','Enabled') + '<details class="guide"><summary data-page-summary>Pages · '+esc(ruleLabel(effectiveRule(item)))+'</summary>'+pageFields()+'</details><h3>Trigger</h3>' +
      (item.config.stickyHeader ? '<p>Sticky Header · '+esc(library.header.selector)+'</p><p>'+(item.config.stickyHeader==='hide'?
        'Scroll down past the viewport’s hide offset to hide. Scroll up to reverse. Duration applies both ways; Reverse ease controls reveal. Enable Hide on scroll down in Sticky Header.':
        'Plays past the viewport’s scroll offset and reverses above it.')+' Use trigger | &amp; for the header or children | .logo for elements inside it. Use position 0 to animate them together. Scroll in Live to test. Publish both Sticky Header and this timeline.</p>' :
      item.config.sliderCard ? '<p>Slider · '+esc(item.config.sliderCard.id)+' · '+esc(item.config.sliderCard.viewport)+'</p><p>Each card is its own trigger. The timeline plays to the Bricks design on activation and reverses on exit. Use trigger | &amp; for the card or children for its contents. Live follows the canvas viewport and slider inheritance. Publish both the slider and this timeline.</p>' :
      item.config.menuRole ? '<p>Menu Builder · '+esc(item.config.menuSet)+' · '+esc(item.config.menuRole)+' · Managed click interaction. Edit the animation steps below.</p>' :
      field('t.type','Event',['load','pageExit','pageEntrance','hover','click','scroll','dblclick','focus','tabChange','tabExit','custom','manual']) +
      (t.type==='load'?startFields('t'):'')+
      (['pageExit','pageEntrance'].includes(t.type)?'<p>Enable Page Transitions in the workspace. Use document scope to target any element. Leave the trigger selector blank for the whole document. Exit runs before navigation; entrance runs on the destination.</p>':'')+
      field('t.selector','Trigger selector') + button('pick','⌖ Pick from canvas') +
      (t.type==='tabExit'?'<p>Trigger | &amp; is the outgoing panel. Use children | .plan-card for its cards. Test switching in Live.</p>'+
        field('t.tabStart','Start entrance',['exitComplete','immediate','exitProgress'])+
        (t.tabStart==='exitProgress'?field('t.tabPercent','Exit progress (%)','number','min="0" max="100"'):'')+
        check('t.tabHeight','Animate panel height changes'):
      t.type==='tabChange'?'<p>Target the Tabs wrapper. Each group runs independently. Trigger | &amp; is the newly active panel; children | .plan-card finds only cards in that panel. Preview uses the current panel.</p>':check('t.separate','Handle triggers separately'))) +
      (t.type==='tabChange'?check('t.slideTitle','Slide active title background')+
        (t.slideTitle?'<div class="pair">'+field('t.titleDuration','Slide duration (s)','number','min="0"')+field('t.titleEase','Slide ease',eases)+'</div><p>Style the active tab background and radius in Bricks. Switch tabs in Live to test.</p>':''):'')+
      selectorHelp() + dynamicHelp() +
      (['hover','click','focus'].includes(t.type) ? check('t.reverseOnLeave','Reverse on leave') : '') +
      (t.type==='hover' ? field('t.hoverFallback','Switch hover to click',['none','mobileDown','tabletDown','touch']) : '') +
      (click ? field('t.reverseSelector','Reverse selector')+check('t.clickToggleReverse','Second click reverses')+check('t.clickRestart','Restart on click')+check('t.clickOutsideReverse','Outside click reverses')+check('t.continueLink','Play before following link') : '') +
      (t.type==='custom' ? field('t.eventName','Event name') : '') +
      (t.type==='scroll' ? '<h3>ScrollTrigger</h3>'+field('r.triggerSelector','Child trigger')+field('r.start','Start')+field('r.end','End')+field('r.scrub','Scrub · false, true or seconds')+field('r.toggleActions','Toggle actions')+check('r.pin','Pin')+check('r.markers','Markers') : '') +
      '<h3>Playback</h3><div class="pair">'+num('a.delay','Delay')+num('a.repeat','Repeat')+'</div>'+num('a.repeatDelay','Repeat delay')+check('a.yoyo','Yoyo')+
      check('c.respectReducedMotion','Respect reduced motion')+flashSettings(t);
  }
  const timing = ['duration','ease','delay','easeReverse'];
  const scalar = raw => {
    const v = raw.trim();
    try { return JSON.parse(v); } catch (_) { return v; }
  };
  function vars(key,title) {
    const lines = Object.entries(step()[key] || {}).filter(([k])=>key==='fromVars'|| !timing.includes(k))
      .map(([k,v]) => k+': '+(typeof v==='string' ? v : JSON.stringify(v)));
    return `<label>${title}<textarea rows="4" data-vars="${key}">${esc(lines.join('\n'))}</textarea></label>`;
  }
  function inspector() {
    const s = step();
    return field('s.name','Animation name')+'<div class="pair">'+field('s.method','Method',methods)+field('s.condition','Screen',screens)+'</div>'+
      targetRows(s)+
      '<h3>Timing</h3><div class="pair">'+field('s.position','Position')+(s.method==='set'?'':num('s.toVars.duration','Duration'))+num('s.toVars.delay','Delay')+'</div>'+
      (s.method==='set'?'':choice('ease','Ease',eases,s.toVars.ease)+choice('easeReverse','Reverse ease',eases,s.toVars.easeReverse))+
      '<h3>Properties</h3>'+(s.method==='fromTo'?vars('fromVars','From properties'):'')+vars('toVars',s.method==='from'?'From properties':'To properties')+
      choice('property','Property',properties,'','Choose property')+'<input placeholder="Value, e.g. var(--hover-bg)" id="val">'+
      button('prop','+ Set property')+dynamicHelp()+
      (s.method==='flip'?'': '<h3>SplitText</h3>'+check('s.splitText.enabled','Split text')+
        (s.splitText.enabled ? '<p>Properties apply to the split text, not its container. Turn this off to animate the card itself.</p>' : '')+
        (s.splitText.enabled ? field('s.splitText.target','Animate',['chars','words','lines'])+field('s.splitText.mask','Mask',['','chars','words','lines'])+check('s.splitText.autoSplit','Auto split') : ''))+
      '';
  }
  function pageRule(raw,base='inherit'){
    if(!raw)return {mode:base,ids:[]};
    if(!Object.hasOwn(pageModes,raw.mode)||!Array.isArray(raw.ids)||!raw.ids.every(id=>Number.isSafeInteger(id)&&id>0)||
      (base==='all' && raw.mode==='inherit'))throw Error('Invalid page selection.');
    return {mode:raw.mode,ids:[...new Set(raw.ids)]};
  }
  function normalize(entry) {
    const c = entry.config;
    if (!c || !Array.isArray(c.steps)) throw Error('Expected an Animator timeline with steps.');
    const base = defaults();
    entry.config = {...base,...c};
    entry.config.pages=pageRule(c.pages);
    entry.config.flashMode=c.flashMode || (c.preventFouc?'hide':'none');
    for (const k of ['trigger','timeline','scrollTrigger']) entry.config[k] = {...base[k],...c[k]};
    for (const s of c.steps) {
      s.method ||= 'to';
      if (!methods.includes(s.method)) throw Error('Unsupported animation: '+s.method);
      s.targets = Array.isArray(s.targets) ? s.targets : [s.targets || {scope:'trigger',selector:'&'}];
      s.targets = s.targets.map(t=>typeof t==='string'?{scope:'document',selector:t}:{scope:'document',...t});
      s.toVars = {...s.toVars}; s.fromVars = {...s.fromVars};
      s.splitText = {enabled:false,target:'chars',mask:'',...s.splitText};
      s.splitText.type ||= [...new Set([s.splitText.target,s.splitText.mask].filter(Boolean))].join(',');
      s.condition ||= 'all';
      s.position ??= '>';
    }
    return entry;
  }
  const collapsed = new Set();
  let moving, editingPages=null;
  function list() {
    const query=filter.trim().toLowerCase();
    const groups=new Map([...library.folders,''].map(name=>[name,[]]));
    for (const entry of library.items) {
      const folder=entry.folder || '';
      if (entry.title.toLowerCase().includes(query) || folder.toLowerCase().includes(query)) {
        (groups.get(folder) || groups.get('')).push(entry);
      }
    }
    const row=i=>`<button class="row" draggable="true" data-id="${esc(i.id)}" title="Drag to move · Right-click to rename"><i class="${i.status==='publish' && i.config.enabled?'live':''}"></i><span>${esc(i.title || 'Untitled')}<small>${esc(i.config.trigger?.type || 'load')} · ${i.config.steps.length} animations · ${esc(i.status)}</small></span>›</button>`;
    $('.rows').innerHTML=Array.from(groups,([name,items])=>{
      if(!name && !library.folders.length)return items.map(row).join('')||'<p>No matching timelines.</p>';
      const open=!collapsed.has(name)||!!query;
      const rule=folderRule(name);
      return `<section class="folder" data-folder="${esc(name)}">
        <div class="folder-head"><button data-toggle aria-expanded="${open}" title="${name?'Right-click to rename':'Drop here to remove from a folder'}">${open?'▾':'▸'} ${esc(name||'Unfiled')}</button>
        <span>${items.length}</span>${name?`<button data-folder-pages aria-expanded="${editingPages===name}" title="Folder page rules">${rule.mode==='all'?'Pages':(rule.mode==='include'?'Only ':'Except ')+rule.ids.length}</button><button data-delete-folder aria-label="Remove folder" title="Remove folder, keep timelines">×</button>`:''}</div>
        ${editingPages===name?pageFields(name):''}
        ${open?items.map(row).join(''):''}</section>`;
    }).join('');
  }
  function rename(el,creating=false) {
    const entry=library.items.find(i=>i.id===el.dataset.id);
    const folder=el.closest('[data-folder]')?.dataset.folder;
    if(!entry&&!folder&&!creating)return;
    const input=document.createElement('input');
    input.className='rename';
    input.setAttribute('aria-label',entry?'Timeline name':'Folder name');
    input.value=entry?entry.title:creating?'New folder':folder;
    let done=false;
    function finish(cancel=false) {
      if(done)return;
      done=true;
      const name=input.value.trim();
      if(!cancel && name && name!==(entry?entry.title:folder)) {
        if(entry) { entry.title=name;mark(); }
        else if([ ...library.folders,'Unfiled' ].some(f=>f!==folder && f.toLowerCase()===name.toLowerCase())) {
          message('That folder name is already in use.');
        } else {
          if(creating)library.folders.unshift(name);
          else {
            library.folders[library.folders.indexOf(folder)]=name;
            if(library.folderPages[folder])library.folderPages[name]=library.folderPages[folder];
            delete library.folderPages[folder];
            if(editingPages===folder)editingPages=name;
            for(const i of library.items)if(i.folder===folder)i.folder=name;
            if(collapsed.delete(folder))collapsed.add(name);
          }
          mark();
        }
      }
      list();
    }
    input.onblur=()=>finish();
    input.onkeydown=e=>{
      e.stopPropagation();
      if(['Enter','Escape'].includes(e.key)){e.preventDefault();finish(e.key==='Escape');}
    };
    el.replaceWith(input);input.focus();input.select();
  }
  app.addEventListener('contextmenu',event=>{
    const el=event.target.closest('.row,[data-toggle]');
    if(!el || busy || (!el.dataset.id && !el.closest('[data-folder]')?.dataset.folder))return;
    event.preventDefault();
    event.stopPropagation();
    rename(el);
  });
  app.addEventListener('dragstart',event=>{
    const row=event.target.closest('.row');
    if(!row)return;
    moving=library.items.find(i=>i.id===row.dataset.id);
    event.dataTransfer.setData('text/plain',moving.id);
    event.dataTransfer.effectAllowed='move';
  });
  function clearDrop(){ $('.drop')?.classList.remove('drop'); }
  app.addEventListener('dragover',event=>{
    if(!moving)return;
    const folder=event.target.closest('[data-folder]');
    if(!folder)return;
    event.preventDefault();event.dataTransfer.dropEffect='move';
    if(!folder.classList.contains('drop')){clearDrop();folder.classList.add('drop');}
  });
  app.addEventListener('dragend',()=>{moving=null;clearDrop();});
  app.addEventListener('drop',event=>{
    const folder=event.target.closest('[data-folder]');
    if(!moving||!folder)return;
    event.preventDefault();
    moving.folder=folder.dataset.folder;
    collapsed.delete(moving.folder);
    moving=null;mark();list();
  });
  function startFields(prefix){
    const global=prefix==='p', p=library.transitions, local=global?p:item.config.trigger;
    const options=['immediate','begin','complete','progress'];
    if(!global)options.unshift('inherit');
    return field(prefix+'.start',global?'Default Page Load timing':'Start animation',options)+
      (local.start==='progress'?field(prefix+'.progress','Entrance progress (%)','number','min="0" max="100"'):'')+
      (local.start==='inherit'?'<p>Default: '+(p.start==='progress'?esc(p.progress)+'% of entrance':labels[p.start])+'.</p>':'')+
      '<p>Without an entrance, Page Load runs normally. Timeline delays start after the selected point.</p>';
  }
  const phases=['pageExit','pageEntrance'];
  const phaseItem=type=>library.items.find(i=>i.config.trigger.type===type);
  function transitionsScreen(){
    return '<h3>Page Transitions</h3>'+check('p.enabled','Enable transitions')+
      field('p.links','Link selector')+field('p.exclude','Exclude links or ancestors')+field('p.screen','Screen',screens)+
      check('p.direct','Play entrance on direct visits')+check('p.motion','Respect reduced motion')+
      '<h3>Page Load timelines</h3>'+startFields('p')+
      '<h3>GSAP Visual</h3><p>Generate editable fade drafts targeting #brx-content. Publish each timeline and save. No overlay is required.</p>'+
      (phases.some(type=>!phaseItem(type))?button('generate-pages','Generate GSAP timelines','accent'):'')+
      phases.filter(phaseItem).map(type=>button('open-phase:'+type,'Edit '+labels[type])).join('')+
      '<p>Matching timelines play together. Progress uses the longest entrance, including delays. Use Play to preview in Bricks and test links on the frontend.</p>';
  }
  function generatePages(){
    const folder='Page Transitions';
    const drafts=phases.filter(type=>!phaseItem(type)).map(type=>normalize({id:id(),folder,title:labels[type],status:'draft',
      config:{trigger:{type},steps:[{name:'Fade content',position:0,method:type==='pageExit'?'to':'from',
        targets:[{scope:'document',selector:'#brx-content'}],toVars:{opacity:0,duration:0.6,ease:'expo.out'}}]}}));
    if(!library.folders.includes(folder))library.folders.push(folder);
    library.items.unshift(...drafts);
    filter='';collapsed.delete(folder);mark();showModule('visual');
    message('Publish your transition drafts and Save to use them.');
  }
  const tabs={selector:'.brxe-tabs-nested',cards:'',stagger:.08,slideTitle:true};
  const tabItems=()=>library.items.filter(i=>['tabChange','tabExit'].includes(i.config.trigger.type));
  function tabsScreen(){
    return '<h3>Nestable Tabs</h3><p>Use the native Bricks Tabs (Nestable) element. Bricks handles switching. Each newly opened panel gets its own entrance.</p>'+
      '<label>Tabs wrapper selector<input data-tabs="selector" value="'+esc(tabs.selector)+'"></label>'+button('tabs-pick','Pick tabs wrapper')+
      '<label>Cards inside each panel (optional)<input data-tabs="cards" placeholder=".plan-card" value="'+esc(tabs.cards)+'"></label>'+
      '<label>Stagger (seconds)<input type="number" min="0" step="any" data-tabs="stagger" value="'+tabs.stagger+'"></label>'+
      '<label class="check"><input type="checkbox" data-tabs="slideTitle" '+(tabs.slideTitle?'checked':'')+'>Slide active title background</label>'+
      '<p>Uses the active background from Bricks. For existing timelines, toggle this under the tabChange trigger in GSAP Visual.</p>'+
      button('tabs-generate','Generate timeline','accent')+
      '<h3>Panel exit · optional</h3><p>Start the next panel halfway through the exit. Adjust overlap and height animation in GSAP Visual. Publish the exit timeline separately.</p>'+
      button('tabs-exit','Generate exit timeline')+
      '<p>Enter a shared card class to stagger matching items. Leave blank to animate just the panel. Publish the timeline in GSAP Visual and save. Generating again opens your existing timeline.</p>'+
      tabItems().map((i,n)=>button('tabs-open:'+n,esc(i.title))).join('');
  }
  function generateTabs(exit=false){
    const selector=tabs.selector.trim(),cards=tabs.cards.trim();
    if(!selector||!Number.isFinite(tabs.stagger)||tabs.stagger<0)throw Error('Enter a tabs selector and a non-negative stagger.');
    try{document.querySelector(selector);if(cards)document.querySelector(cards);}catch{throw Error('Check the tabs and card selectors.');}
    const existing=tabItems().find(i=>i.config.trigger.selector===selector&&i.config.trigger.type===(exit?'tabExit':'tabChange'));
    if(existing)return openTimeline(existing);
    if(exit)return openTimeline(null,{folder:'Tabs',title:'Tab exit · '+selector,config:{
      trigger:{type:'tabExit',selector,separate:true,tabStart:'exitProgress',tabPercent:50,tabHeight:true},
      steps:[{name:'Exit panel',position:0,method:'to',targets:[{scope:'trigger',selector:'&'}],
        toVars:{opacity:0,y:-12,duration:.22,ease:'power2.in'}}]}});
    const steps=[{name:'Reveal panel',position:0,method:'from',targets:[{scope:'trigger',selector:'&'}],
      toVars:{opacity:0,y:cards?0:14,duration:.42,ease:'power2.out'}}];
    if(cards)steps.push({name:'Stagger cards',position:.04,method:'from',targets:[{scope:'children',selector:cards}],
      toVars:{opacity:0,y:24,stagger:tabs.stagger,duration:.7,ease:'expo.out'}});
    openTimeline(null,{folder:'Tabs',title:'Tab change · '+selector,config:{trigger:{type:'tabChange',selector,separate:true,slideTitle:tabs.slideTitle},steps}});
  }
  let headerPreview=false;
  const headerItems=role=>library.items.filter(i=>i.config.stickyHeader && (!role||i.config.stickyHeader===role));
  const publishedHeader=role=>headerItems(role).filter(i=>i.status==='publish' && i.config.enabled);
  function setHeaderSelector(selector){
    library.header.selector=selector;
    for(const i of headerItems())i.config.trigger.selector=selector;
  }
  function generateHeader(role=true){
    const existing=publishedHeader(role)[0]||headerItems(role)[0];
    if(existing)return openTimeline(existing);
    validateHeader();
    const api=canvas()?.contentWindow.TVKitHeader;
    if(!api)throw Error('Wait for the Bricks canvas before generating a timeline.');
    const h=library.header, ease=h.ease||'expo.out';
    const hide=role==='hide';
    const title=hide?'Header · Hide → reveal':'Header · Top → scrolled';
    const fromVars=hide?{}:api.properties(h.top);
    openTimeline(null,{
      folder:'Sticky Header',title,
      config:{stickyHeader:role,trigger:{type:'manual',selector:h.selector,separate:true},
        steps:[{name:hide?'Hide header':'Header · Top → scrolled',position:0,method:Object.keys(fromVars).length?'fromTo':'to',
          targets:[{scope:'trigger',selector:'&'}],fromVars,
          toVars:{...(hide?{yPercent:-100}:api.properties(h.scrolled)),duration:h.duration,ease,easeReverse:ease}}]}
    });
  }
  function stopHeader(){
    if(headerPreview)canvas()?.contentWindow.TVKitHeader?.reset();
    headerPreview=false;
  }
  function headerScreen(){
    const h=library.header;
    const toggle=(key,title,checked=h[key])=>`<label class="check"><input type="checkbox" data-header="${key}" ${checked?'checked':''}>${title}</label>`;
    const number=(key,title)=>`<label>${title}<input data-header="${key}" type="number" min="0" step="any" value="${esc(h[key])}"></label>`;
    const overrides=Object.entries({desktop:'Desktop · 992px+',tablet:'Tablet · 768–991px',mobileLandscape:'Mobile landscape · 478–767px',mobilePortrait:'Mobile portrait · ≤477px'}).map(([screen,label])=>{
      const field=(key,title)=>`<label>${title} (px)<input type="number" min="0" step="any" data-header="${key}" data-screen="${screen}" value="${esc(h.offsets?.[screen]?.[key])}" placeholder="${esc(h[key])}"></label>`;
      return '<strong>'+label+'</strong><div class="pair">'+field('offset','Scroll')+(h.hide?field('hideOffset','Hide'):'')+'</div>';
    }).join('');
    return '<h3>Sticky Header</h3>'+
      toggle('preview','Preview in canvas',headerPreview)+toggle('published','Publish on Save')+
      `<label>Header selector<input data-header="selector" value="${esc(h.selector)}"></label>`+button('header-pick','Pick header')+
      toggle('sticky','Make header sticky')+
      '<p>Target the outer header. Leave sticky off if you already position it in Bricks.</p>'+
      toggle('hide','Hide on scroll down')+
      (h.hide?number('hideOffset','Start hiding after (px)')+
        button('header-hide-timeline',headerItems('hide').length?'Open hide/reveal timeline':'Generate hide/reveal timeline','accent')+
        '<p>Scroll up to reveal. Stays visible while a TinkerKit menu is open.</p>':'')+
      '<h3>Scroll animation</h3>'+number('offset','Play timeline after (px)')+
      button('header-timeline',headerItems(true).length?'Open scroll timeline':'Generate scroll timeline','accent')+
      '<h3>Viewport offsets</h3><p>Leave blank to use the defaults above. The canvas switches automatically at each breakpoint.</p>'+overrides+
      '<p>Set properties, duration and easing in GSAP Visual → Sticky Header. Scroll styles reverse above the offset. Test with Live and publish each timeline you want to use.</p>';
  }
  function validateHeader(){
    const h=library.header;
    if(!h.selector.trim())throw Error('Enter a header selector.');
    try{document.querySelector(h.selector);}catch{throw Error('Check the header selector.');}
    if([h.offset,h.hideOffset,h.duration,...Object.values(h.offsets||{}).flatMap(row=>Object.values(row))].some(v=>!Number.isFinite(v)||v<0))throw Error('Use non-negative offsets and duration.');
    const api=canvas()?.contentWindow.TVKitHeader;
    api?.properties(h.top);api?.properties(h.scrolled);
  }
  function previewHeader(){
    if(!headerPreview)return;
    const api=canvas()?.contentWindow.TVKitHeader;
    if(!api)return message('Reload Bricks to load Sticky Header.');
    api.reset();
    try{
      validateHeader();
      const count=api.apply({...library.header},publishedHeader(true)[0]?.config,publishedHeader('hide')[0]?.config);
      message(count?count+' header(s) · Scroll the canvas to preview.':'No header matches in this canvas.');
    }catch(error){message(error.message);}
  }
  function headerInput(el){
    const key=el.dataset.header;
    if(key==='preview'){
      if(!el.checked){stopHeader();message('Preview off.');return;}
      headerPreview=true;
    }else{
      if(el.dataset.screen){
        const h=library.header;
        h.offsets ||= {};
        const row=h.offsets[el.dataset.screen] ||= {};
        if(el.value==='')delete row[key];
        else row[key]=Number(el.value);
      }else if(key==='selector')setHeaderSelector(el.value);
      else library.header[key]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;
      mark();
      if(!el.dataset.screen && ['offset','hideOffset'].includes(key)){
        app.querySelectorAll('[data-screen][data-header="'+key+'"]').forEach(input=>input.placeholder=el.value);
      }
      if(key==='hide')render();
    }
    previewHeader();
  }
  let moduleName = 'home';
  function openTimeline(existing,draft){
    const entry=existing||normalize({...draft,id:id(),status:'draft'});
    if(!existing){
      if(!library.folders.includes(entry.folder))library.folders.push(entry.folder);
      library.items.unshift(entry);
      mark();
    }
    filter='';collapsed.delete(entry.folder);
    showModule('visual');
    changeView(entry);
    if(!existing)message((draft.folder)+' draft created. Save to keep it.');
  }
  const sliders=window.TVKitSliderEditor({app,esc,button,canvas,mark,render,library:()=>library,message,pick,openTimeline});
  const effects=window.TVKitEffectsEditor({app,esc,button,canvas,mark,render,library:()=>library,message,pick});
  const hotspots=window.TVKitHotspotEditor({app,esc,button,canvas,mark,render,library:()=>library,message,pick});
  const menuBuilder = window.TinkerKitMenus({esc,button,canvas,defaults,create(drafts){
    if (drafts.some(d=>library.items.some(i=>i.config.menuSet===d.config.menuSet && i.config.menuRole===d.config.menuRole))) {
      throw Error('A selected set already exists. Uncheck it to generate only the other set, or edit it in GSAP Visual.');
    }
    const entries=drafts.map(d=>normalize({...d,id:id(),status:'draft'}));
    for(const {folder} of entries) if(folder && !library.folders.includes(folder)) library.folders.push(folder);
    library.items.unshift(...entries);
    mark(); filter=''; showModule('visual');
    message(entries.length+' draft timelines added. Save to keep them.');
  }});
  function showModule(name) {
    stopHeader();
    menuBuilder.restore();
    effects.stop();hotspots.stop();
    sliders.stop();
    disableLive();reset();item=null;selected=-1;moduleName=name;
    render();$('.fields').scrollTop=0;
  }
  function render() {
    if(moduleName!=='visual') {
      const scroll=$('.fields')?.scrollTop||0;
      const home=moduleName==='home';
      app.innerHTML=`<aside><header><strong><b>◩</b> TinkerKit</strong>${button('close','×')}</header>
        <nav>${home?'<strong>Workspace</strong>':button('home','‹ Workspace')}${button('save',dirty?'Save •':'Save','accent')}</nav>
        <section class="fields">${home?`
          <h3>Tools</h3>
          <button class="module" data-act="visual"><b>◫</b><span>GSAP Visual<small>${library.items.length} timelines · Motion editor</small></span>›</button>
          <button class="module" data-act="transitions"><b>⇢</b><span>Page Transitions<small>Navigation &amp; entrance timing</small></span>›</button>
          <button class="module" data-act="menus"><b>☰</b><span>Menu Builder<small>Desktop panels &amp; mobile navigation</small></span>›</button>
          <button class="module" data-act="header"><b>↕</b><span>Sticky Header<small>Sticky positioning &amp; scroll states</small></span>›</button>
          <button class="module" data-act="tabs"><b>▤</b><span>Nestable Tabs<small>Panel transitions &amp; card staggers</small></span>›</button>
          <button class="module" data-act="sliders"><b>▥</b><span>Sliders<small>Responsive card rails &amp; swiping</small></span>›</button>
          <button class="module" data-act="hotspots"><b>◎</b><span>Image Hotspots<small>Interactive pins &amp; guided tours</small></span>›</button>
          <button class="module" data-act="backgrounds"><b>◒</b><span>Backgrounds<small>Animated layers &amp; shaders</small></span>›</button>
          <button class="module" data-act="borders"><b>▢</b><span>Borders<small>Grid dividers, outlines &amp; glows</small></span>›</button>
          <button class="module" data-act="sticky"><b>▧</b><span>Sticky Backgrounds<small>Fixed Bricks images on mobile</small></span>›</button>
          <button class="module" data-act="buttons"><b>↗</b><span>Buttons<small>Native button styles &amp; interactions</small></span>›</button>
          <details class="guide"><summary>Moving to TinkerKit</summary><p>Open GSAP Visual → Import JSON to load your old library as drafts. Select Publish on each timeline you want live, then Save. TinkerKit uses separate storage.</p></details>
          `:moduleName==='tabs'?tabsScreen():moduleName==='transitions'?transitionsScreen():['backgrounds','buttons','sticky','borders'].includes(moduleName)?effects.screen(moduleName):moduleName==='header'?headerScreen():moduleName==='hotspots'?hotspots.screen():moduleName==='sliders'?sliders.screen():'<h3>Menu Builder</h3>'+menuBuilder.render()}</section>
        <output role="status"></output><footer>Tinker Valley <small>0.31.1</small></footer></aside>`;
      $('.fields').scrollTop=scroll;
      return;
    }
    const scroll = $('.fields')?.scrollTop || 0;
    const back = step() ? 'Timeline' : 'Library';
    app.innerHTML = `<aside><header><strong><b>◩</b> GSAP Visual</strong>
      <label class="live-switch" title="Run published animations and the selected timeline in this canvas only">
        <input id="live" type="checkbox" role="switch" aria-label="Live animations in editor" ${live?'checked':''}>Live
      </label>${button('close','×')}</header>
      <nav>${item ? button('back','‹ '+back) : button('home','‹ Tools')+button('new','+ Timeline')}${button('save',dirty?'Save •':'Save','accent')}</nav>
      <section class="fields">${item ? (step()?inspector():settings()) :
        '<div class="folder-head"><h3>Site timelines</h3>'+button('folder','+ Folder')+'</div><input id="filter" placeholder="Search timelines" value="'+esc(filter)+'"><div class="rows"></div>'}</section>
      <output role="status"></output><footer>${item?button('export','Export')+(step()?'':button('duplicate','Copy')+button('delete','Delete timeline','danger')):button('import','Import JSON')+button('export','Export all')}<input hidden type="file" accept=".json" multiple></footer></aside>
      ${item?`<main><nav>${button('play','▶ Play','accent')}${button('reset','Reset')}<code data-timeline-clock>0.00 s</code><strong data-title>${esc(item.title)}</strong>${button('minus','−')}${button('plus','+')}${button('add','+ Animation')}${button('fold','⌄')}</nav><section class="tracks"></section></main>`:''}`;
    $('.fields').scrollTop = scroll;
    if (item) tracks(); else list();
  }
  // Resolve labels, overlaps and relative offsets on a detached GSAP clock.
  function tracks() {
    const track = $('.tracks');
    if (!track) return;
    const x = track.scrollLeft, y = track.scrollTop;
    const tl = gsap.timeline({paused:true});
    const offset = Number(item.config.timeline.delay) || 0;
    let previous;
    const rows = item.config.steps.map((s,i)=>{
      const v = s.toVars;
      const length = s.method==='set'?0:Math.max(0,Number(v.duration ?? item.config.timeline.defaults?.duration ?? (s.method==='flip'?0.6:0.5))||0);
      const joined = s.method==='flip' && previous?.flip && (s.position==='<' || (s.position!=='' && Number(s.position)===Number(previous.position)));
      if (!joined) {
        tl.to({n:0},{n:1,duration:length,delay:Number(v.delay)||0},s.position===''?'>':s.position);
        const tween = tl.recent();
        previous = {start:offset+tween.startTime(),length,flip:s.method==='flip',position:s.position};
      }
      const {start,length:len} = previous;
      const name=esc(s.name || 'Animation '+(i+1));
      const control=(action,label,icon)=>`<button data-step-action="${action}" data-step="${i}" title="${label} animation" aria-label="${label} animation: ${name}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg></button>`;
      return `<div class="lane ${i===selected?'selected':''}"><div class="lane-label">
        <button data-index="${i}" title="${name}">${name}</button>
        ${control('copy','Duplicate','<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M5 16H4a1 1 0 0 1-1-1V5a2 2 0 0 1 2-2h10a1 1 0 0 1 1 1v1"/>')}
        ${control('remove','Delete','<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>')}
        </div>
        <div class="bar ${s.method}" data-index="${i}" data-start="${start}" data-length="${len}" style="left:${180+zoom*start}px;width:${Math.max(9,len*zoom)}px">${s.method} ${len.toFixed(2)}${s.method!=='set'&&!joined?'<em></em>':''}</div></div>`;
    }).join('');
    duration = Math.max(offset+tl.duration(),preview?.duration()||0); tl.kill();
    const width = Math.max(2,duration+0.5);
    const spacing = Math.max(0.25,Math.ceil(width/250),Math.ceil(50/zoom*4)/4);
    const ticks = Array.from({length:Math.ceil(width/spacing)},(_,i)=>`<span style="left:${i*spacing*zoom}px">${i*spacing}s</span>`).join('');
    track.innerHTML = `<div class="sheet" style="width:${180+width*zoom}px;--tick:${zoom*spacing}px"><div class="ruler">${ticks}</div>${rows || '<p>Add an animation to start.</p>'}<div class="needle"></div></div>`;
    track.scrollLeft=x; track.scrollTop=y;
    clock();
  }
  function clock() {
    if (!$('.needle')) return;
    $('[data-timeline-clock]').textContent = seconds.toFixed(2)+' s';
    $('.needle').style.left = (180+seconds*zoom)+'px';
  }
  function prepare() {
    if (live) disableLive();
    const api = canvas()?.contentWindow.TVGSAPPreview;
    if (!api) throw Error('Canvas not ready. Check the Bricks iframe.');
    clearHighlights();
    if (!preview || preview!==api) {
      preview = api;
      const result = api.play(item.config);
      message(item.config.trigger.type==='hover' && result.startsWith('Playing') ? 'Previewing the first hover trigger.' : result);
      if (api.duration()>duration) tracks();
    }
    return api;
  }
  function seek(time) {
    const api=prepare();
    seconds=Math.min(duration,Math.max(0,time));
    api.seek(seconds);
    clock();
  }
  function play() {
    if (raf) return stop();
    if (seconds>=duration) seconds=0;
    const start = performance.now()-seconds*1000;
    $('[data-act=play]').textContent='Ⅱ Pause';
    function tick(now) {
      try {
        seek((now-start)/1000);
        if (seconds<duration) raf=requestAnimationFrame(tick); else stop();
      } catch (e) { stop(); message(e.message); }
    }
    tick(performance.now());
  }
  function changeView(next,index=-1) {
    if (next!==item) queueLive();
    reset(); item=next; selected=index; render(); $('.fields').scrollTop=0;
  }
  // Keep the launcher outside the workspace so Bricks can replace its toolbar
  // without losing the active animation, unsaved edits or preview state.
  const slot = document.createElement('li');
  slot.className = 'tv-gsap-launcher';
  slot.setAttribute('data-balloon','TinkerKit');
  slot.setAttribute('data-balloon-pos','down');
  slot.innerHTML = `<button type="button" class="toolbar-control" data-act="open" aria-label="TinkerKit" title="TinkerKit" aria-pressed="false">
    <svg width="17" height="17" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path d="M1 2h10v3H1zM5 7h10v3H5zM2 12h6v3H2z"/>
    </svg></button>`;
  const toggle = slot.querySelector('button');
  function setActive(active) {
    slot.classList.toggle('active',active);
    toggle.setAttribute('aria-pressed',String(active));
  }
  toggle.addEventListener('click',event=>{
    event.stopPropagation();
    if (busy) return;
    action($('aside') && !app.hidden ? 'close' : 'open').catch(error=>alert('TinkerKit: '+error.message));
  });
  let panel, toolbar;
  function alignPanel() {
    const rect = panel?.getBoundingClientRect();
    const expanded = rect && rect.width > 100 && rect.height > 0 && rect.right > 0;
    const top = toolbar?.getBoundingClientRect().bottom || 0;
    host.style.setProperty('--side-top',(expanded ? Math.max(top,rect.top) : top || 44)+'px');
    host.style.setProperty('--side-left',(expanded ? Math.max(0,rect.left) : 0)+'px');
    host.style.setProperty('--side-bottom',(expanded ? Math.max(0,innerHeight-rect.bottom) : 0)+'px');
    if (expanded) host.style.setProperty('--side',rect.width+'px');
  }
  const resize = new ResizeObserver(alignPanel);
  function dock() {
    const bar = document.querySelector('.bricks-toolbar.toolbar-top') ||
      document.querySelector('#bricks-toolbar, .bricks-toolbar:not(.toolbar-left):not(.toolbar-right):not(.toolbar-bottom)');
    const side = document.getElementById('bricks-panel') || document.querySelector('.bricks-side-dock-body .bricks-panel');
    const group = bar?.querySelector('.group-wrapper.start:not(.is-hidden):not(.is-empty)') ||
      bar?.querySelector('.group-wrapper:not(.is-hidden):not(.is-empty), .group.left, .toolbar-left, [data-group="left"]') ||
      bar?.querySelector('ul:not(.is-hidden)') || bar;
    if (toolbar===bar && panel===side && slot.parentNode===group) return;
    toolbar=bar; panel=side;
    resize.disconnect();
    if (toolbar) resize.observe(toolbar);
    if (panel) resize.observe(panel);
    if (group) group.append(slot);
    else slot.remove();
    alignPanel();
  }
  function download() {
    const obj = item ? {...item.config,name:item.title,pages:item.folder?effectiveRule(item):item.config.pages} : {format:'tinker-valley-gsap',folders:library.folders,folderPages:library.folderPages,timelines:library.items};
    const link=document.createElement('a');
    link.download='tinkerkit-'+(item?'timeline':'library')+'.json';
    link.href=URL.createObjectURL(new Blob([JSON.stringify(obj,null,2)],{type:'application/json'}));
    link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  async function action(key) {
    if(key.startsWith('tabs-open:'))return openTimeline(tabItems()[Number(key.split(':')[1])]);
    if(key.startsWith('open-phase:'))return openTimeline(phaseItem(key.split(':')[1]));
    if(key.startsWith('fx-'))return effects.action(key);
    if(key.startsWith('pin-')) {reset();return hotspots.action(key);}
    if(key.startsWith('slider-')) {reset();return sliders.action(key);}
    const steps=item?.config.steps;
    if (key.startsWith('pick:')) return pick(Number(key.split(':')[1]));
    if (key==='target' || key.startsWith('removeTarget:')) {
      reset();
      if(key==='target') step().targets.push({scope:'document',selector:''});
      else step().targets.splice(Number(key.split(':')[1]),1);
      mark();render();return;
    }
    switch(key) {
      case 'borders':case 'sticky':case 'backgrounds':case 'buttons':case 'home':case 'visual':case 'menus':case 'sliders':case 'hotspots':case 'header':showModule(key);return;
      case 'tabs':return showModule(key);
      case 'tabs-generate':return generateTabs();
      case 'tabs-exit':return generateTabs(true);
      case 'tabs-pick':return pick(null,selector=>{tabs.selector=selector;render();});
      case 'transitions':return showModule(key);
      case 'generate-pages':return generatePages();
      case 'header-timeline':return generateHeader();
      case 'header-hide-timeline':return generateHeader('hide');
      case 'header-pick':return pick(null,selector=>{setHeaderSelector(selector);mark();render();previewHeader();});
      case 'previewMenu':menuBuilder.preview($('#menu-preview').value);return;
      case 'restoreMenu':menuBuilder.restore();return;
      case 'checkMenu':$('#menu-report').textContent=menuBuilder.check();return;
      case 'generate':menuBuilder.generate();return;
      case 'open':
        if (app.hidden && $('aside')) {
          app.hidden=false;if(['backgrounds','buttons','sticky','borders'].includes(moduleName))render();alignPanel();setActive(true);return;
        }
        busy=true;
        try {
          library=await request(); library.items.forEach(normalize);
          library.folders ||= [];
          library.folderPages=Object.assign(Object.create(null),library.folderPages);
          library.transitions ||= {enabled:false,links:'a[href]',exclude:'.no-transition, #wpadminbar',screen:'all',direct:false,motion:true,start:'progress',progress:50};
          library.sliders ||= [];
          library.header ||= {published:false,selector:'#brx-header',sticky:true,hide:true,visualHide:true,hideOffset:150,offset:40,top:'',scrolled:'',duration:.5,ease:'expo.out'};
          library.effects ||= [];
          library.hotspots ||= [];
          hotspots.setup();
          alignPanel(); showModule('home'); setActive(true);
        }
        finally { busy=false; }
        return;
      case 'close':
        stopHeader();
        menuBuilder.restore();
        effects.stop();hotspots.stop();
        sliders.stop();
        moving=null;clearDrop();
        disableLive();reset();app.hidden=true;setActive(false);return;
      case 'folder': {
        const holder=document.createElement('div');
        $('.rows').prepend(holder);rename(holder,true);return;
      }
      case 'save': {
        const p=library.transitions;
        if(!p.links.trim())throw Error('Enter a transition link selector.');
        try{document.querySelector(p.links);if(p.exclude.trim())document.querySelector(p.exclude);}
        catch{throw Error('Check the transition link and exclude selectors.');}
        for(const t of [p,...library.items.map(i=>i.config.trigger).filter(t=>t.type==='load' && t.start==='progress')]){
          if(!Number.isFinite(t.progress)||t.progress<0||t.progress>100)throw Error('Enter an entrance percentage from 0 to 100.');
        }
        if(publishedHeader(true).length>1 || publishedHeader('hide').length>1)throw Error('Publish only one scroll and one hide/reveal timeline for Sticky Header.');
        if(publishedHeader('hide').length)library.header.visualHide=true;
        if(library.header.published)validateHeader();
        sliders.validate();
        effects.validate();hotspots.validate();
        if (library.items.some(i=>!i.title.trim())) throw Error('Name each timeline before saving.');
        reset(); busy=true; app.inert=true;
        try {
          const result=await request(true);
          library.revision=result.revision;
          dirty=false; render(); message('Library saved.');
        } finally { app.inert=false;busy=false; }
        return;
      }
      case 'back': changeView(step()?item:null); return;
      case 'import': $('input[type=file]').click();return;
      case 'export': download();return;
      case 'new':
      case 'duplicate': {
        const entry=key==='new'?normalize({title:'New timeline',config:defaults()}):clone(item);
        if(key==='duplicate') entry.title+=' copy';
        entry.id=id(); entry.status='draft';library.items.unshift(entry);
        mark(); changeView(entry);return;
      }
      case 'delete':
        if(confirm('Remove this timeline from the library on save?')) {
          library.items=library.items.filter(i=>i!==item);mark();changeView(null);
        }
        return;
      case 'add':
        steps.push({name:'',method:'to',position:'>',condition:'all',targets:[{scope:'trigger',selector:'&'}],
          fromVars:{},toVars:{duration:0.8,ease:'expo.out'},splitText:{enabled:false,type:'chars',target:'chars',mask:''}});
        mark();changeView(item,steps.length-1);return;
      case 'prop': {
        const k=$('#key').value.trim();
        if(!/^(?:--[\w-]+|[a-zA-Z][\w-]*)$/.test(k) || k==='constructor' || !$('#val').value.trim()) throw Error('Enter a property and value.');
        reset();step().toVars[k]=scalar($('#val').value);mark();render();return;
      }
      case 'pick':pick();return;
      case 'inspect':inspect();return;
      case 'play':play();return;
      case 'reset':disableLive();reset();message('Canvas restored.');return;
      case 'fold':$('main').classList.toggle('fold');return;
      case 'minus':case 'plus':zoom=Math.min(800,Math.max(25,zoom*(key==='plus'?1.25:0.8)));tracks();return;
    }
  }
  app.addEventListener('click',e=>{
    if(busy)return;
    const el=e.target.closest('button');
    if(!el)return;
    if(el.dataset.stepAction){
      const index=Number(el.dataset.step), steps=item.config.steps;
      if(el.dataset.stepAction==='copy'){
        steps.splice(index+1,0,clone(steps[index]));
        mark();changeView(item,index+1);
      }else{
        const name=steps[index].name || 'Animation '+(index+1);
        if(!confirm('Delete animation “'+name+'” from this timeline?'))return;
        steps.splice(index,1);
        mark();changeView(item,selected===index?-1:selected>index?selected-1:selected);
      }
      return;
    }
    if(el.dataset.copy) {
      if (!navigator.clipboard) return message('Select and copy the value manually.');
      navigator.clipboard.writeText(el.dataset.copy).then(()=>message('Copied: '+el.dataset.copy),()=>message('Copy blocked. Select the value manually.'));
      return;
    }
    if(el.hasAttribute('data-folder-pages')){
      const name=el.closest('[data-folder]').dataset.folder;
      editingPages=editingPages===name?null:name;
      list();return;
    }
    if(el.hasAttribute('data-page-remove'))return updatePages(el,r=>r.ids=r.ids.filter(id=>id!==Number(el.dataset.pageRemove)));
    if(el.hasAttribute('data-delete-folder')) {
      const name=el.closest('[data-folder]').dataset.folder;
      if(!confirm('Remove '+name+'? Its timelines will move to Unfiled.'))return;
      library.folders=library.folders.filter(f=>f!==name);
      delete library.folderPages[name];editingPages=null;
      for(const i of library.items)if(i.folder===name)i.folder='';
      collapsed.delete(name);mark();list();return;
    }
    if(el.dataset.id)return changeView(library.items.find(i=>i.id===el.dataset.id));
    if(el.hasAttribute('data-toggle')) {
      const name=el.closest('[data-folder]').dataset.folder;
      if(collapsed.has(name))collapsed.delete(name);else collapsed.add(name);
      return list();
    }
    if(el.dataset.index!==undefined)return changeView(item,Number(el.dataset.index));
    action(el.dataset.act).catch(error=>{ if($('output'))message(error.message);else alert('TinkerKit: '+error.message); });
  });
  app.addEventListener('change',async e=>{
    const input=e.target;
    if(input.hasAttribute('data-page-mode'))return updatePages(input,r=>r.mode=input.value);
    if(input.hasAttribute('data-page-add')&&input.value)return updatePages(input,r=>r.ids.push(Number(input.value)));
    if(moduleName==='menus' && menuBuilder.change(input)) {render();return;}
    if(input.id==='live') {
      live=input.checked;
      if(live) syncLive();
      else {disableLive();message('Live off · canvas restored.');}
      return;
    }
    if(input.type!=='file')return;
    try {
      const entries=[],folders=new Set(library.folders);
      const imported=Object.create(null);
      for(const file of input.files) {
        const data=JSON.parse(await file.text());
        if(Array.isArray(data.timelines) && Array.isArray(data.folders)) {
          for(const name of data.folders)if(typeof name==='string' && name.trim()){
            if(!folders.has(name.trim()) && data.folderPages?.[name])imported[name.trim()]=pageRule(data.folderPages[name],'all');
            folders.add(name.trim());
          }
        }
        for(const row of data.timelines || [data]) {
          const config=row.config || row;
          const title=row.title || config.name || file.name.replace(/\.json$/i,'');
          if(typeof title!=='string')throw Error('Invalid timeline title.');
          delete config.id;delete config.name;
          const folder=typeof row.folder==='string'?row.folder.trim():'';
          if(folder)folders.add(folder);
          entries.push(normalize({title,config,folder,folders:row.folders||[],id:id(),status:'draft'}));
        }
      }
      if(!entries.length && folders.size===library.folders.length)throw Error('No timelines in file.');
      library.folders=[...folders];
      Object.assign(library.folderPages,imported);
      library.items.unshift(...entries);filter='';mark();render();message(entries.length+' imported as drafts. Save to keep.');
    }catch(error){message(error.message);}
    input.value='';
  });
  app.addEventListener('input',e=>{
    const el=e.target;
    if(el.hasAttribute('data-page-search')){
      const section=el.closest('[data-folder]');
      const rule=section?folderRule(section.dataset.folder):item.config.pages;
      el.nextElementSibling.innerHTML=pageOptions(rule,el.value.trim());return;
    }
    if(el.dataset.path?.startsWith('p.')){
      const key=el.dataset.path.slice(2);
      library.transitions[key]=el.type==='checkbox'?el.checked:el.type==='number'?el.valueAsNumber:el.value;
      mark();if(key==='start')render();return;
    }
    if(el.dataset.tabs){tabs[el.dataset.tabs]=el.type==='checkbox'?el.checked:el.type==='number'?el.valueAsNumber:el.value;return;}
    if(el.dataset.fx||el.dataset.swatch)return effects.input(el);
    if(el.dataset.header)return headerInput(el);
    if(el.dataset.slider)return sliders.input(el);
    if(el.dataset.pin)return hotspots.input(el);
    if(el.id==='filter'){filter=el.value;list();return;}
    if(el.dataset.choice) {
      const input=el.nextElementSibling;
      input.hidden=el.value!=='__custom';
      if(!input.hidden) {
        input.focus();
        input.select();
        return;
      }
      input.value=el.value;
      input.dispatchEvent(new Event('input',{bubbles:true}));
      return;
    }
    const path=el.dataset.path;
    if(!path && !el.dataset.vars)return;
    reset();
    if(path) {
      const keys=path.split('.');
      const key=keys.pop();
      const obj=keys.reduce((o,k)=>o[k],model());
      if((el.type==='number' || path==='s.toVars.ease' || path==='s.toVars.easeReverse') && !el.value)delete obj[key];
      else obj[key]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):path==='r.scrub'?scalar(el.value):el.value;
      if(['s.splitText.target','s.splitText.mask'].includes(path)) {
        obj.type=[...new Set([obj.target,obj.mask].filter(Boolean))].join(',');
      }
      if(path.startsWith('s.targets.') && key==='scope') {
        if(obj.selector==='&' && !['trigger','eventTarget'].includes(obj.scope))obj.selector='';
        if(!obj.selector && ['trigger','eventTarget'].includes(obj.scope))obj.selector='&';
      }
      if(path==='item.title')$('[data-title]').textContent=item.title;
      if(path==='t.clickRestart' && el.checked)obj.clickToggleReverse=false;
      if(path==='t.clickToggleReverse' && el.checked)obj.clickRestart=false;
    } else if(el.dataset.vars) {
      const k=el.dataset.vars;
      const values=k==='toVars'?Object.fromEntries(Object.entries(step()[k]).filter(([key])=>timing.includes(key))):{};
      for(const line of el.value.split('\n')) {
        const sep=line.indexOf(':');
        const key=line.slice(0,sep).trim();
        if(sep>0 && key!=='__proto__' && key!=='constructor')values[key]=scalar(line.slice(sep+1));
      }
      step()[k]=values;
    }
    mark();
    if(['t.type','t.tabStart','t.slideTitle','t.start','c.flashMode','t.hoverFallback','s.method','t.clickRestart','t.clickToggleReverse','s.splitText.enabled'].includes(path)||path?.endsWith('.scope'))render();
    else tracks();
    if(path==='t.selector'||path?.startsWith('s.targets.'))inspect();
  });
  app.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape')reset();});
  app.addEventListener('pointerdown',e=>{
    const bar=e.target.closest('.bar');
    const ruler=e.target.closest('.ruler');
    if(!bar&&!ruler)return;
    e.preventDefault();stop();
    if(ruler) {
      drag={ruler};
      move(e);
    } else {
      const index=Number(bar.dataset.index);
      drag={index,x:e.clientX,resize:e.target.tagName==='EM',start:Number(bar.dataset.start),length:Number(bar.dataset.length)};
      changeView(item,index);
    }
    app.setPointerCapture(e.pointerId);
  });
  function move(e) {
    if(!drag)return;
    if(drag.ruler) {
      try {seek((e.clientX-drag.ruler.getBoundingClientRect().left)/zoom);}catch(error){message(error.message);}
      return;
    }
    const d=(e.clientX-drag.x)/zoom;
    if(Math.abs(e.clientX-drag.x)<3&&!drag.moved)return;
    drag.moved=true;
    const s=item.config.steps[drag.index];
    const snap=value=>Math.max(0,Math.round(value*100)/100);
    if(drag.resize)s.toVars.duration=snap(drag.length+d);
    else s.position=snap(drag.start+d-(Number(s.toVars.delay)||0)-(Number(item.config.timeline.delay)||0));
    mark();tracks();
    const field=$(drag.resize?'[data-path="s.toVars.duration"]':'[data-path="s.position"]');
    if(field)field.value=drag.resize?s.toVars.duration:s.position;
  }
  app.addEventListener('pointermove',move);
  app.addEventListener('lostpointercapture',()=>{drag=null;});
  dock();
  new MutationObserver(dock).observe(document.body,{childList:true,subtree:true});
  window.addEventListener('resize',alignPanel);
})();
