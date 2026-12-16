const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch();
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(2500);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setContent(`<form data-tkf-form action="/submit"><input type="hidden" name="action" value="tvkit_submit">
      <section data-tkf-step><fieldset data-tkf-field="product" data-min="1" data-auto-next>
      <label data-tkf-choice><input type="radio" class="tk-sr-only" name="fields[product]" value="20"><span>Windows</span></label>
      <label data-tkf-choice><input type="radio" class="tk-sr-only" name="fields[product]" value="21"><span>Doors</span></label>
      <span data-tkf-error></span></fieldset><button type="button" data-tkf-action="next">Next</button></section>
      <section data-tkf-step><label data-tkf-field="email" data-when="product" data-equals="21">
      Email<input type="email" name="fields[email]" required><span data-tkf-error></span></label>
      <button type="button" data-tkf-action="previous">Previous</button>
      <button>Send</button></section><div data-tkf-status></div></form>`);
    await page.evaluate(()=>{window.fetch=async(url,opts)=>{
      window.sent=[url,Object.fromEntries(opts.body)];
      return {json:async()=>({success:true,data:'Done'})};
    }});
    await page.addStyleTag({path:'tinkerkit/assets/forms.css'});
    await page.addScriptTag({path:'tinkerkit/assets/forms.js'});
    await page.click('text=Next');
    assert.equal(await page.locator('fieldset [data-tkf-error]').textContent(),'Select at least 1.');
    await page.click('text=Doors');
    await page.click('text=Send');
    assert.equal(await page.locator('[type=email]').getAttribute('aria-invalid'),'true');
    await page.click('text=Previous');
    await page.click('text=Windows');
    assert.equal(await page.locator('.is-selected').textContent(),'Windows');
    assert.equal(await page.locator('[type=email]').isDisabled(),true);
    await page.click('text=Send');
    await page.waitForSelector('text=Done');
    assert.deepEqual(await page.evaluate(()=>window.sent),['/submit',{action:'tvkit_submit','fields[product]':'20'}]);
    assert.deepEqual(errors,[]);
    console.log('Forms browser checks passed');
  }finally{await browser.close()}
})();
