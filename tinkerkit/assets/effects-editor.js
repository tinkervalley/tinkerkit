window.TVKitEffectsEditor=({app,esc,button,canvas,mark,render,library,message,pick})=>{
  const fx=window.TVKitEffects;
  let kind,row,preview=false,clean=[],timer,samples;
  const rows=()=>library().effects;
  const items=()=>rows().filter(r=>r.kind===kind);
  const title=()=>kind==='buttons'?'Buttons':'Backgrounds';
  const api=()=>canvas()?.contentWindow.TVKitEffects;
  function stop(){
    clearTimeout(timer);
    cancelAnimationFrame(samples);
    clean.splice(0).forEach(fn=>fn());
    if(preview)api()?.reset();
    preview=false;
  }
  function show(){
    clearTimeout(timer);
    if(!preview)return;
    if(!api())return message('Reload the Bricks canvas to enable preview.');
    let error;
    try{if(row.selector)canvas().contentDocument.querySelector(row.selector);}catch{api().reset();return message('Check the target selector.');}
    const list=[row,...rows().filter(r=>r!==row && r.published)];
    const count=api().apply(row.kind==='buttons'?list:rows().filter(r=>r===row || r.published),e=>{error=e;message(e);});
    if(!error){
      const doc=canvas().contentDocument;
      const matches=row.selector?doc.querySelectorAll(row.selector).length:0;
      message(matches+' matches · '+count+' active elements including published effects.');
    }
  }
  function validate(){
    for(const r of rows()){
      if(!r.published)continue;
      if(!r.selector.trim())throw Error('Enter a selector for '+(r.name||r.effect)+'.');
      for(const selector of [r.selector,r.source,r.texture==='image'?r.image:'']){
        if(selector)try{document.querySelector(selector);}catch{throw Error('Check selector: '+selector);}
      }
      for(const key of ['color','accent','text','base'])if(!CSS.supports('color',r[key]))throw Error('Check '+key+' for '+(r.name||r.selector)+'.');
      if(r.effect==='shader'&&!r.shader.trim())throw Error('Enter a fragment shader first.');
    }
  }
  function screen(module){
    if(module!==kind){stop();kind=module;row=null;}
    cancelAnimationFrame(samples);
    clean.splice(0).forEach(fn=>fn());
    const bg=kind==='backgrounds';
    if(!row)return '<h3>'+title()+'</h3>'+button('fx-new',bg?'+ Background':'+ Button style','accent')+
      '<p>'+(bg?'Stack layers by targeting the same selector. Later layers appear on top.':'Target existing Bricks buttons by class. The first matching style wins.')+'</p>'+
      items().map((r,i)=>'<button class="module" data-act="fx-open-'+i+'"><span>'+esc(r.name||r.selector||'Untitled')+'<small>'+esc(fx.types[kind][r.effect])+' · '+(r.published?'Published':'Draft')+'</small></span>›</button>').join('');
    const field=(key,label,options=null)=>'<label>'+label+(options?
      '<select data-fx="'+key+'">'+options.map(v=>'<option '+(row[key]===v?'selected':'')+'>'+v+'</option>').join('')+'</select>':
      '<input data-fx="'+key+'" value="'+esc(row[key])+'">')+'</label>';
    const check=(key,label,value=row[key])=>'<label class="check"><input type="checkbox" data-fx="'+key+'" '+(value?'checked':'')+'>'+label+'</label>';
    const number=(key,label,min,max)=>'<label>'+label+'<input type="number" min="'+min+'" max="'+max+'" step="any" data-fx="'+key+'" value="'+row[key]+'"></label>';
    const color=(key,label)=>'<label>'+label+'<span class="fx-color"><input type="color" data-swatch="'+key+'" value="'+(/^#[a-f0-9]{6}$/i.test(row[key])?row[key]:'#888888')+'"><input data-fx="'+key+'" value="'+esc(row[key])+'"></span></label>';
    const type=row.effect;
    row.arrowSide ||= 'after';row.arrowSize ||= 'medium';
    samples=requestAnimationFrame(()=>{
      for(const tile of app.querySelectorAll('[data-sample]')){
        try{clean.push(fx.sample(tile,kind,tile.dataset.sample));}catch{tile.title='Preview unavailable';}
      }
    });
    const tiles=group=>'<div class="fx-grid">'+Object.entries(group).map(([k,name])=>
      '<button type="button" class="fx-tile" aria-pressed="'+(k===type)+'" data-act="fx-type-'+k+'"><span data-sample="'+k+'">'+(bg?'':k==='arrow'?'Try <i>→</i>':'Try me')+'</span>'+name+'</button>').join('')+'</div>';
    const grid=bg?tiles(fx.types[kind]):Object.entries(fx.groups).map(([group,presets])=>
      '<details class="fx-group" '+(presets[type]?'open':'')+'><summary>'+group+' · '+Object.keys(presets).length+'</summary>'+tiles(presets)+'</details>').join('');
    let html=button('fx-back','‹ '+title())+'<h3>'+esc(fx.types[kind][type])+'</h3>'+
      check('preview','Preview in canvas',preview)+check('published','Publish on Save')+
      field('name','Name')+field('selector','Target selector')+button('fx-pick','Pick from canvas')+
      '<h3>Effect</h3>'+grid+'<h3>Appearance</h3>';
    if(bg){
      if(type!=='grain')html+=color('color','Primary')+(!['spotlight'].includes(type)?color('accent','Accent'):'');
      if(type==='glass')html+=field('texture','Source',['generated','background','image','url'])+
        (['url','image'].includes(row.texture)?field('image',row.texture==='image'?'Image selector':'Image URL'):'');
      if(type==='shader')html+='<label>GLSL fragment body<textarea rows="10" data-fx="shader">'+esc(row.shader)+'</textarea></label><p>Uniforms: u_time, u_resolution, u_mouse, u_color, u_accent, u_scale, u_strength. Use trusted shaders only.</p>';
      html+=field('blend','Blend mode',['normal','screen','multiply','overlay','soft-light','difference'])+
        '<div class="pair">'+number('opacity','Opacity',0,1)+number('scale','Scale',.1,5)+'</div>'+
        '<h3>Motion</h3>'+field('trigger','Interaction',['pointer','click','scroll','ambient'])+
        (row.trigger!=='ambient'?field('source','Interaction selector (optional)'):'')+
        '<div class="pair">'+number('speed','Speed',0,5)+number('strength','Strength',0,3)+'</div>'+
        (['lines','particles','dots','spotlight','aurora'].includes(type)?number('radius','Radius (px)',10,1200):'')+
        '<h3>Performance</h3><div class="pair">'+number('fps','FPS cap',1,60)+number('quality','Resolution',.25,2)+'</div>';
    }else{
      html+=check('forceColor','Override Bricks base colours')+(row.forceColor?color('base','Background')+color('text','Label'):'')+
        ((fx.groups.Fills[type]||fx.groups['Mask & ripple'][type]||['lift','glow','arrowBox','arrowCircle'].includes(type))?color('color','Effect colour'):'')+check('keepInk','Keep Bricks label colour')+(!row.keepInk?color('accent','Hover label colour'):'')+
        (fx.groups.Type[type]||type==='mask'?field('hoverLabel','Hover label (blank repeats original)'):'')+
        (type.startsWith('arrow')&&type!=='arrow'?field('arrowSide','Arrow position',['after','before'])+field('arrowSize','Arrow size',['small','medium','large']):'')+
        (['sweep','edge'].includes(type)?field('direction','Enter from',['left','right','top','bottom']):'')+
        number('duration','Duration (seconds)',0,5)+
        (['arrow','magnet','lift','press','nudge'].includes(type)?number('strength','Strength',0,3):'')+
        (type==='arrow'?'<p>Use a native button with an existing SVG or icon.</p>':'');
    }
    return html+field('screen','Screen',Object.keys(fx.screens))+
      '<p>Colours accept CSS variables such as var(--primary). Save the rule and enable Publish on Save for the frontend.</p>'+
      '<div class="pair">'+button('fx-up','Move earlier')+button('fx-down','Move later')+'</div><hr>'+
      button('fx-copy','Duplicate')+button('fx-remove','Delete','danger');
  }
  function action(key){
    if(key==='fx-pick')return pick(null,s=>{row.selector=s;mark();render();show();});
    if(key.startsWith('fx-type-')){
      row.effect=key.slice(8);
      if(kind==='buttons')row.keepInk=!!(fx.groups.Arrows[row.effect]||fx.groups.Type[row.effect]||fx.groups.Motion[row.effect]||['outline','shine'].includes(row.effect));
      mark();render();show();return;
    }
    if(key==='fx-remove'&&!confirm('Remove this effect on save?'))return;
    stop();
    if(key==='fx-new'){
      row=fx.defaults(kind);
      if(kind==='buttons')row.accent='#172113';
      rows().push(row);mark();
    }else if(key.startsWith('fx-open-'))row=items()[Number(key.slice(8))];
    else if(key==='fx-back')row=null;
    else if(key==='fx-copy'){
      row={...row,name:(row.name||row.effect)+' copy',published:false};
      rows().push(row);mark();
    }else if(key==='fx-remove'){
      rows().splice(rows().indexOf(row),1);row=null;mark();
    }else{
      const target=items()[items().indexOf(row)+(key==='fx-up'?-1:1)];
      if(target){
        const i=rows().indexOf(row),j=rows().indexOf(target);
        rows()[i]=target;rows()[j]=row;mark();
      }
    }
    render();app.querySelector('.fields').scrollTop=0;
  }
  function input(el){
    const key=el.dataset.fx||el.dataset.swatch;
    if(key==='preview'){
      preview=el.checked;
      if(!preview){clearTimeout(timer);api()?.reset();message('Preview off.');return;}
      return show();
    }
    if(el.type==='number' && (!el.value||!el.validity.valid))return;
    row[key]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;
    if(el.dataset.swatch)el.nextElementSibling.value=el.value;
    if(el.previousElementSibling?.dataset.swatch && /^#[a-f0-9]{6}$/i.test(el.value))el.previousElementSibling.value=el.value;
    mark();
    if(['keepInk','forceColor','texture','trigger'].includes(key))render();
    clearTimeout(timer);timer=setTimeout(show,160);
  }
  return {stop,screen,action,input,validate};
};
