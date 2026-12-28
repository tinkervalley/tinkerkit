const { chromium, webkit } = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await (process.argv.includes('--webkit') ? webkit : chromium).launch();
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    page.setDefaultTimeout(3000);
    await page.setContent('<header><nav><button class="item">Original</button></nav></header><main>Hero</main>');
    await page.evaluate(() => {
      window.scans = 0;
      document.addEventListener('tv-gsap:rescanned', () => window.scans++);
      const config = (id,type,selector) => ({
        id,trigger:{type,selector,separate:true},
        steps:[{method:'to',targets:[{scope:'trigger',selector:'&'}],toVars:{opacity:.5,duration:.05}}]
      });
      window.TVGSAP_CONFIG = [config('hero','load','main'),config('cards','click','.item')];
      const guarded=config('guarded','scroll','.batch');
      guarded.preventFouc=true;
      guarded.steps[0].method='from';
      guarded.steps[0].toVars={opacity:0,y:24,duration:.5};
      window.TVGSAP_CONFIG.push(guarded,config('ordinary','click','.batch'));
    });
    await page.addScriptTag({path:'tinkerkit/vendor/gsap/gsap.min.js'});
    await page.addScriptTag({path:'tinkerkit/vendor/gsap/ScrollTrigger.min.js'});
    await page.addScriptTag({path:'tinkerkit/assets/runtime.js'});
    await page.evaluate(() => {
      window.hero = TVGSAP.get('hero');
      window.firstCard = TVGSAP.get('cards');
      const nav = document.querySelector('nav');
      document.body.append(nav);
      requestAnimationFrame(() => document.querySelector('header').append(nav));
      const temporary = nav.cloneNode(true);
      document.body.append(temporary);
      setTimeout(() => temporary.remove(), 30);
    });
    await page.waitForTimeout(350);
    assert.deepEqual(await page.evaluate(() => [scans, hero===TVGSAP.get('hero'),hero.progress()]),[0,true,1]);
    await page.evaluate(() => {
      const nav = document.querySelector('nav');
      nav.remove();
      nav.insertAdjacentHTML('beforeend','<button class="item">Load More</button>');
      document.querySelector('header').append(nav);
    });
    await page.waitForFunction(() => TVGSAP.getAll('cards').length===2);
    await page.getByText('Load More').click();
    await page.waitForFunction(() => TVGSAP.get('cards',1).progress()===1);
    assert.equal(await page.evaluate(() => scans),1);
    assert.deepEqual(await page.evaluate(()=>[hero===TVGSAP.get('hero'),firstCard===TVGSAP.get('cards')]),[true,true]);
    await page.evaluate(()=>{
      window.loaded=TVGSAP.get('cards',1);
      document.querySelector('.item').remove();
    });
    await page.waitForFunction(()=>TVGSAP.getAll('cards').length===1);
    assert.deepEqual(await page.evaluate(()=>[hero===TVGSAP.get('hero'),loaded===TVGSAP.get('cards'),loaded.progress()]),[true,true,1]);
    assert.equal(await page.evaluate(()=>{
      let plays=0;
      firstCard.play=()=>plays++;
      firstCard.data.trigger.click();
      return plays;
    }),0);
    const firstPaint=await page.evaluate(async()=>{
      document.body.insertAdjacentHTML('beforeend','<div style="height:200vh"></div><div class="batch">Next</div>');
      await new Promise(requestAnimationFrame);
      window.firstBatch=TVGSAP.get('guarded');
      return [getComputedStyle(document.querySelector('.batch')).opacity,!!firstBatch,!!TVGSAP.get('ordinary')];
    });
    assert.deepEqual(firstPaint,['0',true,false]);
    await page.waitForFunction(()=>!!TVGSAP.get('ordinary'));
    assert.equal(await page.evaluate(()=>firstBatch===TVGSAP.get('guarded')&&hero===TVGSAP.get('hero')),true);
    await page.evaluate(async()=>{
      const transient=document.createElement('div');
      transient.className='batch';
      document.body.append(transient);
      await new Promise(requestAnimationFrame);
      transient.remove();
    });
    await page.waitForTimeout(250);
    assert.equal(await page.evaluate(()=>TVGSAP.getAll('guarded').length),1);
    console.log('Trigger movement, Load More and first-paint protection passed');
  } finally { await browser.close(); }
})();
