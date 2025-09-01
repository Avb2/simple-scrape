// bg.js
const KEY = 'pickedItems';

chrome.runtime.onInstalled.addListener(() =>
  chrome.storage.local.set({ [KEY]: [] })
);

// ---------- helpers ----------
function extFromType(t) {
  if (!t) return '';
  t = t.split(';')[0].trim().toLowerCase();
  const map = {
    'image/jpeg': '.jpg',
    'image/jpg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/svg+xml': '.svg',
    'image/bmp': '.bmp',
    'image/tiff': '.tif',
    'application/octet-stream': ''
  };
  return map[t] ?? '';
}

function nameFromDisposition(cd) {
  if (!cd) return '';
  const m = cd.match(/filename\*?=(?:UTF-8'')?("?)([^";]+)\1/i);
  return m ? decodeURIComponent(m[2]) : '';
}

function baseNameFromUrl(u) {
  try {
    const url = new URL(u);
    const last = url.pathname.split('/').filter(Boolean).pop() || 'image';
    return decodeURIComponent(last).split('?')[0].split('#')[0] || 'image';
  } catch {
    return 'image';
  }
}

function ensureExt(name, ext) {
  if (!ext) return name;
  const lower = name.toLowerCase();
  if (lower.endsWith(ext)) return name;
  if (/\.(png|jpe?g|webp|gif|svg|bmp|tiff?)$/i.test(lower)) return name;
  return name + ext;
}

// ---------- message handler ----------
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {

    if (msg?.type === 'PICK_RESULT') {
  chrome.storage.local.get(KEY, out => {
    const list = Array.isArray(out[KEY]) ? out[KEY] : [];
    list.push(msg.item);
    chrome.storage.local.set({ [KEY]: list }, () => {
      sendResponse({ ok: true });
    });
  });
  return true; // keep sendResponse alive
}
  // Basic direct download (no cookies). Keeps your existing behavior.
  if (msg?.type === 'DOWNLOAD_IMAGE') {
    (async () => {
      try {
        const r = await fetch(msg.url, { credentials: 'omit' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);

        const ct = r.headers.get('content-type') || '';
        const cd = r.headers.get('content-disposition') || '';
        const blob = await r.blob();

        let name =
          nameFromDisposition(cd) ||
          baseNameFromUrl(msg.url) ||
          msg.filename ||
          'image';
        const ext = extFromType(ct) || extFromType(blob.type) || '';
        name = ensureExt(name, ext);

        const objUrl = URL.createObjectURL(blob);
        chrome.downloads.download(
          { url: objUrl, filename: name, conflictAction: 'uniquify' },
          id => {
            URL.revokeObjectURL(objUrl);
            if (chrome.runtime.lastError)
              sendResponse({ ok: false, error: chrome.runtime.lastError.message });
            else sendResponse({ ok: true, id, filename: name });
          }
        );
      } catch (e) {
        sendResponse({ ok: false, error: String(e) });
      }
    })();
    return true; // async
  }

  // SMART path: ask the content script to fetch with credentials/referrer,
  // get a data: URL + best filename, then download from the service worker.
  if (msg?.type === 'DOWNLOAD_IMAGE_SMART') {
    (async () => {
      try {
        if (!msg.tabId || !msg.url) {
          throw new Error('Missing tabId or url');
        }

        // Bridge to the content script (which already implements FETCH_AS_DATA_URL)
        const resp = await new Promise((res, rej) => {
          chrome.tabs.sendMessage(
            msg.tabId,
            { type: 'FETCH_AS_DATA_URL', url: msg.url },
            r => {
              if (chrome.runtime.lastError) return rej(chrome.runtime.lastError);
              res(r);
            }
          );
        });

        if (!resp?.ok) {
          throw new Error(resp?.error || 'FETCH_AS_DATA_URL failed');
        }

        const contentType = resp.contentType || 'application/octet-stream';
        const suggested =
          resp.filename ||
          baseNameFromUrl(msg.url) ||
          msg.filename ||
          'image';
        const name = ensureExt(suggested, extFromType(contentType));

        chrome.downloads.download(
          { url: resp.dataUrl, filename: name, conflictAction: 'uniquify' },
          id => {
            if (chrome.runtime.lastError)
              sendResponse({ ok: false, error: chrome.runtime.lastError.message });
            else sendResponse({ ok: true, id, filename: name });
          }
        );
      } catch (e) {
        sendResponse({ ok: false, error: String(e) });
      }
    })();
    return true; // async
  }
});
