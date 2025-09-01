// popup.main.js
(function () {
  // absorb picked items persisted while popup was closed
  const PICK_KEY = 'pickedItems';
  function absorbPicked() {
    return new Promise(res => {
      chrome.storage.local.get(PICK_KEY, out => {
        const list = Array.isArray(out[PICK_KEY]) ? out[PICK_KEY] : [];
        if (list.length) {
          state.all = cleanItems([...state.all, ...list]);
          rebuildChips(); applyFilters();
          chrome.storage.local.set({ [PICK_KEY]: [] }, () => res(list.length));
        } else { res(0); }
      });
    });
  }

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes[PICK_KEY]) {
      const after = changes[PICK_KEY].newValue || [];
      if (after.length) {
        state.all = cleanItems([...state.all, ...after]);
        rebuildChips(); applyFilters();
        chrome.storage.local.set({ [PICK_KEY]: [] });
      }
    }
  });

  // initial UI setup
  rebuildChips(); applyFilters();
  absorbPicked().then(n => { if (n) setStatus(`Added ${n} picked`); });
})();
