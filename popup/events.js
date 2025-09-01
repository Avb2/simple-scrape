// popup.events.js
(function () {
  // tabs
  els.tabs.forEach(b => b.addEventListener('click', () => {
    els.tabs.forEach(x => x.classList.remove('active'));
    els.panels.forEach(p => p.classList.remove('active'));
    b.classList.add('active');
    document.getElementById(b.dataset.tab).classList.add('active');
  }));

  // search + filters
  els.q.addEventListener('input', () => { state.query = els.q.value; applyFilters(); });

  // viewport checkbox currently informational (gather scrapes viewport items)
  els.onlyViewport.addEventListener('change', () => applyFilters());

  // scrape
  els.scrape.addEventListener('click', () => withActiveTab(async id => {
    await injectContent(id);
    const resp = await sendToTab(id, { type: 'SCRAPE' });
    if (!resp?.ok) return alert(resp?.error || 'Scrape failed');
    state.all = cleanItems(resp.items || []);
    rebuildChips(); state.query = ''; els.q.value = '';
    applyFilters(); setStatus('Scraped');
  }));

  // auto-scroll scrape
  els.scrollScrape.addEventListener('click', () => withActiveTab(async id => {
    await injectContent(id);
    const resp = await sendToTab(id, { type: 'SCROLL_SCRAPE', times: 6, pause: 800 });
    if (!resp?.ok) return alert(resp?.error || 'Auto scrape failed');
    state.all = cleanItems(resp.items || []);
    rebuildChips(); state.query = ''; els.q.value = '';
    applyFilters(); setStatus('Auto-scraped');
  }));

  // pick mode
  els.pick.addEventListener('click', () => withActiveTab(async id => {
    await injectContent(id);
    state.pickMode = !state.pickMode;
    await sendToTab(id, { type: 'PICK_TOGGLE' });
    els.pick.textContent = state.pickMode ? 'Picking…' : 'Pick';
  }));

  // clear
  els.clear.addEventListener('click', () => {
    state.all = []; state.filtered = []; state.chips = []; state.query = ''; els.q.value = '';
    els.grid.innerHTML = ''; els.gallery.innerHTML = ''; els.preview.textContent = '';
    drawTagChart(); drawPriceChart(); rebuildChips(); applyFilters(); setStatus('Cleared');
  });

  // export
  els.copyJson.addEventListener('click', () =>
    navigator.clipboard.writeText(JSON.stringify(state.filtered, null, 2)).then(() => setStatus('Copied JSON'))
  );
  els.dlJson.addEventListener('click', () => downloadBlob('scrape.json', JSON.stringify(state.filtered, null, 2), 'application/json'));
  els.dlCsv.addEventListener('click', () => downloadBlob('scrape.csv', toCSV(state.filtered), 'text/csv'));

  // live PICK_RESULT while popup open
  chrome.runtime.onMessage.addListener(msg => {
    if (msg?.type === 'PICK_RESULT') {
      state.all = cleanItems([...state.all, msg.item]);
      rebuildChips(); applyFilters();
    }
  });

  // subtle UI extras
  document.addEventListener('pointermove', e => {
    if (!(e.target instanceof HTMLButtonElement)) return;
    const r = e.target.getBoundingClientRect();
    e.target.style.setProperty('--x', (e.clientX - r.left) + 'px');
    e.target.style.setProperty('--y', (e.clientY - r.top) + 'px');
  });

  document.addEventListener('pointermove', e => {
    const card = e.target.closest?.('.card'); if (!card) return;
    const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    const rx = (.5 - y) * 6, ry = (x - .5) * 10;
    card.style.transform = `perspective(600px) rotateX(${rx}deg) rotateY(${ry}deg) translateY(-2px)`;
  });
  document.addEventListener('pointerleave', e => {
    const card = e.target.closest?.('.card'); if (card) card.style.transform = '';
  }, true);

  window.addEventListener('resize', () => { drawTagChart(); drawPriceChart(); });
})();
