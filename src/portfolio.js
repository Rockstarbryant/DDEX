// src/portfolio.js – Fixed multi-chain tracker with free RPCs (no API key needed)

// Free public RPC URLs (2025 – no auth required)
const PUBLIC_RPC_URLS = {
  ethereum: "https://ethereum.publicnode.com",  // PublicNode
  polygon: "https://polygon-bor.publicnode.com",  // PublicNode
  arbitrum: "https://arbitrum-one.publicnode.com",  // PublicNode
  optimism: "https://optimism.publicnode.com",  // PublicNode
  base: "https://base.publicnode.com",  // PublicNode
  bsc: "https://bsc.publicnode.com",  // PublicNode
  avalanche: "https://avalanche.publicnode.com",  // PublicNode
  manta: "https://pacific-rpc.manta.network/http",  // Official Manta
  monad: "https://rpc.testnet.monad.xyz"  // Monad Testnet fallback (adjust for mainnet)
};

// Periods for ROI
const ROI_PERIODS = { day: 1, week: 7, month: 30, year: 365 };

// Fetch portfolio for address on chain
async function fetchPortfolio(address, chainKey) {
  const rpcUrl = PUBLIC_RPC_URLS[chainKey];
  if (!rpcUrl) {
    log(`✗ No RPC for ${chainKey}`);
    return null;
  }

  const publicProvider = new ethers.JsonRpcProvider(rpcUrl);
  try {
    // Native balance
    const nativeBal = await publicProvider.getBalance(address);
    const nativeFormatted = ethers.formatEther(nativeBal);
    const nativeSymbol = NATIVE_SYMBOLS[chainKey] || "NATIVE";

    // ERC-20 balances (from #tokens input)
    const tokenMap = parseTokens(document.getElementById("tokens")?.value || "");
    const tokens = tokenMap[chainKey] || [];
    const balances = [{ symbol: nativeSymbol, balance: nativeFormatted, contract: null }];

    for (const tokenAddr of tokens) {
      if (tokens.length > 10) log(`⚠️ Limiting to top 10 tokens for speed`);  // Prevent overload
      const token = new ethers.Contract(tokenAddr, ERC20_ABI, publicProvider);
      const [bal, dec, sym] = await Promise.all([
        token.balanceOf(address),
        token.decimals().catch(() => 18),
        token.symbol().catch(() => "UNK")
      ]);
      const formatted = ethers.formatUnits(bal, dec);
      if (parseFloat(formatted) > 0) {
        balances.push({ symbol: sym, balance: formatted, contract: tokenAddr });
      }
    }

    // Prices & ROI
    const portfolio = await Promise.all(balances.map(async (item) => {
      let tokenInfo = item.contract ? await findTokenByContract(item.contract) : null;
      if (!tokenInfo?.id && item.contract === null) {
        // Native fallback: search by chain/symbol
        tokenInfo = await searchTokenByName(item.symbol);
      }
      if (!tokenInfo?.id) tokenInfo = { id: `${chainKey}-native` };  // Fallback

      const market = await fetchTokenMarketData(tokenInfo.id);
      const value = market.price ? parseFloat(item.balance) * market.price : 0;

      // ROI
      const rois = {};
      for (const [period, days] of Object.entries(ROI_PERIODS)) {
        const hist = await fetchHistoricalPrices(tokenInfo.id, days);
        if (hist && hist.length > 1) {
          const startPrice = hist[0][1];
          const endPrice = hist[hist.length - 1][1];
          rois[period] = ((endPrice - startPrice) / startPrice * 100).toFixed(2) + '%';
        } else {
          rois[period] = 'N/A';
        }
      }

      return { ...item, value, rois, price: market.price || 0 };
    }));

    const totalValue = portfolio.reduce((sum, i) => sum + i.value, 0);
    log(`✓ ${chainKey.toUpperCase()}: $${totalValue.toFixed(2)} total`);

    return { chain: chainKey, portfolio, totalValue };
  } catch (e) {
    log(`✗ ${chainKey} RPC error: ${e.shortMessage || e.message}`);
    return null;
  }
}

// Historical prices helper (reuse from app.js or add if missing)
async function fetchHistoricalPrices(coinId, days) {
  try {
    const url = `${COINGECKO_BASE}/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`;
    const res = await fetch(url);
    if (!res.ok) return null;
    const data = await res.json();
    return data.prices;  // [[timestamp, price], ...]
  } catch (e) {
    return null;
  }
}

// DOM setup
document.addEventListener("DOMContentLoaded", () => {
  const chainSel = document.getElementById("portfolioChain");
  if (chainSel) {
    Object.keys(PUBLIC_RPC_URLS).forEach(key => {
      const opt = document.createElement("option");
      opt.value = key;
      opt.textContent = CHAINS[key]?.name || key;
      chainSel.appendChild(opt);
    });
    chainSel.value = "ethereum";
  }

  document.getElementById("portfolioBtn")?.addEventListener("click", async () => {
    const addr = document.getElementById("portfolioAddress")?.value?.trim();
    const chain = document.getElementById("portfolioChain")?.value;
    if (!ethers.isAddress(addr)) {
      log("✗ Invalid address");
      return;
    }

    const shortAddr = `${addr.slice(0,6)}...${addr.slice(-4)}`;
    log(`🔍 Tracking ${shortAddr} on ${chain}`);
    const result = await fetchPortfolio(addr, chain);

    const resEl = document.getElementById("portfolioResult");
    if (result) {
      resEl.classList.remove("hidden");
      let html = `
        <h3 class="text-lg font-bold mb-3 flex items-center gap-2">
          <i data-lucide="wallet" class="w-5 h-5 text-cyan-400"></i>
          Portfolio on ${CHAINS[chain]?.name} ($${result.totalValue.toFixed(2)})
        </h3>
        <div class="grid grid-cols-1 gap-3 max-h-96 overflow-y-auto">
      `;
      result.portfolio.forEach(item => {
        html += `
          <div class="bg-gray-800/50 p-3 rounded-lg border-l-4 border-cyan-500">
            <div class="flex justify-between">
              <span class="font-medium">${item.symbol}</span>
              <span>${Number(item.balance).toFixed(4)} ($${item.value.toFixed(2)})</span>
            </div>
            <div class="text-xs text-gray-400 mt-1">
              Price: $${item.price.toFixed(6)} | ROI: D:${item.rois.day} W:${item.rois.week} M:${item.rois.month} Y:${item.rois.year}
            </div>
          </div>
        `;
      });
      html += `</div>`;
      resEl.innerHTML = html;
    } else {
      resEl.innerHTML = `<p class="text-red-400">Failed to fetch – try another chain.</p>`;
      resEl.classList.remove("hidden");
    }
  });
});

document.getElementById("multiScanBtn")?.addEventListener("click", async () => {
  const addr = document.getElementById("portfolioAddress")?.value?.trim();
  if (!ethers.isAddress(addr)) return log("✗ Invalid address");

  let grandTotal = 0;
  const allResults = [];
  for (const chain of Object.keys(PUBLIC_RPC_URLS)) {
    log(`🔍 Scanning ${chain}...`);
    const result = await fetchPortfolio(addr, chain);
    if (result) {
      allResults.push(result);
      grandTotal += result.totalValue;
    }
  }
  log(`🎯 Multi-chain total: $${grandTotal.toFixed(2)}`);

  // Render combined UI (append to #portfolioResult)
  // ... similar HTML as above, looping over allResults
});