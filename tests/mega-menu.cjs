const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch();
  try {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    page.setDefaultTimeout(3000);
    await page.setContent(`<style>[data-menu-panel]:not([data-tk-shown]),[data-menu-backdrop]:not([data-tk-shown]){display:none!important}</style>
      <button data-menu-open="12">Products</button><button data-menu-open="company">Company</button>
      <div data-menu-panel="12"><a href="#" data-menu-item>Door</a></div>
      <div data-menu-panel="company"><button data-menu-close>Close</button></div>
      <div data-menu-backdrop>Backdrop</div><button id="outside">Outside</button>`);
    for(const file of ['vendor/gsap/gsap.min.js','assets/menus.js'])await page.addScriptTag({path:'tinkerkit/'+file});
    await page.evaluate(()=>{
      window.TVKIT={menus:[]};
      const builder=TinkerKitMenus({defaults:()=>({}),create:rows=>{
        window.TVGSAP_CONFIG=rows.map(({config},id)=>({...config,id}));
      }});
      builder.generate();
    });
    await page.addScriptTag({path:'tinkerkit/assets/runtime.js'});
    const a=page.locator('[data-menu-open="12"]'), b=page.locator('[data-menu-open="company"]');
    const panel=page.locator('[data-menu-panel="12"]');
    const hidden=()=>page.waitForFunction(()=>!document.querySelector('[data-tk-shown]'));
    await a.click();
    assert.equal(await a.getAttribute('aria-expanded'),'true');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Door');
    await b.click();
    await a.click();
    await page.waitForFunction(()=>document.querySelectorAll('[data-tk-shown]').length===2);
    assert(await panel.isVisible());
    await page.keyboard.press('Escape');
    await hidden();
    assert(await a.evaluate(el=>document.activeElement===el));
    await page.emulateMedia({reducedMotion:'reduce'});
    await a.click();
    await a.click();
    await hidden();
    await b.click();
    await page.click('[data-menu-close]');
    await hidden();
    await a.click();
    await page.click('#outside');
    await hidden();
    await page.evaluate(()=>TVGSAP.destroy());
    assert.equal(await a.getAttribute('aria-expanded'),null);
    assert.deepEqual(errors,[]);
    console.log('Mega menu interaction checks passed.');
  } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
