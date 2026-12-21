const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch(process.env.TK_BROWSER?{channel:process.env.TK_BROWSER}:{});
  try{
    const page=await browser.newPage({viewport:{width:1200,height:800}});
    await page.setContent('<style>body{margin:0;height:3000px;padding-top:180px}article{height:260px;background:#eee}</style><section>'+ '<article>Card</article>'.repeat(5)+'</section>');
    await page.addStyleTag({path:'tinkerkit/assets/sliders.css'});
    await page.addScriptTag({path:'tinkerkit/vendor/gsap/gsap.min.js'});
    await page.addScriptTag({path:'tinkerkit/assets/sliders.js'});
    for(const snap of [true,false]){
      await page.evaluate(snap=>{
        window.scrollTo(0,0);
        TVKitSliders.apply([{id:'cards',selector:'section',rules:{desktop:{enabled:true,count:2.5,snap,mouse:true,touch:true,edge:'contained'}}}]);
        gsap.from('article',{y:140,opacity:0,duration:1,paused:true,ease:'none'}).progress(.25);
      },snap);
      await page.waitForFunction(()=>document.querySelector('section').scrollHeight>document.querySelector('section').clientHeight);
      await page.mouse.move(165,370);
      await page.mouse.wheel(0,65);
      await page.waitForFunction(()=>scrollY>0||document.querySelector('section').scrollTop>0);
      const [outer,inner]=await page.evaluate(()=>[scrollY,document.querySelector('section').scrollTop]);
      console.log({snap,outer,inner});
      assert.equal(inner,0);
      assert.ok(outer>0);
      await page.mouse.wheel(380,0);
      await page.waitForFunction(()=>document.querySelector('section').scrollLeft>0,null,{timeout:2000});
      await page.evaluate(()=>{gsap.set('article',{clearProps:'all'});TVKitSliders.apply([]);});
    }
  }finally{await browser.close();}
})();
