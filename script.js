const FINNHUB_KEY = 'd4tmklpr01qnn6lls3ugd4tmklpr01qnn6lls3v0';
const BASE_URL = 'https://finnhub.io/api/v1';

const POPULAR_STOCKS = [
    "AAPL", "MSFT", "NVDA", "GOOGL", "AMZN", "META", "TSLA", "BRK.B", "LLY", "AVGO",
    "V", "JPM", "XOM", "WMT", "UNH", "MA", "PG", "JNJ", "HD", "COST",
    "MRK", "ORCL", "ABBV", "CVX", "BAC", "KO", "CRM", "PEP", "AMD", "NFLX",
    "TMO", "LIN", "WFC", "ADBE", "DIS", "MCD", "CSCO", "ACN", "ABT", "DHR",
    "INTU", "VZ", "QCOM", "TXN", "IBM", "PM", "CAT", "GE", "UBER", "ISRG",
    "SPY", "VOO", "QQQ", "DIA", "IWM"
];

// --- STATE ---
let watchlist = JSON.parse(localStorage.getItem('watchlist')) || [];
let portfolioData = [];
let sortState = { key: null, direction: 'asc' };

// --- DOM ELEMENTS ---
const tickerInput = document.getElementById('tickerInput');
const addBtn = document.getElementById('addBtn');
const refreshBtn = document.getElementById('refreshBtn');
// No exportBtn
const themeToggle = document.getElementById('themeToggle');
const portfolioBody = document.getElementById('portfolioBody');
const toastContainer = document.createElement('div');
toastContainer.id = 'toast-container';
document.body.appendChild(toastContainer);

const stockSuggestions = document.getElementById('stock-suggestions');
const tableHeaders = document.querySelectorAll('th[data-key]');
const elTopGainer = document.getElementById('topGainer');
const elTopLoser = document.getElementById('topLoser');

// --- INIT HELPERS ---

function initTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
        document.documentElement.setAttribute('data-theme', 'dark');
        themeToggle.textContent = '☀';
    } else {
        document.documentElement.removeAttribute('data-theme');
        themeToggle.textContent = '🌙';
    }
}

function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme');
    if (current === 'dark') {
        document.documentElement.removeAttribute('data-theme');
        localStorage.setItem('theme', 'light');
        themeToggle.textContent = '🌙';
    } else {
        document.documentElement.setAttribute('data-theme', 'dark');
        localStorage.setItem('theme', 'dark');
        themeToggle.textContent = '☀';
    }
}

function initAutocomplete() {
    stockSuggestions.innerHTML = '';
    POPULAR_STOCKS.sort().forEach(t => {
        const o = document.createElement('option'); o.value = t; stockSuggestions.appendChild(o);
    });
}

function showToast(msg, type = 'success') {
    const t = document.createElement('div');
    t.className = `toast ${type}`;
    t.innerHTML = `<span>${type === 'success' ? '✅' : '🚫'}</span> ${msg}`;
    toastContainer.appendChild(t);
    setTimeout(() => {
        t.style.animation = 'fadeOut 0.3s forwards';
        setTimeout(() => t.remove(), 300);
    }, 3000);
}

// --- DATA FETCHING ---

async function fetchAssetData(symbol) {
    try {
        const [quoteRes, profileRes, metricRes] = await Promise.all([
            fetch(`${BASE_URL}/quote?symbol=${symbol}&token=${FINNHUB_KEY}`),
            fetch(`${BASE_URL}/stock/profile2?symbol=${symbol}&token=${FINNHUB_KEY}`),
            fetch(`${BASE_URL}/stock/metric?symbol=${symbol}&metric=all&token=${FINNHUB_KEY}`)
        ]);

        const quoteData = await quoteRes.json();
        const profileData = await profileRes.json();
        const metricData = await metricRes.json();

        if (!quoteData || quoteData.c === 0) return { symbol: symbol.toUpperCase(), error: true };

        const companyName = profileData?.name || symbol;
        const logo = profileData?.logo || '';

        const high52 = metricData?.metric?.['52WeekHigh'] || quoteData.h;
        const low52 = metricData?.metric?.['52WeekLow'] || quoteData.l;

        return {
            symbol: symbol.toUpperCase(),
            name: companyName,
            logo: logo,
            price: quoteData.c,
            dayChange: quoteData.dp,
            high52: high52,
            low52: low52,
            peRatioDisplay: metricData?.metric?.peBasicExclExtraTTM?.toFixed(2) || 'N/A',
            marketCap: metricData?.metric?.marketCapitalization || 0,
            error: false
        };
    } catch (error) {
        console.error(`Finnhub Fetch Error (${symbol}):`, error);
        return { symbol: symbol.toUpperCase(), error: true };
    }
}

// Orchestrator
async function updateDashboard() {
    portfolioData = [];
    refreshBtn.disabled = true;

    const chunkSize = 4;
    for (let i = 0; i < watchlist.length; i += chunkSize) {
        const chunk = watchlist.slice(i, i + chunkSize);
        refreshBtn.innerHTML = `<span class="icon">↻</span> Updating...`;

        const promises = chunk.map(s => fetchAssetData(s));
        const results = await Promise.all(promises);

        portfolioData.push(...results);

        renderTable();
        calculateTopMovers();

        if (i + chunkSize < watchlist.length) await new Promise(r => setTimeout(r, 600));
    }

    refreshBtn.innerHTML = '<span class="icon">↻</span> Refresh';
    refreshBtn.disabled = false;
    showToast('Dashboard Updated', 'success');
}

// --- LOGIC ---

async function addToWatchlist() {
    const rawSymbol = tickerInput.value.trim().toUpperCase();
    if (!rawSymbol) return;

    if (watchlist.includes(rawSymbol)) {
        showToast('Already in Watchlist', 'error');
        tickerInput.value = '';
        return;
    }

    addBtn.disabled = true;
    addBtn.textContent = 'Checking...';

    const data = await fetchAssetData(rawSymbol);

    addBtn.disabled = false;
    addBtn.textContent = 'Add Asset';

    if (data.error) {
        showToast(`Symbol '${rawSymbol}' not found`, 'error');
        return;
    }

    watchlist.push(rawSymbol);
    portfolioData.push(data);

    localStorage.setItem('watchlist', JSON.stringify(watchlist));
    tickerInput.value = '';

    renderTable();
    calculateTopMovers();

    showToast(`${rawSymbol} Added!`, 'success');
}

window.removeFromWatchlist = (symbol) => {
    watchlist = watchlist.filter(s => s !== symbol);
    portfolioData = portfolioData.filter(d => d.symbol !== symbol);
    localStorage.setItem('watchlist', JSON.stringify(watchlist));

    renderTable();
    calculateTopMovers();
    showToast(`${symbol} Removed`, 'success');
};


// --- RENDER ---

function renderTable() {
    portfolioBody.innerHTML = '';

    // Sort
    if (sortState.key) {
        portfolioData.sort((a, b) => {
            let valA = a[sortState.key];
            let valB = b[sortState.key];
            if (typeof valA === 'string') valA = valA.toLowerCase();
            if (typeof valB === 'string') valB = valB.toLowerCase();
            if (a.error) return 1; if (b.error) return -1;
            if (valA < valB) return sortState.direction === 'asc' ? -1 : 1;
            if (valA > valB) return sortState.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }

    if (portfolioData.length === 0 && watchlist.length === 0) return;

    portfolioData.forEach(data => {
        const tr = document.createElement('tr');

        if (data.error) {
            tr.innerHTML = `<td>${data.symbol}</td><td colspan="6" class="text-red">Error Loading</td><td><button class="delete-btn" onclick="removeFromWatchlist('${data.symbol}')">Remove</button></td>`;
        } else {
            const badgeClass = data.dayChange >= 0 ? 'badge-green' : 'badge-red';
            const changeSign = data.dayChange > 0 ? '+' : '';
            const logoHtml = data.logo ? `<img src="${data.logo}" class="company-logo" onerror="this.replaceWith('🏢')">` : '🏢';

            // Range
            let rangePct = 0;
            if (data.high52 > data.low52) {
                rangePct = ((data.price - data.low52) / (data.high52 - data.low52)) * 100;
                rangePct = Math.max(0, Math.min(100, rangePct));
            }

            const formatVal = (v) => v ? new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v) : '-';
            const formatNum = (v) => v ? new Intl.NumberFormat('en-US', { notation: "compact", maximumFractionDigits: 1 }).format(v) : '-';
            const formatCap = (v) => {
                if (!v) return '-';
                if (v >= 1e6) return (v / 1e6).toFixed(1) + 'T';
                if (v >= 1e3) return (v / 1e3).toFixed(1) + 'B';
                return v.toFixed(0) + 'M';
            };

            tr.innerHTML = `
                <td><div class="company-wrapper">${logoHtml}<div><span style="font-weight:700;display:block;">${data.symbol}</span><span class="company-name" style="margin:0;">${data.name}</span></div></div></td>
                <td>${formatVal(data.price)}</td>
                <td><span class="${badgeClass}">${changeSign}${data.dayChange.toFixed(2)}%</span></td>
                <td>
                    <div class="range-wrapper">
                        <span class="range-val">${formatNum(data.low52)}</span>
                        <div class="range-track"><div class="range-dot" style="left:${rangePct}%;"></div></div>
                        <span class="range-val">${formatNum(data.high52)}</span>
                    </div>
                </td>
                <td>${data.peRatioDisplay}</td>
                <td>${formatCap(data.marketCap)}</td>
                <td style="text-align:center;"><button class="delete-btn" onclick="removeFromWatchlist('${data.symbol}')">Remove</button></td>
            `;
        }
        portfolioBody.appendChild(tr);
    });
}

function calculateTopMovers() {
    const cardGainer = elTopGainer.closest('.card');
    const cardLoser = elTopLoser.closest('.card');

    // Reset
    cardGainer.classList.remove('card-green');
    cardLoser.classList.remove('card-red');

    if (!portfolioData.length) {
        elTopGainer.textContent = '--';
        elTopLoser.textContent = '--';
        return;
    }

    const valid = portfolioData.filter(d => !d.error);
    if (!valid.length) return;

    const best = valid.reduce((p, c) => p.dayChange > c.dayChange ? p : c);
    const worst = valid.reduce((p, c) => p.dayChange < c.dayChange ? p : c);

    elTopGainer.innerHTML = `${best.symbol} <small>▲${best.dayChange.toFixed(2)}%</small>`;
    elTopLoser.innerHTML = `${worst.symbol} <small>▼${worst.dayChange.toFixed(2)}%</small>`;

    // Apply Colors
    cardGainer.classList.add('card-green');
    cardLoser.classList.add('card-red');
}

function handleHeaderClick(e) {
    const key = e.currentTarget.dataset.key;
    if (!key) return;
    if (sortState.key === key) sortState.direction = sortState.direction === 'asc' ? 'desc' : 'asc';
    else { sortState.key = key; sortState.direction = 'desc'; }

    tableHeaders.forEach(th => {
        th.classList.remove('sort-asc', 'sort-desc');
        if (th.dataset.key === sortState.key) th.classList.add(`sort-${sortState.direction}`);
    });
    renderTable();
}

// --- LISTENERS ---
addBtn.addEventListener('click', addToWatchlist);
tickerInput.addEventListener('keypress', (e) => { if (e.key === 'Enter') addToWatchlist(); });
refreshBtn.addEventListener('click', updateDashboard);
// No export listener
themeToggle.addEventListener('click', toggleTheme);
tableHeaders.forEach(th => th.addEventListener('click', handleHeaderClick));

// --- START ---
initTheme();
initAutocomplete();
if (watchlist.length > 0) updateDashboard();
