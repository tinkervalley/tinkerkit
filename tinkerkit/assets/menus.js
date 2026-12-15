(() => {
  'use strict';

  // Panels are siblings in the hierarchy loop, not nested inside each other.
  // Prefix keys with the menu ID so different menus can share one page.
  window.TinkerKitMenus = ({esc, button, canvas, create, defaults}) => {
    const menus = TVKIT.menus || [];
    let menu = menus[0], preset = 'right', overlay = true;
    const prefix = () => 'tk-' + menu.id + '-';
    const root = () => prefix()+'root';
    const panel = () => prefix()+'{bmh_hierarchy_key}';
    const child = () => prefix()+'submenu-{bmh_id}';
    const copy = (key,value) => `<div class="binding"><span>${esc(key)}</span><button data-copy="${esc(value)}" title="Copy value">${esc(value)}</button></div>`;
    const guide = (num,title,body) => `<details class="guide" ${num===1?'open':''}><summary>${num} · ${title}</summary>${body}</details>`;
    function render() {
      if(!menu) return '<p>Create a WordPress menu in Appearance → Menus, then reload Bricks.</p>';
      const rows=menu.items.map(i=>`<div class="node" style="padding-left:${Math.min(8,i.depth)*13}px">${i.children?'▾':'·'} ${esc(i.title)}<small>#${i.id}</small></div>`).join('');
      const side=preset==='fade'?'right: 0; opacity: 0; visibility: hidden;':preset+': -100%; visibility: hidden;';
      return `<label>WordPress menu<select id="menu-source">${menus.map(m=>`<option value="${m.id}" ${m===menu?'selected':''}>${esc(m.name)}</option>`).join('')}</select></label>
        <details class="guide" open><summary>${menu.items.length} items · ${menu.items.filter(i=>i.children).length+1} panels</summary>${rows||'<p>This menu is empty.</p>'}</details>
        <label>Transition<select id="menu-preset">${['right','left','fade'].map(v=>`<option value="${v}" ${preset===v?'selected':''}>${v==='fade'?'Fade':'Slide from '+v}</option>`).join('')}</select></label>
        <label class="check"><input type="checkbox" id="menu-overlay" ${overlay?'checked':''}>Blurred backdrop</label>
        <h3>Connect in Bricks</h3>
        <p>Click a value to copy it. Use Style → Attributes on each element. Close TinkerKit to edit Bricks, then reopen Menu Builder to check your setup.</p>
        ${guide(1,'Main opener', '<p>Use a button outside the loops.</p>'+copy('data-menu-open',root()))}
        ${guide(2,'Panel loop', '<p>Enable Query Loop on a container. Choose:</p>'+copy('Query','Menu hierarchies: '+menu.name)+copy('data-menu',panel())+copy('Heading','{bmh_hierarchy_title}')+
          '<p>Each panel needs a width and a closed position. Give later panels stacking priority over earlier ones. Example CSS:</p>'+copy('CSS','position: fixed; top: 0; height: 100dvh; width: min(100vw, 420px); overflow-y: auto; '+side))}
        ${guide(3,'Items and links','<p>Inside the panel, add a second query loop. Give the repeated row the class gsap-menu-item.</p>'+copy('Query','Menu: Current hierarchy items')+copy('Text','{bmh_title}')+
          '<p>When {bmh_has_children} equals 1, render a button with:</p>'+copy('data-menu-open',child())+
          '<p>When it equals 0, render a normal link instead.</p>'+copy('URL','{bmh_url}')+
          '<p>For a single branch elsewhere, choose Children: '+esc(menu.name)+' / [parent] in the query picker.</p>')}
        ${guide(4,'Back and close','<p>Place a button inside the panel, outside its items loop. The same attribute closes the root or returns one level.</p>'+copy('data-menu-close',panel())+
          '<p>Use {bmh_hierarchy_is_root} = 1 to show a different label on the root.</p>')}
        ${overlay?guide(5,'Backdrop','<p>Place a single backdrop before the panel loop, behind the panels and above the page. Only the root animates it.</p>'+copy('data-menu-overlay',root())+copy('CSS','position: fixed; inset: 0; background: #0004; opacity: 0; visibility: hidden;')):''}
        ${button('checkMenu','Check canvas')}<div id="menu-report" role="status"></div>
        <h3>GSAP Visual</h3><p>Generate editable drafts for this menu. Publish them in GSAP Visual, then Save. Existing timelines are never replaced.</p>
        ${button('generate','Generate animations','accent')}`;
    }
    function check() {
      const doc=canvas()?.contentDocument;
      if(!doc)return 'Open the menu template on the canvas first.';
      const issues=[];
      const branches=menu.items.filter(i=>i.children);
      const keys=[root(),...branches.map(i=>prefix()+'submenu-'+i.id)];
      for(const key of keys) {
        const count=attr=>doc.querySelectorAll('[data-menu'+attr+'="'+key+'"]').length;
        if(!count('-open'))issues.push('Missing opener: '+key);
        if(count('')!==1)issues.push('Expected one panel: '+key);
        if(!count('-close'))issues.push('Missing Back/Close: '+key);
        if(!doc.querySelector('[data-menu="'+key+'"] .gsap-menu-item'))issues.push('No item rows: '+key);
      }
      if(overlay&&!doc.querySelector('[data-menu-overlay="'+root()+'"]'))issues.push('Missing backdrop');
      return issues.join('\n')||keys.length+' panels connected. Verify navigation on the frontend.';
    }
    function generate() {
      if(!menu.items.length)throw Error('Choose a menu with items.');
      const names=['Main menu','Submenus'].map(label=>menu.name+' · '+label);
      const target='[data-menu="{trigger.menuOpen}"]';
      const animation=(name,selector,method,position,vars)=>({
        name,method,position,condition:'all',targets:[{scope:'document',selector}],
        fromVars:{},toVars:{duration:0.75,ease:'expo.out',easeReverse:'expo.out',...vars},
        splitText:{enabled:false,type:'chars',target:'chars',mask:''}
      });
      const drafts=names.slice(0,menu.items.some(i=>i.children)?2:1).map((title,index)=>{
        const config=defaults();
        config.trigger={...config.trigger,type:'click',separate:true,reverseOnLeave:false,
          selector:index?'[data-menu-open^="'+prefix()+'submenu-"]':'[data-menu-open="'+root()+'"]',
          reverseSelector:'[data-menu-close="{trigger.menuOpen}"]'};
        config.steps=[
          animation('Reveal panel',target,'to',0,preset==='fade'?{autoAlpha:1}:{[preset]:0,visibility:'visible'}),
          animation('Lift menu items',target+' .gsap-menu-item','from',0.1,{y:50,opacity:0,stagger:{each:0.05}})
        ];
        if(!index&&overlay)config.steps.push(animation('Blur backdrop','[data-menu-overlay="'+root()+'"]','to',0,{autoAlpha:1,backdropFilter:'blur(20px)'}));
        return {title,config};
      });
      create(drafts);
    }
    const panels = () => Array.from(canvas()?.contentDocument.querySelectorAll('[data-mega-panel]') || []);
    let undo = [], motion = 'slide', backdrop = true, duration = .5, ease = 'expo.out';
    function restore() { undo.splice(0).forEach(fn=>fn()); }
    function previewMega(key) {
      restore();
      for(const panel of panels()){
        const before=panel.getAttribute('style');
        undo.push(()=>before===null?panel.removeAttribute('style'):panel.setAttribute('style',before));
        if(panel.dataset.megaPanel!==key)panel.style.setProperty('display','none','important');
        else {
          if(panel.ownerDocument.defaultView.getComputedStyle(panel).display==='none')panel.style.setProperty('display','flex','important');
          panel.style.setProperty('visibility','visible','important');
          panel.style.setProperty('opacity','1','important');
        }
      }
    }
    function checkMega(){
      const keys=panels().map(p=>p.dataset.megaPanel);
      const buttons=Array.from(canvas()?.contentDocument.querySelectorAll('[data-mega-open]')||[],b=>b.dataset.megaOpen);
      const issues=[];
      for(const key of new Set([...buttons,...keys])){
        if(!key || key.includes('{'))issues.push('Missing or unresolved key: '+key);
        if(!buttons.includes(key))issues.push('Missing button: '+key);
        if(keys.filter(k=>k===key).length!==1)issues.push('Expected one panel: '+key);
      }
      return issues.join('\n') || (keys.length?keys.length+' panels connected.':'No panels on this canvas.');
    }
    function mega(){
      const labels=new Map(menu?.items.filter(i=>i.mega).map(i=>[String(i.id),i.title])||[]);
      const options=panels().map(p=>`<option value="${esc(p.dataset.megaPanel)}">${esc(labels.get(p.dataset.megaPanel)||p.dataset.megaPanel)}</option>`).join('');
      return `<h3>Mega Menu</h3>
        <p>In Appearance → Menus, enable mega menus on top-level items. Set each child’s heading and display type. Save and reload Bricks.</p>
        ${menu?`<label>WordPress menu<select id="menu-source">${menus.map(m=>`<option value="${m.id}" ${m===menu?'selected':''}>${esc(m.name)}</option>`).join('')}</select></label><p>${esc([...labels.values()].join(' · ')||'No enabled items yet.')}</p>`:''}
        ${guide(1,'Connect buttons and panels',`<p>Use the Top level loop. Render a button when {bmh_has_mega_menu} = 1 and a normal link otherwise.</p>${copy('data-mega-open','{bmh_id}')}
          <p>Place your panel container in the header. Set its open layout in Bricks. Published motion hides inactive panels automatically.</p>
          ${copy('Panel loop','TinkerKit: Mega Menus: '+(menu?.name||'Your menu'))}${copy('data-mega-panel','{bmh_id}')}
          <p>Manual panels work too: use the same unique text key on the button and panel.</p>`)}
        ${guide(2,'Group by heading',`<p>Inside the panel add a block with this loop. Blank headings group together. Hide just the heading text if empty.</p>
          ${copy('Query','TinkerKit: Mega Menu Headings')}${copy('Title','{bmh_heading}')}${copy('data-mega-heading','{bmh_heading_slug}')}`)}
        ${guide(3,'Design item loops',`<p>Inside the heading group, add three sibling loops. Show each wrapper when its count is greater than zero.</p>
          ${['Thumbnail','Link','Feature'].map(t=>copy('Loop','TinkerKit: Mega Menu '+t+'s')+copy('Count','{bmh_'+t.toLowerCase()+'_count}')).join('')}
          <p>Or choose Mega Menu All Items and condition on {bmh_display}.</p>
          ${['title','url','thumbnail','description','badge','mega_id'].map(k=>copy(k,'{bmh_'+k+'}')).join('')}`)}
        ${guide(4,'Optional elements',copy('data-mega-item','true')+copy('data-mega-close','true')+copy('data-mega-backdrop','true')+'<p>Place one backdrop outside the panels, behind the navigation.</p>')}
        ${button('checkMega','Check canvas')}<div id="menu-report" role="status"></div>
        ${options?`<label>Canvas preview<select id="mega-preview">${options}</select></label>${button('previewMega','Show panel')}${button('restoreMega','Restore')}`:''}
        <h3>Click transitions</h3>
        <label>Entrance<select id="mega-motion"><option value="slide">Fade + slide down</option><option value="fade" ${motion==='fade'?'selected':''}>Fade</option></select></label>
        <label>Duration (s)<input id="mega-duration" type="number" min="0" step="any" value="${duration}"></label>
        <label>Ease<input id="mega-ease" value="${esc(ease)}"></label>
        <label class="check"><input id="mega-overlay" type="checkbox" ${backdrop?'checked':''}>Animate backdrop</label>
        <p>One shared set for every panel. Edit the drafts in GSAP Visual, keep Manual triggers, publish all and save. Click again, click outside or press Escape to close.</p>
        ${button('generateMega','Generate animations','accent')}`;
    }
    function generateMega(){
      const target='[data-mega-panel="{trigger.megaOpen}"]';
      const step=(name,selector,fromVars,toVars,position=0)=>({
        name,position,targets:[{scope:'document',selector}],method:fromVars?'fromTo':'to',
        fromVars:fromVars||{},toVars:{duration,ease,...toVars}
      });
      const slide=motion==='slide'?{y:-18}:{};
      const draft=(megaRole,title,...steps)=>({
        folder:'Mega Menu',title:'Mega · '+title,
        config:{...defaults(),megaRole,trigger:{type:'manual',selector:'[data-mega-open]',separate:true},steps}
      });
      const drafts=[
        draft('open','Open',step('Reveal panel',target,{opacity:0,...slide},{opacity:1,y:0}),
          step('Lift items',target+' [data-mega-item]',{opacity:0,y:12},{opacity:1,y:0,stagger:.04},duration*.15)),
        draft('close','Close',step('Hide panel',target,null,{opacity:0,...slide,duration:duration*.6,ease:'power2.in'})),
        draft('switch','Switch',step('Fade in next panel',target,{opacity:0},{opacity:1,duration:duration*.6}))
      ];
      if(backdrop) drafts.push(draft('backdrop','Backdrop',step('Fade backdrop','[data-mega-backdrop]',{opacity:0},{opacity:1,duration:duration*.6})));
      create(drafts);
    }
    return {mega,checkMega,generateMega,previewMega,restore,render,check,generate,change(input){
      if(input.id==='mega-motion'){motion=input.value;return false;}
      if(input.id==='mega-duration'){duration=Math.max(0,Number(input.value)||0);return false;}
      if(input.id==='mega-ease'){ease=input.value.trim()||'expo.out';return false;}
      if(input.id==='mega-overlay'){backdrop=input.checked;return false;}
      if(input.id==='menu-source')menu=menus.find(m=>String(m.id)===input.value);
      else if(input.id==='menu-preset')preset=input.value;
      else if(input.id==='menu-overlay')overlay=input.checked;
      else return false;
      return true;
    }};
  };
})();
