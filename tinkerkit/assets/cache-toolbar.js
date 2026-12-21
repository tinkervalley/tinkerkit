document.addEventListener('DOMContentLoaded',()=>{
  const root=document.getElementById('wp-admin-bar-tvkit');
  if(!root)return;
  const title=root.querySelector('.ab-item');
  let busy=false,timer;
  title.setAttribute('aria-live','polite');
  root.addEventListener('click',async e=>{
    const item=e.target.closest('li');
    const match=item?.id.match(/^wp-admin-bar-tvkit-(site|page)-(preload|clear|refresh)$/);
    if(!match)return;
    e.preventDefault();
    if(busy)return;
    const [,scope,op]=match;
    if(scope==='site'&&op!=='preload'&&!confirm('Clear all cached pages on this site?'))return;
    clearTimeout(timer);
    busy=true;
    title.textContent='TinkerKit · Working…';
    try{
      const url=scope==='page'?item.querySelector('.ab-item').title:'';
      const body=new URLSearchParams({action:'tvkit_bar',scope,op,url,nonce:tvkitBar.nonce});
      const response=await fetch(tvkitBar.ajax,{method:'POST',credentials:'same-origin',body});
      const result=await response.json();
      if(!result.success)throw Error(result.data||'Refresh and try again.');
      title.textContent='TinkerKit · '+result.data;
    }catch(err){
      title.textContent='TinkerKit · Request failed';
      alert(err.message);
    }finally{
      busy=false;
      timer=setTimeout(()=>title.textContent='TinkerKit',5000);
    }
  });
});
