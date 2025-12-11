// ============ LOGGING ===============
const logEl = document.getElementById("log");
function log(...args) {
  logEl.textContent += args.join(" ") + "\n";
  logEl.scrollTop = logEl.scrollHeight;
  console.log(...args); // also show in devtools
}

// ============ CHAIN CONFIGS ==========
// Supported Chains (from your original app.js)
const supportedChains = [
  { id: "ethereum", name: "Ethereum", chainId: 1, chainIdHex: "0x1" },
  { id: "polygon", name: "Polygon", chainId: 137, chainIdHex: "0x89" },
  { id: "arbitrum", name: "Arbitrum One", chainId: 42161, chainIdHex: "0xa4b1" },
  { id: "optimism", name: "Optimism", chainId: 10, chainIdHex: "0xa" },
  { id: "base", name: "Base", chainId: 8453, chainIdHex: "0x2105" },
  { id: "bsc", name: "BNB Smart Chain", chainId: 56, chainIdHex: "0x38" },
  { id: "avalanche", name: "Avalanche C-Chain", chainId: 43114, chainIdHex: "0xa86a" },
  { id: "manta", name: "Manta Pacific", chainId: 169, chainIdHex: "0xa9" },
  { id: "monad", name: "Monad Testnet", chainId: 20143, chainIdHex: "0x4eaf" }
];

// Create lookup
const CHAINS = {};
supportedChains.forEach(chain => {
  CHAINS[chain.id] = chain;
});

// Native symbols (add more if needed)
const NATIVE_SYMBOLS = {
  ethereum: "ETH",
  polygon: "MATIC",
  bsc: "BNB",
  arbitrum: "ETH",
  optimism: "ETH",
  base: "ETH",
  avalanche: "AVAX",
  manta: "ETH",
  monad: "MONAD"
};

// Kyber-supported chain IDs
const KYBER_CHAIN_IDS = {
  ethereum: 1,
  polygon: 137,
  bsc: 56,
  arbitrum: 42161,
  optimism: 10,
  base: 8453,
  avalanche: 43114
  // Add more if Kyber expands
};

// ============ LOAD CHAIN DROPDOWNS ==========
function loadChainDropdown() {
  const dropdown = document.getElementById("chainSelect");
  const placeholder = document.createElement("option");
  placeholder.value = ""; placeholder.textContent = "-- Select a chain --"; placeholder.disabled = true; placeholder.selected = true;
  dropdown.appendChild(placeholder);

  supportedChains.forEach(chain => {
    const option = document.createElement("option");
    option.value = chain.id;
    option.textContent = chain.name;
    dropdown.appendChild(option);
  });
}

// Trade-specific chain dropdown
function populateTradeChainDropdown() {
  const sel = document.getElementById("tradeChain");
  sel.innerHTML = "";
  supportedChains.forEach(chain => {
    const opt = document.createElement("option");
    opt.value = chain.id;
    opt.textContent = chain.name;
    sel.appendChild(opt);
  });
  sel.value = "ethereum"; // default
}

window.addEventListener("DOMContentLoaded", () => {
  loadChainDropdown();
  populateTradeChainDropdown();
});

// ============ ERC20 ABI ==========
const ERC20_ABI = [
  "function balanceOf(address) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)"
];

// ============ GLOBALS ==========
let provider, signer, userAddress;
let STOP = false;
let currentTradeChain = "ethereum"; // default

// ============ CONNECT WALLET ==========
document.getElementById("connectBtn").onclick = async () => {
  if (!window.ethereum) {
    alert("MetaMask not detected — use http://localhost not file://");
    return;
  }
  provider = new ethers.BrowserProvider(window.ethereum);
  await provider.send("eth_requestAccounts", []);
  signer = await provider.getSigner();
  userAddress = await signer.getAddress();

  document.getElementById("connectBtn").textContent = 
    userAddress.slice(0, 6) + "..." + userAddress.slice(-4);

  log("Connected:", userAddress);
};

// ============ HELPER: Get selected chain ==========
function getSelectedChain() {
  const select = document.getElementById("chainSelect");
  return CHAINS[select.value] || null;
}

// Trade chain handler
document.getElementById("tradeChain")?.addEventListener("change", (e) => {
  currentTradeChain = e.target.value;
  log("Trade chain set to:", CHAINS[currentTradeChain].name);
});

// ============ SWITCH CHAIN ==========
async function switchChain(chainKey) {
  const chain = CHAINS[chainKey];
  if (!chain) return log("Unknown chain:", chainKey);

  try {
    await provider.send("wallet_switchEthereumChain", [{ chainId: chain.chainIdHex }]);
    provider = new ethers.BrowserProvider(window.ethereum);
    signer = await provider.getSigner();
    userAddress = await signer.getAddress();
    log("Switched to:", chain.name);
  } catch (error) {
    if (error.code === 4902 || error.code === -32603) {
      log("Chain not added to wallet. Add it manually.");
    } else {
      log("Switch failed:", error.message);
    }
  }
}

// ... (your original parseTokens, scan balances, stop, CoinGecko functions remain unchanged here)
// Keep all your existing code for scanning, token search, etc. up to the end of tokenSearchBtn handler.
// It already sets window.selectedToken and unhides #tradeBox.

// ============ TRADE FUNCTIONS (integrated from trade.js, refined) ==========
async function fetchTokenDecimals(contractAddr) {
  if (contractAddr === "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE") return 18;
  const token = new ethers.Contract(contractAddr, ERC20_ABI, provider);
  return await token.decimals();
}

function renderTradeSummary(data) {
  document.getElementById("tradeSummary").classList.remove("hidden");
  document.getElementById("summaryFrom").textContent = data.fromSymbol || "—";
  document.getElementById("summaryTo").textContent = data.toSymbol || "—";
  document.getElementById("summaryInput").textContent = data.inputAmount || "—";
  document.getElementById("summaryExpected").textContent = data.expectedOut || "—";
  document.getElementById("summaryMin").textContent = data.minReceived || "—";
  document.getElementById("summaryImpact").textContent = data.priceImpact || "—";
  document.getElementById("summaryGas").textContent = data.gasEstimate ? data.gasEstimate.toLocaleString() : "—";
  document.getElementById("summaryFee").textContent = data.networkFeeUSD ? `$${data.networkFeeUSD.toFixed(4)}` : "$—";
}

async function onQuoteClicked() {
  try {
    if (!window.selectedToken?.contract) return log("No token selected for trade");
    if (!userAddress) return log("Connect wallet first");
    if (!KYBER_CHAIN_IDS[currentTradeChain]) return log("Selected chain not supported by KyberSwap");

    await switchChain(currentTradeChain);

    const amountInput = document.getElementById("tradeAmount").value;
    if (!amountInput || isNaN(amountInput) || Number(amountInput) <= 0) return log("Enter valid amount");

    const isBuy = document.getElementById("quoteBtn").textContent.toLowerCase().includes("buy"); // adjust if you have separate buttons
    const fromNative = isBuy;
    const srcToken = fromNative ? "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE" : window.selectedToken.contract;
    const dstToken = fromNative ? window.selectedToken.contract : "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";
    const decimals = fromNative ? 18 : window.selectedToken.decimals || await fetchTokenDecimals(srcToken);
    const amountWei = ethers.parseUnits(amountInput, decimals).toString();

    const slippageBps = parseInt(document.getElementById("slippage")?.value || "50"); // 0.5% default -> 50 bps

    const body = {
      tokenIn: srcToken,
      tokenOut: dstToken,
      amountIn: amountWei,
      to: userAddress,
      slippageTolerance: slippageBps,
      source: "YourAppName" // replace with your app name to avoid rate limits
    };

    const res = await fetch(`https://aggregator-api.kyberswap.com/${currentTradeChain}/route/build`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });

    if (!res.ok) throw new Error(`Kyber API error: ${res.status} ${await res.text()}`);

    const payload = await res.json();
    window._latestKyberPayload = payload.data; // store for execute

    const route = payload.data?.routeSummary || {};
    const expectedOut = ethers.formatUnits(route.amountOut || "0", fromNative ? (window.selectedToken.decimals || 18) : 18);
    const minReceived = Number(expectedOut) * (1 - slippageBps / 10000);

    renderTradeSummary({
      fromSymbol: fromNative ? NATIVE_SYMBOLS[currentTradeChain] : window.selectedToken.symbol,
      toSymbol: fromNative ? window.selectedToken.symbol : NATIVE_SYMBOLS[currentTradeChain],
      inputAmount: amountInput,
      expectedOut: Number(expectedOut).toFixed(8),
      minReceived: minReceived.toFixed(8),
      priceImpact: route.priceImpact ? `${(route.priceImpact * 100).toFixed(2)}%` : "—",
      gasEstimate: route.estimatedGas || 0,
      networkFeeUSD: 0 // optional: implement estimate like in your old code
    });

    log("Quote ready");
  } catch (e) {
    log("Quote error:", e.message || e);
  }
}

async function executeTrade(isBuy) {
  try {
    if (!window._latestKyberPayload) {
      log("No quote — get quote first");
      await onQuoteClicked();
      if (!window._latestKyberPayload) return;
    }

    const txObj = window._latestKyberPayload;
    if (!txObj || !txObj.to || !txObj.data) throw new Error("Invalid transaction data");

    // For sell: check/approve if needed
    if (!isBuy) {
      const allowanceTarget = txObj.allowanceTarget || txObj.to;
      if (allowanceTarget) {
        const token = new ethers.Contract(window.selectedToken.contract, ERC20_ABI, signer);
        const allowance = await token.allowance(userAddress, allowanceTarget);
        const amountWei = ethers.parseUnits(document.getElementById("tradeAmount").value, window.selectedToken.decimals || 18);
        if (allowance < amountWei) {
          log("Approving token...");
          const approveTx = await token.approve(allowanceTarget, ethers.MaxUint256);
          await approveTx.wait();
          log("Approved");
        }
      }
    }

    const txHash = await window.ethereum.request({
      method: "eth_sendTransaction",
      params: [txObj]
    });

    log(`${isBuy ? "Buy" : "Sell"} TX sent: ${txHash}`);
  } catch (e) {
    log("Trade error:", e.message || e);
  }
}

// Bind trade buttons
document.getElementById("quoteBtn")?.addEventListener("click", onQuoteClicked);
document.getElementById("buyBtn")?.addEventListener("click", () => executeTrade(true));
document.getElementById("sellBtn")?.addEventListener("click", () => executeTrade(false));

// (Your original scan, stop, CoinGecko code goes here — unchanged)

// ============ PARSE TOKENS ==========
function parseTokens(text) {
  const lines = text.split("\n").map(l => l.trim()).filter(Boolean);
  const map = {};

  for (const line of lines) {
    const [chain, token] = line.split(",").map(x => x.trim());
    if (chain && token) {
      if (!map[chain]) map[chain] = [];
      map[chain].push(token);
    }
  }
  return map;
}

// ============ SCAN BALANCES ==========
document.getElementById("scanBtn").onclick = async () => {
  try {
    STOP = false;
    log("=== Starting scan ===");

    if (!signer) {
      alert("Connect wallet first");
      return;
    }

    const chain = getSelectedChain();
    if (!chain) {
      alert("Please select a chain first");
      return;
    }

    // Parse tokens
    const tokenMap = parseTokens(document.getElementById("tokens")?.value || "");

    // === SCAN ONLY THE SELECTED CHAIN ===
    if (STOP) return;
    await switchChain(chain.id);
    log("--- Scanning", chain.name, `(${chain.id})`);

    // Native balance
    const nativeBal = await provider.getBalance(userAddress);
    log(`${chain.name} Native:`, ethers.formatEther(nativeBal));

    // ERC20 tokens for this chain
    const tokens = tokenMap[chain.id] || [];
    for (const tokenAddr of tokens) {
      if (STOP) break;
      try {
        const token = new ethers.Contract(tokenAddr, ERC20_ABI, provider);
        const [balance, decimals, symbol] = await Promise.all([
          token.balanceOf(userAddress),
          token.decimals().catch(() => 18),
          token.symbol().catch(() => "UNKNOWN")
        ]);
        const formatted = ethers.formatUnits(balance, decimals);
        if (parseFloat(formatted) > 0) {
          log(`${symbol}: ${formatted}`);
        }
      } catch (err) {
        log(`Failed ${tokenAddr}:`, err.message.split('\n')[0]);
      }
    }

    log("=== Scan completed ===");
  } catch (err) {
    log("Scan error:", err.message);
    console.error(err);
  }
};

// ============ STOP ==========
document.getElementById("stopBtn").onclick = () => {
  STOP = true;
  log("Stop requested — will finish current token");
};

const COINGECKO_BASE = "https://api.coingecko.com/api/v3";

// ============ FIND TOKEN BY CONTRACT ADDRESS ==========
// Optimized: fetch small coin info on demand instead of full list
async function findTokenByContract(address) {
  // Try common platforms in order for speed; we only need to detect contract -> platform
  // Map local simplified platform names to coingecko platform ids
  const platformCandidates = [
    { key: "ethereum", cg: "ethereum" },
    { key: "polygon", cg: "polygon-pos" },
    { key: "bsc", cg: "binance-smart-chain" },
    { key: "arbitrum", cg: "arbitrum" },
    { key: "optimism", cg: "optimistic-ethereum" },
    { key: "base", cg: "base" },
    { key: "avalanche", cg: "avalanche" }
  ];

  address = address.toLowerCase();

  for (const p of platformCandidates) {
    try {
      const url = `${COINGECKO_BASE}/coins/${p.cg}/contract/${address}`;
      const res = await fetch(url);
      if (!res.ok) continue;
      const data = await res.json();
      // found
      return {
        id: data.id,
        name: data.name,
        symbol: data.symbol,
        contract: address,
        platform: p.key // local key (ethereum, polygon etc.)
      };
    } catch (e) {
      // ignore and continue
    }
  }

  return null;
}

// ============ SEARCH TOKEN BY NAME ==========
// Try coingecko search and then fetch its platforms to find a contract (prefer ethereum)
async function searchTokenByName(name) {
  const res = await fetch(`${COINGECKO_BASE}/search?query=${encodeURIComponent(name)}`);
  const data = await res.json();

  if (!data || !data.coins || data.coins.length === 0) return null;

  const t = data.coins[0]; // best match
  // fetch coin full data to get platforms / contract addresses
  try {
    const coinRes = await fetch(`${COINGECKO_BASE}/coins/${t.id}`);
    if (!coinRes.ok) return { id: t.id, name: t.name, symbol: t.symbol, contract: null, platform: null };
    const coinData = await coinRes.json();
    // pick a platform and address (prefer ethereum, then polygon, bsc)
    const prefer = ["ethereum", "polygon-pos", "binance-smart-chain", "arbitrum", "optimistic-ethereum", "base", "avalanche"];
    let foundAddr = null;
    let foundPlatform = null;
    for (const p of prefer) {
      const addr = coinData.platforms && coinData.platforms[p];
      if (addr) {
        foundAddr = addr;
        foundPlatform = p;
        break;
      }
    }
    return {
      id: coinData.id,
      name: coinData.name,
      symbol: coinData.symbol,
      contract: foundAddr ? foundAddr.toLowerCase() : null,
      platform: foundPlatform ? (foundPlatform === "polygon-pos" ? "polygon" : (foundPlatform === "binance-smart-chain" ? "bsc" : (foundPlatform === "optimistic-ethereum" ? "optimism" : (foundPlatform === "arbitrum" ? "arbitrum" : (foundPlatform === "base" ? "base" : (foundPlatform === "avalanche" ? "avalanche" : foundPlatform)))))) : null
    };
  } catch (e) {
    return { id: t.id, name: t.name, symbol: t.symbol, contract: null, platform: null };
  }
}

// ============ FETCH TOKEN MARKET DATA ==========
// using coingecko coin id (works even if we have contract)
async function fetchTokenMarketData(id) {
  try {
    const res = await fetch(`${COINGECKO_BASE}/coins/${id}`);
    const data = await res.json();
    return {
      price: data.market_data?.current_price?.usd,
      marketCap: data.market_data?.market_cap?.usd,
      fdv: data.market_data?.fully_diluted_valuation?.usd
    };
  } catch (e) {
    return { price: null, marketCap: null, fdv: null };
  }
}

// ============ TOKEN SEARCH HANDLER ==========
if (document.getElementById("tokenSearchBtn")) {
  document.getElementById("tokenSearchBtn").onclick = async () => {
    const input = document.getElementById("tokenSearchInput").value.trim();
    const resultEl = document.getElementById("tokenSearchResult");

    resultEl.innerHTML = "Searching...";

    let tokenInfo = null;

    if (!input) {
      resultEl.innerHTML = "<span class='text-red-400'>Please enter a contract address or token name</span>";
      return;
    }

    if (ethers.isAddress(input)) {
      tokenInfo = await findTokenByContract(input);
    } else {
      tokenInfo = await searchTokenByName(input);
    }

    if (!tokenInfo) {
      resultEl.innerHTML = "<span class='text-red-400'>Token not found</span>";
      return;
    }

    const market = await fetchTokenMarketData(tokenInfo.id).catch(()=>({price:null,marketCap:null,fdv:null}));

    resultEl.innerHTML = `
      <div><strong>Name:</strong> ${tokenInfo.name}</div>
      <div><strong>Symbol:</strong> ${tokenInfo.symbol}</div>
      <div><strong>Contract:</strong> ${tokenInfo.contract ?? "N/A"}</div>
      <div><strong>Chain:</strong> ${tokenInfo.platform ?? "N/A"}</div>
      <div><strong>Price:</strong> $${market.price?.toLocaleString() ?? "N/A"}</div>
      <div><strong>Market Cap:</strong> $${market.marketCap?.toLocaleString() ?? "N/A"}</div>
      <div><strong>FDV:</strong> $${market.fdv?.toLocaleString() ?? "N/A"}</div>
    `;

     // store selectedToken for trading
    window.selectedToken = tokenInfo;

    // show trade UI if exists
    const tradeBox = document.getElementById("tradeBox");
    if (tradeBox) tradeBox.classList.remove("hidden");
  };
}