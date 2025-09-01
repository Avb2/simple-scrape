// popup.utils.js
window.canonicalUrl = function (u) {
  try {
    const a = document.createElement('a'); a.href = u; if (!a.protocol) return '';
    a.hash = ''; return a.href;
  } catch { return ''; }
};

const PRICE_RX = /(?:\$|USD\s*)?([0-9]{1,3}(?:[,\s][0-9]{3})*(?:\.[0-9]{2})|[0-9]+(?:\.[0-9]{2}))/;
const NUM_RX = /-?\d+(?:\.\d+)?/g;

window.cleanItems = function (items) {
  for (const it of items) {
    it.text = (it.text || '').trim().replace(/\s+/g, ' ');
    it.hrefOrSrc = canonicalUrl(it.hrefOrSrc || '') || it.hrefOrSrc || '';
    it.price = null;
    const pool = [it.text, it.hrefOrSrc, Object.values(it.attrs || {}).join(' ')].join(' ');
    const m = pool.match(PRICE_RX);
    if (m) it.price = parseFloat(m[1].replace(/,/g, ''));
    it.numbers = (pool.match(NUM_RX) || []).slice(0, 6).map(Number);
    it.hasImg = it.tag === 'img' || !!it.attrs?.src;
    it.hasLink = it.tag === 'a' || !!it.attrs?.href || /^https?:/.test(it.hrefOrSrc || '');
  }
  const seen = new Set(), out = [];
  for (const it of items) {
    const left = (it.text || '') + '|' + (it.hrefOrSrc || '');
    const key = left === '|' ? it.cssPath : left;
    if (seen.has(key)) continue; seen.add(key); out.push(it);
  }
  return out;
};

window.applyFilters = function () {
  const q = (state.query || '').toLowerCase();
  const activeChips = new Set(state.chips.filter(c => c.active).map(c => c.key));
  state.filtered = state.all.filter(it => {
    if (q) {
      const blob = [it.text || '', it.hrefOrSrc || '', it.tag || '', (it.classes || []).join(' '), JSON.stringify(it.attrs || {})].join(' ').toLowerCase();
      if (!blob.includes(q)) return false;
    }
    for (const key of activeChips) {
      if (key.startsWith('tag:')) { if (it.tag !== key.slice(4)) return false; }
      else if (key === 'hasImg' && !it.hasImg) return false;
      else if (key === 'hasLink' && !it.hasLink) return false;
      else if (key === 'hasPrice' && !(it.price > 0)) return false;
    }
    return true;
  });
  window.render();
};

window.countBy = function (list) {
  const m = {}; for (const x of list) m[x] = (m[x] || 0) + 1; return m;
};

window.histogram = function (arr, bins = 10) {
  const sorted = arr.slice().sort((a, b) => a - b);
  const min = sorted[0], max = sorted[sorted.length - 1], step = (max - min) / bins || 1;
  const values = new Array(bins).fill(0), labels = [];
  for (let i = 0; i < bins; i++) labels.push(`$${Math.round(min + i * step)}-${Math.round(min + (i + 1) * step)}`);
  for (const v of sorted) { const idx = Math.min(bins - 1, Math.floor((v - min) / step)); values[idx]++; }
  return { labels, values };
};

window.badge = function (t) {
  const s = document.createElement('span'); s.className = 'badge'; s.textContent = t; return s;
};
window.miniBtn = function (txt, fn) {
  const b = document.createElement('button'); b.textContent = txt; b.className = 'small'; b.addEventListener('click', fn); return b;
};
window.copy = function (t) { navigator.clipboard.writeText(t).then(() => setStatus('Copied')); };

window.toCSV = function (rows) {
  const headers = ['tag', 'id', 'classes', 'text', 'url', 'price', 'cssPath', 'attrs'];
  const esc = s => { const v = s == null ? '' : String(s); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push([r.tag, r.idAttr || '', (r.classes || []).join(' '), r.text || '', r.hrefOrSrc || '', r.price != null ? r.price : '', r.cssPath || '', JSON.stringify(r.attrs || {})].map(esc).join(','));
  }
  return lines.join('\n');
};
window.downloadBlob = function (name, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  chrome.downloads.download({ url, filename: name }, () => URL.revokeObjectURL(url));
};

// --- image helpers for gallery ---
function extFromPathOrType(u, type) {
  const path = (() => { try { return new URL(u).pathname.toLowerCase(); } catch { return ''; } })();
  if (/\.(png)(?:$|\?)/.test(path)) return '.png';
  if (/\.(jpe?g)(?:$|\?)/.test(path)) return '.jpg';
  if (/\.(webp)(?:$|\?)/.test(path)) return '.webp';
  if (/\.(gif)(?:$|\?)/.test(path)) return '.gif';
  if (/\.(svg)(?:$|\?)/.test(path)) return '.svg';
  if (/\.(bmp)(?:$|\?)/.test(path)) return '.bmp';
  if (/\.(tiff?)(?:$|\?)/.test(path)) return '.tif';
  if (type?.includes('png')) return '.png';
  if (type?.includes('jpeg') || type?.includes('jpg')) return '.jpg';
  if (type?.includes('webp')) return '.webp';
  if (type?.includes('gif')) return '.gif';
  if (type?.includes('svg')) return '.svg';
  return '';
}
function suggestBase(u) {
  try { const url = new URL(u); const last = url.pathname.split('/').filter(Boolean).pop() || 'image';
    return decodeURIComponent(last).split('?')[0].split('#')[0] || 'image';
  } catch { return 'image'; }
}


window.pickBestSrc = function (it) {
  const h = it.hrefOrSrc || '';
  const a = it.attrs?.src || '';
  const ok = u => /^https?:|^data:|^blob:/i.test(u);
  if (ok(h)) return h; if (ok(a)) return a; return '';
  
};



function sanitizeFilename(name, fallback = 'download') {
  return name.replace(/[<>:"/\\|?*\x00-\x1F]/g, '').trim() || fallback;
}


function suggestNameWithExt(u, type) {
  const base = suggestBase(u);
  const ext = extFromPathOrType(u, type);
  const withExt = ext && !base.toLowerCase().endsWith(ext) ? (base + ext) : base;
  return sanitizeFilename(withExt, 'image');
}

window.tryDownload = async function (url, mimeHint) {
  const filename = suggestNameWithExt(url, mimeHint);
  // 1) direct
  const direct = new Promise((res, rej) => {
    try {
      chrome.downloads.download({ url, filename, conflictAction: 'uniquify' }, id => {
        if (chrome.runtime.lastError) return rej(chrome.runtime.lastError);
        if (!id) return rej(new Error('no id')); res({ id, filename });
      });
    } catch (e) { rej(e); }
  });
  try { return await direct; }
  catch (_e) {
    // 2) bg fetch (no cookies)
    const resp = await sendToBg({ type: 'DOWNLOAD_IMAGE', url, filename });
    if (resp?.ok) return { id: resp.id, filename: resp.filename || filename };
    // 3) smart via content (with cookies/referrer)
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      const r2 = await sendToBg({ type: 'DOWNLOAD_IMAGE_SMART', url, filename, tabId: tab?.id });
      if (r2?.ok) return { id: r2.id, filename: r2.filename || filename };
    } catch {}
    throw new Error(resp?.error || 'download failed');
  }
};
