// bg.js
const KEY = 'pickedItems';
chrome.runtime.onInstalled.addListener(()=> chrome.storage.local.set({[KEY]: []}));

// Content sends picked elements here; we append to storage.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'PICK_RESULT') {
    chrome.storage.local.get(KEY, data => {
      const list = Array.isArray(data[KEY]) ? data[KEY] : [];
      list.push({...msg.item, _tabId: sender.tab?.id || null, _ts: Date.now()});
      chrome.storage.local.set({[KEY]: list}, () => sendResponse({ok:true}));
    });
    return true; // async
  }
});
