const {chromium} = require('playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent('<style>:root{--ink:#000;--white:#fff;color:var(--ink)}div{--ink:#000;color:var(--ink)}</style><button>Play</button><div></div><div style="--white:#f00"></div>');
    await page.evaluate(() => {
      window.TVGSAP_CONFIG = ['to','from','fromTo'].map(method => ({
        id:method,trigger:{type:'click',selector:'button'},
        steps:[{method,targets:[{scope:'document',selector:method==='to'?'html':'div'}],
          fromVars:{'--ink':'var(--missing, #000)'},
          toVars:{'--ink':'var(--white)',duration:1,ease:'none',immediateRender:false}}]
      }));
    });
    await page.addScriptTag({path:'tinkerkit/vendor/gsap/gsap.min.js'});
    await page.addScriptTag({path:'tinkerkit/assets/runtime.js'});
    const frame = (id,t) => page.evaluate(([id,t]) => {
      TVGSAP.get(id).pause().progress(t);
      return Array.from(document.querySelectorAll(id==='to'?'html':'div'),el=>getComputedStyle(el).color);
    },[id,t]);
    assert.deepEqual(await frame('to',0.5),['rgb(128, 128, 128)']);
    assert.deepEqual(await frame('to',1),['rgb(255, 255, 255)']);
    assert.deepEqual(await frame('to',0),['rgb(0, 0, 0)']);
    for (const method of ['from','fromTo']) {
      assert.deepEqual(await frame(method,0.5),['rgb(128, 128, 128)','rgb(128, 0, 0)']);
      await frame(method,1);
    }
    const live = await browser.newPage();
    await live.setContent(`<style>
      :root{--ink:#000;--paper:#fff}
      button{--hover-bg:var(--paper);background-color:var(--ink);color:var(--paper)}
    </style><button id="to">To</button><button id="from">From</button><button id="fromTo">Both</button>`);
    await live.evaluate(() => {
      window.TVGSAP_CONFIG = ['to','from','fromTo','theme'].map(id => ({
        id,trigger:{type:'hover',selector:id==='theme'?'html':'#'+id,separate:true,reverseOnLeave:true},
        steps:[{method:id==='theme'?'to':id,targets:[{scope:'trigger',selector:'&'}],
          fromVars:id==='fromTo'?{backgroundColor:'var(--ink)',color:'var(--paper)'}:{},
          toVars:{duration:1,ease:'none',immediateRender:false,...(id==='theme'
            ? {'--ink':'var(--paper)','--paper':'var(--ink)'}
            : {backgroundColor:'var(--hover-bg)',color:'var(--ink)',y:10})}}]
      }));
    });
    for (const file of ['vendor/gsap/gsap.min.js','assets/runtime.js']) {
      await live.addScriptTag({path:'tinkerkit/'+file});
    }
    for (const id of ['to','from','fromTo']) {
      const samples = await live.evaluate(id => {
        const button = document.getElementById(id);
        const tween = TVGSAP.get(id), theme = TVGSAP.get('theme');
        const read = () => getComputedStyle(button).backgroundColor;
        const phase = id==='from'?0.75:0.25;
        tween.pause().progress(phase);
        const values = [read()];
        theme.pause().progress(1);
        values.push(read());
        tween.progress(id==='from'?1:0);
        values.push(read(),button.style.backgroundColor,button.style.color);
        tween.progress(phase);
        values.push(read());
        theme.progress(0);
        values.push(read());
        return values;
      }, id);
      const rgb = n => 'rgb('+[n,n,n].join(', ')+')';
      assert.deepEqual(samples,[rgb(64),rgb(191),rgb(255),'','',rgb(191),rgb(64)],id);
    }
    assert.equal(await live.evaluate(()=>{TVGSAP.destroy();return document.getAnimations().length;}),0);
    console.log('CSS variable checks passed');
  } finally { await browser.close(); }
})();
