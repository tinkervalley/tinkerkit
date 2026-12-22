const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch(process.env.TK_BROWSER?{channel:process.env.TK_BROWSER}:{});
  try{
    const p=await browser.newPage({viewport:{width:800,height:600},hasTouch:true});
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const files=process.env.TK_BUNDLE?['assets/dist/tinkerkit-gsap.min.js','assets/dist/tinkerkit.min.js']:['vendor/gsap/gsap.min.js','assets/runtime.js'];
    const step=(id,origin,method='to')=>({position:0,method,targets:['#'+id],toVars:{transformOrigin:origin,opacity:.8,duration:.2},fromVars:{opacity:0}});
    const configs=[
      {id:'card',trigger:{type:'click',selector:'.card',clickRestart:true},steps:[
        step('point','click'),step('button','clickCenter','from'),step('trigger','triggerCenter','fromTo'),step('css','20% 80%')]},
      {id:'exit',trigger:{type:'pageExit'},steps:[step('out','click')]},
      {id:'enter',trigger:{type:'pageEntrance'},steps:[step('in','previousClick','from')]},
      {id:'load',trigger:{type:'load'},steps:[step('load','previousClick','set')]}
    ];
    configs[0].steps[0].toVars.scale=1.4;
    configs[2].steps[0].toVars.scale=.85;
    configs[1].steps[0].toVars.scale=1.5;
    await p.route('https://site.test/**',route=>{
      const path=new URL(route.request().url()).pathname;
      if(path.endsWith('.js'))return route.fulfill({contentType:'application/javascript',body:fs.readFileSync('tinkerkit/'+files[path==='/gsap.js'?0:1])});
      return route.fulfill({contentType:'text/html',body:`<!doctype html><style>
        body{margin:0;height:2200px} .card{position:absolute;left:100px;top:600px;width:400px;height:200px}
        button{position:absolute;top:20px;left:30px;width:100px;height:60px;padding:0;border:none}
        span{display:block;width:25px;height:60px}div{position:absolute;left:50px;top:450px;width:200px;height:100px;pointer-events:none}
        a{position:fixed;top:300px;left:200px;width:90px;height:50px}</style>
        <section class="card"><button><span>Go</span></button></section><a href="/two">Next</a>
        ${['point','button','trigger','css','out','in','load'].map(id=>'<div id="'+id+'"></div>').join('')}
        <script>window.tkModules={runtime:true};window.TVGSAP_CONFIG=${JSON.stringify(configs)};
        window.TVKitTransitions={enabled:true,screen:'all',links:'a[href]',start:'immediate'};</script>
        <script src="/gsap.js"></script><script src="/runtime.js"></script>`});
    });
    const origin=id=>p.locator('#'+id).evaluate(el=>getComputedStyle(el).transformOrigin.split(' ').map(parseFloat));
    await p.goto('https://site.test/');
    await p.waitForTimeout(100);
    assert.deepEqual(await origin('load'),[350,-150]);
    await p.evaluate(()=>scrollTo(0,500));
    await p.mouse.click(140,130);await p.waitForTimeout(280);
    assert.deepEqual(await origin('point'),[90,180]);
    assert.deepEqual(await origin('button'),[130,200]);
    assert.deepEqual(await origin('trigger'),[250,250]);
    assert.deepEqual(await origin('css'),[40,80]);
    await p.touchscreen.tap(200,160);await p.waitForTimeout(270);
    assert.deepEqual(await origin('point'),[150,210]);
    await p.locator('button').press('Enter');await p.waitForTimeout(270);
    assert.deepEqual(await origin('point'),[130,200]);
    await p.mouse.click(240,330);
    await p.waitForTimeout(65);
    assert.deepEqual(await origin('out'),[190,380]);
    await p.setViewportSize({width:1000,height:800});
    await p.waitForURL('https://site.test/two');
    await p.waitForTimeout(100);
    assert.deepEqual(await origin('in'),[250,-10]);
    assert.deepEqual(await origin('load'),[250,-10]);
    await p.reload();await p.waitForTimeout(100);
    assert.deepEqual(await origin('load'),[450,-50]);
    assert.deepEqual(errors,[]);
    console.log('Dynamic origin checks passed');
  }finally{await browser.close();}
})();
