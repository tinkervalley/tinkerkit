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
        <p>Style open panels in Bricks. Click a value to copy it. Published sets hide inactive panels.</p>
        ${guide(1,'Shared navigation',`<p>Add a mobile-only hamburger button:</p>${copy('data-menu-open',prefix+'root')}
          <p>Use Panels on the outer container. It creates one panel per submenu, plus the optional root. Keep panels as siblings. The root stays visible on desktop.</p>
          ${copy('Query','TinkerKit: Menu — Panels')}${copy('WordPress menu',menu?.name||'Your menu')}${copy('data-menu-panel',prefix+'{bmh_hierarchy_key}')}${copy('data-menu-root','{bmh_hierarchy_is_root}')}
          <p>Below Query, include the root for shared navigation. For dropdowns only, exclude the root and set maximum depth to 1. Mega menus only filters to enabled parents.</p>
          <p>Simple menu: Panels → Nested Items. If {bmh_has_children} = 1 render a button, otherwise a normal link.</p>
          <p>Standalone links: choose Navigation Items → Include → Top level only. Inside an item, Nested Items lists its children and Sibling Items lists its peers.</p>
          ${copy('data-menu-open',prefix+'submenu-{bmh_id}')}${copy('Text','{bmh_title}')}${copy('Link','{bmh_url}')}
          <p>Manual markup: match each button and panel key. Set data-menu-root="1" on the main panel.</p>`)}
        ${guide(2,'Group by heading',`<p>Grouped menu: Panels → Heading Groups → Nested Items. Assign headings and display types in Appearance → Menus. Inside the panel, loop a block for each heading. Blank headings group together.</p>
          <p>For example, the Products panel can contain Windows and Doors. Nested Items inside Windows lists only Windows links. No menu ID or heading filter is needed.</p>
          ${copy('Query','TinkerKit: Menu — Heading Groups')}${copy('Title','{bmh_heading}')}${copy('data-menu-heading','{bmh_heading_slug}')}`)}
        ${guide(3,'Design item loops',`<p>Use one Nested Items loop with Display type set to All, or three sibling loops for distinct layouts. Show each wrapper when its count is greater than zero.</p>
          ${copy('Query','TinkerKit: Menu — Nested Items')}
          ${['Thumbnail','Link','Feature'].map(t=>copy('Display type',t)+copy('Count','{bmh_'+t.toLowerCase()+'_count}')).join('')}
          <p>Dynamic data: Menu Panel provides panel keys, Menu Group provides headings and counts, and Menu Item provides link details. Use {bmh_display} to check the display type.</p>
          ${['title','url','thumbnail','description','badge','mega_id'].map(k=>copy(k,'{bmh_'+k+'}')).join('')}`)}
        ${guide(4,'Optional elements',copy('data-menu-item','true')+copy('data-menu-back','true')+copy('data-menu-close','true')+copy('data-menu-backdrop','true')+'<p>Back returns one level. Close dismisses all levels. Place one backdrop outside the panels, behind the navigation.</p>')}
        ${button('checkMenu','Check canvas')}<div id="menu-report" role="status"></div>
        ${options?`<label>Canvas preview<select id="menu-preview">${options}</select></label>${button('previewMenu','Show panel')}${button('restoreMenu','Restore')}`:''}
        <h3>Animation sets</h3><p>One set per viewport for all menus. Uncheck a set to skip it. Edit and publish the generated drafts in GSAP Visual, then Save.</p>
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
