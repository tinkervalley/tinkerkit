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
      if(r.effect.startsWith('arrow')&&r.effect!=='arrow'){
        const options=fx.arrowOptions(r);
        fx.iconSvg(options.svg);
        for(const key of ['badgeColor','iconColor','badgeHover','iconHover','borderColor']){
          if(!CSS.supports('color',options[key]))throw Error('Check arrow colour: '+key);
        }
      }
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
    const arrow=type.startsWith('arrow')&&type!=='arrow';
    if(arrow)Object.assign(row,fx.arrowOptions(row));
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
        ((fx.groups.Fills[type]||fx.groups['Mask & ripple'][type]||['lift','glow'].includes(type))?color('color','Effect colour'):'')+check('keepInk','Keep Bricks label colour')+(!row.keepInk?color('accent','Hover label colour'):'')+
        (fx.groups.Type[type]||type==='mask'?field('hoverLabel','Hover label (blank repeats original)'):'')+
        (arrow?'<h3>Arrow layout</h3>'+field('layout','Layout',['inline','inset','attached','detached','overlap','reveal'])+
          field('arrowSide','Position',['after','before'])+check('swap','Switch sides on hover or focus')+
          (!['attached','overlap'].includes(row.layout)?number('gap','Gap (px)',0,120):'')+
          '<h3>Icon</h3>'+number('iconPx','Icon size (px)',4,128)+
          '<label>Custom SVG (optional)<textarea rows="4" data-fx="svg" placeholder="Paste an SVG here">'+esc(row.svg)+'</textarea></label>'+
          '<p>Leave blank for the arrow. Simple SVG paths and shapes use the icon colour. Scripts and external references are ignored.</p>'+
          (row.layout==='inline'?'<p>Inline icons inherit the label colour.</p>':
            field('shape','Container shape',['circle','rounded','square'])+
            number('badgePx',row.layout==='inset'?'Container px (0 = auto)':'Container px (0 = button height)',0,200)+
            color('badgeColor','Background')+color('iconColor','Icon colour')+
            number('strokePx','Border width (px)',0,16)+color('borderColor','Border colour')+
            '<h3>Hover styling</h3>'+color('badgeHover','Background')+color('iconHover','Icon colour'))+
          '<h3>Animation</h3>'+field('motion','Icon motion',['slide','drop','double','extend','rotate','none'])+
          '<div class="pair">'+number('angle','Rotation (°)',-360,360)+number('hoverAngle','Hover (°)',-360,360)+'</div>'+
          field('ease','Ease',['expo.out','power2.out','sine.inOut','linear','back']):'')+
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
      if(row.effect.startsWith('arrow')&&row.effect!=='arrow'){
        const preset=fx.arrowOptions({effect:row.effect,color:row.color,accent:row.accent});
        for(const k of ['layout','shape','angle','hoverAngle','motion'])row[k]=preset[k];
      }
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
    if(['layout','keepInk','forceColor','texture','trigger'].includes(key))render();
    clearTimeout(timer);timer=setTimeout(show,160);
  }
  return {stop,screen,action,input,validate};
};
