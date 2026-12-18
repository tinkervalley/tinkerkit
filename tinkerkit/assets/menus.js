(() => {
  'use strict';

  // Panels are siblings in the hierarchy loop, not nested inside each other.
  // Prefix keys with the menu ID so different menus can share one page.
  window.TinkerKitMenus = ({esc, button, canvas, create, defaults}) => {
    const menus = TVKIT.menus || [];
    let menu=menus[0];
    const copy = (key,value) => `<div class="binding"><span>${esc(key)}</span><button data-copy="${esc(value)}" title="Copy value">${esc(value)}</button></div>`;
    const guide = (num,title,body) => `<details class="guide" ${num===1?'open':''}><summary>${num} · ${title}</summary>${body}</details>`;
    const panels = () => Array.from(canvas()?.contentDocument.querySelectorAll('[data-menu-panel]') || []);
    let undo = [];
    function restore() { undo.splice(0).forEach(fn=>fn()); }
    function previewMenu(key) {
      restore();
      for(const panel of panels()){
        const before=panel.getAttribute('style');
        undo.push(()=>before===null?panel.removeAttribute('style'):panel.setAttribute('style',before));
        if(panel.dataset.menuPanel!==key)panel.style.setProperty('display','none','important');
        else {
          if(panel.ownerDocument.defaultView.getComputedStyle(panel).display==='none')panel.style.setProperty('display','flex','important');
          panel.style.setProperty('visibility','visible','important');
          panel.style.setProperty('opacity','1','important');
        }
      }
    }
    function checkMenu(){
      const keys=panels().map(p=>p.dataset.menuPanel);
      const buttons=Array.from(canvas()?.contentDocument.querySelectorAll('[data-menu-open]')||[],b=>b.dataset.menuOpen);
      const issues=[];
      for(const key of new Set([...buttons,...keys])){
        if(!key || key.includes('{'))issues.push('Missing or unresolved key: '+key);
        if(!buttons.includes(key))issues.push('Missing button: '+key);
        if(keys.filter(k=>k===key).length!==1)issues.push('Expected one panel: '+key);
      }
      return issues.join('\n') || (keys.length?keys.length+' panels connected.':'No panels on this canvas.');
    }
    const sets={
      desktop:{label:'Desktop · 992px and up',motion:'slide',duration:.5,ease:'expo.out',enabled:true,backdrop:true},
      mobile:{label:'Mobile · below 992px',motion:'right',duration:.65,ease:'expo.out',enabled:true,backdrop:true}
    };
    function controls([key,set]){
      const field=name=>`data-set="${key}" data-setting="${name}"`;
      const check=(name,label)=>`<label class="check"><input type="checkbox" ${field(name)} ${set[name]?'checked':''}>${label}</label>`;
      const options={slide:'Fade + slide down',fade:'Fade',right:'Slide from right',left:'Slide from left'};
      return `<details class="guide" open><summary>${set.label}</summary>
        ${check('enabled','Generate this set')}
        <label>Entrance<select ${field('motion')}>${Object.entries(options).map(([value,label])=>`<option value="${value}" ${set.motion===value?'selected':''}>${label}</option>`).join('')}</select></label>
        <label>Duration (s)<input type="number" min="0" step="any" ${field('duration')} value="${set.duration}"></label>
        <label>Ease<input ${field('ease')} value="${esc(set.ease)}"></label>
        ${check('backdrop','Animate backdrop')}</details>`;
    }
    function render(){
      const labels=new Map(menu?.items.filter(i=>i.children).map(i=>['tk-'+menu.id+'-submenu-'+i.id,i.title])||[]);
      const options=panels().map(p=>`<option value="${esc(p.dataset.menuPanel)}">${esc(labels.get(p.dataset.menuPanel)||p.dataset.menuPanel)}</option>`).join('');
      const prefix='tk-'+(menu?.id||1)+'-';
      return `${menu?`<label>WordPress menu<select id="menu-source">${menus.map(m=>`<option value="${m.id}" ${m===menu?'selected':''}>${esc(m.name)}</option>`).join('')}</select></label>`:''}
        <p>In Bricks → Attributes, use the label as the name and click its value to copy. The selected menu ID is built into the keys.</p>
        ${guide(1,'Desktop links & submenu buttons',`<p>Use a button for an item that opens a panel. Put this attribute on the clickable element, not the whole navigation.</p>
          ${copy('data-menu-open',prefix+'submenu-{bmh_id}')}
          <p>For separate desktop links, loop <strong>Navigation Items</strong> → Top level only. For links inside a shared root panel, use <strong>Nested Items</strong>. Both provide the current item ID.</p>
          <p>Show the button when {bmh_has_children} = 1. Otherwise use a normal link without data-menu-open. If the parent also needs a URL, use a separate toggle button.</p>
          ${copy('Text','{bmh_title}')}${copy('Link','{bmh_url}')}
          <p>On mobile, use the same opener inside the current panel for the next level. This lets Back remember where you came from.</p>
          ${menu?.items.some(i=>i.children)?`<details><summary>Manually placed buttons</summary><p>Outside a loop, copy the matching key for data-menu-open. A hand-built panel uses the same key for data-menu-panel.</p>${menu.items.filter(i=>i.children).map(i=>copy(i.title,prefix+'submenu-'+i.id)).join('')}</details>`:''}`)}
        ${guide(2,'Mobile hamburger → root',`<p>Place one hamburger outside the panels, visible below 992px. Use this fixed value, not an item ID.</p>
          ${copy('data-menu-open',prefix+'root')}
          <p>Enable Include root panel in the Panels query. The hamburger opens the root, where visitors choose a submenu.</p>`)}
        ${guide(3,'Panel containers',`<p>Put the query and both attributes on the repeating panel itself, not its wrapper. Each panel must have one unique key. Keep all panels as siblings.</p>
          ${copy('Query','TinkerKit: Menu — Panels')}${copy('WordPress menu',menu?.name||'Your menu')}
          ${copy('data-menu-panel',prefix+'{bmh_hierarchy_key}')}${copy('data-menu-root','{bmh_hierarchy_is_root}')}
          <p>The key already contains root or submenu- plus the item ID. Do not add submenu- again. The root flag is 1 for the main panel and 0 for submenus.</p>
          <p>Include the root for mobile and leave Maximum depth blank for all levels. If desktop links are separate, hide only the root on desktop in Bricks. Otherwise use the root as the desktop navigation.</p>
          <p>Style panels open. On mobile, layer deeper panels above their parents. Published animation sets hide inactive panels.</p>
          <p>Inside each panel, loop its links with:</p>${copy('Query','TinkerKit: Menu — Nested Items')}
          <p>For desktop dropdowns only, exclude the root and set Maximum depth to 1. Mega menus only limits panels to enabled parents.</p>`)}
        ${guide(4,'Mobile Back & Close buttons',`<p>Place Back inside each submenu panel, outside the link loop. Show it below 992px and set a Bricks condition: {bmh_hierarchy_is_root} = 0.</p>
          ${copy('data-menu-back','true')}
          <p>Back returns one level, e.g. Windows → Products → root. It uses the generated Mobile → Back animation. Edit that draft in GSAP Visual to change the exit.</p>
          <p>Do not add data-menu-open or enable reverse on second click. Clicking the opener again closes the entire menu.</p>
          <p>For a Close button on the root or any panel, use:</p>${copy('data-menu-close','true')}`)}
        ${guide(5,'Optional heading groups',`<p>Panels → Heading Groups → Nested Items. Assign headings in Appearance → Menus. Inside Products, the Windows group lists only Windows links. Blank headings share one group.</p>
          ${copy('Query','TinkerKit: Menu — Heading Groups')}${copy('Title','{bmh_heading}')}${copy('data-menu-heading','{bmh_heading_slug}')}
          <p>Inside the group, use Nested Items → All, or one loop per display type. Show each wrapper when its count is greater than zero.</p>
          ${copy('Query','TinkerKit: Menu — Nested Items')}
          ${['Thumbnail','Link','Feature'].map(t=>copy('Display type',t)+copy('Count','{bmh_'+t.toLowerCase()+'_count}')).join('')}
          <p>Menu Panel provides panel keys, Menu Group provides headings and counts, and Menu Item provides link details. Sibling Items lists the current item’s peers.</p>
          ${['title','url','thumbnail','description','badge','display','mega_id'].map(k=>copy(k,'{bmh_'+k+'}')).join('')}`)}
        ${guide(6,'Optional stagger & backdrop',`<p>For a staggered entrance, add this to each repeating item:</p>${copy('data-menu-item','true')}
          <p>Place a single backdrop outside all panels, behind the navigation:</p>${copy('data-menu-backdrop','true')}`)}
        ${button('checkMenu','Check canvas')}<div id="menu-report" role="status"></div>
        ${options?`<label>Canvas preview<select id="menu-preview">${options}</select></label>${button('previewMenu','Show panel')}${button('restoreMenu','Restore')}`:''}
        <h3>Animation sets</h3><p>Generate once for each viewport you use. In GSAP Visual, publish the Open draft to activate each set, plus its other drafts for transitions. Include Open submenu and Back for mobile. Save your changes.</p>
        ${Object.entries(sets).map(controls).join('')}
        ${button('generate','Generate animations','accent')}`;
    }
    function generate(){
      const drafts=[];
      for(const [menuSet,set] of Object.entries(sets)){
        if(!set.enabled)continue;
        const mobile=menuSet==='mobile';
        const {duration,ease,motion}=set;
        const target='[data-menu-panel="{trigger.menuOpen}"]';
        const step=(name,selector,fromVars,toVars,position=0)=>({
          name,position,targets:[{scope:'document',selector}],method:fromVars?'fromTo':'to',
          fromVars:fromVars||{},toVars:{duration,ease,...toVars}
        });
        const start={right:{xPercent:100},left:{xPercent:-100},slide:{y:-18,opacity:0},fade:{opacity:0}}[motion];
        const end=motion==='left'||motion==='right'?{xPercent:0}:{opacity:1,y:0};
        const folder='Menu · '+(mobile?'Mobile':'Desktop');
        const draft=(menuRole,title,...steps)=>drafts.push({
          folder,title:folder+' · '+title,
          config:{...defaults(),menuSet,menuRole,condition:mobile?'tabletDown':'desktop',
            trigger:{type:'manual',selector:'[data-menu-open]',separate:true},steps}
        });
        const reveal=()=>step('Reveal panel',target,{...start},{...end});
        const lift=()=>step('Lift items',target+' [data-menu-item]',{opacity:0,y:12},{opacity:1,y:0,stagger:.04},duration*.15);
        const exit=()=>step('Hide panel',target,null,{...start,duration:duration*.65,ease:'power2.in'});
        draft('open',mobile?'Open main menu':'Open',reveal(),lift());
        draft('close','Close',exit());
        if(mobile){
          draft('submenu','Open submenu',reveal(),lift());
          draft('back','Back',exit());
        }else draft('switch','Switch',step('Show next panel',target,{opacity:0},{opacity:1,duration:duration*.6}));
        if(set.backdrop)draft('backdrop','Backdrop',step('Fade backdrop','[data-menu-backdrop]',{opacity:0},{opacity:1,duration:duration*.6}));
      }
      if(!drafts.length)throw Error('Select at least one animation set.');
      create(drafts);
    }
    return {render,check:checkMenu,preview:previewMenu,restore,generate,change(input){
      const {set,setting}=input.dataset;
      if(sets[set] && setting){
        sets[set][setting]=input.type==='checkbox'?input.checked:setting==='duration'?Math.max(0,Number(input.value)||0):input.value.trim()||'expo.out';
      }
      if(input.id!=='menu-source')return false;
      restore();
      menu=menus.find(m=>String(m.id)===input.value);
      return true;
    }};
  };
})();
