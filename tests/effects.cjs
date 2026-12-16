const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1080,height:700}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<style>.box{width:420px;height:220px;--brand:#3366aa}.cta{display:inline-flex;border-radius:22px;padding:20px;background:black;color:white}</style><div class="box"><a class="cta" href="#test">Go <i>→</i></a></div>');
    await page.addStyleTag({path:'tinkerkit/assets/effects.css'});
    await page.addScriptTag({path:'tinkerkit/assets/effects.js'});
    const set=(kind,effect)=>page.evaluate(([kind,effect])=>{
      const r={...TVKitEffects.defaults(kind),selector:kind==='buttons'?'.cta':'.box',effect,color:'var(--brand)'};
      TVKitEffects.apply([r],e=>{throw Error(e)});
    },[kind,effect]);
    const types=await page.evaluate(()=>TVKitEffects.types);
    for(const effect of Object.keys(types.backgrounds)){
      if(effect==='shader' && !await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl'))){console.log('WebGL unavailable');continue;}
      await set('backgrounds',effect);
      await page.waitForFunction(()=>document.querySelector('canvas')?.width>0 && document.querySelector('canvas').width!==300);
      await page.waitForTimeout(150);
      assert.ok(await page.locator('canvas').evaluate(c=>{
        const out=document.createElement('canvas').getContext('2d');
        out.drawImage(c,0,0,120,80);
        return out.getImageData(0,0,120,80).data.some(n=>n!==0);
      }),effect);
    }
    const original=await page.locator('.cta').innerHTML();
    await page.evaluate(()=>{window.hits=0;document.querySelector('.cta').addEventListener('click',()=>hits++)});
    for(const effect of Object.keys(types.buttons)){
      await set('buttons',effect);
      if(effect.startsWith('arrow')&&effect!=='arrow')assert.equal(await page.locator('.cta [data-tke-part] svg').count(),2);
      await page.locator('.cta').hover({force:true});
      await page.locator('.cta').click({force:true});
      assert.equal(await page.locator('.cta').getAttribute('href'),'#test');
      assert.equal(await page.locator('.cta').getAttribute('data-tke-button'),effect);
      await page.evaluate(()=>TVKitEffects.reset());
      assert.equal(await page.locator('.cta').innerHTML(),original,effect);
    }
    assert.equal(await page.evaluate(()=>window.hits),Object.keys(types.buttons).length);
    await page.evaluate(()=>{
      const r={...TVKitEffects.defaults('backgrounds'),selector:'.box',screen:'desktop'};
      TVKitEffects.apply([r,{...r,effect:'grain'}]);
      document.body.insertAdjacentHTML('beforeend','<div class="box"></div>');
    });
    await page.waitForFunction(()=>document.querySelectorAll('canvas').length===4);
    await page.setViewportSize({width:390,height:700});
    await page.waitForFunction(()=>!document.querySelector('[data-tke-layer]'));
    await page.evaluate(()=>TVKitEffects.reset());
    assert.equal(await page.locator('[data-tke-host]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Effects checks passed');
  }finally{await browser.close();}
})();
