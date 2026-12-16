(()=>{
  'use strict';
  const initialized=new WeakSet();
  function setup(form){
    if(initialized.has(form))return;
    initialized.add(form);
    form.noValidate=true;
    const all=(selector,root=form)=>Array.from(root.querySelectorAll(selector));
    const steps=all('[data-tkf-step]');
    const fields=all('[data-tkf-field]');
    const messages=all('[data-tkf-message]');
    const status=form.querySelector('[data-tkf-status]');
    let active=0, busy=false;
    const inputs=field=>all('input,textarea,select',field);
    const values=field=>inputs(field).filter(input=>!input.disabled && (!input.matches('[type=radio],[type=checkbox]')||input.checked)).map(input=>input.value.trim());
    function report(state,text=''){
      form.dataset.state=state;
      messages.forEach(el=>el.hidden=el.dataset.tkfMessage!==state);
      status.textContent=messages.some(el=>!el.hidden)?'':text;
      form.dispatchEvent(new CustomEvent('tk:form:'+state,{bubbles:true,detail:{step:active+1}}));
    }
    function refresh(){
      all('[data-tkf-choice]').forEach(card=>card.classList.toggle('is-selected',card.querySelector('input')?.checked||false));
      for(const field of fields){
        if(!field.dataset.when)continue;
        const source=fields.find(f=>f.dataset.tkfField===field.dataset.when);
        field.hidden=!source || !values(source).includes(field.dataset.equals);
        inputs(field).forEach(el=>el.disabled=field.hidden||el.closest('.is-disabled')!==null);
      }
    }
    function show(index,focus=true){
      active=index;
      steps.forEach((step,i)=>step.hidden=i!==index);
      if(focus)steps[index]?.focus();
      form.dataset.step=String(index+1);
      if(focus)form.dispatchEvent(new CustomEvent('tk:form:step',{bubbles:true,detail:{step:index+1}}));
    }
    function error(field,text){
      field.querySelector('[data-tkf-error]').textContent=text;
      field.classList.toggle('is-invalid',!!text);
      inputs(field).forEach(input=>input.setAttribute('aria-invalid',String(!!text)));
      all('[data-tkf-choice]',field).forEach(card=>card.classList.toggle('is-invalid',!!text));
    }
    function validate(current=false,server={}){
      let first;
      for(const field of fields){
        const step=field.closest('[data-tkf-step]');
        if(field.hidden || (current && step && step!==steps[active]))continue;
        const count=values(field).length;
        let text=Object.hasOwn(server,field.dataset.tkfField)?server[field.dataset.tkfField]:'';
        if(!text && count<Number(field.dataset.min))text='Select at least '+field.dataset.min+'.';
        if(!text && count>Number(field.dataset.max))text='Select at most '+field.dataset.max+'.';
        if(!text)text=inputs(field).find(el=>!el.validity.valid)?.validationMessage||'';
        error(field,text);
        if(text && !first)first=field;
      }
      if(!first)return true;
      const index=steps.indexOf(first.closest('[data-tkf-step]'));
      if(index>=0 && index!==active)show(index);
      inputs(first).find(input=>!input.disabled)?.focus();
      report('error','Please check the highlighted fields.');
      return false;
    }
    function next(){
      if(!busy && active+1<steps.length && validate(true))show(active+1);
    }
    form.addEventListener('click',event=>{
      const action=event.target.closest('[data-tkf-action]')?.dataset.tkfAction;
      if(busy && action){event.preventDefault();return;}
      if(action==='next')next();
      if(action==='previous' && active>0)show(active-1);
    });
    form.addEventListener('input',event=>{
      const field=event.target.closest('[data-tkf-field]');
      if(field)error(field,'');
      refresh();
    });
    form.addEventListener('change',event=>{
      refresh();
      if(event.target.checked && event.target.closest('[data-auto-next]'))next();
    });
    form.addEventListener('reset',()=>queueMicrotask(()=>{
      fields.forEach(field=>error(field,''));
      show(0,false);refresh();report('idle');
    }));
    form.addEventListener('submit',async event=>{
      event.preventDefault();
      if(busy)return;
      if(active+1<steps.length)return next();
      refresh();
      if(!validate())return;
      busy=true;form.setAttribute('aria-busy','true');
      report('submitting','Sending…');
      try{
        const response=await fetch(form.getAttribute('action'),{method:'POST',body:new FormData(form)});
        const result=await response.json();
        if(result?.success)report('success',result.data);
        else if(response.status===422)validate(false,result.data);
        else report('error',typeof result?.data==='string'?result.data:'Unable to submit. Try again.');
      }catch{report('error','Could not confirm submission. Check your connection.');}
      finally{busy=false;form.removeAttribute('aria-busy');}
    });
    show(0,false);refresh();report('idle');
  }
  const selector='form[data-tkf-form]';
  document.querySelectorAll(selector).forEach(setup);
  new MutationObserver(records=>{
    for(const record of records)for(const node of record.addedNodes){
      if(node.nodeType!==1)continue;
      if(node.matches(selector))setup(node);
      node.querySelectorAll(selector).forEach(setup);
    }
  }).observe(document.body,{subtree:true,childList:true});
})();
