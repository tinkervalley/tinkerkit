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
    const active=busy||(!runError&&!!d.current);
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
      d.current?(runError?'Last active: ':'Processing ')+d.current:busy?'Processing batch…':d.time?'Last result: '+d.time:'Waiting for first run';
    $('#tk-next').textContent=d.next?'Next cron: '+d.next:'';
    log();
  }
  async function request(op){
    const id=++sequence;
    const body=new URLSearchParams({action:'tvkit_monitor',nonce:tvkitMonitor.nonce,tab,op});
    const response=await fetch(window.ajaxurl,{method:'POST',credentials:'same-origin',body});
    const text=await response.text();
    const prefix=(op==='status'?'Status check':cache?'Preload':'Image conversion')+' (HTTP '+response.status+'): ';
    let result;
    try{result=JSON.parse(text);}catch{
      const html=/^\s*</.test(text);
      const login=/wp-login\.php|id=["']loginform/i.test(text);
      const hint=login?'Sign in again and refresh this page.':
        response.status===429?'Server rate limit reached. Wait before resuming.':
        [502,503,504,524].includes(response.status)?'The server was unavailable or timed out.':
        response.status===403?'Access denied. Check the host’s request filters.':
        'Check the PHP and web server error logs for this request.';
      const err=Error(prefix+(html?'HTML returned instead of JSON. ':text?'Invalid response. ':'Empty response. ')+hint);
      err.transient=!login&&[502,503,504,524].includes(response.status);
      throw err;
    }
    if(!response.ok||!result?.success)throw Error(prefix+(typeof result?.data==='string'?result.data:'Refresh this page and check your login.'));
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
    if(polling||document.hidden||(busy&&!cache))return;
    polling=true;
    try{await request('status');if(!busy&&!runError)$('#tk-error').hidden=true;}
    catch(e){if(!runError){error(e);if(!data)$('#tk-state').textContent='Unavailable';}}
    finally{polling=false;}
  }
  async function run(op){
    if(busy)return;
    busy=true;
    runError=false;
    $('#tk-error').hidden=true;
    draw();
    try{
      const advance=async action=>{
        try{return await request(action);}
        catch(e){
          if(cache||op==='batch'||!e.transient)throw e;
          // The server may have committed even though its response was lost.
          // Reconcile before continuing. Never replay a start or failed encode.
          $('#tk-current').textContent='Checking saved progress…';
          await new Promise(resolve=>setTimeout(resolve,2500));
          const before=data;
          const saved=await request('status');
          if(saved.current&&saved.running)return saved;
          if(!saved.time||
            (saved.time===before.time&&saved.done===before.done&&saved.success===before.success&&saved.skipped===before.skipped&&saved.failed===before.failed))throw e;
          return saved;
        }
      };
      let snapshot=await advance(op);
      while(op!=='batch'&&snapshot.enabled&&snapshot.running){
        await new Promise(resolve=>setTimeout(resolve,snapshot.current?1000:cache?200:600));
        snapshot=await advance('step');
      }
    }catch(e){
      runError=true;
      error(e);
      try{await request('status');}catch{/* Keep the original diagnostic visible. */}
    }
    finally{busy=false;draw();}
  }
  buttons.forEach(b=>b.addEventListener('click',()=>run(b.dataset.op)));
  document.addEventListener('visibilitychange',poll);
  poll();
  setInterval(()=>{if(busy||data?.running||!data||Date.now()-last>=12000){last=Date.now();poll();}},2500);
  let last=Date.now();
})();
