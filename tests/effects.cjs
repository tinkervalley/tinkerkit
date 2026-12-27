const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch();
  try{
    const page=await browser.newPage({viewport:{width:1080,height:700}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent('<style>.box{width:420px;height:220px;--brand:#3366aa}.cta{display:inline-flex;border-radius:22px;padding:20px;background:black;color:white}</style><div class="box"><a class="cta" href="#test">Go <i>→</i></a></div>');
    await page.addStyleTag({path:'tinkerkit/assets/effects.css'});
    await page.addScriptTag({path:'tinkerkit/assets/effects.js'});
    const set=(kind,effect)=>page.evaluate(([kind,effect])=>{
      const r={...TVKitEffects.defaults(kind),selector:kind==='buttons'?'.cta':'.box',effect,color:'var(--brand)'};
      TVKitEffects.apply([r],e=>{throw Error(e)});
    },[kind,effect]);
    const types=await page.evaluate(()=>TVKitEffects.types);
    await page.evaluate(()=>{
      document.body.insertAdjacentHTML('beforeend','<section id="grid" style="display:grid;width:310px;grid-template-columns:repeat(3,1fr);gap:5px;grid-auto-rows:50px"><div style="display:grid;grid-column:span 2;grid-template-columns:subgrid"><i></i><i></i></div><div></div><div></div><div></div></section>');
      window.gridRule={...TVKitEffects.defaults('borders'),effect:'grid',selector:'#grid'};
      TVKitEffects.apply([gridRule]);
    });
    const lines=page.locator('#grid path');
    assert.equal((await lines.getAttribute('d')).split('M').length-1,5);
    await page.evaluate(()=>TVKitEffects.apply([{...gridRule,axes:'vertical',subgrids:false}]));
    assert.equal((await lines.getAttribute('d')).split('M').length-1,2);
    await page.evaluate(()=>document.querySelector('#grid').style.width='410px');
    await page.waitForFunction(()=>!document.querySelector('#grid path').getAttribute('d').includes('102.5'));
    await page.evaluate(()=>TVKitEffects.apply([{...gridRule,axes:'horizontal',edges:'outer'}]));
    assert.equal((await lines.getAttribute('d')).split('M').length-1,2);
    await page.evaluate(()=>{TVKitEffects.reset();document.querySelector('#grid').remove();});
    await page.evaluate(()=>{
      const box=document.querySelector('.box');
      box.style.backgroundImage='url("data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=")';
      box.style.backgroundSize='cover';
      TVKitEffects.apply([{...TVKitEffects.defaults('borders'),selector:'.box',follow:true,hoverOnly:true}]);
    });
    const border=page.locator('[data-tke-layer="border"]');
    assert.equal(await border.evaluate(el=>el.style.opacity),'0');
    await page.mouse.move(80,90);
    assert.equal(await border.evaluate(el=>el.style.opacity),'0.75');
    assert.equal(await border.evaluate(el=>el.firstChild.firstChild.style.maskSize),'cover');
    assert.match(await border.evaluate(el=>el.firstChild.style.animation),/tk-breathe/);
    await page.mouse.move(800,600);
    assert.equal(await border.evaluate(el=>el.style.opacity),'0');
    await page.evaluate(()=>TVKitEffects.reset());
    assert.equal(await border.count(),0);
    for(const effect of Object.keys(types.backgrounds)){
      if(['shader','drafting','grainWaves',...await page.evaluate(()=>TVKitEffects.textures)].includes(effect) && !await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl'))){console.log('WebGL unavailable');continue;}
      await set('backgrounds',effect);
      if(effect==='drafting'){
        assert.equal(await page.locator('canvas').evaluate(c=>c.style.opacity),'0');
        await page.mouse.move(200,100);
        await page.waitForFunction(()=>document.querySelector('canvas').style.opacity==='1');
      }
      await page.waitForFunction(()=>document.querySelector('canvas')?.width>0 && document.querySelector('canvas').width!==300);
      await page.waitForTimeout(150);
      assert.ok(await page.locator('canvas').evaluate(c=>{
        const out=document.createElement('canvas').getContext('2d');
        out.drawImage(c,0,0,120,80);
        return out.getImageData(0,0,120,80).data.some(n=>n!==0);
      }),effect);
    }
    for(const effect of ['mesh','shader']){
      if(effect==='shader'&&!await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl')))continue;
      await page.mouse.move(550,400);
      await page.evaluate(effect=>TVKitEffects.apply([{...TVKitEffects.defaults('backgrounds'),effect,selector:'.box',hideOnLeave:true}]),effect);
      await page.mouse.move(100,100);
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('canvas')).opacity==='1');
      await page.mouse.move(550,400);
      await page.waitForFunction(()=>getComputedStyle(document.querySelector('canvas')).opacity==='0');
    }
    if(await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl'))){
      await page.evaluate(()=>TVKitEffects.apply([{...TVKitEffects.defaults('backgrounds'),selector:'.box',
        effect:'drafting',trigger:'always',gridParams:{u_radius:60}}]));
      await page.waitForFunction(()=>{
        const canvas=document.querySelector('canvas');
        const gl=canvas.getContext('webgl'),pixel=new Uint8Array(4);
        gl.readPixels(14,110,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
        return pixel[3]>0;
      },null,{timeout:3000});
      const presets=await page.evaluate(()=>TVKitEffects.textures.flatMap(effect=>
        effect==='dotField'?TVKitEffects.dotModes.map(dotMode=>({effect,dotMode})):[{effect}]));
      for(const preset of presets){
        await page.evaluate(preset=>{
          const box=document.querySelector('.box');
          box.style.setProperty('--tint','#ff0000');
          const tint='var(--tint)';
          TVKitEffects.apply([{...TVKitEffects.defaults('backgrounds'),...preset,
            selector:'.box',color:tint,accent:tint,trigger:'ambient',
            ...(preset.effect==='edgeGlow'?{palette:[tint,tint]}:{})}],e=>{throw Error(e)});
          window.hasInk=channel=>{
            const c=box.querySelector('canvas');
            if(!c||c.width!==420)return false;
            const gl=c.getContext('webgl');
            const pixels=new Uint8Array(c.width*c.height*4);
            gl.readPixels(0,0,c.width,c.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
            let clear=false,ink=false;
            for(let i=0;i<pixels.length;i+=4){
              if(pixels[i+3]===0)clear=true;
              if(pixels[i+channel]>10&&pixels[i+2-channel]===0)ink=true;
              if(clear&&ink)return true;
            }
            return false;
          };
        },preset);
        await page.waitForFunction(()=>hasInk(0),null,{timeout:3000});
        await page.evaluate(()=>document.querySelector('.box').style.setProperty('--tint','#0000ff'));
        await page.waitForFunction(()=>hasInk(2),null,{timeout:3000});
      }
      console.log('Transparent texture presets and live colours passed');
      await page.evaluate(()=>{
        document.documentElement.style.cssText='--ink:#ff0000;--mark:#00ff00';
        TVKitEffects.apply([{...TVKitEffects.defaults('backgrounds'),selector:'.box',effect:'drafting',hideOnLeave:false,gridParams:{u_ink:'var(--ink)',u_mark:'var(--mark)'}}]);
        window.sample=()=>{
          const gl=document.querySelector('canvas').getContext('webgl');
          const data=new Uint8Array(4);
          return [210,224].map(x=>{
            gl.readPixels(x,110,1,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
            return data.indexOf(Math.max(...data.slice(0,3)));
          }).join();
        };
      });
      await page.waitForFunction(()=>sample()==='1,0',null,{timeout:4000});
      await page.evaluate(()=>document.documentElement.style.cssText='--ink:#00ff00;--mark:#0000ff');
      await page.waitForFunction(()=>sample()==='2,1',null,{timeout:4000});
      console.log('Live grid and crosshair colours passed');
      await page.evaluate(()=>{
        const palette=Array(32).fill('var(--ink)');
        TVKitEffects.apply([{...TVKitEffects.defaults('backgrounds'),selector:'.box',effect:'grainWaves',palette,waveParams:{u_grain:0}}]);
      });
      await page.waitForFunction(()=>sample()==='1,1',null,{timeout:4000});
      await page.evaluate(()=>document.documentElement.style.setProperty('--ink','#0000ff'));
      await page.waitForFunction(()=>sample()==='2,2',null,{timeout:4000});
      console.log('Live 32-stop wave palette passed');
      await page.evaluate(()=>{
        window.wave={...TVKitEffects.defaults('backgrounds'),selector:'.box',effect:'grainWaves',
          palette:['#ff0000','#00ff00','#0000ff'],stopPositions:[0,5,100],
          waveParams:{u_grain:0,u_height:0},speed:0};
        TVKitEffects.apply([wave]);
      });
      await page.waitForFunction(()=>sample()==='2,2',null,{timeout:4000});
      await page.evaluate(()=>{wave.stopPositions[1]=80;});
      await page.waitForFunction(()=>sample()==='1,1',null,{timeout:4000});
      console.log('Live gradient stop movement passed');
      await page.evaluate(()=>{
        wave.palette=['var(--ink)','var(--ink)','var(--ink)'];
        wave.stopOpacity=[25,25,25];
        window.alphaPixel=()=>{
          const gl=document.querySelector('canvas').getContext('webgl'),data=new Uint8Array(4);
          gl.readPixels(210,110,1,1,gl.RGBA,gl.UNSIGNED_BYTE,data);
          return data;
        };
      });
      await page.waitForFunction(()=>Math.abs(alphaPixel()[3]-64)<=1&&alphaPixel()[2]>60,null,{timeout:4000});
      await page.evaluate(()=>document.documentElement.style.setProperty('--ink','#ff0000'));
      await page.waitForFunction(()=>Math.abs(alphaPixel()[3]-64)<=1&&alphaPixel()[0]>60,null,{timeout:4000});
      await page.evaluate(()=>wave.stopOpacity=[0,0,0]);
      await page.waitForFunction(()=>alphaPixel()[3]===0,null,{timeout:4000});
      console.log('Live stop opacity passed');
    }
    const original=await page.locator('.cta').innerHTML();
    await page.evaluate(()=>{window.hits=0;document.querySelector('.cta').addEventListener('click',()=>hits++)});
    for(const effect of Object.keys(types.buttons)){
      await set('buttons',effect);
      if(effect.startsWith('arrow')&&effect!=='arrow')assert.equal(await page.locator('.cta [data-tke-part] svg').count(),2);
      await page.locator('.cta').hover({force:true});
      await page.locator('.cta').click({force:true});
      assert.equal(await page.locator('.cta').getAttribute('href'),'#test');
      assert.equal(await page.locator('.cta').getAttribute('data-tke-button'),effect);
      await page.evaluate(()=>TVKitEffects.reset());
      assert.equal(await page.locator('.cta').innerHTML(),original,effect);
    }
    assert.equal(await page.evaluate(()=>window.hits),Object.keys(types.buttons).length);
    const cta=page.locator('.cta');
    for(const layout of ['inline','inset','attached','detached','overlap','reveal']){
      await page.mouse.move(500,300);
      await page.evaluate(layout=>{
        TVKitEffects.apply([{...TVKitEffects.defaults('buttons'),selector:'.cta',effect:'arrowUp',layout,swap:true,keepInk:true,duration:0,
          svg:'<svg viewBox="0 0 16 16"><path d="M0 0L8 8L0 16Z" onclick="bad()"/><script>bad()</script></svg>'}]);
      },layout);
      const arrow=cta.locator('[data-tke-part]');
      const body=cta.locator('[data-tke-body]');
      assert.equal(await arrow.locator('script,[onclick]').count(),0);
      assert.equal(await arrow.locator('path').count(),2);
      if(layout==='reveal')assert.equal((await arrow.boundingBox()).width,0);
      else assert.ok((await arrow.boundingBox()).x>(await body.boundingBox()).x,layout);
      if(layout==='reveal'){
        await page.keyboard.press('Tab');
        await cta.focus();
        await page.waitForTimeout(50);
        assert.ok((await arrow.boundingBox()).width>0,'keyboard reveal');
      }
      await cta.hover();
      await page.waitForTimeout(65);
      const icon=await arrow.boundingBox();
      assert.ok(icon.width>0 && icon.x<(await body.boundingBox()).x,layout);
      if(layout==='detached'){
        const rect=await body.boundingBox();
        await page.mouse.click(rect.x-4,rect.y+10);
        assert.equal(await page.evaluate(()=>window.hits),Object.keys(types.buttons).length+1);
      }
      await page.evaluate(()=>TVKitEffects.reset());
      assert.equal(await cta.innerHTML(),original);
    }
    await page.evaluate(()=>{
      const r={...TVKitEffects.defaults('backgrounds'),selector:'.box',screen:'desktop'};
      TVKitEffects.apply([r,{...r,effect:'grain'}]);
      document.body.insertAdjacentHTML('beforeend','<div class="box"></div>');
    });
    await page.waitForFunction(()=>document.querySelectorAll('canvas').length===4);
    await page.setViewportSize({width:390,height:700});
    await page.waitForFunction(()=>!document.querySelector('[data-tke-layer]'));
    await page.evaluate(()=>TVKitEffects.reset());
    assert.equal(await page.locator('[data-tke-host]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Effects checks passed');
  }finally{await browser.close();}
})();
