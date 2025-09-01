(()=> {
  let overlayEl=null, pickMode=false;

  // --- helpers ---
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

  // --- scraping ---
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

  async function autoScroll(times=5,pause=800){
    let i=0; while(i++<times){ window.scrollBy(0, innerHeight*0.9); await new Promise(r=>setTimeout(r,pause)); }
  }

  // --- highlight ---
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

  // --- pick mode ---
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
      bbox:{x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}
    };
    try{ chrome.runtime.sendMessage({type:'PICK_RESULT', item}); }catch{}
  }
  document.addEventListener('click', onDocClick, true);
  document.addEventListener('keydown', e=>{ if(e.key==='Escape'){ pickMode=false; clearHighlight(); }});

  // --- smart download: fetch as data URL (keeps cookies/referrer) ---
  function absUrl(u){ try { return new URL(u, location.href).href; } catch { return u; } }
  function extFromType(t){
    if(!t) return '';
    t = t.split(';')[0].toLowerCase();
    const m = {'image/jpeg':'.jpg','image/jpg':'.jpg','image/png':'.png','image/webp':'.webp','image/gif':'.gif','image/svg+xml':'.svg','image/bmp':'.bmp','image/tiff':'.tif'};
    return m[t] ?? '';
  }
  function baseFromUrl(u){
    try{ const url=new URL(u, location.href); const last=url.pathname.split('/').filter(Boolean).pop()||'image'; return decodeURIComponent(last).split('?')[0].split('#')[0]||'image'; }catch{ return 'image'; }
  }
  async function fetchAsDataUrl(u){
    const url = absUrl(u);
    const r = await fetch(url, { credentials: 'include' }); // page context: cookies/referrer
    if(!r.ok) throw new Error(`HTTP ${r.status}`);
    const ct = r.headers.get('content-type') || '';
    const cd = r.headers.get('content-disposition') || '';
    const buf = await r.arrayBuffer();
    const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
    const dataUrl = `data:${ct || 'application/octet-stream'};base64,${b64}`;
    const cdName = (()=>{ const m=cd.match(/filename\*?=(?:UTF-8'')?("?)([^";]+)\1/i); return m?decodeURIComponent(m[2]):''; })();
    const ext = extFromType(ct);
    let name = cdName || baseFromUrl(url);
    if (ext && !name.toLowerCase().endsWith(ext) && !/\.(png|jpe?g|webp|gif|svg|bmp|tiff?)$/i.test(name)) name += ext;
    return { dataUrl, contentType: ct, filename: name };
  }

  // --- message bridge ---
  chrome.runtime.onMessage.addListener((msg,_sender,sendResponse)=>{
    if(msg?.type==='SCRAPE'){ try{ sendResponse({ok:true, items:gather()}); }catch(e){ sendResponse({ok:false, error:String(e)});} return true; }
    if(msg?.type==='SCROLL_SCRAPE'){ autoScroll(msg.times||5, msg.pause||800).then(()=>sendResponse({ok:true,items:gather()})).catch(e=>sendResponse({ok:false,error:String(e)})); return true; }
    if(msg?.type==='PICK_TOGGLE'){ pickMode=!pickMode; sendResponse({ok:true, pickMode}); return true; }
    if(msg?.type==='HIGHLIGHT'){ highlightById(msg.scrapeId); sendResponse({ok:true}); return true; }
    if(msg?.type==='CLEAR_HIGHLIGHT'){ clearHighlight(); sendResponse({ok:true}); return true; }
    if(msg?.type==='FETCH_AS_DATA_URL'){ fetchAsDataUrl(msg.url).then(out=>sendResponse({ok:true,...out}), err=>sendResponse({ok:false,error:String(err)})); return true; }
  });
})();
