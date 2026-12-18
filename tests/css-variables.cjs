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
    console.log('CSS variable checks passed');
  } finally { await browser.close(); }
})();
