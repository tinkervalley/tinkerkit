const assert=require('node:assert/strict');
const engine=process.argv.includes('--webkit')?'webkit':'chromium';
(async()=>{
  const browser=await require('playwright')[engine].launch();
  try{
    const page=await browser.newPage({viewport:{width:1200,height:750},hasTouch:true});
    page.setDefaultTimeout(3500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<main style="width:400px;height:400px"><h1>Existing text</h1></main>');
    await page.evaluate(()=>{
      const img=document.createElement('canvas');
      img.width=800;img.height=400;
      const el=document.querySelector('main');
      el.style.background='url('+img.toDataURL()+') 75% 50% / cover no-repeat';
      window.config={selector:'main',rules:{desktop:{enabled:true,pan:true,buttons:true,swipe:true,duration:.25,hold:1,
        points:[{x:50,y:50,zoom:2,title:'Centre',caption:'<b>Text</b>'},{x:10,y:30,zoom:1.5,title:'Left'}]},
        portrait:{enabled:true,pan:true,duration:0,points:[{x:50,y:25,zoom:1,title:'Small'}]}}};
      window.TVKitHotspotConfig=[config];
    });
    await page.addScriptTag({path:'tinkerkit/vendor/gsap/gsap.min.js'});
    await page.addScriptTag({path:'tinkerkit/vendor/gsap/SplitText.min.js'});
    await page.addStyleTag({path:'tinkerkit/assets/hotspots.css'});
    await page.addScriptTag({path:'tinkerkit/assets/hotspots.js'});
    const pin=page.locator('.tk-hs-pin').first();
    const coords=async()=>pin.evaluate(el=>[parseFloat(el.style.left),parseFloat(el.style.top)]);
    await pin.waitFor();
    assert.deepEqual(await coords(),[100,200]);
    assert.equal(await page.locator('.tk-hs-pin').last().isVisible(),false);
    await page.locator('.tk-hs-next').click();
    await page.waitForSelector('.tk-hs-card:visible');
    assert.deepEqual(await coords(),[200,200]);
    assert.equal(await page.locator('.tk-hs-copy').textContent(),'<b>Text</b>');
    assert.equal(await page.locator('h1').evaluate(el=>getComputedStyle(el).transform),'none');
    await page.evaluate(()=>{
      const el=document.querySelector('main');
      for(const [type,x] of [['touchstart',240],['touchend',80]]){
        const event=new Event(type,{bubbles:true});
        event.touches=event.changedTouches=[{clientX:x,clientY:100}];
        el.dispatchEvent(event);
      }
    });
    await page.waitForFunction(()=>document.querySelector('.tk-hs-title').textContent==='Left');
    assert.equal(await page.locator('.tk-hs-pin').last().isVisible(),true);
    await page.locator('.tk-hs-reset').click();
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('main')).backgroundSize==='cover');
    await page.evaluate(()=>document.querySelector('main').style.width='600px');
    await page.waitForFunction(()=>document.querySelector('.tk-hs-pin').style.left==='250px');
    await page.setViewportSize({width:390,height:650});
    await page.waitForSelector('[aria-label=Small]');
    assert.deepEqual(await coords(),[250,100]);
    await page.evaluate(()=>TVKitHotspots.reset());
    assert.equal(await page.locator('.tk-hs-layer').count(),0);
    assert.equal(await page.locator('main').evaluate(el=>getComputedStyle(el).position),'static');
    await page.evaluate(()=>{
      const r=config.rules.desktop;
      Object.assign(r,{autoplay:true,enter:true,duration:.1});
      document.querySelector('main').style.marginTop='1100px';
      TVKitHotspots.apply([{selector:'main',rules:{desktop:r}}]);
    });
    await pin.waitFor();
    assert.equal(await page.locator('.tk-hs-card').isVisible(),false);
    await page.locator('main').scrollIntoViewIfNeeded();
    for(const title of ['Centre','Left'])await page.waitForFunction(t=>document.querySelector('.tk-hs-title').textContent===t,title);
    await page.locator('.tk-hs-play').click();
    assert.equal(await page.locator('.tk-hs-play').textContent(),'Play');
    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(()=>{
      TVKitHotspots.reset();
      const el=document.querySelector('main');
      el.style.marginTop='0';
      const css=document.createElement('style');
      css.textContent='.bricks-lazy-hidden{background-image:none!important}';
      document.head.append(css);
      el.classList.add('bricks-lazy-hidden');
      el.innerHTML='<h3 id="system-title"><em>Original</em></h3><span id="system-caption"></span>';
      el.insertAdjacentHTML('afterend','<button data-hotspot-prev="system">Back</button><div data-hotspot-next="system">Next</div>');
      const r=config.rules.desktop;
      Object.assign(r,{progress:true,color:'#ff6600',thickness:1,buttons:false});
      TVKitHotspots.apply([{selector:'main',id:'system',rules:{desktop:r}}]);
    });
    assert.equal(await page.locator('.tk-hs-layer').count(),0);
    await page.evaluate(()=>document.querySelector('main').classList.remove('bricks-lazy-hidden'));
    await page.waitForFunction(()=>document.querySelector('#system-title').textContent==='Centre');
    assert.equal(await page.locator('#system-caption').textContent(),'<b>Text</b>');
    assert.equal(await page.locator('.tk-hs-card').isVisible(),false);
    assert.equal(await page.locator('.tk-hs-next').count(),0);
    await page.waitForFunction(()=>document.querySelector('.tk-hs-progress').getBoundingClientRect().width>100);
    const bar=page.locator('.tk-hs-progress');
    assert.equal(await bar.evaluate(el=>getComputedStyle(el).height),'1px');
    assert.equal(await bar.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(255, 102, 0)');
    await page.waitForFunction(()=>document.querySelector('#system-title').textContent==='Left');
    await page.locator('[data-hotspot-prev]').click();
    await page.waitForFunction(()=>document.querySelector('#system-title').textContent==='Centre');
    assert.equal(await bar.evaluate(el=>el.getBoundingClientRect().width),0);
    await page.locator('[data-hotspot-next]').press('Enter');
    await page.waitForFunction(()=>document.querySelector('#system-title').textContent==='Left');
    await page.locator('.tk-hs-reset').click();
    await page.waitForSelector('#system-title em');
    await page.evaluate(()=>TVKitHotspots.reset());
    assert.equal(await page.locator('[data-hotspot-next]').getAttribute('role'),null);
    await page.evaluate(()=>{
      const r=config.rules.desktop;
      Object.assign(r,{autoplay:false,enter:false,duration:.55});
      r.points[0].caption='One long caption that wraps across several lines in the container.';
      document.querySelector('#system-caption').style.cssText='display:block;width:150px';
      TVKitHotspots.apply([{id:'system',selector:'main',rules:{desktop:r}}]);
    });
    await pin.waitFor();
    const next=page.locator('[data-hotspot-next]');
    await next.click();
    await page.waitForFunction(()=>document.querySelectorAll('#system-caption .tk-hs-line').length>1);
    const line=page.locator('#system-caption .tk-hs-line').last();
    assert.ok(await line.evaluate(el=>el.getBoundingClientRect().top>el.parentElement.getBoundingClientRect().top));
    assert.ok(await line.evaluate(el=>['hidden','clip'].includes(getComputedStyle(el.parentElement).overflow)));
    assert.equal(await page.locator('#system-title .tk-hs-line').count(),1);
    await next.click();
    await page.waitForFunction(()=>document.querySelector('#system-title').textContent==='Left');
    await page.waitForFunction(()=>!document.querySelector('.tk-hs-line'));
    await page.emulateMedia({reducedMotion:'reduce'});
    await next.click();
    assert.equal(await page.locator('#system-title').textContent(),'Centre');
    assert.equal(await page.locator('.tk-hs-line').count(),0);
    await page.evaluate(()=>TVKitHotspots.reset());
    assert.equal(await page.locator('#system-title em').textContent(),'Original');
    assert.deepEqual(errors,[]);
    console.log(engine+' hotspot checks passed');
  }finally{await browser.close();}
})();
