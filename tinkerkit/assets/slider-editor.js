(() => {
  'use strict';
  window.TVKitSliderEditor=({app,esc,button,canvas,mark,render,library,message,pick})=>{
    const viewports={desktop:'Desktop · 992+',tablet:'Tablet · 768–991',landscape:'Landscape · 478–767',portrait:'Portrait · ≤477'};
    const keys=Object.keys(viewports);
    let current, viewport='portrait', live=false;
    const items=()=>library().sliders;
    const rule=()=>keys.slice(0,keys.indexOf(viewport)+1).reverse().map(k=>current.rules[k]).find(Boolean);
    const checkbox=(key,text,checked)=>`<label class="check"><input data-slider="${key}" type="checkbox" ${checked?'checked':''}>${text}</label>`;
    const field=(key,title,value)=>`<label>${title}<input data-slider="${key}" value="${esc(value)}"></label>`;
    function stop() {
      if(live)canvas()?.contentWindow.TVKitSliders?.reset();
      live=false;
      const toggle=app.querySelector('[data-slider="preview"]');
      if(toggle)toggle.checked=false;
    }
    function validate() {
      const ids=new Set(),selectors=new Set();
      for(const slider of items()) {
        if(!/^[a-zA-Z0-9_-]+$/.test(slider.id)||ids.has(slider.id))throw Error('Use a unique slider ID with letters, digits, - or _.');
        if(!slider.selector.trim()||selectors.has(slider.selector.trim()))throw Error('Choose a unique container selector for '+slider.id+'.');
        try {document.querySelector(slider.selector);}catch{throw Error('Invalid selector for '+slider.id+'.');}
        for(const r of Object.values(slider.rules))if(!(r.count>=1&&r.count<=100))throw Error('Cards per view must be between 1 and 100.');
        selectors.add(slider.selector.trim());ids.add(slider.id);
      }
    }
    function preview(){
      const frame=canvas();
      if(!current||!frame)return message('Waiting for canvas.');
      const api=frame.contentWindow.TVKitSliders;
      if(!api)return message('Reload Bricks to load the slider preview.');
      if(live)api.reset();
      if(!current.selector.trim())return message('Select the parent of your cards.');
      let nodes;
      try {nodes=frame.contentDocument.querySelectorAll(current.selector);} catch {return message('Check the container selector.');}
      if(!nodes.length)return message('No matches on this canvas.');
      if(live) {
        if(!/^[a-zA-Z0-9_-]+$/.test(current.id)||rule().count<1)return message('Check ID and cards per view.');
        api.apply([{...current,rules:{desktop:{...rule()}}}]);
      }
      const count=nodes[0].children.length;
      message(nodes.length+' container(s) · '+count+' direct children'+(live?' · '+(rule().enabled?'Previewing '+viewport:'Native layout'):''));
    }
    function screen(){
      if(!current)return '<h3>Sliders</h3>'+button('slider-new','+ Slider','accent')+
        items().map((s,i)=>`<button data-act="slider-edit-${i}" class="row"><i class="${s.published?'live':''}"></i><span>${esc(s.name||s.id)}<small>${esc(s.selector)} · ${s.published?'Published':'Draft'}</small></span>›</button>`).join('')+
        '<p>Choose an existing container. Each direct child becomes a slide. Leave a breakpoint disabled to keep the original Bricks layout.</p>';
      const r=rule(),inherit=!current.rules[viewport];
      const id=esc(current.id);
      return button('slider-list','‹ All sliders')+
        checkbox('preview','Preview selected settings in canvas',live)+
        field('name','Name',current.name)+field('selector','Container selector',current.selector)+button('slider-pick','⌖ Pick container')+
        checkbox('published','Publish on Save',current.published)+
        '<h3>Responsive settings</h3><label>Viewport<select data-slider="viewport">'+keys.map(k=>`<option value="${k}" ${k===viewport?'selected':''}>${viewports[k]}</option>`).join('')+'</select></label>'+
        (viewport!=='desktop'?checkbox('inherit','Inherit from larger viewport',inherit):'')+
        `<fieldset ${inherit?'disabled':''}>${checkbox('enabled','Enable slider',r.enabled)}
          ${r.enabled?checkbox('auto','Use existing card widths',r.auto)+
            (r.auto?'':'<label>Cards per view<input type="number" min="1" max="100" step="any" data-slider="count" value="'+r.count+'"></label>')+
            '<label>Scrolling<select data-slider="snap"><option value="true">Snap one card</option><option value="false" '+(!r.snap?'selected':'')+'>Free scroll</option></select></label>'+
            '<label>Extend through gutters<select data-slider="edge">'+['contained','left','right','both'].map((v,i)=>'<option value="'+v+'" '+(v===r.edge?'selected':'')+'>'+['Contained','Left edge','Right edge','Both edges'][i]+'</option>').join('')+'</select></label>'+
            checkbox('loop','Loop · wrap at either end',r.loop)+
            checkbox('mouse','Mouse drag',r.mouse)+checkbox('touch','Touch swipe',r.touch)+checkbox('bar','Show scrollbar',r.bar)+checkbox('dots','Pagination dots',r.dots)+
            (r.touch && r.snap ? '<details class="guide"><summary>Advanced settings</summary>'+
              checkbox('jsSwipe','Use JavaScript for touch snapping',r.jsSwipe)+
              '<p>Off: the browser handles swipes with CSS scroll snap. Recommended for iOS.</p><p>On: limit each swipe to one card with JavaScript. Applies to all touch devices at this viewport.</p></details>' : ''):''}
        </fieldset>
        <h3>External controls</h3>${field('id','Slider ID',current.id)}
        <details class="guide" open><summary>Button attributes</summary><p>Place controls outside the slide container. Assign these attributes in Bricks:</p>
        <pre>data-slider-prev="${id}"\ndata-slider-next="${id}"${r.dots?'\ndata-slider-dots="'+id+'"':''}</pre>
        <p>Use an empty block for dots. Use a unique selector per slider with external controls. Style gap, height and alignment in Bricks. Allow visible overflow on ancestors for edge modes.</p></details>
        ${button('slider-remove','Delete slider','danger')}`;
    }
    function action(key) {
      stop();
      if(key==='slider-new'){
        const base={enabled:true,count:1.2,edge:'contained',auto:false,snap:true,loop:false,mouse:true,touch:true,jsSwipe:false,bar:false,dots:false};
        let n=1;
        while(items().some(s=>s.id==='slider-'+n))n++;
        current={name:'Slider '+n,id:'slider-'+n,selector:'',published:false,rules:{
          desktop:{...base,enabled:false,count:4},tablet:{...base,count:2.5},landscape:{...base,count:1.5},portrait:base}};
        items().push(current);mark();
      }else if(key.startsWith('slider-edit-'))current=items()[Number(key.split('-').pop())];
      else if(key==='slider-list')current=null;
      else if(key==='slider-remove'){
        if(!confirm('Remove this slider on Save?'))return;
        items().splice(items().indexOf(current),1);current=null;mark();
      }else if(key==='slider-pick') {
        pick(null,selector=>{current.selector=selector;mark();render();preview();});return;
      }
      render();app.querySelector('.fields').scrollTop=0;
      if(current)preview();
    }
    function input(el) {
      const key=el.dataset.slider;
      const value=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;
      if(key==='preview'){if(!value){stop();message('Preview off.');return;}live=true;}
      else if(key==='viewport')viewport=value;
      else {
        if(key==='inherit') {
          if(value)delete current.rules[viewport];
          else current.rules[viewport]={...rule()};
        } else if(['name','selector','id','published'].includes(key))current[key]=value;
        else rule()[key]=key==='snap'?value==='true':value;
        mark();
      }
      if(key==='id'){
        const code=app.querySelector('.guide pre');
        code.textContent='data-slider-prev="'+value+'"\ndata-slider-next="'+value+'"'+(rule().dots?'\ndata-slider-dots="'+value+'"':'');
      }
      if(['enabled','viewport','inherit','auto','dots','snap','touch'].includes(key))render();
      preview();
    }
    return {screen,action,input,validate,stop,preview};
  };
})();
