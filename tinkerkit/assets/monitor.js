(()=>{
  const root=document.querySelector('#tk-monitor');
  if(!root)return;
  const $=selector=>root.querySelector(selector);
  const tab=root.dataset.tab,cache=tab==='cache',filter=$('select');
  const buttons=root.querySelectorAll('[data-op]');
  const fmt=n=>Number(n).toLocaleString();
  let data,busy=false,sequence=0,rendered=0,polling=false,runError=false;
  function log(){
    const body=$('tbody'),fragment=document.createDocumentFragment();
    const rows=(data?.log||[]).filter(row=>!filter.value||row.status===filter.value);
    for(const row of rows){
      const tr=document.createElement('tr');
      tr.dataset.result=row.status;
      for(const key of ['time','status','item','reason']){
        const cell=tr.insertCell();
        cell.textContent=row[key];
      }
      fragment.append(tr);
    }
    if(!rows.length){
      const cell=document.createElement('tr').insertCell();
      cell.colSpan=4;
      cell.textContent=filter.value?'No matching results in recent activity.':'Results will appear here as each item finishes.';
      fragment.append(cell.parentNode);
    }
    body.replaceChildren(fragment);
  }
  filter.addEventListener('change',log);
  function draw(){
    buttons.forEach(b=>b.disabled=busy||!data?.enabled);
    $('[data-op=start]').textContent=busy?'Running…':'Run Now';
    if(!data)return;
    const d=data;
    const active=busy||!!d.current;
    const state=!d.enabled?'Off':active?'Running':d.running?(d.next?'Queued':'Paused'):d.time?'Complete':'Ready';
    $('#tk-state').textContent=state;
    root.dataset.active=String(active);
    for(const el of root.querySelectorAll('[data-count]')){
      const key=el.dataset.count;
      const n=key==='inventory'?(cache?d.disk:d.total):d[key];
      el.textContent=fmt(n);el.dataset.nonzero=String(n>0);
    }
    const percent=d.total?Math.floor(100*d.done/d.total):0;
    $('progress').value=percent;
    $('#tk-percent').textContent=percent+'%';
    $('#tk-progress').textContent=fmt(d.done)+' of '+fmt(d.total)+(cache?' pages processed':' images scanned');
    $('#tk-current').textContent=!d.enabled?'Enable this feature and save settings below.':
      d.current?'Processing '+d.current:busy?'Processing batch…':d.time?'Last result: '+d.time:'Waiting for first run';
    $('#tk-next').textContent=d.next?'Next cron: '+d.next:'';
    log();
  }
  async function request(op){
    const id=++sequence;
    const body=new URLSearchParams({action:'tvkit_monitor',nonce:tvkitMonitor.nonce,tab,op});
    const response=await fetch(window.ajaxurl,{method:'POST',credentials:'same-origin',body});
    const result=await response.json();
    if(!result.success)throw Error(typeof result.data==='string'?result.data:'Refresh this page and try again.');
    if(id>rendered){
      rendered=id;
      data=result.data;
      draw();
    }
    return result.data;
  }
  function error(e){
    $('#tk-error').hidden=false;
    $('#tk-error').textContent='Could not update the monitor. '+e.message;
  }
  async function poll(){
    if(polling||document.hidden)return;
    polling=true;
    try{await request('status');if(!busy&&!runError)$('#tk-error').hidden=true;}
    catch(e){error(e);}
    finally{polling=false;}
  }
  async function run(op){
    if(busy)return;
    busy=true;
    runError=false;
    $('#tk-error').hidden=true;
    draw();
    try{
      let snapshot=await request(op);
      while(op!=='batch'&&snapshot.enabled&&snapshot.running){
        await new Promise(resolve=>setTimeout(resolve,snapshot.current?900:200));
        snapshot=await request('step');
      }
    }catch(e){runError=true;error(e);}
    finally{busy=false;draw();}
  }
  buttons.forEach(b=>b.addEventListener('click',()=>run(b.dataset.op)));
  document.addEventListener('visibilitychange',poll);
  poll();
  setInterval(()=>{if(busy||data?.running||!data||Date.now()-last>=12000){last=Date.now();poll();}},2500);
  let last=Date.now();
})();
