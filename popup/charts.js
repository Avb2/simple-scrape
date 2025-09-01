// popup.charts.js


// if (!window.Chart) {
//   console.warn('Chart.js not loaded yet');
//   // Defer drawing until later; your render() will call draw* again
// }


function waitForChart(cb, tries = 40) {
  if (window.Chart) return cb();
  const t = setInterval(() => {
    if (window.Chart) { 
      clearInterval(t); 
      cb(); 
    } else if (--tries <= 0) { 
      clearInterval(t); 
      console.warn('Chart.js not loaded'); 
    }
  }, 50);
}



let tagChartInstance = null;
let priceChartInstance = null;


window.redrawCharts = function () {
  if (typeof drawTagChart === 'function') drawTagChart();
  if (typeof drawPriceChart === 'function') drawPriceChart();
};


window.drawTagChart = function () {
  const counts = countBy(state.filtered.map(x => x.tag));
  const data = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 10);

  if (!window.Chart || !els.tagChart) return;
  if (tagChartInstance) tagChartInstance.destroy();
  tagChartInstance = new Chart(els.tagChart.getContext('2d'), {
    type: 'bar',
    data: {
      labels: data.map(d => d[0]),
      datasets: [{
        label: 'Top Tags',
        data: data.map(d => d[1]),
        borderWidth: 1
      }]
    },
    options: {
      responsive: false,
      scales: { y: { beginAtZero: true, grid: { display: true } }, x: { grid: { display: false } } },
      plugins: { legend: { display: false }, tooltip: { enabled: true } }
    }
  });
};

window.drawPriceChart = function () {
  if (!window.Chart || !els.priceChart) return;

  const prices = state.filtered.map(x => x.price).filter(x => x > 0);
  if (priceChartInstance) { priceChartInstance.destroy(); priceChartInstance = null; }

  if (!prices.length) {
    const ctx = els.priceChart.getContext('2d');
    ctx.clearRect(0, 0, els.priceChart.width, els.priceChart.height);
    ctx.fillStyle = '#9ca3af'; ctx.font = '12px system-ui';
    ctx.fillText('No price data', 10, 20);
    return;
  }

  const bins = histogram(prices, 8);
  priceChartInstance = new Chart(els.priceChart.getContext('2d'), {
    type: 'bar',
    data: {
      labels: bins.labels,
      datasets: [{
        label: 'Price Distribution',
        data: bins.values,
        borderWidth: 1
      }]
    },
    options: {
      responsive: false,
      scales: { y: { beginAtZero: true, grid: { display: true } }, x: { grid: { display: false } } },
      plugins: { legend: { display: false }, tooltip: { enabled: true } }
    }
  });
};



document.addEventListener('DOMContentLoaded', () => {
  waitForChart(() => {
    if (window.redrawCharts) window.redrawCharts();
    else {
      // Fallback: draw immediately if no redraw function
      if (typeof drawTagChart === 'function') drawTagChart();
      if (typeof drawPriceChart === 'function') drawPriceChart();
    }
  });
});
