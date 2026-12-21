const {chromium,webkit,devices}=require('playwright');
const safari=process.argv.includes('--webkit');
const assert=require('node:assert/strict');
const base='tinkerkit/assets/';
(async()=>{
  const browser=await (safari?webkit:chromium).launch();
  try{
    const page=await browser.newPage({...(safari?devices['iPhone 13']:{}),viewport:{width:400,height:700},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const markup=`<style>body{margin:0}section{padding:0 24px}main{display:grid;grid-template-columns:repeat(4,1fr);gap:16px;width:100%;align-items:stretch}article{min-height:110px}article:first-child{min-height:150px}</style>
      <section><main class="cards">${'<article><a href="#bad">Card</a></article>'.repeat(4)}</main></section>
      <button data-slider-prev="products">Prev</button><span data-slider-next="products">Next</span><div data-slider-dots="products"></div>`;
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1">'+markup);
    const settings={id:'products',name:'Products',selector:'.cards',rules:{
      desktop:{enabled:false},tablet:{enabled:true,count:2.5,edge:'contained',snap:false,mouse:true,touch:true},
      landscape:{enabled:true,count:1.5,edge:'right',snap:true,mouse:true,touch:true},
      portrait:{enabled:true,count:1.2,edge:'both',snap:true,mouse:true,touch:true,dots:true}
    }};
    await page.evaluate(config=>window.TVKitSliderConfig=[config],settings);
    await page.addStyleTag({path:base+'sliders.css'});
    await page.addScriptTag({path:'tinkerkit/vendor/gsap/gsap.min.js'});
    await page.addScriptTag({path:base+'sliders.js'});
    await page.addStyleTag({content:'main.test article{height:240px}'});
    await page.evaluate(config=>{
      document.querySelector('main').classList.add('test');
      Object.assign(config.rules.portrait,{count:1.5,inactive:true,inactiveFrom:'height: 170px\nopacity: 0.5',inactiveDuration:0.2});
      TVKitSliders.apply([config]);
    },settings);
    const styles=()=>page.locator('article').evaluateAll(rows=>rows.map(el=>[el.offsetHeight,el.style.opacity]));
    assert.deepEqual(await styles(),[[240,''],[170,'0.5'],[170,'0.5'],[170,'0.5']]);
    await page.click('[data-slider-next]');
    await page.waitForSelector('article:nth-child(2)[data-slide-active]');
    assert.deepEqual((await styles()).slice(0,2),[[170,'0.5'],[240,'']]);
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.click('[data-slider-prev]');
    await page.waitForSelector('article:first-child[data-slide-active]');
    await page.waitForFunction(()=>document.querySelector('article').style.height==='');
    assert.deepEqual((await styles()).slice(0,2),[[240,''],[170,'0.5']]);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.evaluate(()=>{
      window.TVGSAP_CONFIG=[{id:'test',sliderCard:{id:'products',viewport:'portrait'},
        trigger:{type:'manual',selector:'.cards > *'},steps:[
          {method:'from',targets:[{scope:'trigger',selector:'&'}],toVars:{height:'185px',opacity:.35,duration:.15}},
          {method:'from',targets:[{scope:'children',selector:'a'}],toVars:{opacity:.6,duration:.15}}
        ]}];
    });
    await page.addScriptTag({path:base+'runtime.js'});
    await page.evaluate(config=>{
      Object.assign(config.rules.portrait,{inactive:true,inactiveFrom:'opacity: 0.1',count:1.5});
      TVKitSliders.apply([config]);
    },settings);
    await page.waitForFunction(()=>document.querySelector('article:nth-child(2)').style.opacity==='0.35',{},{timeout:2500});
    assert.equal((await styles())[1][0],185);
    await page.click('[data-slider-next]');
    await page.waitForSelector('article:nth-child(2)[data-slide-active]');
    assert.equal((await styles())[0][1],'0.35');
    assert.equal((await styles())[1][0],240);
    assert.equal(await page.locator('article:first-child a').evaluate(el=>el.style.opacity),'0.6');
    await page.click('[data-slider-prev]');
    await page.waitForSelector('article:first-child[data-slide-active]');
    await page.evaluate(config=>{
      TVKitSliders.reset();
      document.querySelector('main').classList.remove('test');
      TVKitSliders.apply([config]);
    },settings);
    assert.equal(await page.locator('article[style*="height:"]').count(),0);
    const metrics=()=>page.evaluate(()=>{
      const el=document.querySelector('main'), box=el.getBoundingClientRect(),cards=[...el.children].map(c=>c.getBoundingClientRect());
      return {left:box.left,right:box.right,x:cards[0].left,width:cards[0].width,heights:cards.map(c=>c.height),
        peek:(innerWidth-24-cards[1].left)/cards[1].width,offset:el.scrollLeft,doc:document.documentElement.scrollWidth,
        snap:getComputedStyle(el).scrollSnapType,display:getComputedStyle(el).display};
    });
    const near=(n,v)=>assert.ok(Math.abs(n-v)<0.1,n+' != '+v);
    let m=await metrics();
    near(m.x,24);near(m.peek,0.2);near(m.left,0);near(m.right,400);near(m.doc,400);
    assert.deepEqual(m.heights,[150,150,150,150]);
    assert.equal(await page.locator('[data-tk-dot]').count(),4);
    {
      // A native scroll can cancel the pointer stream. JS must never take over the rail.
      const state=await page.evaluate(()=>{
        const el=document.querySelector('main');
        const send=(type,x)=>el.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerId:5,
          pointerType:'touch',isPrimary:true,clientX:x,clientY:60}));
        send('pointerdown',200);
        send('pointermove',182);
        const result={drag:el.hasAttribute('data-tk-drag'),action:getComputedStyle(el).touchAction,
          snap:getComputedStyle(el).scrollSnapType,stop:getComputedStyle(el.firstElementChild).scrollSnapStop};
        send('pointercancel',182);
        return result;
      });
      assert.equal(state.drag,false);
      assert.match(state.action,/pan-x|auto|manipulation/);
      assert.equal(state.snap,'x mandatory');
      assert.equal(state.stop,'always');
    }
    const track=page.locator('main');
    const previous=page.getByText('Prev');
    assert.equal(await previous.getAttribute('aria-disabled'),'true');
    await page.addStyleTag({content:`
      .bricks-lazy-hidden{background-image:none!important;opacity:0}
      @media(min-width:350px){#brxe-card{background-image:linear-gradient(red,blue)}}
      #brxe-card #brxe-text{display:grid;color:rgb(12,34,56)}
      #brxe-card::before{content:"";position:absolute;opacity:0.45}
    `});
    await track.evaluate(el=>{
      const card=el.firstElementChild;
      card.id='brxe-card';card.firstElementChild.id='brxe-text';
      card.classList.add('bricks-lazy-hidden');
      const img=document.createElement('img');
      img.loading='lazy';
      img.dataset.src='data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
      card.append(img);
    });
    const atCard=async index=>{
      await page.waitForFunction(i=>Math.abs(document.querySelector('main').scrollLeft-(4+i)*296)<1,index,{timeout:2500});
    };
    await track.evaluate(el=>[...el.children].forEach((card,i)=>card.dataset.card=i));
    // Simulate mobile Chromium with a horizontally overflowing menu.
    await page.evaluate(s=>{
      window.realWidth=Object.getOwnPropertyDescriptor(window,'innerWidth');
      Object.defineProperty(window,'innerWidth',{value:1112,configurable:true});
      document.body.style.paddingTop='3000px';
      s.rules.portrait.loop=true;
      TVKitSliders.apply([s]);
    },settings);
    await page.waitForTimeout(150);
    assert.equal(await track.locator('[data-tk-copy]').count(),8);
    assert.equal(await track.locator('.bricks-lazy-hidden img[loading="lazy"]:not([src])').count(),3);
    await page.evaluate(()=>{
      Object.defineProperty(window,'innerWidth',window.realWidth);
      document.body.style.paddingTop='';
    });
    await page.waitForSelector('[data-tk-copy] img[src]',{state:'attached'});
    assert.equal(await page.locator('#brxe-card img').getAttribute('loading'),'eager');
    for(const snap of [true,false]){
      await page.evaluate(({s,snap})=>{
        Object.assign(s.rules.portrait,{loop:true,snap});
        TVKitSliders.apply([s]);
      },{s:settings,snap});
      await atCard(0);
      assert.equal(await page.locator('#brxe-card').count(),1);
      assert.equal(await page.locator('#brxe-text').count(),1);
      const firstCopies=track.locator('[data-tk-copy][data-card="0"]');
      assert.equal(await firstCopies.count(),2);
      await page.waitForSelector('[data-tk-copy] img[loading="eager"][src]',{state:'attached'});
      for(const copy of await firstCopies.all()){
        assert.equal(await copy.evaluate(async node=>{
          const img=node.querySelector('img');
          await img.decode();
          return img.loading==='eager'&&img.naturalWidth===1&&getComputedStyle(node).opacity==='1'&&
            getComputedStyle(node,'::before').opacity==='0.45'&&getComputedStyle(node).backgroundImage!=='none'&&getComputedStyle(node.firstElementChild).display==='grid';
        }),true);
      }
      assert.equal(await previous.getAttribute('aria-disabled'),'false');
      assert.equal(await page.locator('[data-tk-dot]').count(),4);
      await previous.click();
      await atCard(3);
      const seam=await track.evaluate(el=>[...el.children].map(c=>[c.dataset.card,c.getBoundingClientRect().left]).filter(([,x])=>x>=0&&x<400));
      assert.deepEqual(seam,[['3',24],['0',320]]);
      assert.equal(await track.evaluate(el=>{
        const original=el.querySelector('[data-card="0"]:not([data-tk-copy]) a');
        const mirror=el.querySelectorAll('[data-tk-copy][data-card="0"] a')[1];
        let hits=0;
        original.addEventListener('click',e=>{e.preventDefault();hits++;},{once:true});
        mirror.click();
        return hits===1&&mirror.tabIndex===-1;
      }),true);
      if(snap){
        await page.emulateMedia({reducedMotion:'no-preference'});
        await track.evaluate(el=>{
          window.trace=[];
          function sample(){
            const closest=[...el.querySelectorAll('[data-card="0"]')].map(c=>c.getBoundingClientRect().left)
              .sort((a,b)=>Math.abs(a-24)-Math.abs(b-24))[0];
            window.trace.push(closest);
            if(window.trace.length<45)requestAnimationFrame(sample);
          }
          sample();
        });
      }
      await page.getByText('Next').click();
      await atCard(0);
      if(snap){
        await page.waitForFunction(()=>window.trace.length===45);
        const trace=await page.evaluate(()=>window.trace);
        assert.ok(trace.every((x,i)=>x>=23&&(!i||x<=trace[i-1]+1)),trace.join(','));
        near(trace.at(-1),24);
        await page.emulateMedia({reducedMotion:'reduce'});
      }
      await track.press('ArrowLeft');await atCard(3);
      await track.press('ArrowRight');await atCard(0);
    }
    await page.evaluate(s=>TVKitSliders.apply([s]),settings);
    assert.equal(await track.locator('article').count(),4);
    assert.equal(await page.locator('[data-tk-slider-styles]').count(),0);
    if(safari){
      await page.getByText('Next').click();
      await page.waitForFunction(()=>Math.abs(document.querySelector('main').scrollLeft-296)<1);
      await page.waitForTimeout(400);
      near((await metrics()).offset,296);
      await page.evaluate(s=>{s.rules.portrait.touch=false;window.TVKitSliders.apply([s]);},settings);
      assert.match(await page.locator('main').evaluate(el=>getComputedStyle(el).touchAction),/^pan-y/);
      assert.deepEqual(errors,[]);
      console.log('WebKit native snap checks passed');
      return;
    }
    await page.getByText('Next').click();
    near((await metrics()).offset,296);
    await page.getByText('Prev').click();
    near((await metrics()).offset,0);
    await page.mouse.move(240,50);await page.mouse.down();await page.mouse.move(50,50,{steps:10});await page.mouse.up();
    await page.waitForTimeout(300);
    near((await metrics()).offset,296);
    await page.locator('main').press('Home');
    near((await metrics()).offset,0);
    const cdp=await page.context().newCDPSession(page);
    const touch=(type,x)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:60}]:[]});
    for(const jsSwipe of [false,true]){
      await page.evaluate(({s,jsSwipe})=>{
        Object.assign(s.rules.portrait,{loop:true,jsSwipe});
        TVKitSliders.apply([s]);
      },{s:settings,jsSwipe});
      await page.mouse.move(100,50);await page.mouse.down();
      await page.mouse.move(200,50,{steps:5});await page.mouse.up();
      await atCard(3);
      await touch('touchStart',300);
      for(const x of [265,220,160,90])await touch('touchMove',x);
      await touch('touchEnd');
      await atCard(0);
      await page.waitForTimeout(100);
      assert.equal(await page.locator('[data-tk-dot][aria-current=true]').getAttribute('aria-label'),'Go to position 1');
    }
    await page.evaluate(s=>TVKitSliders.apply([s]),settings);
    near((await metrics()).offset,0);
    // Separate independent native flicks so Chromium does not combine their momentum.
    await page.waitForTimeout(550);
    near((await metrics()).offset,0);
    await touch('touchStart',300);
    for(const x of [265,220,160,90])await touch('touchMove',x);
    await touch('touchEnd');
    await page.waitForTimeout(900);
    near((await metrics()).offset,296);
    await page.locator('main').press('Home');
    settings.rules.portrait.jsSwipe=true;
    await page.evaluate(s=>window.TVKitSliders.apply([s]),settings);
    assert.equal(await page.locator('[data-tk-manual-swipe]').count(),1);
    await page.emulateMedia({reducedMotion:'no-preference'});
    for(const dir of [1,-1]){
      await touch('touchStart',200);
      for(const dx of [15,35,60,80])await touch('touchMove',200-dir*dx);
      const release=(await metrics()).offset;
      assert.ok(release>50 && release<246);
      await page.evaluate(()=>{
        const track=document.querySelector('main');
        window.samples=[track.scrollLeft];
        track.onpointerup=()=>{
          const sample=()=>{
            window.samples.push(track.scrollLeft);
            if(window.samples.length<60)requestAnimationFrame(sample);
          };
          requestAnimationFrame(sample);
        };
      });
      await touch('touchEnd');
      await page.waitForFunction(()=>window.samples.length===60);
      const samples=await page.evaluate(()=>window.samples);
      assert.ok(samples.every((x,i)=>!i || dir*(x-samples[i-1])>=-1),samples.join(','));
      near(samples.at(-1),dir===1?296:0);
    }
    // Replay two gestures in one frame so the second starts before the first settles.
    const gestures=async paths=>{
      await page.evaluate(paths=>{
        const track=document.querySelector('main');
        track.onpointerup=null;
        for(const path of paths){
          const send=(type,[dx,dy=0])=>track.dispatchEvent(new PointerEvent(type,{
            bubbles:true,pointerId:42,pointerType:'touch',isPrimary:true,clientX:200-dx,clientY:60+dy
          }));
          send('pointerdown',[0]);
          for(const point of path.slice(0,-1))send('pointermove',point);
          send('pointerup',path.at(-1));
        }
      },paths);
      await page.waitForFunction(()=>!document.querySelector('main').hasAttribute('data-tk-drag'));
      return (await metrics()).offset;
    };
    near(await gestures([[[60],[60]],[[60],[60]]]),592);
    near(await gestures([[[-10],[-55]]]),296);
    near(await gestures([[[-7,9],[-55,12],[-60,12]]]),0);
    near(await gestures([[[8,30],[12,70]]]),0);
    near(await gestures([[[70],[70]],[[-50],[-50]]]),0);
    for(const [dir,expected] of [[1,592],[1,816],[-1,296],[-1,0]]){
      for(let i=0;i<2;i++){
        await touch('touchStart',200);
        for(const dx of [18,35,60])await touch('touchMove',200-dir*dx);
        await touch('touchEnd');
      }
      await page.waitForFunction(()=>!document.querySelector('main').hasAttribute('data-tk-drag'));
      near((await metrics()).offset,expected);
    }
    await page.emulateMedia({reducedMotion:'reduce'});
    await touch('touchStart',370);
    for(const x of [330,260,150,80,15])await touch('touchMove',x);
    await touch('touchEnd');await page.waitForTimeout(800);
    near((await metrics()).offset,296);
    await page.evaluate(()=>document.querySelector('main').insertAdjacentHTML('beforeend','<article>New</article>'));
    await page.waitForSelector('article:nth-child(5)[data-tk-slide]');
    assert.equal(await page.locator('[data-tk-dot]').count(),5);
    for(const w of [600,800,1200]) {
      await page.setViewportSize({width:w,height:700});await page.waitForTimeout(120);
      await page.evaluate(()=>document.querySelector('main').scrollLeft=0);
      m=await metrics();near(m.doc,w);near(m.left,24);
      if(w===600){near(m.peek,0.5);near(m.right,600);}
      if(w===800){near(m.width,(800-48-32)/2.5);assert.equal(m.snap,'none');near(m.right,776);}
      if(w===1200){assert.equal(m.display,'grid');assert.equal(await page.locator('[data-tk-slide]').count(),0);}
    }
    await page.setViewportSize({width:400,height:700});
    await page.evaluate(s=>{s.rules.portrait.edge='left';window.TVKitSliders.apply([s]);},settings);
    m=await metrics();near(m.left,0);near(m.right,376);
    await page.evaluate(()=>window.TVKitSliders.reset());
    assert.equal((await metrics()).display,'grid');
    // A non-looping rail should load even the last card before the first swipe.
    await page.evaluate(s=>{
      document.body.style.paddingTop='3000px';
      document.querySelector('main').innerHTML='<article class="bricks-lazy-hidden"><img loading="lazy" data-src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="></article>'.repeat(10);
      s.rules.portrait.loop=false;
      TVKitSliders.apply([s]);
    },settings);
    await page.waitForTimeout(150);
    assert.equal(await track.locator('.bricks-lazy-hidden img:not([src])').count(),10);
    await page.evaluate(()=>scrollTo(0,2500));
    await page.waitForSelector('article:last-child img[src]',{state:'attached',timeout:2000});
    assert.equal(await track.locator('.bricks-lazy-hidden').count(),0);
    assert.equal(await track.locator('img[loading="eager"][src]').count(),10);
    assert.equal(await track.evaluate(el=>el.scrollLeft),0);
    assert.deepEqual(errors,[]);
    console.log('Responsive slider checks passed');
  }finally{await browser.close();}
})();
