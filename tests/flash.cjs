const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const {chromium}=require('playwright');
const step=(selector,method,toVars,position=0,fromVars={})=>({method,targets:[{scope:'document',selector}],position,toVars,fromVars});
const config=(id,type,steps)=>({id,trigger:{type},flashMode:'initial',steps});
const entries=[
  config('heading','load',[step('#title','from',{x:40,duration:.5})]),
  config('overlay','pageEntrance',[
    step('#overlay','set',{display:'flex'}),
    step('#overlay','fromTo',{yPercent:-100,duration:1},0,{yPercent:0}),
    step('#overlay','set',{display:'none'},'>')
  ]),
  {...config('mobile','load',[step('#badge','set',{opacity:.2})]),condition:'mobileDown'},
  {id:'legacy',trigger:{type:'load',selector:'#legacy'},preventFouc:true,steps:[]},
  {...config('hide','pageEntrance',[]),flashMode:'hide',foucSelector:'#logo'},
  config('none','load',[step('#plain','to',{opacity:0,duration:.5})]),
  {...config('off','load',[step('#off','from',{x:55})]),flashMode:'none'}
];
const settings={enabled:true,screen:'all',motion:true,direct:false,start:'progress',progress:50};
const head=execFileSync('php',['-r',`
define("ABSPATH", "/");
require "tinkerkit/includes/flash.php";
function wp_json_encode($v,$flags){return json_encode($v,$flags);}
[$entries,$page]=json_decode(stream_get_contents(STDIN),true);
$guards=[];
foreach($entries as $c){$guard=TinkerValley\\Kit\\flash_guard($c);if($guard)$guards[]=$guard;}
TinkerValley\\Kit\\print_flash_guards($guards,$page);
`],{input:JSON.stringify([entries,settings]),encoding:'utf8'});
(async()=>{
  const b=await chromium.launch(process.env.TK_BROWSER?{channel:process.env.TK_BROWSER}:{});
  try{
    const p=await b.newPage();
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const visit=async(incoming,reduce=false)=>{
      await p.emulateMedia({reducedMotion:reduce?'reduce':'no-preference'});
      await p.route('https://site.test/',route=>route.fulfill({contentType:'text/html',body:`
        <head><script>sessionStorage.clear();if(${incoming})sessionStorage.setItem('tk:page-entrance',JSON.stringify({url:location.href,time:Date.now()}));</script>
        ${head}<style>#overlay{display:none}</style></head>
        <body><div id="overlay"></div><div id="title">Headline</div><div id="badge"></div>
        <div id="legacy"></div><div id="plain"></div><div id="logo"></div><div id="off"></div></body>`}));
      await p.goto('https://site.test/');
    };
    const state=()=>p.evaluate(()=>{
      const css=id=>getComputedStyle(document.getElementById(id));
      return [css('overlay').display,new DOMMatrix(css('title').transform==='none'?'':css('title').transform).m41,
        css('legacy').visibility,css('logo').visibility,css('plain').opacity,css('off').transform,css('badge').opacity];
    });
    await visit(false);
    assert.deepEqual(await state(),['none',40,'hidden','visible','1','none','1']);
    await visit(true,true);
    assert.deepEqual(await state(),['none',0,'visible','visible','1','none','1']);
    await visit(true);
    assert.deepEqual(await state(),['flex',40,'hidden','hidden','1','none','1']);
    await p.evaluate(([items,page])=>{
      window.TVGSAP_CONFIG=items;window.TVKitTransitions=page;window.tkModules={runtime:true};
      document.addEventListener('tv-gsap:ready',()=>{
        window.group=gsap.globalTimeline.getChildren(false).find(t=>t.duration()===1);
        group.pause();
      });
    },[entries,settings]);
    const files=process.env.TK_BUNDLE?['assets/dist/tinkerkit-gsap.min.js','assets/dist/tinkerkit.min.js']:['vendor/gsap/gsap.min.js','assets/runtime.js'];
    for(const f of files)await p.addScriptTag({path:'tinkerkit/'+f});
    assert.deepEqual((await state()).slice(0,4),['flex',40,'visible','visible']);
    await p.evaluate(()=>{group.totalProgress(.5);});
    await p.waitForFunction(()=>TVGSAP.get('heading').progress()===1,null,{timeout:2500});
    await p.evaluate(()=>{group.totalProgress(1);});
    assert.deepEqual((await state()).slice(0,2),['none',0]);
    await p.setViewportSize({width:380,height:760});
    await visit(true);
    assert.equal((await state())[6],'0.2');
    await p.waitForFunction(()=>!document.getElementById('tk-flash-styles'),null,{timeout:5500});
    assert.deepEqual((await state()).slice(0,4),['none',0,'visible','visible']);
    assert.deepEqual(errors,[]);
    console.log('First paint, handoff, progress, breakpoints and timeout passed');
  }finally{await b.close();}
})();
