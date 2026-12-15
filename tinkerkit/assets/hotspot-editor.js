(() => {
  'use strict';
  window.TVKitHotspotEditor=({app,esc,button,canvas,mark,render,library,message,pick})=>{
    const labels={desktop:'Desktop · 992+',tablet:'Tablet · 768–991',landscape:'Landscape · 478–767',portrait:'Portrait · ≤477'};
    const keys=Object.keys(labels);
    const maps=()=>library().hotspots;
    function suggest(m){
      const base=m.selector.match(/^[.#]([a-zA-Z][\w-]*)$/)?.[1]||'hotspot';
      let id=base,n=1;
      while(maps().some(other=>other!==m&&other.id===id))id=base+'-'+(++n);
      return id;
    }
    function setup(){
      for(const m of maps())if(!m.id)m.id=suggest(m);
    }
    function bindings(){
      const id=map.id||suggest(map);
      return ['prev','next','play','pause','toggle','overview'].map(k=>'data-hotspot-'+k+'="'+id+'"').join('\n')+
        '\n\n<div data-hotspot-active="'+id+'"\n     data-hotspot-active-pin="1">Point 1</div>'+
        '\n\n<h3 id="'+id+'-title"></h3>\n<span id="'+id+'-caption"></span>';
    }
    let map,bp='desktop',selected=-1,live=false;
    const rule=()=>keys.slice(0,keys.indexOf(bp)+1).reverse().map(k=>map.rules[k]).find(Boolean);
    const api=()=>canvas()?.contentWindow.TVKitHotspots;
    const field=(key,label,v)=>'<label>'+label+'<input data-pin="'+key+'" value="'+esc(v)+'"></label>';
    const num=(key,label,v,min,max)=>'<label>'+label+'<input type="number" step="any" min="'+min+'" max="'+max+'" data-pin="'+key+'" value="'+v+'"></label>';
    const check=(key,label,v)=>'<label class="check"><input type="checkbox" data-pin="'+key+'" '+(v?'checked':'')+'>'+label+'</label>';
    const color=(key,label,v)=>'<label>'+label+'<input type="color" data-pin="'+key+'" value="'+esc(v||'#ffffff')+'"></label>';
    function target(){
      const frame=canvas();
      if(!frame||!api())throw Error('Reload Bricks to load the hotspot tools.');
      const el=frame.contentDocument.querySelector(map.selector);
      if(!el)throw Error('No match in the Bricks canvas.');
      return el;
    }
    function picture(r){
      if(!map.selector.trim())return '<p>Pick a container with a background in Bricks.</p>';
      try {
        const url=api().source(target());
        return '<div class="pin-map"><img draggable="false" alt="Full background" src="'+esc(url)+'">'+
          r.points.map((p,i)=>'<button data-act="pin-select-'+i+'" style="left:'+p.x+'%;top:'+p.y+'%" aria-pressed="'+(selected===i)+'">'+(i+1)+'</button>').join('')+'</div>';
      }catch(e){return '<p>'+esc(e.message)+'</p>';}
    }
    function screen(){
      if(!map)return '<h3>Image Hotspots</h3>'+button('pin-new','+ Hotspot map','accent')+
        maps().map((m,i)=>'<button class="row" data-act="pin-edit-'+i+'"><i class="'+(m.published?'live':'')+'"></i><span>'+esc(m.name)+'<small>'+esc(m.selector)+' · '+(m.published?'Published':'Draft')+'</small></span>›</button>').join('')+
        '<p>Use a background image on an existing Bricks container. Add numbered pins and guide visitors through the image.</p>';
      const r=rule(),inherit=!map.rules[bp],p=r.points[selected];
      return button('pin-list','‹ All maps')+check('live','Preview tour in canvas',live)+
        field('name','Map name',map.name)+field('selector','Container selector',map.selector)+
        button('pin-pick','⌖ Pick container')+button('pin-refresh','Refresh image')+check('published','Publish on Save',map.published)+
        '<h3>Responsive settings</h3><label>Viewport<select data-pin="bp">'+keys.map(k=>'<option value="'+k+'" '+(bp===k?'selected':'')+'>'+labels[k]+'</option>').join('')+'</select></label>'+
        (bp==='desktop'?'':check('inherit','Inherit from larger viewport',inherit))+
        '<fieldset '+(inherit?'disabled':'')+'>'+check('enabled','Enable hotspots',r.enabled)+
        (r.enabled?'<h3>Full image · '+r.points.length+' pins</h3><div class="guide"><p>Match the Bricks viewport, then refresh. Click the image to add a pin, or select a number to edit.</p>'+
        picture(r)+'</div>'+button('pin-add','+ Pin at center')+button('pin-overview','Overview')+
        (r.points.length?'<label>Tour order<select data-pin="selected"><option value="-1">Overview</option>'+
          r.points.map((q,i)=>'<option value="'+i+'" '+(i===selected?'selected':'')+'>'+(i+1)+' · '+esc(q.title)+'</option>').join('')+'</select></label>':'')+
        (p?'<div class="target">'+field('title','Title',p.title)+'<label>Caption<textarea rows="3" data-pin="caption">'+esc(p.caption)+'</textarea></label>'+
          '<div class="pair">'+num('x','Image X (%)',p.x,0,100)+num('y','Image Y (%)',p.y,0,100)+'</div>'+
          (r.pan?num('zoom','Zoom (1–6×)',p.zoom,1,6)+
            check('overrideFocus','Override viewport focus',p.focusX!=null)+
            (p.focusX!=null?'<div class="pair">'+num('pinFocusX','Focus X (%)',p.focusX,0,100)+num('pinFocusY','Focus Y (%)',p.focusY,0,100)+'</div>':''):'')+
          button('pin-up','↑ Earlier')+button('pin-down','↓ Later')+button('pin-remove','Remove','danger')+'</div>':'')+
        '<h3>Hotspot appearance</h3>'+
        '<div class="pair">'+color('innerColor','Inner circle',r.innerColor)+num('innerSize','Diameter (px)',r.innerSize??36,2,160)+
        color('outerColor','Outer circle',r.outerColor)+num('outerSize','Diameter (px)',r.outerSize??48,2,240)+'</div>'+
        num('outerOpacity','Outer opacity (%)',r.outerOpacity??32,0,100)+
        check('activeStyle','Customize active hotspot',r.activeStyle)+
        (r.activeStyle?'<div class="target"><h3>Active hotspot</h3><div class="pair">'+
          color('activeInnerColor','Inner circle',r.activeInnerColor??r.innerColor)+num('activeInnerSize','Diameter (px)',r.activeInnerSize??r.innerSize??36,2,160)+
          color('activeOuterColor','Outer circle',r.activeOuterColor??r.outerColor)+num('activeOuterSize','Diameter (px)',r.activeOuterSize??r.outerSize??48,2,240)+'</div>'+
          num('activeOuterOpacity','Outer opacity (%)',r.activeOuterOpacity??r.outerOpacity??32,0,100)+'</div>':'')+
        check('numbers','Show numbers',r.numbers!==false)+(r.numbers===false?'':color('numberColor','Number color',r.numberColor||'#121820'))+
        check('pulse','Pulse outer circle with GSAP',r.pulse)+
        '<h3>Tour</h3>'+check('pan','Pan and zoom to selected pin',r.pan)+check('enter','Start on entering the viewport',r.enter)+
        (r.pan?'<div class="guide"><h3>Default focus · '+labels[bp]+'</h3><div class="pair">'+
          num('focusX','Focus X (%)',r.focusX??50,0,100)+num('focusY','Focus Y (%)',r.focusY??50,0,100)+
          '</div><p>Where the active pin lands in the container, measured from the left and top. Use 50 / 50 for center or 75 / 50 to leave room on the left. If the image reaches an edge, increase the pin’s zoom.</p></div>':'')+
        check('swipe','Swipe to navigate',r.swipe)+check('autoplay','Autoplay on entry',r.autoplay)+
        (r.pan?num('duration','Move duration (seconds)',r.duration,0,10):'')+
        num('hold','Caption time (seconds)',r.hold,1,120)+check('progress','Show progress bar',r.progress)+
        (r.progress?'<label>Bar position<select data-pin="barPosition"><option value="bottom">Bottom</option><option value="top" '+(r.barPosition==='top'?'selected':'')+'>Top</option></select></label>'+
          '<div class="pair">'+color('color','Bar color',r.color)+
          num('thickness','Height (px)',r.thickness??2,1,12)+'</div>':''):'')+'</fieldset>'+
        '<h3>Custom controls &amp; text</h3>'+field('id','Map ID',map.id||suggest(map))+
        '<div class="guide"><p>Play fades out with the overview text. Previous and Next enter with the first caption. Playback ends at overview and restores Play. Without Play, arrows stay visible. Use toggle for a persistent play/pause button with aria-pressed="true" while playing. Include a pause control for autoplay.</p>'+
        '<pre data-bindings>'+esc(bindings())+'</pre><p>For a clickable pin selector, put both data-hotspot-active attributes on the same element inside the map. Pin numbers start at 1 in the current viewport’s tour order. Style the selected element with .active or [aria-pressed="true"]. Overview clears the selection.</p>'+
        '<p>Inside the container, assign these IDs to your heading and caption. Use the ID without # in Bricks. Each replaces its matching built-in text. Keep placeholders for the overview or leave them empty.</p></div>'+
        '<details class="guide"><summary>Background &amp; viewport guide</summary><p>Set one non-repeating background image in Bricks. Cover works best. Keep the attachment set to scroll. Place pins on the full image, even outside the current crop.</p><p>Change images in Bricks at each breakpoint. Turn off inheritance here to copy and adjust pins for that viewport. Preview uses the selected settings on the current canvas.</p></details>'+
        button('pin-delete','Delete map','danger');
    }
    function stop(){
      if(live)api()?.reset();
      live=false;
      const el=app.querySelector('[data-pin="live"]');
      if(el)el.checked=false;
    }
    function preview(){
      if(!live)return;
      api()?.reset();
      try {
        const r=rule();
        if(!r.enabled||!r.points.length)return message('Enable the map and add a pin to preview.');
        target();
        api().apply([{id:map.id||suggest(map),selector:map.selector,rules:{desktop:r}}],selected,message);
      }catch(e){message(e.message);}
    }
    function change(){
      mark();render();preview();
    }
    function add(x,y){
      const points=rule().points;
      selected=points.length;
      points.push({x,y,zoom:1.6,title:'Point '+(selected+1),caption:''});
      change();
    }
    app.addEventListener('click',e=>{
      if(!e.target.matches('.pin-map img')||!map?.rules[bp])return;
      const rect=e.target.getBoundingClientRect();
      add(Math.round((e.clientX-rect.left)/rect.width*10000)/100,Math.round((e.clientY-rect.top)/rect.height*10000)/100);
    });
    function select(i){
      selected=i;render();
      if(live)api()?.select(i);
    }
    function action(key){
      const [,op,n]=key.split('-');
      if(op==='pick'){
        stop();
        return pick(null,s=>{map.selector=s;map.id||=suggest(map);change();});
      }
      if(op==='refresh'){render();preview();return;}
      if(op==='add')return add(50,50);
      if(op==='select'||op==='overview')return select(op==='overview'?-1:Number(n));
      if(['up','down','remove'].includes(op)){
        const points=rule().points;
        if(op==='remove'){points.splice(selected,1);selected=-1;}
        else {
          const to=selected+(op==='up'?-1:1);
          if(!points[to])return;
          [points[to],points[selected]]=[points[selected],points[to]];
          selected=to;
        }
        change();return;
      }
      if(op==='delete'&&!confirm('Delete this map on Save?'))return;
      stop();bp='desktop';selected=-1;
      if(op==='new'){
        map={name:'Hotspot map '+(maps().length+1),selector:'',published:false,rules:{desktop:{
          enabled:true,pan:true,enter:false,swipe:true,autoplay:false,duration:1,hold:4,points:[]}}};
        maps().push(map);mark();
      }else if(op==='edit')map=maps()[n];
      else {
        if(op==='delete'){maps().splice(maps().indexOf(map),1);mark();}
        map=null;
      }
      render();app.querySelector('.fields').scrollTop=0;
    }

    function input(el){
      const k=el.dataset.pin,v=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;
      if(k==='live'){if(!v)return stop();live=true;return preview();}
      if(k==='selected')return select(Number(v));
      if(k==='bp'){bp=v;selected=-1;render();preview();return;}
      if(k==='inherit'){
        if(v&& !confirm('Replace this viewport’s settings and pins with the larger viewport’s settings?')){
          el.checked=false;return;
        }
        if(v)delete map.rules[bp];
        else map.rules[bp]=structuredClone(rule());
        selected=-1;
      }else if(k==='overrideFocus'){
        const r=rule(),p=r.points[selected];
        if(v){p.focusX=r.focusX??50;p.focusY=r.focusY??50;}
        else {delete p.focusX;delete p.focusY;}
      }else if(k==='pinFocusX'||k==='pinFocusY'){
        rule().points[selected][k==='pinFocusX'?'focusX':'focusY']=v;
      }else if(['selector','published','name','id'].includes(k))map[k]=v;
      else if(['x','y','zoom','title','caption'].includes(k))rule().points[selected][k]=v;
      else rule()[k]=v;
      mark();
      if(k==='id'||k==='selector'){
        if(k==='selector'&&!map.id)app.querySelector('[data-pin=id]').value=suggest(map);
        app.querySelector('[data-bindings]').textContent=bindings();
      }
      if(['enabled','pan','inherit','numbers','progress','activeStyle','overrideFocus'].includes(k))render();
      if(rule().activeStyle){
        for(const name of ['innerColor','outerColor','innerSize','outerSize','outerOpacity']){
          const active='active'+name[0].toUpperCase()+name.slice(1);
          if(k===name&&rule()[active]==null)app.querySelector('[data-pin="'+active+'"]').value=v;
        }
      }
      if(k==='x'||k==='y'){
        const pin=app.querySelector('.pin-map button[aria-pressed=true]');
        if(pin)pin.style[k==='x'?'left':'top']=v+'%';
      }
      if(k==='title')app.querySelector('[data-pin=selected]').selectedOptions[0].textContent=(selected+1)+' · '+v;
      if(el.validity.valid)preview();
    }
    app.addEventListener('change',e=>{
      if(e.target.dataset.pin==='selector'){
        const guide=app.querySelector('.fields > fieldset > .guide');
        if(guide){
          guide.querySelectorAll(':scope > :not(:first-child)').forEach(node=>node.remove());
          guide.insertAdjacentHTML('beforeend',picture(rule()));
        }
      }
    });
    function validate(){
      setup();
      const seen=new Set(),ids=new Set();
      for(const m of maps()){
        if(!/^[a-zA-Z][\w-]*$/.test(m.id)||ids.has(m.id))throw Error('Use a unique map ID starting with a letter for '+m.name+'.');
        ids.add(m.id);
        const s=m.selector.trim();
        if(!s||seen.has(s))throw Error('Choose a unique hotspot container for '+m.name+'.');
        try{document.querySelector(s);}catch{throw Error('Invalid hotspot selector for '+m.name+'.');}
        seen.add(s);
        for(const r of Object.values(m.rules)){
          for(const target of [r,...r.points]){
            if([target.focusX,target.focusY].some(v=>v!=null&&(!Number.isFinite(v)||v<0||v>100)))throw Error('Focus X and Y must be between 0 and 100 for '+m.name+'.');
          }
          for(const [key,min,max] of [['thickness',1,12],['innerSize',2,160],['outerSize',2,240],['outerOpacity',0,100],['activeInnerSize',2,160],['activeOuterSize',2,240],['activeOuterOpacity',0,100]]){
            if(r[key]!=null&&(!Number.isInteger(r[key])||r[key]<min||r[key]>max))throw Error('Check '+key+' for '+m.name+' ('+min+'–'+max+').');
          }
          if((r.outerSize??48)<(r.innerSize??36))throw Error('Outer diameter must be at least the inner diameter for '+m.name+'.');
          if(r.activeStyle&&(r.activeOuterSize??r.outerSize??48)<(r.activeInnerSize??r.innerSize??36))throw Error('Active outer diameter must be at least the active inner diameter for '+m.name+'.');
          if(r.duration<0||r.duration>10||r.hold<1||r.hold>120)throw Error('Check tour timings for '+m.name+'.');
          for(const p of r.points)if(p.x<0||p.x>100||p.y<0||p.y>100||p.zoom<1||p.zoom>6)throw Error('Check hotspot coordinates and zoom for '+m.name+'.');
        }
      }
    }
    return {screen,action,input,stop,validate,setup};
  };
})();
