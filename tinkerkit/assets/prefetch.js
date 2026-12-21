(()=>{
  if (!matchMedia('(hover:hover)').matches || navigator.connection?.saveData) return;
  const seen=new Set();
  let timer;
  document.addEventListener('pointerover',e=>{
    const a=e.target.closest('a[href]');
    if (!a || a.contains(e.relatedTarget) || a.target || a.hasAttribute('download') ||
        a.closest('[data-no-prefetch]') || a.relList.contains('nofollow')) return;
    clearTimeout(timer);
    if (seen.size>=12 || a.origin!==location.origin || a.search || a.hash ||
        a.pathname===location.pathname || seen.has(a.href) ||
        !/^\/(?:[\w-]+\/)*$/.test(a.pathname) ||
        /\/(?:wp-|logout|log-out|sign-out|cart|checkout|my-account|account|delete|remove|unsubscribe|download)/i.test(a.pathname) ||
        (window.tkExcludedPaths||[]).some(path=>a.pathname.startsWith(path))) return;
    const url=a.href;
    timer=setTimeout(()=>{
      if (!a.matches(':hover') || a.href!==url) return;
      seen.add(url);
      const link=document.createElement('link');
      link.rel='prefetch';link.as='document';link.href=url;
      document.head.append(link);
    },120);
  });
})();
