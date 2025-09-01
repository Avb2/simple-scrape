// popup.api.js
window.getActiveTabId = function () {
  return new Promise(r => chrome.tabs.query({ active: true, currentWindow: true }, t => r(t[0]?.id)));
};

window.injectContent = async function (tabId) {
  try { await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] }); } catch {}
};

window.sendToTab = function (tabId, msg) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, msg, resp => {
      if (chrome.runtime.lastError) return reject(chrome.runtime.lastError);
      resolve(resp);
    });
  });
};

window.withActiveTab = async function (fn) {
  const id = await getActiveTabId();
  if (id) return fn(id);
};

window.sendToBg = function (msg) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(msg, r => {
      if (chrome.runtime.lastError) return reject(chrome.runtime.lastError);
      resolve(r);
    });
  });
};
