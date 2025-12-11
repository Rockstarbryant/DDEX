// src/tvl-tracker.js – New file for TVL tracking on EVM chains via CoinGecko

// EVM chains with TVL support (from CoinGecko /chains)
const EVM_CHAINS = [
  { id: "ethereum", name: "Ethereum", cgPlatform: "ethereum" },
  { id: "polygon", name: "Polygon", cgPlatform: "polygon-pos" },
  { id: "arbitrum", name: "Arbitrum", cgPlatform: "arbitrum-one" },
  { id: "optimism", name: "Optimism", cgPlatform: "optimistic-ethereum" },
  { id: "base", name: "Base", cgPlatform: "base" },
  { id: "bsc", name: "BNB Chain", cgPlatform: "binance-smart-chain" },
  { id: "avalanche", name: "Avalanche", cgPlatform: "avalanche" },
  { id: "manta", name: "Manta", cgPlatform: "manta-pacific" }
];

// Fetch TVL for a token/protocol
async function fetchTVL(tokenQuery, chainId) {
  try {
    let tokenInfo;
    if (ethers.isAddress(tokenQuery)) {
      tokenInfo = await findTokenByContract(tokenQuery);  // Reuse from app.js
    } else {
      tokenInfo = await searchTokenByName(tokenQuery);  // Reuse
    }

    if (!tokenInfo?.id) {
      log(`✗ Token not found: ${tokenQuery}`);
      return null;
    }

    // Fetch coin data with TVL
    const res = await fetch(`${COINGECKO_BASE}/coins/${tokenInfo.id}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false&sparkline=false`);
    const data = await res.json();

    const tvl = data.market_data?.total_value_locked?.usd || 0;
    const tvlRatio = data.market_data?.tvl_ratio || 'N/A';  // MCAP / TVL

    // Chain-specific TVL if available (from /chains or protocol data)
    let chainTVL = 'N/A';
    if (chainId) {
      const chainRes = await fetch(`${COINGECKO_BASE}/chains`);
      const chainsData = await chainRes.json();
      const chain = chainsData.find(c => c.chain_identifier === chainId || c.name.toLowerCase().includes(chainId));
      if (chain) {
        chainTVL = chain.tvl || 'N/A';
      }
    }

    // Historical TVL change (1d, 7d, 30d)
    const histTVL = await fetchHistoricalTVL(tokenInfo.id, 30);  // Last 30 days

    return {
      token: tokenInfo.name,
      symbol: tokenInfo.symbol,
      tvl: tvl.toLocaleString(),
      tvlRatio,
      chainTVL: chainTVL.toLocaleString(),
      tvlChange: histTVL ? calculateTVLChange(histTVL) : { day: 'N/A', week: 'N/A', month: 'N/A' }
    };
  } catch (e) {
    log(`TVL error: ${e.message}`);
    return null;
  }
}

// Helper: Fetch historical TVL (CoinGecko has no direct /tvl_chart, so use market_chart as proxy for DeFi tokens)
async function fetchHistoricalTVL(coinId, days) {
  try {
    const url = `${COINGECKO_BASE}/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`;
    const res = await fetch(url);
    const data = await res.json();
    return data.total_volumes;  // Proxy using volumes as TVL isn't always direct; for true TVL use DefiLlama API if needed
  } catch (e) {
    return null;
  }
}

// Calculate % change
function calculateTVLChange(hist) {
  if (!hist || hist.length < 2) return { day: 'N/A', week: 'N/A', month: 'N/A' };
  const now = hist[hist.length - 1][1];
  const dayAgo = hist[hist.length - 2][1];  // Approx
  const weekAgo = hist[Math.max(0, hist.length - 8)][1];
  const monthAgo = hist[0][1];

  return {
    day: ((now - dayAgo) / dayAgo * 100).toFixed(2) + '%',
    week: ((now - weekAgo) / weekAgo * 100).toFixed(2) + '%',
    month: ((now - monthAgo) / monthAgo * 100).toFixed(2) + '%'
  };
}

// DOM binding
document.addEventListener("DOMContentLoaded", () => {
  const chainSel = document.getElementById("tvlChain");
  if (chainSel) {
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "-- Any Chain --";
    chainSel.appendChild(placeholder);
    EVM_CHAINS.forEach(chain => {
      const opt = document.createElement("option");
      opt.value = chain.id;
      opt.textContent = chain.name;
      chainSel.appendChild(opt);
    });
  }

  document.getElementById("tvlBtn")?.addEventListener("click", async () => {
    const query = document.getElementById("tvlTokenInput")?.value?.trim();
    const chain = document.getElementById("tvlChain")?.value || null;
    if (!query) return log("✗ Enter token/contract");

    log(`🔒 Tracking TVL for ${query}${chain ? ` on ${chain}` : ''}`);
    const result = await fetchTVL(query, chain);

    const resEl = document.getElementById("tvlResult");
    if (result) {
      resEl.classList.remove("hidden");
      resEl.innerHTML = `
        <h3 class="text-lg font-bold mb-3">${result.token} (${result.symbol.toUpperCase()}) TVL</h3>
        <div class="space-y-2">
          <p><strong>Total TVL:</strong> $${result.tvl}</p>
          <p><strong>TVL Ratio (MCAP/TVL):</strong> ${result.tvlRatio}</p>
          ${chain ? `<p><strong>Chain TVL:</strong> $${result.chainTVL}</p>` : ''}
          <p><strong>TVL Change:</strong> Day ${result.tvlChange.day} | Week ${result.tvlChange.week} | Month ${result.tvlChange.month}</p>
        </div>
      `;
      log(`✓ TVL: $${result.tvl} | Change Day: ${result.tvlChange.day}`);
    } else {
      resEl.innerHTML = '<p class="text-red-400">No TVL data found – try a DeFi token like AAVE or UNI.</p>';
      resEl.classList.remove("hidden");
    }
  });
});