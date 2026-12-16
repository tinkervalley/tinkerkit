const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch();
  try{
    const page=await browser.newPage({viewport:{width:390,height:700}});
    page.setDefaultTimeout(2200);
    await page.setContent('<style>body{margin:0;height:3000px}header{padding:20px;background:white}</style><header><button>Menu</button></header>');
    await page.addScriptTag({path:'tinkerkit/vendor/gsap/gsap.min.js'});
    await page.evaluate(()=>window.TVKitHeaderConfig={selector:'header',published:true,sticky:true,hide:true,offset:40,hideOffset:160,duration:.1,ease:'expo.out',top:'opacity: 0.9',scrolled:'opacity: 0.7\npaddingTop: 6px'});
    await page.addScriptTag({path:'tinkerkit/assets/header.js'});
    const scroll=async y=>{await page.evaluate(y=>scrollTo(0,y),y);await page.waitForTimeout(300)};
    const state=()=>page.locator('header').evaluate(el=>[getComputedStyle(el).opacity,getComputedStyle(el).paddingTop,el.getBoundingClientRect().bottom<=1]);
    await scroll(0);assert.deepEqual(await state(),['0.9','20px',false]);
    await scroll(90);assert.deepEqual(await state(),['0.7','6px',false]);
    await scroll(300);assert.deepEqual(await state(),['0.7','6px',true]);
    await scroll(240);assert.deepEqual(await state(),['0.7','6px',false]);
    await page.evaluate(()=>document.body.dataset.menuActive='root');
    await scroll(450);assert.deepEqual(await state(),['0.7','6px',false]);
    await page.evaluate(()=>delete document.body.dataset.menuActive);
    await scroll(0);assert.deepEqual(await state(),['0.9','20px',false]);
    await page.evaluate(()=>TVKitHeader.reset());
    assert.deepEqual(await state(),['1','20px',false]);
    await page.evaluate(()=>{
      document.querySelector('button').className='logo';
      window.TVGSAP_CONFIG=[{stickyHeader:true,trigger:{type:'manual',selector:'header',separate:true},
        steps:[
          {method:'fromTo',position:0,targets:[{scope:'trigger',selector:'&'}],fromVars:{opacity:.8},toVars:{opacity:.5,duration:.1}},
          {method:'to',position:0,condition:'desktop',targets:[{scope:'children',selector:'.logo'}],toVars:{opacity:.2,duration:.1}},
          {method:'to',position:0,condition:'mobileDown',targets:[{scope:'children',selector:'.logo'}],toVars:{opacity:.4,duration:.12}}
        ]},{stickyHeader:'hide',trigger:{type:'manual',selector:'header',separate:true},
        steps:[{method:'to',position:0,targets:[{scope:'trigger',selector:'&'}],toVars:{yPercent:-100,duration:.1,ease:'expo.out',easeReverse:'expo.out'}}]}];
      TVKitHeaderConfig.visualHide=true;
      TVKitHeaderConfig.offsets={tablet:{offset:120},desktop:{offset:0,hideOffset:400},mobileLandscape:{hideOffset:0}};
    });
    await page.addScriptTag({path:'tinkerkit/assets/runtime.js'});
    await page.evaluate(()=>TVKitHeader.apply(TVKitHeaderConfig));
    const logo=()=>page.locator('.logo').evaluate(el=>getComputedStyle(el).opacity);
    await scroll(0);assert.deepEqual(await state(),['0.8','20px',false]);
    await scroll(90);assert.equal(await logo(),'0.4');
    assert.deepEqual(await state(),['0.5','20px',false]);
    await scroll(300);assert.deepEqual(await state(),['0.5','20px',true]);
    assert.equal(await page.locator('header').evaluate(el=>gsap.getProperty(el,'yPercent')),-100);
    await scroll(230);assert.deepEqual(await state(),['0.5','20px',false]);
    assert.equal(await logo(),'0.4');
    const resize=async width=>{await page.setViewportSize({width,height:700});await page.waitForTimeout(200)};
    await scroll(90);
    await resize(768);assert.deepEqual(await state(),['0.8','20px',false]);
    assert.equal(await logo(),'1');
    await resize(992);assert.equal(await logo(),'0.2');
    await scroll(280);assert.deepEqual(await state(),['0.5','20px',false]);
    await scroll(430);assert.deepEqual(await state(),['0.5','20px',true]);
    await resize(478);assert.equal(await logo(),'0.4');
    assert.deepEqual(await state(),['0.5','20px',true]);
    await scroll(10);await scroll(30);assert.deepEqual(await state(),['0.8','20px',true]);
    await resize(477);assert.deepEqual(await state(),['0.8','20px',false]);
    await scroll(0);assert.equal(await logo(),'1');
    assert.deepEqual(await state(),['0.8','20px',false]);
    await page.evaluate(()=>TVKitHeader.reset());
    assert.deepEqual(await state(),['1','20px',false]);
    console.log('Header checks passed');
  }finally{await browser.close()}
})();
