const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base='tinkerkit/';
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1440,height:850}});
    page.setDefaultTimeout(2500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<iframe style="margin-left:400px;width:700px;height:520px"></iframe>');
    const frame=page.frames()[1];
    await frame.setContent('<div class="hero" style="width:200px;height:100px;background:red">Title</div>');
    await frame.evaluate(()=>window.TVGSAP_VISUAL_PREVIEW=true);
    await page.evaluate(css=>{
      window.TVKIT={css:'data:text/css,'+encodeURIComponent(css),ajax:'/ajax',nonce:'test'};
      let library={revision:0,items:[]};
      window.fetch=async (url,{body})=>{
        if(body.has('payload')) {library=JSON.parse(body.get('payload'));library.revision++;window.saved=library;}
        return {json:async()=>({success:true,data:structuredClone(library)})};
      };
    },fs.readFileSync(base+'assets/editor.css','utf8'));
    for(const target of [frame,page]) await target.addScriptTag({path:base+'vendor/gsap/gsap.min.js'});
    await frame.addScriptTag({path:base+'assets/runtime.js'});
    await frame.addStyleTag({path:base+'assets/sliders.css'});
    await frame.addScriptTag({path:base+'assets/sliders.js'});
    await frame.addStyleTag({path:base+'assets/hotspots.css'});
    await frame.addScriptTag({path:base+'assets/hotspots.js'});
    await page.evaluate(()=>window.TVKIT.menus=[{id:7,name:'Mobile',items:[{id:12,title:'Products',children:true,depth:0},{id:13,title:'Doors',children:false,depth:1}]}]);
    await page.addScriptTag({path:base+'assets/menus.js'});
    await page.addScriptTag({path:base+'assets/slider-editor.js'});
    await page.addScriptTag({path:base+'assets/hotspot-editor.js'});
    await page.addScriptTag({path:base+'assets/editor.js'});
    const act=k=>page.locator('[data-act='+k+']').click();
    const input=(k,v)=>page.locator('[data-path="'+k+'"]').fill(v);
    await page.evaluate(()=>document.body.insertAdjacentHTML('afterbegin',`
      <div class="bricks-toolbar toolbar-left"></div>
      <div class="bricks-toolbar toolbar-top" style="position:fixed;inset:0 0 auto;height:46px;display:flex"><ul class="group-wrapper start"></ul></div>
      <div id="bricks-panel" style="position:fixed;left:0;top:46px;bottom:0;width:285px"></div>`));
    const launcher=page.locator('.bricks-toolbar.toolbar-top .group-wrapper.start > li > button.toolbar-control[data-act=open]');
    await launcher.click();
    const sidebar=page.locator('tv-tinkerkit aside');
    assert.deepEqual(await sidebar.boundingBox(),await page.locator('#bricks-panel').boundingBox());
    await page.evaluate(()=>{
      document.querySelector('#bricks-panel').style.width='315px';
      document.querySelector('.toolbar-top').innerHTML='<ul class="group-wrapper start"></ul>';
    });
    await page.waitForFunction(()=>document.querySelector('tv-tinkerkit').shadowRoot.querySelector('aside').offsetWidth===315);
    assert.equal(await page.locator('.tv-gsap-launcher').count(),1);
    assert.equal(await launcher.getAttribute('aria-pressed'),'true');
    await launcher.click();
    assert.equal(await sidebar.isVisible(),false);
    await act('open');await act('hotspots');await act('pin-new');
    await frame.evaluate(()=>{
      const img=document.createElement('canvas');
      img.width=400;img.height=200;
      document.querySelector('.hero').style.background='url('+img.toDataURL()+') center / cover no-repeat';
    });
    const pin=k=>page.locator('[data-pin="'+k+'"]');
    await pin('selector').fill('.hero');
    await act('pin-refresh');
    await page.locator('.pin-map img').click({position:{x:50,y:32}});
    await pin('title').fill('First pin');
    assert.equal(await pin('id').inputValue(),'hero');
    await pin('id').fill('system');
    assert.match(await page.locator('[data-bindings]').textContent(),/system-caption/);
    assert.match(await page.locator('[data-bindings]').textContent(),/data-hotspot-toggle="system"/);
    await pin('numbers').uncheck();
    await pin('pulse').check();
    await pin('innerSize').fill('12');
    await pin('autoplay').check();
    await pin('progress').check();
    assert.equal(await pin('barPosition').inputValue(),'bottom');
    await pin('barPosition').selectOption('top');
    await pin('thickness').fill('1');
    await pin('live').check();
    await frame.waitForSelector('.tk-hs-pin');
    await pin('bp').selectOption('portrait');
    assert.equal(await pin('inherit').isChecked(),true);
    await pin('inherit').uncheck();
    await act('pin-select-0');
    await pin('x').fill('42');
    await act('pin-add');
    await act('pin-up');
    await pin('published').check();
    await act('save');
    await page.waitForFunction(()=>window.saved?.hotspots?.length===1);
    const map=await page.evaluate(()=>window.saved.hotspots[0]);
    assert.equal(map.id,'system');
    assert.equal(map.rules.desktop.numbers,false);
    assert.equal(map.rules.desktop.pulse,true);
    assert.equal(map.rules.desktop.innerSize,12);
    assert.equal(map.rules.desktop.progress,true);
    assert.equal(map.rules.desktop.barPosition,'top');
    assert.equal(map.rules.desktop.thickness,1);
    assert.equal(map.rules.desktop.points.length,1);
    assert.notEqual(map.rules.desktop.points[0].x,42);
    assert.equal(map.rules.portrait.points[1].x,42);
    assert.equal(map.rules.portrait.points[1].title,'First pin');
    await act('home');
    assert.equal(await frame.locator('.tk-hs-layer').count(),0);
    await act('sliders');await act('slider-new');
    await frame.evaluate(()=>document.body.insertAdjacentHTML('beforeend','<main class="cards"><div>A</div><div>B</div></main>'));
    const control=key=>page.locator('[data-slider="'+key+'"]');
    assert.equal(await control('loop').isChecked(),false);
    await control('loop').check();
    await control('selector').fill('.cards');
    await control('id').fill('products');
    await control('count').fill('1.3');
    await control('edge').selectOption('both');
    await control('preview').check();
    assert.equal(await frame.locator('[data-tk-track]').count(),1);
    const manual=frame.locator('[data-tk-manual-swipe]');
    assert.equal(await manual.count(),0);
    await page.getByText('Advanced settings',{exact:true}).click();
    assert.equal(await control('jsSwipe').isChecked(),false);
    await control('jsSwipe').check();
    assert.equal(await manual.count(),1);
    await control('snap').selectOption('false');
    assert.equal(await control('jsSwipe').count(),0);
    assert.equal(await manual.count(),0);
    await control('snap').selectOption('true');
    assert.equal(await manual.count(),1);
    await control('touch').uncheck();
    assert.equal(await control('jsSwipe').count(),0);
    await control('touch').check();
    await control('viewport').selectOption('desktop');
    assert.equal(await frame.locator('[data-tk-track]').count(),0);
    await control('viewport').selectOption('landscape');
    await control('inherit').check();
    await control('published').check();
    await act('save');
    const slider=await page.evaluate(()=>window.saved.sliders[0]);
    assert.equal(slider.rules.portrait.count,1.3);
    assert.equal(slider.rules.portrait.loop,true);
    assert.equal(slider.rules.tablet.loop,false);
    assert.equal(slider.rules.portrait.jsSwipe,true);
    assert.equal(slider.rules.tablet.jsSwipe,false);
    assert.equal(slider.rules.landscape,undefined);
    assert.equal(slider.published,true);
    await act('home');
    assert.equal(await frame.locator('[data-tk-track]').count(),0);
    await act('visual');await act('new');await input('item.title','Hero reveal');
    await input('t.selector','.hero');await act('add');
    await input('s.name','Fade');
    await page.locator('[data-vars=toVars]').fill('opacity: 0');
    const select=(path,value)=>page.locator('select[data-path="'+path+'"]').selectOption(value);
    const choice=(key,value)=>page.locator('select[data-choice="'+key+'"]').selectOption(value);
    assert.equal(await page.locator('datalist').count(),0);
    await choice('ease','none');
    const live=page.getByRole('switch',{name:'Live animations in editor'});
    assert.equal(await live.isChecked(),false);
    await act('back');
    await select('t.type','hover');
    await live.check();
    await frame.dispatchEvent('.hero','mouseenter');
    await frame.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.hero')).opacity)<0.5);
    await live.uncheck();
    const restored=()=>frame.locator('.hero').evaluate(el=>getComputedStyle(el).opacity);
    assert.equal(await restored(),'1');
    await frame.dispatchEvent('.hero','mouseenter');
    await page.waitForTimeout(100);
    assert.equal(await restored(),'1');
    await live.check();
    await page.locator('.lane button').click();
    assert.equal(await live.isChecked(),true);
    await page.locator('.ruler').click({position:{x:60,y:10}});
    assert.equal(await live.isChecked(),false);
    const opacity=()=>frame.locator('.hero').evaluate(el=>getComputedStyle(el).opacity);
    assert.ok(Math.abs(Number(await opacity())-0.5)<0.01);
    await act('reset');assert.equal(await opacity(),'1');
    await act('back');
    await select('t.type','click');
    await live.check();
    await frame.dispatchEvent('.hero','click');
    await frame.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.hero')).opacity)<0.8);
    await select('t.type','load');
    assert.equal(await opacity(),'1');
    await frame.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.hero')).opacity)<0.8);
    await live.uncheck();
    assert.equal(await opacity(),'1');
    await page.locator('.lane button').click();
    const bar=await page.locator('.bar').boundingBox();
    await page.mouse.move(bar.x+20,bar.y+10);await page.mouse.down();
    await page.mouse.move(bar.x+95,bar.y+10);await page.mouse.up();
    assert.equal(await page.locator('[data-path="s.position"]').inputValue(),'0.5');
    const split=page.locator('[data-path="s.splitText.enabled"]');
    const animate=page.locator('[data-path="s.splitText.target"]');
    assert.equal(await animate.count(),0);
    await split.check();
    await select('s.splitText.target','words');
    await select('s.splitText.mask','lines');
    assert.equal(await page.locator('[data-path="s.splitText.type"]').count(),0);
    await split.uncheck();
    assert.equal(await animate.count(),0);
    await act('target');
    await select('s.targets.1.scope','siblings');
    await input('s.targets.1.selector','.product-type-card >> span, h3');
    await page.locator('.guide summary').click();
    assert.match(await page.locator('.guide').innerText(),/data-menu-back/);
    await choice('property','__custom');
    await page.locator('#key').fill('--brand');
    await page.locator('#val').fill('var(--hover-bg)');
    await act('prop');
    await choice('ease','__custom');
    await input('s.toVars.ease','back.out(1.2)');
    await act('save');
    await live.check();
    await frame.waitForFunction(()=>Number(getComputedStyle(document.querySelector('.hero')).opacity)<0.8);
    await act('close');
    assert.equal(await opacity(),'1');
    await act('open');
    assert.equal(await live.isChecked(),false);
    assert.equal(await page.locator('.target').count(),2);
    await act('back');await act('back');
    assert.match(await page.locator('.row').textContent(),/Hero reveal/);
    await page.locator('.row').click();
    await page.locator('.lane button').click();
    assert.equal(await page.locator('.target').count(),2);
    assert.equal(await page.locator('[data-path="s.targets.1.scope"]').inputValue(),'siblings');
    assert.equal(await page.locator('#key').isVisible(),false);
    assert.equal(await page.locator('[data-path="s.toVars.ease"]').inputValue(),'back.out(1.2)');
    assert.match(await page.locator('[data-vars=toVars]').inputValue(),/var\(--hover-bg\)/);
    await split.check();
    assert.equal(await animate.inputValue(),'words');
    assert.equal(await page.locator('[data-path="s.splitText.mask"]').inputValue(),'lines');
    await act('back');await act('back');
    await page.locator('input[type=file]').setInputFiles('tests/product-card-flip.json');
    await page.waitForFunction(()=>document.querySelector('tv-tinkerkit').shadowRoot.querySelectorAll('.row').length===2);
    await page.locator('.row').first().click();
    await page.locator('.bar').first().waitFor();
    assert.equal(await page.locator('.bar').count(),2);
    await page.locator('[data-path="item.status"]').selectOption('publish');
    await act('back');
    const bundle={timelines:[{title:'Bulk example',config:require('./product-card-flip.json')}]};
    await page.locator('input[type=file]').setInputFiles({name:'bundle.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
    await page.waitForFunction(()=>document.querySelector('tv-tinkerkit').shadowRoot.querySelectorAll('.row').length===3);
    await act('save');await act('close');await act('open');
    assert.equal(await page.locator('.row .live').count(),1);
    assert.match(await page.locator('.row').first().textContent(),/Bulk example/);
    await act('folder');
    const rename=page.locator('.rename');
    await rename.fill('Home');await rename.press('Enter');
    const folder=page.locator('[data-folder="Home"]');
    await page.locator('.row').first().dragTo(folder.locator('[data-toggle]'));
    assert.equal(await folder.locator('.row').count(),1);
    await folder.locator('[data-toggle]').click();
    assert.equal(await folder.locator('.row').count(),0);
    await folder.locator('[data-toggle]').click();
    await folder.locator('[data-toggle]').click({button:'right'});
    await rename.fill('Global');await rename.press('Enter');
    const globalRow=page.locator('[data-folder="Global"] .row');
    await globalRow.click({button:'right'});
    await rename.fill('Global hover');await rename.press('Enter');
    await globalRow.click({button:'right'});await rename.fill('Cancel');await rename.press('Escape');
    await launcher.click();await launcher.click();
    assert.match(await globalRow.textContent(),/Global hover/);
    await globalRow.dragTo(page.locator('[data-folder=""] [data-toggle]'));
    assert.equal(await globalRow.count(),0);
    await act('save');
    assert.deepEqual(await page.evaluate(()=>window.saved.folders),['Global']);
    const download=page.waitForEvent('download');
    await act('export');
    const exported=JSON.parse(fs.readFileSync(await (await download).path(),'utf8'));
    assert.deepEqual(exported.folders,['Global']);
    await page.locator('.row').first().dragTo(page.locator('[data-folder="Global"] [data-toggle]'));
    await act('save');
    assert.equal(await page.evaluate(()=>window.saved.items[0].folder),'Global');
    await act('home');await act('menus');await act('checkMenu');
    await launcher.click();await launcher.click();
    assert.match(await page.locator('#menu-report').textContent(),/Missing opener/);
    await act('generate');
    assert.equal(await page.locator('.row').count(),5);
    assert.equal(await page.locator('.row').filter({hasText:'Main menu'}).count(),1);
    await act('save');
    const generated=await page.evaluate(()=>window.saved.items.slice(0,2));
    assert.ok(generated.every(i=>i.status==='draft'));
    const flyout=await browser.newPage();
    flyout.on('pageerror',e=>errors.push(e.message));
    const html=`<style>section{position:fixed;right:-100%;visibility:hidden}aside{visibility:hidden;opacity:0}</style>
      <button data-menu-open="tk-7-root">Menu</button><aside data-menu-overlay="tk-7-root"></aside>
      <section data-menu="tk-7-root"><button data-menu-close="tk-7-root">Close</button>
      <button class="gsap-menu-item" data-menu-open="tk-7-submenu-12">Products</button></section>
      <section data-menu="tk-7-submenu-12"><button data-menu-close="tk-7-submenu-12">Back</button>
      <a class="gsap-menu-item" href="/doors">Doors</a></section>`;
    await frame.setContent(html);
    await act('home');await act('menus');await act('checkMenu');
    assert.match(await page.locator('#menu-report').textContent(),/2 panels connected/);
    await flyout.setContent(html);
    await flyout.evaluate(items=>window.TVGSAP_CONFIG=items.map(i=>({...i.config,id:i.id})),generated);
    for(const file of ['vendor/gsap/gsap.min.js','assets/runtime.js'])await flyout.addScriptTag({path:base+file});
    for(const [label,expected] of [['Menu',[1,1,0]],['Products',[1,1,1]],['Back',[1,1,0]],['Close',[0,0,0]]]) {
      await flyout.getByText(label,{exact:true}).dispatchEvent('click');
      await flyout.waitForTimeout(1000);
      assert.deepEqual(await flyout.locator('aside,section').evaluateAll(nodes=>nodes.map(n=>Number(getComputedStyle(n).visibility==='visible'))),expected);
    }
    const nav=await browser.newPage();
    nav.on('pageerror',e=>errors.push(e.message));
    await nav.setContent(`<button data-target-menu="products">Products</button>
      <section data-menu="products"><button data-menu-back="products">Back</button>
      <button data-target-menu="windows">Windows</button>
      <section data-menu="windows"><button data-menu-back="windows">Back</button></section></section>`);
    await nav.evaluate(()=>{
      window.TVGSAP_CONFIG=[{id:1,trigger:{type:'click',selector:'[data-target-menu]',separate:true,
        reverseSelector:'[data-menu-back="{trigger.targetMenu}"]'},steps:[{method:'to',
        targets:[{scope:'document',selector:'[data-menu="{trigger.targetMenu}"]'}],
        toVars:{duration:0.05,opacity:0.5}}]}];
    });
    for(const file of ['vendor/gsap/gsap.min.js','assets/runtime.js'])await nav.addScriptTag({path:base+file});
    const states=()=>nav.locator('section').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).opacity));
    for(const [selector,expected] of [
      ['[data-target-menu=products]',['0.5','1']],
      ['[data-target-menu=windows]',['0.5','0.5']],
      ['[data-menu-back=windows]',['0.5','1']],
      ['[data-menu-back=products]',['1','1']]
    ]) {
      await nav.click(selector);
      await nav.waitForTimeout(150);
      assert.deepEqual(await states(),expected);
    }
    assert.deepEqual(errors,[]);
    console.log('Workspace checks passed');
  }finally{await browser.close();}
})();
