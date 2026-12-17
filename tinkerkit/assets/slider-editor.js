(() => {
  'use strict';
  window.TVKitSliderEditor=({app,esc,button,canvas,mark,render,library,message,pick,openTimeline})=>{
    const viewports={desktop:'Desktop · 992+',tablet:'Tablet · 768–991',landscape:'Landscape · 478–767',portrait:'Portrait · ≤477'};
    const keys=Object.keys(viewports);
    let current, viewport='portrait', live=false;
    const items=()=>library().sliders;
    const rule=()=>keys.slice(0,keys.indexOf(viewport)+1).reverse().map(k=>current.rules[k]).find(Boolean);
    const boundIds=new WeakMap();
    const boundId=()=>boundIds.get(current)??current.id;
    const linked=()=>library().items.find(i=>i.config.sliderCard?.id===boundId() && i.config.sliderCard.viewport===viewport);
    function updateBinding(key,value){
      const old=boundId();
      current[key]=value;
      // Do not take another slider's timeline while typing a partial ID.
      if(key==='id' && (!value || items().some(s=>s!==current && s.id===value))){
        boundIds.set(current,old);
        return;
      }
      for(const item of library().items){
        if(item.config.sliderCard?.id!==old)continue;
        if(key==='id')item.config.sliderCard.id=value;
        else item.config.trigger.selector=':is('+value+') > *';
      }
      if(key==='id')boundIds.delete(current);
    }
    const checkbox=(key,text,checked)=>`<label class="check"><input data-slider="${key}" type="checkbox" ${checked?'checked':''}>${text}</label>`;
    const field=(key,title,value)=>`<label>${title}<input data-slider="${key}" value="${esc(value)}"></label>`;
    function stop() {
      if(live)canvas()?.contentWindow.TVKitSliders?.reset();
      live=false;
      const toggle=app.querySelector('[data-slider="preview"]');
      if(toggle)toggle.checked=false;
    }
    function validate() {
      const published=new Set();
      for(const item of library().items){
        const card=item.config.sliderCard;
        if(!card || !item.config.enabled || item.status!=='publish')continue;
        const key=card.id+':'+card.viewport;
        if(published.has(key))throw Error('Only publish one card timeline for '+key+'.');
        published.add(key);
      }
      const ids=new Set(),selectors=new Set();
      for(const slider of items()) {
        if(!/^[a-zA-Z0-9_-]+$/.test(slider.id)||ids.has(slider.id))throw Error('Use a unique slider ID with letters, digits, - or _.');
        if(!slider.selector.trim()||selectors.has(slider.selector.trim()))throw Error('Choose a unique container selector for '+slider.id+'.');
        try {document.querySelector(slider.selector);}catch{throw Error('Invalid selector for '+slider.id+'.');}
        for(const r of Object.values(slider.rules)){
          if(!(r.count>=1&&r.count<=100))throw Error('Cards per view must be between 1 and 100.');
          if(r.scrubTicker && !(r.scrubRatio>=0.01&&r.scrubRatio<=10))throw Error('Scrub multiplier must be between 0.01 and 10.');
          if(r.ticker && !(r.tickerSpeed>=1&&r.tickerSpeed<=1000))throw Error('Ticker speed must be between 1 and 1000 px/s.');
          if(!r.inactive)continue;
          if(!r.inactiveFrom?.trim() || r.inactiveFrom.split('\n').some(line=>line.trim()&&!/^\s*(?:[a-zA-Z][\w-]*|--[\w-]+)\s*:\s*\S/.test(line))){
            throw Error(slider.id+': enter one inactive property per line, for example height: 180px.');
          }
          if(!(r.inactiveDuration>=0 && r.inactiveDuration<=60))throw Error('Inactive card duration must be between 0 and 60 seconds.');
        }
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
            (r.loop&&(r.ticker||r.scrubTicker)?'':'<label>Scrolling<select data-slider="snap"><option value="true">Snap one card</option><option value="false" '+(!r.snap?'selected':'')+'>Free scroll</option></select></label>')+
            '<label>Extend through gutters<select data-slider="edge">'+['contained','left','right','both'].map((v,i)=>'<option value="'+v+'" '+(v===r.edge?'selected':'')+'>'+['Contained','Left edge','Right edge','Both edges'][i]+'</option>').join('')+'</select></label>'+
            checkbox('loop','Seamless loop',r.loop)+
            (r.loop?checkbox('ticker','Continuous autoplay · ticker',r.ticker):'')+
            (r.loop&&r.ticker?'<label>Speed (px/second)<input type="number" data-slider="tickerSpeed" min="1" max="1000" step="any" value="'+esc(r.tickerSpeed??40)+'"></label>'+
              checkbox('followScroll','Reverse on opposite scroll',r.followScroll)+
              '<p>When enabled, scrolling up reverses autoplay until you scroll down again.</p>':'')+
            (r.loop?checkbox('scrubTicker','Scrub with page scroll',r.scrubTicker):'')+
            (r.loop&&r.scrubTicker?'<label>Scrub multiplier<input type="number" data-slider="scrubRatio" min="0.01" max="10" step="any" value="'+esc(r.scrubRatio??0.5)+'"></label>'+
              '<p>0.5 moves cards 50px per 100px scrolled. Disable autoplay for scroll-only motion.</p>':'')+
            (r.loop&&(r.ticker||r.scrubTicker)?checkbox('reverseTicker','Reverse direction',r.reverseTicker)+checkbox('pauseHover','Pause on hover',r.pauseHover)+
              '<p>Snapping is disabled. Pauses for keyboard focus, manual interaction and reduced motion.</p>':'')+
            checkbox('inactive','Animate inactive cards',r.inactive)+
            (r.inactive?'<label>From properties<textarea rows="4" data-slider="inactiveFrom" placeholder="height: 180px&#10;opacity: 0.6">'+esc(r.inactiveFrom)+'</textarea></label>'+
              '<p>One property per line. The leading card returns to its Bricks styles. Try height: 180px or scaleY: 0.85. Avoid changing widths or gaps.</p>'+
              '<label>Duration (seconds)<input type="number" min="0" max="60" step="any" data-slider="inactiveDuration" value="'+esc(r.inactiveDuration)+'"></label>'+
              field('inactiveEase','Ease',r.inactiveEase)+
              (inherit?'':button('slider-timeline',linked()?'Open GSAP timeline':'Generate GSAP timeline','accent')+
              '<p>The From step sets the inactive look. It plays when the card becomes active and reverses when it leaves. A published timeline replaces these settings on the site. Use GSAP Visual → Live to preview its edits.</p>'):'')+
            checkbox('mouse','Mouse drag',r.mouse)+checkbox('touch','Touch swipe',r.touch)+checkbox('bar','Show scrollbar',r.bar)+checkbox('dots','Pagination dots',r.dots)+
            (r.touch && r.snap && !(r.loop&&(r.ticker||r.scrubTicker)) ? '<details class="guide"><summary>Advanced settings</summary>'+
              checkbox('jsSwipe','Use JavaScript for touch snapping',r.jsSwipe)+
              '<p>Off: the browser handles swipes with CSS scroll snap. Recommended for iOS.</p><p>On: limit each swipe to one card with JavaScript. Applies to all touch devices at this viewport.</p></details>' : ''):''}
        </fieldset>
        <h3>External controls</h3>${field('id','Slider ID',current.id)}
        <details class="guide" open><summary>Button attributes</summary><p>Place controls outside the slide container. Assign these attributes in Bricks:</p>
        <pre>data-slider-prev="${id}"\ndata-slider-next="${id}"${r.dots?'\ndata-slider-dots="'+id+'"':''}</pre>
        ${r.loop&&(r.ticker||r.scrubTicker)?'<p>Optional pause/resume button:</p><pre>data-slider-pause="'+id+'"</pre>':''}
        <p>Use an empty block for dots. Use a unique selector per slider with external controls. Style gap, height and alignment in Bricks. Allow visible overflow on ancestors for edge modes.</p></details>
        ${button('slider-remove','Delete slider','danger')}`;
    }
    function action(key) {
      if(key==='slider-timeline'){
        validate();
        const existing=linked();
        if(existing)return openTimeline(existing);
        const r=rule();
        const api=canvas()?.contentWindow.TVKitSliders;
        if(!api)throw Error('Wait for the Bricks canvas before generating a timeline.');
        const styles=api.inactiveStyles(r.inactiveFrom);
        if(!Object.keys(styles).length)throw Error('Enter a valid CSS or GSAP property first.');
        const ease=r.inactiveEase||'expo.out';
        return openTimeline(null,{
          title:(current.name||current.id)+' · '+viewports[viewport].split(' · ')[0]+' · Active card',
          folder:'Sliders',
          config:{
            sliderCard:{id:current.id,viewport},
            trigger:{type:'manual',selector:':is('+current.selector+') > *',separate:true},
            steps:[{method:'from',name:'Inactive → active',position:0,targets:[{scope:'trigger',selector:'&'}],
              toVars:{...styles,duration:r.inactiveDuration,ease,easeReverse:ease}}]
          }
        });
      }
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
        pick(null,selector=>{updateBinding('selector',selector);mark();render();preview();});return;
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
        if(key==='scrubTicker' && value)rule().scrubRatio ??= 0.5;
        if(key==='ticker' && value)rule().tickerSpeed ??= 40;
        if(key==='inactive' && value){
          rule().inactiveFrom ??= 'opacity: 0.55';
          rule().inactiveDuration ??= 0.5;
          rule().inactiveEase ??= 'expo.out';
        }
        if(key==='inherit') {
          if(value)delete current.rules[viewport];
          else current.rules[viewport]={...rule()};
        } else if(['id','selector'].includes(key)){
          updateBinding(key,value);
        } else if(['name','published'].includes(key))current[key]=value;
        else rule()[key]=key==='snap'?value==='true':value;
        mark();
      }
      if(key==='id'){
        const [code,pause]=app.querySelectorAll('.guide pre');
        if(pause)pause.textContent='data-slider-pause="'+value+'"';
        code.textContent='data-slider-prev="'+value+'"\ndata-slider-next="'+value+'"'+(rule().dots?'\ndata-slider-dots="'+value+'"':'');
      }
      if(['enabled','viewport','inherit','auto','dots','loop','ticker','scrubTicker','snap','touch','inactive'].includes(key))render();
      preview();
    }
    return {screen,action,input,validate,stop,preview};
  };
})();
