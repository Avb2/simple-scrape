const state = {
  all: [], filtered: [], selectedIds: new Set(),
  chips: [], query: '', onlyViewport: true, pickMode: false
};

// Tabs
const tabs = document.querySelectorAll('.tabs button');
const panels = document.querySelectorAll('.panel');
tabs.forEach(b=>b.addEventListener('click',()=>{
  tabs.forEach(x=>x.classList.remove('active'));
  panels.forEach(p=>p.classList.remove('active'));
  b.classList.add('active');
  document.getElementById(b.dataset.tab).classList.add('active');
}));

// Els
const els = {
  scrape: document.getElementById('scrapeBtn'),
  scrollScrape: document.getElementById('scrollScrapeBtn'),
  pick: document.getElementById('pickBtn'),
  clear: document.getElementById('clearBtn'),
  q: document.getElementById('q'),
  chips: document.getElementById('chips'),
  grid: document.getElementById('cardGrid'),
  gallery: document.getElementById('galleryGrid'),
  countTotal: document.getElementById('countTotal'),
  countUniqueLinks: document.getElementById('countUniqueLinks'),
  countImages: document.getElementById('countImages'),
  countPrices: document.getElementById('countPrices'),
  tagChart: document.getElementById('tagChart'),
  priceChart: document.getElementById('priceChart'),
  copyJson: document.getElementById('copyJsonBtn'),
  dlJson: document.getElementById('dlJsonBtn'),
  dlCsv: document.getElementById('dlCsvBtn'),
  preview: document.getElementById('preview'),
  toggleHighlights: document.getElementById('toggleHighlights'),
  onlyViewport: document.getElementById('onlyViewport'),
  status: document.getElementById('status')
};

function setStatus(s){ els.status.textContent = s || ''; setTimeout(()=>els.status.textContent='', 2000); }

// Tab messaging
function getActiveTabId(){ return new Promise(r=>chrome.tabs.query({active:true,currentWindow:true},t=>r(t[0]?.id))); }
async function inject(tabId){ try{ await chrome.scripting.executeScript({target:{tabId}, files:['content.js']}); }catch{} }
function send(tabId, msg){ return new Promise((resolve,reject)=>{ chrome.tabs.sendMessage(tabId, msg, resp=>{ if(chrome.runtime.lastError) return reject(chrome.runtime.lastError); resolve(resp); }); }); }

// Cleaning
function canonicalUrl(u){ try{ const a=document.createElement('a'); a.href=u; if(!a.protocol) return ''; a.hash=''; return a.href; }catch{ return ''; } }
const PRICE_RX = /(?:\$|USD\s*)?([0-9]{1,3}(?:[,\s][0-9]{3})*(?:\.[0-9]{2})|[0-9]+(?:\.[0-9]{2}))/;
const NUM_RX = /-?\d+(?:\.\d+)?/g;
function clean(items){
  for(const it of items){
    it.text = (it.text||'').trim().replace(/\s+/g,' ');
    it.hrefOrSrc = canonicalUrl(it.hrefOrSrc||'') || it.hrefOrSrc || '';
    it.price = null;
    const pool = [it.text, it.hrefOrSrc, Object.values(it.attrs||{}).join(' ')].join(' ');
    const m = pool.match(PRICE_RX);
    if(m){ it.price = parseFloat(m[1].replace(/,/g,'')); }
    it.numbers = (pool.match(NUM_RX)||[]).slice(0,6).map(Number);
    it.hasImg = it.tag==='img' || !!it.attrs?.src;
    it.hasLink = it.tag==='a' || !!it.attrs?.href || /^https?:/.test(it.hrefOrSrc||'');
  }
  const seen = new Set(), out=[];
  for(const it of items){
    const left = (it.text||'') + '|' + (it.hrefOrSrc||'');
    const key = left === '|' ? it.cssPath : left;
    if(seen.has(key)) continue; seen.add(key); out.push(it);
  }
  return out;
}

// Filters
function applyFilters(){
  const q = state.query.toLowerCase();
  const activeChips = new Set(state.chips.filter(c=>c.active).map(c=>c.key));
  state.filtered = state.all.filter(it=>{
    if(q){
      const blob = [it.text||'', it.hrefOrSrc||'', it.tag||'', (it.classes||[]).join(' '), JSON.stringify(it.attrs||{})].join(' ').toLowerCase();
      if(!blob.includes(q)) return false;
    }
    for(const key of activeChips){
      if(key.startsWith('tag:')){ if(it.tag !== key.slice(4)) return false; }
      else if(key==='hasImg' && !it.hasImg) return false;
      else if(key==='hasLink' && !it.hasLink) return false;
      else if(key==='hasPrice' && !(it.price>0)) return false;
    }
    return true;
  });
  render();
}

// Chips
function rebuildChips(){
  const tags = countBy(state.all.map(x=>x.tag));
  const topTags = Object.entries(tags).sort((a,b)=>b[1]-a[1]).slice(0,6).map(([t])=>({type:'tag', key:'tag:'+t, label:t}));
  const basics = [{key:'hasLink',label:'Links'},{key:'hasImg',label:'Images'},{key:'hasPrice',label:'Price'}];
  state.chips = [...topTags, ...basics].map(c=>({...c,active:false}));
  drawChips();
}
function drawChips(){
  els.chips.innerHTML = '';
  for(const c of state.chips){
    const b=document.createElement('button');
    b.className='chip'+(c.active?' active':'');
    b.textContent=c.label;
    b.addEventListener('click',()=>{ c.active=!c.active; b.classList.toggle('active',c.active); applyFilters(); });
    els.chips.appendChild(b);
  }
}

// Render
function render(){
  // cards
  els.grid.innerHTML='';
  for(const it of state.filtered.slice(0,300)){
    const card=document.createElement('div'); card.className='card';
    const thumbUrl = it.hasImg ? (it.attrs?.src || it.hrefOrSrc) : '';
    const thumb=document.createElement(thumbUrl?'img':'div'); thumb.className='thumb'; if(thumbUrl) thumb.src=thumbUrl; card.appendChild(thumb);
    const meta=document.createElement('div'); meta.className='meta';
    const title=document.createElement('div'); title.className='title'; title.textContent=it.text || (it.hrefOrSrc || it.tag); meta.appendChild(title);
    const l1=document.createElement('div'); l1.className='line'; l1.textContent=it.hrefOrSrc || it.cssPath || ''; meta.appendChild(l1);
    const badges=document.createElement('div'); badges.className='badges';
    badges.appendChild(badge(it.tag)); if(it.hasLink) badges.appendChild(badge('link')); if(it.hasImg) badges.appendChild(badge('img')); if(it.price) badges.appendChild(badge(`$${it.price.toFixed(2)}`));
    meta.appendChild(badges);
    const actions=document.createElement('div'); actions.className='actions';
    actions.append(miniBtn('CSS',()=>copy(JSON.stringify(it.cssPath))), miniBtn('Text',()=>copy(it.text||'')), miniBtn('URL',()=>copy(it.hrefOrSrc||'')));
    meta.appendChild(actions);
    card.appendChild(meta);
    if(els.toggleHighlights.checked){
      card.addEventListener('mouseenter', ()=>withActiveTab(id=>send(id,{type:'HIGHLIGHT', scrapeId: it.scrapeId}).catch(()=>{})));
      card.addEventListener('mouseleave', ()=>withActiveTab(id=>send(id,{type:'CLEAR_HIGHLIGHT'}).catch(()=>{})));
    }
    els.grid.appendChild(card);
  }
  // gallery
  els.gallery.innerHTML='';
  for(const it of state.filtered){
    const src = it.hasImg ? (it.attrs?.src || it.hrefOrSrc) : null; if(!src) continue;
    const img=document.createElement('img'); img.src=src; img.title=(it.text||'').slice(0,120); els.gallery.appendChild(img);
  }
  // stats
  els.countTotal.textContent = state.filtered.length;
  els.countUniqueLinks.textContent = new Set(state.filtered.map(x=>x.hrefOrSrc).filter(Boolean)).size;
  els.countImages.textContent = state.filtered.filter(x=>x.hasImg).length;
  els.countPrices.textContent = state.filtered.filter(x=>x.price>0).length;
  drawTagChart(); drawPriceChart();

  // preview
  els.preview.textContent = JSON.stringify(state.filtered.slice(0,20), null, 2);
}
function badge(t){ const s=document.createElement('span'); s.className='badge'; s.textContent=t; return s; }
function miniBtn(txt,fn){ const b=document.createElement('button'); b.textContent=txt; b.className='small'; b.addEventListener('click',fn); return b; }
function copy(t){ navigator.clipboard.writeText(t).then(()=>setStatus('Copied')); }

// Charts
function scaleCanvas(c){
  const dpr = window.devicePixelRatio || 1;
  const { width, height } = c.getBoundingClientRect();
  if(!width||!height) return;
  c.width=Math.round(width*dpr); c.height=Math.round(height*dpr);
  c.getContext('2d').setTransform(dpr,0,0,dpr,0,0);
}
function drawTagChart(){
  scaleCanvas(els.tagChart);
  const ctx=els.tagChart.getContext('2d');
  ctx.clearRect(0,0,els.tagChart.width,els.tagChart.height);
  const counts=countBy(state.filtered.map(x=>x.tag));
  const data=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,10);
  barChart(ctx, data.map(d=>d[0]), data.map(d=>d[1]), 'Top tags');
}
function drawPriceChart(){
  scaleCanvas(els.priceChart);
  const ctx=els.priceChart.getContext('2d');
  ctx.clearRect(0,0,els.priceChart.width,els.priceChart.height);
  const prices=state.filtered.map(x=>x.price).filter(x=>x>0).sort((a,b)=>a-b).slice(0,600);
  if(!prices.length){ text(ctx,10,20,'No price data'); return; }
  const bins=histogram(prices,8);
  barChart(ctx, bins.labels, bins.values, 'Price distribution');
}
function barChart(ctx, labels, values, title){
  const W=ctx.canvas.width, H=ctx.canvas.height, pad=30, max=Math.max(1,...values);
  ctx.clearRect(0,0,W,H);
  ctx.font='12px system-ui'; ctx.fillStyle='#cbd5e1'; ctx.fillText(title, pad, 16);
  const bw=(W-pad*2)/(values.length||1);
  values.forEach((v,i)=>{
    const h=(H-pad*2)*(v/max), x=pad+i*bw, y=H-pad-h;
    const grad=ctx.createLinearGradient(0,y,0,y+h);
    grad.addColorStop(0,'rgba(191,219,254,0.95)'); // light top
    grad.addColorStop(1,'rgba(29,78,216,0.95)');   // dark bottom
    ctx.fillStyle=grad; ctx.shadowColor='rgba(59,130,246,0.45)'; ctx.shadowBlur=14;
    ctx.fillRect(x,y,bw*0.8,h);
    ctx.shadowBlur=0; ctx.save(); ctx.translate(x+4,H-8); ctx.rotate(-Math.PI/4);
    ctx.fillStyle='#9ca3af'; ctx.fillText((labels[i]||'').slice(0,10),0,0); ctx.restore();
  });
}
function text(ctx,x,y,t){ ctx.fillText(t,x,y); }
function histogram(arr,bins=10){
  const min=arr[0], max=arr[arr.length-1], step=(max-min)/bins||1;
  const values=new Array(bins).fill(0), labels=[];
  for(let i=0;i<bins;i++) labels.push(`$${Math.round(min+i*step)}-${Math.round(min+(i+1)*step)}`);
  for(const v of arr){ const idx=Math.min(bins-1, Math.floor((v-min)/step)); values[idx]++; }
  return {labels, values};
}
function countBy(list){ const m={}; for(const x of list){ m[x]=(m[x]||0)+1; } return m; }

// Export
function toCSV(rows){
  const headers=['tag','id','classes','text','url','price','cssPath','attrs'];
  const esc=s=>{ const v=s==null?'':String(s); return /[",\n]/.test(v)?`"${v.replace(/"/g,'""')}"`:v; };
  const lines=[headers.join(',')];
  for(const r of rows){
    lines.push([r.tag,r.idAttr||'',(r.classes||[]).join(' '),r.text||'',r.hrefOrSrc||'',r.price!=null?r.price:'',r.cssPath||'',JSON.stringify(r.attrs||{})].map(esc).join(','));
  }
  return lines.join('\n');
}
function download(name, content, mime){ const blob=new Blob([content],{type:mime}); const url=URL.createObjectURL(blob); chrome.downloads.download({url,filename:name},()=>URL.revokeObjectURL(url)); }

// Data flow
async function withActiveTab(fn){ const id=await getActiveTabId(); if(id) return fn(id); }

// Events
els.q.addEventListener('input', ()=>{ state.query=els.q.value; applyFilters(); });
els.onlyViewport.addEventListener('change', applyFilters);

els.scrape.addEventListener('click', ()=>withActiveTab(async id=>{
  await inject(id);
  const resp=await send(id,{type:'SCRAPE'});
  if(!resp?.ok) return alert(resp?.error||'Scrape failed');
  state.all=clean(resp.items||[]); rebuildChips(); state.query=''; els.q.value=''; applyFilters(); setStatus('Scraped');
}));
els.scrollScrape.addEventListener('click', ()=>withActiveTab(async id=>{
  await inject(id);
  const resp=await send(id,{type:'SCROLL_SCRAPE', times:6, pause:800});
  if(!resp?.ok) return alert(resp?.error||'Auto scrape failed');
  state.all=clean(resp.items||[]); rebuildChips(); state.query=''; els.q.value=''; applyFilters(); setStatus('Auto-scraped');
}));
els.pick.addEventListener('click', ()=>withActiveTab(async id=>{
  await inject(id); state.pickMode=!state.pickMode; await send(id,{type:'PICK_TOGGLE'}); els.pick.textContent=state.pickMode?'Picking…':'Pick';
}));
els.clear.addEventListener('click', ()=>{
  state.all=[]; state.filtered=[]; state.chips=[]; state.query=''; els.q.value='';
  els.grid.innerHTML=''; els.gallery.innerHTML=''; els.preview.textContent='';
  drawTagChart(); drawPriceChart(); rebuildChips(); applyFilters(); setStatus('Cleared');
});
els.copyJson.addEventListener('click', ()=>navigator.clipboard.writeText(JSON.stringify(state.filtered,null,2)).then(()=>setStatus('Copied JSON')));
els.dlJson.addEventListener('click', ()=>download('scrape.json', JSON.stringify(state.filtered,null,2), 'application/json'));
els.dlCsv.addEventListener('click', ()=>download('scrape.csv', toCSV(state.filtered), 'text/csv'));

// Receive PICK_RESULT (live when popup is open)
chrome.runtime.onMessage.addListener(msg=>{
  if(msg?.type==='PICK_RESULT'){ state.all=clean([...state.all,msg.item]); rebuildChips(); applyFilters(); }
});

// Button ripple (CSS ::after position)
document.addEventListener('pointermove', e=>{
  if(!(e.target instanceof HTMLButtonElement)) return;
  const r=e.target.getBoundingClientRect();
  e.target.style.setProperty('--x',(e.clientX-r.left)+'px');
  e.target.style.setProperty('--y',(e.clientY-r.top)+'px');
});

// Card tilt
document.addEventListener('pointermove', e=>{
  const card=e.target.closest?.('.card'); if(!card) return;
  const r=card.getBoundingClientRect(), x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height;
  const rx=(.5-y)*6, ry=(x-.5)*10;
  card.style.transform=`perspective(600px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-2px)`;
});
document.addEventListener('pointerleave', e=>{
  const card=e.target.closest?.('.card'); if(card) card.style.transform='';
}, true);

// Redraw charts if popup resizes
window.addEventListener('resize', ()=>{ drawTagChart(); drawPriceChart(); });

/* ===== Persist picks while popup is closed (requires bg.js solution) ===== */
const PICK_KEY = 'pickedItems';

async function absorbPicked() {
  return new Promise(res => {
    chrome.storage.local.get(PICK_KEY, out => {
      const list = Array.isArray(out[PICK_KEY]) ? out[PICK_KEY] : [];
      if (list.length) {
        state.all = clean([...state.all, ...list]);
        rebuildChips(); applyFilters();
        chrome.storage.local.set({[PICK_KEY]: []}, () => res(list.length));
      } else {
        res(0);
      }
    });
  });
}

// If picks arrive while popup is open (bg.js writes to storage), absorb and clear.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[PICK_KEY]) {
    const after = changes[PICK_KEY].newValue || [];
    if (after.length) {
      state.all = clean([...state.all, ...after]);
      rebuildChips(); applyFilters();
      chrome.storage.local.set({[PICK_KEY]: []});
    }
  }
});

// On popup open, pull any saved picks
absorbPicked().then(n => { if (n) setStatus(`Added ${n} picked`); });
