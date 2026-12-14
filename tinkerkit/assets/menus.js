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
    return {render,check,generate,change(input){
      if(input.id==='menu-source')menu=menus.find(m=>String(m.id)===input.value);
      else if(input.id==='menu-preset')preset=input.value;
      else if(input.id==='menu-overlay')overlay=input.checked;
      else return false;
      return true;
    }};
  };
})();
