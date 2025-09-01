(()=>{
  let overlayEl=null, pickMode=false;

  function isVisibleInViewport(el){
    if(!(el instanceof Element)) return false;
    const st=getComputedStyle(el);
    if(st.display==='none' || st.visibility==='hidden' || parseFloat(st.opacity||'1')<0.05) return false;
    const r=el.getBoundingClientRect();
    if(r.width===0 || r.height===0) return false;
    const vw=innerWidth, vh=innerHeight;
    return r.bottom>=0 && r.right>=0 && r.top<=vh && r.left<=vw;
  }

  function cssPath(el){
    if(el.id) return `#${CSS.escape(el.id)}`;
    const parts=[];
    while(el && el.nodeType===1 && el!==document.body){
      let sel=el.nodeName.toLowerCase();
      if(el.classList.length) sel += '.'+[...el.classList].map(c=>CSS.escape(c)).join('.');
      const sibs=el.parentNode?[...el.parentNode.children].filter(n=>n.nodeName===el.nodeName):[];
      if(sibs.length>1){ const idx=sibs.indexOf(el)+1; sel += `:nth-of-type(${idx})`; }
      parts.unshift(sel); el=el.parentElement;
    }
    return parts.join(' > ');
  }

  function takeAttrs(el){
    const keep=new Set(['href','src','alt','title','aria-label','name','value','role']);
    const out={}; for(const a of el.attributes){ if(keep.has(a.name) || a.name.startsWith('data-')) out[a.name]=a.value; }
    return out;
  }

  function short(str,n=140){ if(!str) return ''; const s=str.trim().replace(/\s+/g,' '); return s.length>n?s.slice(0,n-1)+'…':s; }

  function gather(){
    const sel='a,button,img,input,textarea,select,summary,[role],h1,h2,h3,h4,h5,h6,p,li,span,div,section,article,nav,header,footer,td,th,tr';
    const all=[...document.querySelectorAll(sel)];
    const items=[]; let counter=0;
    for(const el of all){
      if(!isVisibleInViewport(el)) continue;
      const r=el.getBoundingClientRect();
      const id=`scrape-${++counter}`; el.setAttribute('data-scrape-id',id);
      const attrs=takeAttrs(el);
      const hrefOrSrc=attrs.href || attrs.src || '';
      const text=el.innerText || el.textContent || '';
      items.push({
        scrapeId:id, tag:el.tagName.toLowerCase(), idAttr:el.id||'', classes:[...el.classList],
        text:short(text), hrefOrSrc, attrs, cssPath:cssPath(el),
        bbox:{x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height)}
      });
    }
    return items;
  }

  function ensureOverlay(){
    if(overlayEl) return;
    overlayEl=document.createElement('div'); overlayEl.id='scrape-overlay-box';
    Object.assign(overlayEl.style,{
      position:'fixed', zIndex:'2147483647', border:'2px dashed #3b82f6',
      borderRadius:'6px', pointerEvents:'none', display:'none'
    });
    document.documentElement.appendChild(overlayEl);
  }
  function highlightById(scrapeId){
    ensureOverlay();
    const el=document.querySelector(`[data-scrape-id="${scrapeId}"]`); if(!el) return;
    const r=el.getBoundingClientRect();
    Object.assign(overlayEl.style,{ left:r.left+'px', top:r.top+'px', width:r.width+'px', height:r.height+'px', display:'block' });
  }
  function clearHighlight(){ if(overlayEl) overlayEl.style.display='none'; }

  async function autoScroll(times=5,pause=800){
    let i=0; while(i++<times){ window.scrollBy(0, innerHeight*0.9); await new Promise(r=>setTimeout(r,pause)); }
  }

  // Element pick (Ctrl+Click or any click while pickMode)
  function onDocClick(e){
    if(!pickMode) return;
    e.preventDefault(); e.stopPropagation();
    const el=e.target;
    const id=el.getAttribute('data-scrape-id') || `scrape-${Date.now()}`;
    el.setAttribute('data-scrape-id', id);
    highlightById(id);
    const r=el.getBoundingClientRect();
    const item={
      scrapeId:id, tag:el.tagName.toLowerCase(), idAttr:el.id||'', classes:[...el.classList],
      text:(el.innerText||el.textContent||'').trim(),
      hrefOrSrc:el.getAttribute('href')||el.getAttribute('src')||'',
      attrs:takeAttrs(el), cssPath:cssPath(el),
      bbox:{x:r.x,y:r.y,w:r.width,h:r.height}
    };
    try{ chrome.runtime.sendMessage({type:'PICK_RESULT', item}); }catch{}
  }
  document.addEventListener('click', onDocClick, true);
  document.addEventListener('keydown', e=>{ if(e.key==='Escape'){ pickMode=false; clearHighlight(); }});

  chrome.runtime.onMessage.addListener((msg,_sender,sendResponse)=>{
    if(msg?.type==='SCRAPE'){
      try{ const items=gather(); sendResponse({ok:true, items}); }catch(e){ sendResponse({ok:false, error:String(e)}); }
      return true;
    }
    if(msg?.type==='SCROLL_SCRAPE'){
      autoScroll(msg.times||5, msg.pause||800).then(()=>{ const items=gather(); sendResponse({ok:true, items}); })
      .catch(e=>sendResponse({ok:false, error:String(e)}));
      return true;
    }
    if(msg?.type==='PICK_TOGGLE'){ pickMode=!pickMode; sendResponse({ok:true, pickMode}); return true; }
    if(msg?.type==='HIGHLIGHT'){ highlightById(msg.scrapeId); sendResponse({ok:true}); return true; }
    if(msg?.type==='CLEAR_HIGHLIGHT'){ clearHighlight(); sendResponse({ok:true}); return true; }
  });
})();
