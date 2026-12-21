const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch(process.env.TK_BROWSER?{channel:process.env.TK_BROWSER}:{});
  try{
    const page=await browser.newPage({viewport:{width:390,height:700}});
    await page.setContent(`<style>
      body{margin:0;height:2000px}
      section{margin-top:200px;height:400px;background:linear-gradient(red 50%,blue 50%) center/cover no-repeat fixed}
      section::before{content:"";position:absolute;inset:0;background:rgba(0,0,0,.4)}
      section.other{background-image:linear-gradient(lime,lime)}
    </style><section>Content</section>`);
    await page.addStyleTag({path:'tinkerkit/assets/effects.css'});
    await page.addScriptTag({path:'tinkerkit/assets/effects.js'});
    await page.evaluate(()=>{
      const rule={...TVKitEffects.defaults('sticky'),selector:'section'};
      TVKitEffects.apply([rule,rule]);
    });
    assert.equal(await page.locator('[data-tke-layer]').count(),1);
    const pixels=async()=>{
      const png=await page.screenshot();
      return page.evaluate(async data=>{
        const img=new Image();
        img.src='data:image/png;base64,'+data;
        await img.decode();
        const ctx=document.createElement('canvas').getContext('2d');
        ctx.canvas.height=700;
        ctx.drawImage(img,0,0);
        return [100,300,400,550].map(y=>Array.from(ctx.getImageData(100,y,1,1).data).slice(0,3));
      },png.toString('base64'));
    };
    const white=[255,255,255],red=[153,0,0],blue=[0,0,153];
    assert.deepEqual(await pixels(),[white,red,blue,blue]);
    await page.evaluate(()=>scrollTo(0,150));
    assert.deepEqual(await pixels(),[red,red,blue,white]);
    await page.addStyleTag({content:'@media(max-width:767px){section{background-position:25% 75%}}'});
    const layer=page.locator('[data-tke-layer="fixed"]');
    assert.equal(await layer.getAttribute('data-tke-height'),'lvh');
    assert.equal(await layer.evaluate(el=>getComputedStyle(el,'::before').backgroundPosition),'25% 75%');
    await page.evaluate(()=>TVKitEffects.apply([{...TVKitEffects.defaults('sticky'),selector:'section',viewportHeight:'svh'}]));
    assert.equal(await layer.getAttribute('data-tke-height'),'svh');
    assert.equal(await layer.evaluate(el=>getComputedStyle(el,'::before').height),'700px');
    assert.deepEqual(await pixels(),[red,red,blue,white]);
    await page.locator('section').evaluate(el=>el.classList.add('other'));
    await page.waitForFunction(()=>document.querySelector('[data-tke-layer]').style.cssText.includes('0, 255, 0'));
    assert.deepEqual((await pixels())[1],[0,153,0]);
    await page.setViewportSize({width:1100,height:700});
    await page.waitForSelector('[data-tke-host]',{state:'detached'});
    assert.equal(await page.locator('[data-tke-layer]').count(),0);
    assert.equal(await page.locator('section').evaluate(el=>getComputedStyle(el).backgroundAttachment),'fixed');
    await page.setViewportSize({width:390,height:700});
    await page.waitForSelector('[data-tke-fixed]');
    await page.evaluate(()=>TVKitEffects.reset());
    assert.equal(await page.locator('[data-tke-layer],[data-tke-fixed],[data-tke-host]').count(),0);
    console.log('Fixed image, clipping, overlay, responsive changes and teardown passed');
  }finally{await browser.close();}
})();
