// Inline, dependency-free recovery runs even when a cached HTML page references
// an asset removed by a later atomic Pages deployment.
export function recoveryScript(version){
  function recover(current){
    let pending=false;
    const warn=message=>{const el=document.getElementById('loadWarning');if(el){el.hidden=false;el.textContent=message;}else window.addEventListener('DOMContentLoaded',()=>warn(message),{once:true});};
    window.addEventListener('error',async function(event){
      if(!['SCRIPT','LINK'].includes(event.target?.tagName)||pending)return;
      pending=true;warn('交互资源未能加载，已保留报价快照，正在检查发布版本…');
      try{
        const response=await fetch('./version.json?check='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(6000)});
        if(!response.ok)throw Error('version');const release=await response.json();
        const url=new URL(location.href);
        if(typeof release.id==='string'&&/^[a-f0-9]{16}$/.test(release.id)&&release.id!==current&&url.searchParams.get('__release')!==release.id){url.searchParams.set('__release',release.id);location.replace(url.href);return;}
      }catch{}
      warn('交互资源暂不可用，已保留报价快照。请刷新页面，或通过 HTTP 网站地址访问。');
    },true);
  }
  return '('+recover.toString()+')('+JSON.stringify(version)+');';
}
