window.TVKitEffectsEditor=({app,esc,button,canvas,mark,render,library,message,pick})=>{
  const fx=window.TVKitEffects;
  let kind,row,preview=false,clean=[],timer,samples;
  const rows=()=>library().effects;
  const items=()=>rows().filter(r=>r.kind===kind);
  const title=()=>kind==='borders'?'Borders':kind==='sticky'?'Sticky Backgrounds':kind==='buttons'?'Buttons':'Backgrounds';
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
      if(row.kind==='sticky' && matches){
        if(!canvas().contentWindow.matchMedia(fx.screens[row.screen]).matches)return message('Switch the canvas to the selected mobile width to preview.');
        if(![...doc.querySelectorAll(row.selector)].some(el=>el.hasAttribute('data-tke-fixed')))return message('No background image found. Target the element with the Bricks background.');
      }
      message(matches+' matches · '+count+' active elements including published effects.');
    }
  }
  const prompt=`Create an animated background for TinkerKit. Return ONLY paste-ready WebGL 1 GLSL ES 1.00 fragment code. No markdown, JS, #version, textures or extensions. Use void main(), gl_FragColor and gl_FragCoord.xy / u_resolution. Correct aspect ratio, avoid heavy loops, keep under 16000 UTF-8 bytes.
Already declared: precision highp float; vec2 u_resolution (pixels), vec2 u_mouse (normalized from bottom left), float u_time (seconds adjusted for speed), float u_scale, float u_strength, vec3 u_color and vec3 u_accent (RGB 0–1). Use these where appropriate. Do not declare any uniforms.
Generate useful live controls with one comment per line above main, e.g.:
// @tk slider u_frequency 1 20 0.5 8 | Wave frequency
// @tk color u_glint #ffd580 | Highlight colour
// @tk toggle u_showGlint true | Show highlights
Slider is float: min max step default. Color is vec3: #RRGGBB. Toggle is bool: true or false. TinkerKit generates uniforms from these comments; use them directly without declaring them. Use at most 16 unique names starting u_ followed by a letter and up to 39 letters, digits or single underscores. Never reuse built-ins. Pick defaults that look good without interaction.
My background idea: `;
  function parameters(){
    try{
      const list=fx.controls(fx.shaderCode(row));
      if(!list.length)return '<p>Add // @tk comments to create controls. See AI instructions below.</p>';
      return '<h3>Custom controls</h3>'+list.map(c=>{
        const v=fx.controlValue(c,row[fx.paramKey(row)]);
        const attr='data-fx="parameter" data-param="'+c.name+'"';
        if(c.type==='toggle')return '<label class="check"><input type="checkbox" '+attr+(v?' checked':'')+'>'+esc(c.label)+'</label>';
        if(c.type==='color')return '<label>'+esc(c.label)+'<span class="fx-color"><input type="color" data-fx="parameter" data-colour="'+c.name+'" value="'+(v.startsWith('#')?v:c.initial)+'"><input '+attr+' placeholder="var(--color-ink)" value="'+esc(v)+'"></span></label>';
        return '<label>'+esc(c.label)+'<span class="tk-param"><input type="range" '+attr+' min="'+c.min+'" max="'+c.max+'" step="'+c.step+'" value="'+v+'"><b>'+v+'</b></span></label>';
      }).join('')+button('fx-defaults','Reset custom controls');
    }catch(e){return '<p role="alert">'+esc(e.message)+'</p>';}
  }
  function redraw(){
    if(preview&&row.kind==='borders'){clearTimeout(timer);timer=setTimeout(show,100);return;}
    if(preview)canvas()?.contentWindow.dispatchEvent(new Event('tk:shader-change'));
  }
  const positions=()=>row.stopPositions||fx.paletteFor(row).map((_,i,list)=>Math.round(i*1000/(list.length-1))/10);
  function paintRamp(){
    const bar=app.querySelector('.fx-ramp');
    if(!bar||!row)return;
    const doc=canvas()?.contentDocument;
    let target;
    try{target=doc?.querySelector(row.selector);}catch{}
    const style=doc?.defaultView?.getComputedStyle(target||doc.documentElement);
    const values=positions();
    const handles=bar.querySelectorAll('[data-handle]');
    const stops=fx.paletteFor(row).map((value,i)=>{
      const resolved=value.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^()]+))?\)/g,(_,name,fallback)=>style?.getPropertyValue(name).trim()||fallback||'');
      const opacity=row.stopOpacity?.[i]??100;
      const colour=fx.stopColour(CSS.supports('color',resolved)?resolved:'#888888',opacity);
      const handle=handles[i];
      handle.style.backgroundColor=colour;
      handle.style.left=values[i]+'%';
      handle.title=values[i]+'% · '+value+' · '+opacity+'% opacity';
      handle.setAttribute('aria-valuenow',values[i]);
      handle.setAttribute('aria-valuemin',values[i-1]??0);
      handle.setAttribute('aria-valuemax',values[i+1]??100);
      return colour+' '+values[i]+'%';
    });
    bar.style.background='linear-gradient(to right,'+stops.join(',')+'), repeating-conic-gradient(#434955 0 25%, #242934 0 50%) 0 0/12px 12px';
  }
  function positionStop(i,value,typing=false){
    const list=positions();
    const next=Math.max(list[i-1]??0,Math.min(list[i+1]??100,Math.round(value*10)/10));
    const field=app.querySelector('[data-fx="position"][data-index="'+i+'"]');
    if(!typing)field.value=next;
    if(next===list[i])return;
    row.palette??=[...fx.paletteFor(row)];
    list[i]=next;
    row.stopPositions=list;
    paintRamp();redraw();mark();
  }
  app.addEventListener('pointerdown',event=>{
    const bar=event.target.closest('.fx-ramp');
    if(!bar||event.button!==0)return;
    event.preventDefault();
    const rect=bar.getBoundingClientRect();
    const percent=e=>100*(e.clientX-rect.left)/rect.width;
    const list=positions(),point=percent(event);
    const i=event.target.dataset.handle!==undefined?Number(event.target.dataset.handle):
      list.reduce((best,v,j)=>Math.abs(v-point)<Math.abs(list[best]-point)?j:best,0);
    const handle=bar.querySelector('[data-handle="'+i+'"]');
    handle.focus({preventScroll:true});
    const offset=event.target===handle?point-list[i]:0;
    const move=e=>{if(e.pointerId===event.pointerId)positionStop(i,percent(e)-offset);};
    handle.setPointerCapture(event.pointerId);
    handle.addEventListener('pointermove',move);
    handle.addEventListener('lostpointercapture',()=>handle.removeEventListener('pointermove',move),{once:true});
    move(event);
  });
  app.addEventListener('keydown',e=>{
    if(e.target.dataset.handle===undefined)return;
    const i=Number(e.target.dataset.handle),step=e.shiftKey?10:1;
    const delta={ArrowLeft:-step,ArrowRight:step,ArrowUp:step,ArrowDown:-step,Home:-100,End:100}[e.key];
    if(delta!==undefined){e.preventDefault();positionStop(i,positions()[i]+delta);}
  });
  app.addEventListener('change',e=>{
    if(e.target.dataset.fx==='position')e.target.value=positions()[e.target.dataset.index];
    if(e.target.dataset.fx==='stopOpacity')e.target.value=row.stopOpacity?.[e.target.dataset.index]??100;
  });
  function validate(){
    for(const r of rows()){
      if(r.palette?.some(v=>!v||v.length>256||!CSS.supports('color',v)))throw Error('Check each gradient colour in '+(r.name||r.effect)+'.');
      for(const key of ['gridParams','params'])for(const v of Object.values(r[key]||{})){
        if(typeof v==='string'&&!fx.validColour(v))throw Error('Use #RRGGBB or var(--colour-name) for shader colours.');
      }
      if(r.effect==='grid'&&(!CSS.supports('color',r.lineColor)||r.lineWidth<.25||r.lineWidth>30))throw Error('Check the grid line colour and width.');
      if(!r.published)continue;
      if(!r.selector.trim())throw Error('Enter a selector for '+(r.name||r.effect)+'.');
      for(const selector of [r.selector,r.source,r.texture==='image'?r.image:'']){
        if(selector)try{document.querySelector(selector);}catch{throw Error('Check selector: '+selector);}
      }
      if(r.kind==='sticky')continue;
      for(const key of ['color','accent','text','base'])if(!CSS.supports('color',r[key]))throw Error('Check '+key+' for '+(r.name||r.selector)+'.');
      if(r.effect.startsWith('arrow')&&r.effect!=='arrow'){
        const options=fx.arrowOptions(r);
        fx.iconSvg(options.svg);
        for(const key of ['badgeColor','iconColor','badgeHover','iconHover','borderColor']){
          if(!CSS.supports('color',options[key]))throw Error('Check arrow colour: '+key);
        }
      }
      if(r.effect==='shader')fx.controls(r.shader);
      if(r.effect==='shader'&&!r.shader.trim())throw Error('Enter a fragment shader first.');
    }
  }
  function screen(module){
    if(module!==kind){stop();kind=module;row=null;}
    cancelAnimationFrame(samples);
    clean.splice(0).forEach(fn=>fn());
    const border=kind==='borders';
    const bg=kind==='backgrounds'||border;
    const sticky=kind==='sticky';
    if(!row)return '<h3>'+title()+'</h3>'+button('fx-new',border?'+ Border':sticky?'+ Section':bg?'+ Background':'+ Button style','accent')+
      '<p>'+(border?'Draw grid dividers and section outlines, or add a glow around a transparent background image.':sticky?'Choose a section with a Bricks background image. Set Attachment to Fixed in Bricks for desktop. TinkerKit handles mobile.':bg?'Stack layers by targeting the same selector. Later layers appear on top.':'Target existing Bricks buttons by class. The first matching style wins.')+'</p>'+
      items().map((r,i)=>'<button class="module" data-act="fx-open-'+i+'"><span>'+esc(r.name||r.selector||'Untitled')+'<small>'+esc(fx.types[kind][r.effect])+' · '+(r.published?'Published':'Draft')+'</small></span>›</button>').join('');
    const field=(key,label,options=null)=>'<label>'+label+(options?
      '<select data-fx="'+key+'">'+options.map(v=>'<option '+(row[key]===v?'selected':'')+' value="'+v+'">'+(v==='always'?'Always visible':v)+'</option>').join('')+'</select>':
      '<input data-fx="'+key+'" value="'+esc(row[key])+'">')+'</label>';
    const check=(key,label,value=row[key])=>'<label class="check"><input type="checkbox" data-fx="'+key+'" '+(value?'checked':'')+'>'+label+'</label>';
    const number=(key,label,min,max)=>'<label>'+label+'<input type="number" min="'+min+'" max="'+max+'" step="any" data-fx="'+key+'" value="'+row[key]+'"></label>';
    const color=(key,label)=>'<label>'+label+'<span class="fx-color"><input type="color" data-swatch="'+key+'" value="'+(/^#[a-f0-9]{6}$/i.test(row[key])?row[key]:'#888888')+'"><input data-fx="'+key+'" value="'+esc(row[key])+'"></span></label>';
    const type=row.effect;
    const intro=button('fx-back','‹ '+title())+'<h3>'+esc(fx.types[kind][type])+'</h3>'+
      check('preview','Preview in canvas',preview)+check('published','Publish on Save')+
      field('name','Name')+field('selector','Target selector')+button('fx-pick','Pick from canvas');
    if(border){
      row.edges??='inner';row.axes??='both';row.lineStyle??='solid';row.lineWidth??=1;
      row.lineColor??='var(--color-ink, #888888)';row.subgrids??=true;
    }
    const borderModes=()=>'<div>'+Object.entries(fx.types.borders).map(([id,label])=>button('fx-type-'+id,label,id===type?'accent':'')).join('')+'</div>';
    if(border&&type==='grid')return intro+'<h3>Effect</h3>'+borderModes()+
      '<p>Pick the grid or section, not a cell. Inner lines sit between adjacent children. Outer lines follow the target edges.</p>'+
      field('edges','Borders',['inner','outer','both'])+field('axes','Direction',['both','vertical','horizontal'])+
      field('lineStyle','Line style',['solid','dashed','dotted'])+color('lineColor','Line colour · CSS variables supported')+
      '<div class="pair">'+number('lineWidth','Width (px)',.25,30)+number('opacity','Opacity',0,1)+'</div>'+
      (row.edges==='outer'?'':check('subgrids','Include nested CSS subgrids'))+
      field('screen','Screen',Object.keys(fx.screens))+'<hr>'+button('fx-copy','Duplicate')+button('fx-remove','Delete','danger');
    if(sticky)return intro+'<label>Apply on<select data-fx="screen">'+
      Object.entries({mobilePortrait:'Portrait only (≤477px)',mobileDown:'Mobile (≤767px)',tabletDown:'Tablet and mobile (≤991px)'}).map(([key,label])=>
        '<option value="'+key+'" '+(row.screen===key?'selected':'')+'>'+label+'</option>').join('')+
      '</select></label><label>Background height<select data-fx="viewportHeight">'+
      '<option value="lvh">Large viewport (100lvh)</option>'+
      '<option value="svh" '+(row.viewportHeight==='svh'?'selected':'')+'>Small viewport (100svh)</option></select></label>'+
      '<p>Large keeps the image covering the screen when browser bars collapse. Small fits the screen with the bars visible and may leave a gap when they hide.</p>'+
      '<p>Target the section itself, e.g. #hero or .fixed-photo. Keep the image, size, position and overlay in Bricks. Use Cover for a full-screen crop.</p>'+
      '<p>Preview at a matching width. Avoid transforms or filters on the section and its parents: they can make the image scroll with the section.</p><hr>'+
      button('fx-copy','Duplicate')+button('fx-remove','Delete','danger');
    const texture=fx.textures.includes(type);
    const gradient=border||['edgeGlow','mesh','bloom','waves','grainWaves','aurora'].includes(type);
    const isTile=['tiles','pulse','diamond','cubes'].includes(type);
    if(isTile){row.tileSize??=42;row.tileGap??=2;row.trailTime??=1.2;}
    if(['waves','rays','pulse','cubes'].includes(type))row.frequency??=1;
    const arrow=type.startsWith('arrow')&&type!=='arrow';
    if(arrow)Object.assign(row,fx.arrowOptions(row));
    row.arrowSide ||= 'after';row.arrowSize ||= 'medium';
    samples=requestAnimationFrame(()=>{
      paintRamp();
      for(const tile of app.querySelectorAll('[data-sample]')){
        try{clean.push(fx.sample(tile,kind,tile.dataset.sample));}catch{tile.title='Preview unavailable';}
      }
    });
    const tiles=group=>'<div class="fx-grid">'+Object.entries(group).map(([k,name])=>
      '<button type="button" class="fx-tile" aria-pressed="'+(k===type)+'" data-act="fx-type-'+k+'"><span data-sample="'+k+'">'+(bg?'':k==='arrow'?'Try <i>→</i>':'Try me')+'</span>'+name+'</button>').join('')+'</div>';
    const grid=border?borderModes():bg?tiles(fx.types[kind]):Object.entries(fx.groups).map(([group,presets])=>
      '<details class="fx-group" '+(presets[type]?'open':'')+'><summary>'+group+' · '+Object.keys(presets).length+'</summary>'+tiles(presets)+'</details>').join('');
    let html=intro+
      '<h3>Effect</h3>'+grid+'<h3>Appearance</h3>';
    if(bg){
      if(type==='dotField')html+=field('dotMode','Dot behaviour',fx.dotModes);
      if(gradient){
        const palette=fx.paletteFor(row);
        const offsets=positions();
        html+='<h3>Gradient colours</h3><p>Drag a stop or enter its percentage. Colours accept CSS variables like var(--color-ink).</p>'+
          '<div class="fx-ramp">'+palette.map((_,i)=>'<span tabindex="0" role="slider" aria-label="Colour '+(i+1)+' position" data-handle="'+i+'"></span>').join('')+'</div>'+
          palette.map((v,i)=>'<div class="fx-stop">'+
            '<input type="color" aria-label="Pick colour '+(i+1)+'" data-fx="stop" data-index="'+i+'" value="'+(/^#[a-f0-9]{6}$/i.test(v)?v:'#888888')+'">'+
            '<input aria-label="Colour '+(i+1)+'" data-fx="stop" data-index="'+i+'" value="'+esc(v)+'">'+
            '<span class="fx-percent"><input type="number" min="0" max="100" step="any" aria-label="Colour '+(i+1)+' percentage" data-fx="position" data-index="'+i+'" value="'+offsets[i]+'"></span>'+
            ['up','down','remove'].map((op,n)=>'<button type="button" aria-label="'+op+' colour '+(i+1)+'" data-act="fx-stop-'+op+'-'+i+'" '+
              ([i===0,i===palette.length-1,palette.length<=2][n]?'disabled':'')+'>'+['↑','↓','×'][n]+'</button>').join('')+
            '<div class="fx-alpha">Opacity<input type="range" min="0" max="100" step="0.1" aria-label="Stop '+(i+1)+' opacity slider" data-fx="stopOpacity" data-index="'+i+'" value="'+(row.stopOpacity?.[i]??100)+'">'+
            '<span class="fx-percent"><input type="number" min="0" max="100" step="any" aria-label="Stop '+(i+1)+' opacity" data-fx="stopOpacity" data-index="'+i+'" value="'+(row.stopOpacity?.[i]??100)+'"></span></div></div>').join('')+
          '<div class="pair">'+button('fx-stop-add','+ Add colour')+button('fx-stop-even','Even spacing')+'</div>';
        if(type==='grainWaves')html+='<p>First colour at the bottom, last at the top.</p><section id="tk-params">'+parameters()+'</section>';
      }
      else if(type==='drafting')html+='<section id="tk-params">'+parameters()+'</section>';
      else if(type!=='grain')html+=color('color','Primary')+(!['spotlight'].includes(type)?color('accent','Accent'):'');
      if(texture)html+='<p>Transparent over your Bricks background. Use live colours like var(--color-ink). Choose Ambient for automatic movement or Pointer for interaction. Hide when pointer leaves makes the layer reveal on hover.</p><section id="tk-params">'+parameters()+'</section>';
      if(type==='glass')html+=field('texture','Source',['generated','background','image','url'])+
        (['url','image'].includes(row.texture)?field('image',row.texture==='image'?'Image selector':'Image URL'):'');
      if(type==='shader')html+='<label>GLSL fragment body<textarea rows="10" data-fx="shader">'+esc(row.shader)+'</textarea></label><p>Uniforms: u_time, u_resolution, u_mouse, u_color, u_accent, u_scale, u_strength. Use trusted shaders only.</p><section id="tk-params">'+parameters()+'</section><details class="guide"><summary>AI instructions</summary><p>Copy this prompt, append your idea and paste the response into the shader box above.</p><textarea readonly rows="8">'+esc(prompt)+'</textarea>'+button('fx-prompt','Copy AI instructions')+'</details>';
      if(type==='drafting'||type==='shader')html+='<p>Use #RRGGBB or a live CSS variable like var(--color-ink).</p>';
      if(isTile)html+='<div class="pair">'+number('tileSize','Tile size (px)',8,240)+number('tileGap','Gap (px)',0,32)+'</div>'+number('trailTime','Fade time (s)',.1,8);
      if(['waves','rays','pulse','cubes'].includes(type))html+=number('frequency','Frequency',.1,10);
      if(border){
        html+='<p>'+(type==='profile'?'Use one transparent PNG or WebP background on the target. The glow follows its silhouette.':'Follow the container outline and corner radius.')+' Keep overflow visible for an outer glow.</p>'+
          '<div class="pair">'+number('glowAngle','Angle (°)',-360,360)+number('opacity','Opacity',0,1)+'</div>'+
          number('blur','Shadow blur (px)',0,120)+
          '<div class="pair">'+number('offsetX','Offset X',-200,200)+number('offsetY','Offset Y',-200,200)+'</div>'+
          '<h3>Motion</h3>'+check('breathe','Breathe')+
          (row.breathe?number('period','Breath duration (s)',.2,60):'')+
          check('follow','Follow pointer')+check('hoverOnly','Only show on hover')+
          (row.follow||row.hoverOnly?field('source','Interaction selector (optional)'):'');
      }else html+=field('blend','Blend mode',['normal','screen','multiply','overlay','soft-light','difference'])+
        '<div class="pair">'+number('opacity','Opacity',0,1)+number('scale','Scale',.1,5)+'</div>'+
        '<h3>Motion</h3>'+field('trigger','Interaction',['pointer','click','scroll','ambient','always'])+
        (row.trigger==='always'?'<p>Visible without pointer input. Set Speed to 0 to freeze motion.</p>':row.trigger!=='ambient'?field('source','Interaction selector (optional)'):'')+
        (row.trigger==='pointer'?check('hideOnLeave','Hide when pointer leaves',row.hideOnLeave??type==='drafting')+'<p>Start hidden and fade out when the pointer leaves the interaction area.</p>':'')+
        '<div class="pair">'+(type==='drafting'&&row.trigger!=='ambient'?'':number('speed','Speed',0,5))+number('strength','Strength',0,3)+'</div>'+
        (['lines','particles','dots','spotlight','beam','rays','pulse','cubes'].includes(type)?number('radius','Radius (px)',10,1200):'')+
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
    if(key.startsWith('fx-stop-')){
      const list=[...fx.paletteFor(row)];
      const [op,index]=key.slice(8).split('-'),i=Number(index);
      if(op==='even'){
        delete row.stopPositions;
        mark();render();show();return;
      }
      if(op==='add'){
        if(row.stopPositions){
          const p=row.stopPositions;
          const gaps=[...p,100].map((v,j)=>v-(p[j-1]??0));
          const j=gaps.indexOf(Math.max(...gaps));
          p.splice(j,0,Math.round(((p[j-1]??0)+gaps[j]/2)*10)/10);
          list.splice(j,0,'#ffffff');
          row.stopOpacity?.splice(j,0,100);
        }else {list.push('#ffffff');row.stopOpacity?.push(100);}
      }
      else if(op==='remove'&&list.length>2){list.splice(i,1);row.stopPositions?.splice(i,1);row.stopOpacity?.splice(i,1);}
      else if(op==='up'||op==='down'){
        const j=i+(op==='up'?-1:1);
        if(j<0||j>=list.length)return;
        [list[i],list[j]]=[list[j],list[i]];
        const alpha=row.stopOpacity;
        if(alpha)[alpha[i],alpha[j]]=[alpha[j],alpha[i]];
      }
      row.palette=list;
      mark();render();show();return;
    }
    if(key==='fx-prompt'){
      const text=app.querySelector('.guide textarea[readonly]');
      const select=()=>{text.focus();text.select();message('Press Ctrl+C or ⌘C to copy.');};
      if(!navigator.clipboard)return select();
      return navigator.clipboard.writeText(prompt).then(()=>message('AI instructions copied.'),select);
    }
    if(key==='fx-defaults'){
      row[fx.paramKey(row)]={};mark();app.querySelector('#tk-params').innerHTML=parameters();
      redraw();return;
    }
    if(key==='fx-pick')return pick(null,s=>{row.selector=s;mark();render();show();});
    if(key.startsWith('fx-type-')){
      row.effect=key.slice(8);
      if(fx.textures.includes(row.effect)&&row.color==='#6048eb'&&row.accent==='#64edbe'){
        row.color='var(--color-ink, #77808a)';
        row.accent='var(--color-accent, #719ab5)';
      }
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
      row={...row,palette:row.palette?.slice(),stopPositions:row.stopPositions?.slice(),stopOpacity:row.stopOpacity?.slice(),waveParams:{...row.waveParams},params:{...row.params},gridParams:{...row.gridParams},name:(row.name||row.effect)+' copy',published:false};
      for(const effect of fx.textures)if(row[effect+'Params'])row[effect+'Params']={...row[effect+'Params']};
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
    if(key==='stopOpacity'){
      if(!Number.isFinite(el.valueAsNumber))return;
      row.palette??=[...fx.paletteFor(row)];
      row.stopOpacity??=row.palette.map(()=>100);
      const value=Math.max(0,Math.min(100,Math.round(el.valueAsNumber*10)/10));
      row.stopOpacity[el.dataset.index]=value;
      for(const field of el.closest('.fx-alpha').querySelectorAll('input'))if(field!==el)field.value=value;
      paintRamp();redraw();mark();return;
    }
    if(key==='position'){
      if(Number.isFinite(el.valueAsNumber))positionStop(Number(el.dataset.index),el.valueAsNumber,true);
      return;
    }
    if(key==='stop'){
      row.palette??=[...fx.paletteFor(row)];
      row.palette[Number(el.dataset.index)]=el.value.trim();
      if(el.type==='color')el.nextElementSibling.value=el.value;
      else if(/^#[a-f0-9]{6}$/i.test(el.value))el.previousElementSibling.value=el.value;
      mark();
      paintRamp();
      if(row.palette.every(v=>CSS.supports('color',v)))redraw();
      return;
    }
    if(key==='parameter'){
      const params=row[fx.paramKey(row)] ||= {};
      const v=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value;
      params[el.dataset.param||el.dataset.colour]=typeof v==='string'?v.trim():v;
      if(el.dataset.colour)el.nextElementSibling.value=v;
      if(el.previousElementSibling?.dataset.colour && /^#[a-f0-9]{6}$/i.test(v))el.previousElementSibling.value=v;
      if(el.type==='range')el.nextElementSibling.textContent=v;
      redraw();mark();return;
    }
    if(key==='preview'){
      preview=el.checked;
      if(!preview){clearTimeout(timer);api()?.reset();message('Preview off.');return;}
      return show();
    }
    if(el.type==='number' && (!el.value||!el.validity.valid))return;
    row[key]=el.type==='checkbox'?el.checked:el.type==='number'?Number(el.value):el.value;
    if(key==='shader'){
      try{
        const values={};
        for(const c of fx.controls(row.shader))if(row.params?.[c.name]!==undefined)values[c.name]=fx.controlValue(c,row.params);
        row.params=values;
      }catch{}
      app.querySelector('#tk-params').innerHTML=parameters();
    }
    if(el.dataset.swatch)el.nextElementSibling.value=el.value;
    if(el.previousElementSibling?.dataset.swatch && /^#[a-f0-9]{6}$/i.test(el.value))el.previousElementSibling.value=el.value;
    mark();
    if(['edges','breathe','follow','hoverOnly','layout','keepInk','forceColor','texture','trigger'].includes(key))render();
    clearTimeout(timer);timer=setTimeout(show,160);
  }
  return {stop,screen,action,input,validate};
};
