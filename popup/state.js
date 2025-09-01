// popup.state.js
window.state = {
  all: [],
  filtered: [],
  chips: [],
  query: '',
  pickMode: false
};

// element refs
window.els = {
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
  status: document.getElementById('status'),
  tabs: document.querySelectorAll('.tabs button'),
  panels: document.querySelectorAll('.panel')
};

window.setStatus = function (s) {
  els.status.textContent = s || '';
  if (!s) return;
  setTimeout(() => { if (els.status.textContent === s) els.status.textContent = ''; }, 2200);
};
