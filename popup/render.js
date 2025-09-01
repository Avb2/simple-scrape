// popup.render.js

// ---------- chips ----------
window.rebuildChips = function () {
  const tags = countBy(state.all.map(x => x.tag));
  const topTags = Object.entries(tags)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([t]) => ({ type: 'tag', key: 'tag:' + t, label: t }));
  const basics = [
    { key: 'hasLink',  label: 'Links'  },
    { key: 'hasImg',   label: 'Images' },
    { key: 'hasPrice', label: 'Price'  },
  ];
  state.chips = [...topTags, ...basics].map(c => ({ ...c, active: false }));
  drawChips();
};

window.drawChips = function () {
  els.chips.innerHTML = '';
  for (const c of state.chips) {
    const b = document.createElement('button');
    b.className = 'chip' + (c.active ? ' active' : '');
    b.textContent = c.label;
    b.addEventListener('click', () => {
      c.active = !c.active;
      b.classList.toggle('active', c.active);
      applyFilters();
    });
    els.chips.appendChild(b);
  }
};

// ---------- cards ----------
function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

window.renderCards = function () {
  els.grid.innerHTML = '';

  for (const it of state.filtered.slice(0, 300)) {
    const card = el('div', 'card');

    const thumbUrl = it.hasImg ? (it.attrs?.src || it.hrefOrSrc || '') : '';
    const thumb = document.createElement(thumbUrl ? 'img' : 'div');
    thumb.className = 'thumb';
    if (thumbUrl) thumb.src = thumbUrl;
    card.appendChild(thumb);

    const meta = el('div', 'meta');

    const title = el('div', 'title', it.text || it.hrefOrSrc || it.tag);
    meta.appendChild(title);

    const line = el('div', 'line', it.hrefOrSrc || it.cssPath || '');
    meta.appendChild(line);

    const badges = el('div', 'badges');
    badges.appendChild(badge(it.tag));
    if (it.hasLink) badges.appendChild(badge('link'));
    if (it.hasImg)  badges.appendChild(badge('img'));
    if (it.price)   badges.appendChild(badge(`$${it.price.toFixed(2)}`));
    meta.appendChild(badges);

    const actions = el('div', 'actions');
    actions.append(
      miniBtn('CSS',  () => copy(JSON.stringify(it.cssPath))),
      miniBtn('Text', () => copy(it.text || '')),
      miniBtn('URL',  () => copy(it.hrefOrSrc || '')),
    );
    meta.appendChild(actions);

    card.appendChild(meta);

    // highlight (reads toggle at hover time)
    const onEnter = () => {
      if (!els.toggleHighlights.checked) return;
      withActiveTab(id =>
        sendToTab(id, { type: 'HIGHLIGHT', scrapeId: it.scrapeId }).catch(() => {})
      );
    };
    const onLeave = () => {
      if (!els.toggleHighlights.checked) return;
      withActiveTab(id =>
        sendToTab(id, { type: 'CLEAR_HIGHLIGHT' }).catch(() => {})
      );
    };
    card.addEventListener('mouseenter', onEnter);
    card.addEventListener('mouseleave', onLeave);

    els.grid.appendChild(card);
  }
};

// ---------- gallery ----------
window.renderGallery = function () {
  els.gallery.innerHTML = '';
  for (const it of state.filtered) {
    const imageUrl = pickBestSrc(it);
    if (!imageUrl) continue;

    const wrap = document.createElement('div');
    wrap.className = 'gallery-item';

    const img = document.createElement('img');
    img.src = imageUrl;
    img.title = (it.text || '').slice(0, 120);
    wrap.appendChild(img);

    const overlay = document.createElement('div');
    overlay.className = 'gallery-actions';

    const btnCopy = document.createElement('button');
    btnCopy.textContent = 'Copy';
    btnCopy.title = 'Copy URL';
    btnCopy.addEventListener('click', e => {
      e.stopPropagation();
      navigator.clipboard.writeText(imageUrl).then(() => setStatus('Copied URL'));
    });

    const btnDownload = document.createElement('button');
    btnDownload.textContent = 'Download';
    btnDownload.title = 'Download image';
    btnDownload.addEventListener('click', async e => {
      e.stopPropagation();
      try {
        await tryDownload(imageUrl);
        setStatus('Downloading…');
      } catch (err) {
        console.warn('download error', err);
        setStatus('Download failed');
      }
    });

    overlay.append(btnCopy, btnDownload);
    wrap.appendChild(overlay);
    els.gallery.appendChild(wrap);
  }
};

// ---------- stats ----------
window.renderStats = function () {
  els.countTotal.textContent = state.filtered.length;
  els.countUniqueLinks.textContent = new Set(
    state.filtered.map(x => x.hrefOrSrc).filter(Boolean)
  ).size;
  els.countImages.textContent = state.filtered.filter(x => x.hasImg).length;
  els.countPrices.textContent = state.filtered.filter(x => x.price > 0).length;

  // These come from popup.charts.js (Chart.js must be loaded before it)
  drawTagChart();
  drawPriceChart();
};

// ---------- main render ----------
window.render = function () {
  renderCards();
  renderGallery();
  renderStats();
  // export preview
  els.preview.textContent = JSON.stringify(state.filtered.slice(0, 20), null, 2);
};
