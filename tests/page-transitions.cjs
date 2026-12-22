const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
  const browser=await chromium.launch(process.env.TK_BROWSER?{channel:process.env.TK_BROWSER}:{});
  try{
    const p=await browser.newPage();
    p.setDefaultTimeout(3500);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const base='https://site.test';
    await p.route(base+'/**',route=>{
      const path=new URL(route.request().url()).pathname;
      const files=process.env.TK_BUNDLE?['assets/dist/tinkerkit-gsap.min.js','assets/dist/tinkerkit.min.js']:['vendor/gsap/gsap.min.js','assets/runtime.js'];
      if(path.endsWith('.js'))return route.fulfill({contentType:'application/javascript',body:fs.readFileSync('tinkerkit/'+files[path==='/gsap.js'?0:1])});
      const settings={enabled:true,links:'a[href]',exclude:'.skip',screen:'all',motion:true,start:'progress',progress:50,direct:path==='/direct'};
      const make=(id,type,duration,start,delay=0)=>({id,trigger:{type,start},timeline:{delay},steps:[{method:type==='pageExit'?'to':'from',targets:['#'+id],toVars:{duration,opacity:0,ease:'none'}}]});
      const entries=[make('out','pageExit',.3),make('enter','pageEntrance',1),make('short','pageEntrance',.3),
        make('hero','load',.2),make('delayed','load',.2,undefined,.15),make('first','load',.2,'immediate'),
        make('last','load',.2,'complete'),{...make('custom','load',.2),trigger:{type:'load',start:'progress',progress:25}},
        {...make('motion','load',.2),respectReducedMotion:false}];
      if(path==='/unfiled')entries.length=0;
      route.fulfill({contentType:'text/html',body:`<a href="/two">Go</a><a href="/other" class="skip">Skip</a><a href="#hero">Hash</a>
        ${entries.filter(e=>path!=='/missing'||e.trigger.type!=='pageEntrance').map(e=>'<div id="'+e.id+'">test</div>').join('')}
        <script>window.TVKitTransitions=${JSON.stringify(settings)};window.TVGSAP_CONFIG=${JSON.stringify(entries)}</script>
        <script>window.tkModules={runtime:true}</script><script src="/gsap.js"></script><script src="/runtime.js"></script>
        <script>document.addEventListener('tv-gsap:ready',()=>{
          window.entrance=gsap.globalTimeline.getChildren(false).find(t=>t.duration()===1);
          entrance?.pause();
        });</script>`});
    });
    const ready=()=>p.waitForFunction(()=>!!window.TVGSAP?.get('hero'));
    const playing=()=>p.evaluate(()=>['first','custom','hero','delayed','last'].map(id=>!TVGSAP.get(id).paused()));
    await p.goto(base+'/one');await ready();
    assert.equal(await p.evaluate(()=>TVGSAP.get('hero').paused()),false);
    await p.click('a[href="#hero"]');
    await p.waitForURL(base+'/one#hero');
    await p.click('a[href="/two"]');
    await p.waitForTimeout(90);
    assert.equal(p.url(),base+'/one#hero');
    await p.waitForURL(base+'/two');await ready();
    await p.evaluate(()=>{entrance.totalProgress(.49);});
    assert.deepEqual(await playing(),[true,true,false,false,false]);
    await p.evaluate(()=>{entrance.totalProgress(.50);});
    assert.deepEqual(await playing(),[true,true,true,false,false]);
    await p.waitForFunction(()=>TVGSAP.get('delayed').time()>0);
    await p.evaluate(()=>{entrance.totalProgress(1);});
    assert.deepEqual(await playing(),[true,true,true,true,true]);
    await p.goBack();await ready();
    assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('#out')).opacity),'1');
    await p.click('.skip');await p.waitForURL(base+'/other');await ready();
    assert.equal(await p.evaluate(()=>document.querySelector('#enter').style.opacity),'');
    await p.goto(base+'/direct');await ready();
    assert.equal(await p.evaluate(()=>TVGSAP.get('hero').paused()),true);
    await p.evaluate(()=>sessionStorage.setItem('tk:page-entrance',JSON.stringify({url:location.origin+'/missing',time:Date.now()})));
    await p.goto(base+'/missing');await ready();
    assert.equal(await p.evaluate(()=>TVGSAP.get('hero').paused()),false);
    await p.goto(base+'/unfiled');
    await p.click('a[href="/two"]');await p.waitForURL(base+'/two');await ready();
    assert.equal(await p.evaluate(()=>TVGSAP.get('hero').paused()),true);
    await p.emulateMedia({reducedMotion:'reduce'});
    await p.goto(base+'/direct');
    await p.waitForFunction(()=>window.TVGSAP?.get('motion')?.time()>0);
    assert.equal(await p.evaluate(()=>document.querySelector('#enter').style.opacity),'');
    assert.deepEqual(errors,[]);
    console.log('Navigation, entrance timing and fallback checks passed');
  }finally{await browser.close();}
})();
