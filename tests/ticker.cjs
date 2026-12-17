const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:600,height:400}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<main style="display:flex;gap:10px"><b style="width:95px">A</b><b style="width:85px">B</b></main><button data-slider-pause="test">Pause</button>');
    await page.addStyleTag({path:'tinkerkit/assets/sliders.css'});
    await page.addScriptTag({path:'tinkerkit/assets/sliders.js'});
    const mount=reverseTicker=>page.evaluate(reverseTicker=>{
      TVKitSliders.apply([{selector:'main',name:'Test',id:'test',rules:{desktop:{
        enabled:true,auto:true,touch:true,mouse:true,edge:'contained',loop:true,snap:true,ticker:true,tickerSpeed:250,pauseHover:true,reverseTicker
      }}}]);
    },reverseTicker);
    const x=()=>page.locator('main').evaluate(el=>el.scrollLeft);
    const pause=async()=>{await page.waitForTimeout(100);const pos=await x();await page.waitForTimeout(170);assert.equal(await x(),pos)};
    for(const back of [false,true]){
      await mount(back);
      assert.equal(await page.locator('[data-tk-snap]').count(),0);
      await page.waitForTimeout(150);
      // Sample in-page so a slow automation round trip cannot skip a wrap.
      const values=await page.evaluate(()=>new Promise(resolve=>{
        const el=document.querySelector('main'), samples=[];
        function frame(now){
          samples.push(el.scrollLeft);
          if(now-start>=1200)resolve(samples);
          else requestAnimationFrame(frame);
        }
        const start=performance.now();
        requestAnimationFrame(frame);
      }));
      const delta=values.slice(1).map((v,i)=>(v-values[i])*(back?-1:1));
      assert.ok(delta.some(d=>d<-100),values.join());
      assert.ok(delta.every(d=>d>=0||d<-100),values.join());
      await page.locator('main').hover();await pause();
      await page.locator('button').click();await pause();
      await page.locator('button').click();
      await page.emulateMedia({reducedMotion:'reduce'});await pause();
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.evaluate(()=>TVKitSliders.reset());
      assert.equal(await page.locator('[data-tk-copy]').count(),0);
    }
    const linked=async ticker=>{
      await page.evaluate(ticker=>{
        document.body.style.height='2000px';
        document.querySelector('main').style.cssText+=';position:sticky;top:0';
        TVKitSliders.apply([{selector:'main',name:'Test',id:'test',rules:{desktop:{
          enabled:true,auto:true,touch:true,loop:true,ticker,tickerSpeed:100,followScroll:true,scrubTicker:true,scrubRatio:0.5
        }}}]);
      },ticker);
      await page.waitForTimeout(120);
    };
    const scroll=async y=>{await page.evaluate(y=>scrollTo(0,y),y);await page.waitForTimeout(120)};
    await linked(false);
    await scroll(100);assert.equal(await x(),250);await pause();
    await scroll(40);assert.equal(await x(),220);
    await scroll(500);assert.equal(await x(),250);
    await linked(true);
    const movement=async()=>{const a=await x();await page.waitForTimeout(220);return ((await x())-a+300)%200-100};
    await scroll(400);assert.ok(await movement()<0);
    await scroll(500);assert.ok(await movement()>0);
    await page.evaluate(()=>TVKitSliders.reset());
    assert.deepEqual(errors,[]);
    console.log('Ticker checks passed');
  }finally{await browser.close()}
})();
