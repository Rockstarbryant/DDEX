// uniswap-fallback.js – Fixed version

const UNISWAP_QUOTER_V2 = "0x61fFE014bA17989E743c5F6cB21bF9697530B21e"; // Correct QuoterV2 on Ethereum
const UNISWAP_ROUTER = "0xE592427A0AEce92De3Edee1F18E0157C05861564"; // SwapRouter02
const WETH = "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2";

const QUOTER_ABI = [
  "function quoteExactInputSingle(address tokenIn, address tokenOut, uint24 fee, uint256 amountIn, uint160 sqrtPriceLimitX96) external returns (uint256 amountOut, uint160 sqrtPriceX96After, uint32 initializedTicksCrossed, uint256 gasEstimate)"
];

const ROUTER_ABI = [
  "function exactInputSingle((address tokenIn, address tokenOut, uint24 fee, address recipient, uint256 deadline, uint256 amountIn, uint256 amountOutMinimum, uint160 sqrtPriceLimitX96) params) external payable returns (uint256 amountOut)"
];

async function getUniswapQuote(isBuy) {
  if (currentTradeChain !== 'ethereum') {
    log("Uniswap fallback: Switch to Ethereum first");
    return;
  }

  const amountIn = document.getElementById("tradeAmount").value;
  if (!amountIn || !window.selectedToken) return log("Enter amount and select token");

  const tokenIn = isBuy ? WETH : window.selectedToken.contract;
  const tokenOut = isBuy ? window.selectedToken.contract : WETH;
  const fee = 3000; // 0.3% – most common; adjust if needed

  try {
    const quoter = new ethers.Contract(UNISWAP_QUOTER_V2, QUOTER_ABI, provider);
    const amountInWei = ethers.parseUnits(amountIn, isBuy ? 18 : window.selectedToken.decimals);
    const [amountOut] = await quoter.callStatic.quoteExactInputSingle(tokenIn, tokenOut, fee, amountInWei, 0);

    const formattedOut = ethers.formatUnits(amountOut, isBuy ? window.selectedToken.decimals : 18);
    log(`Uniswap quote: ${amountIn} ${isBuy ? 'ETH' : window.selectedToken.symbol} → ${formattedOut} ${isBuy ? window.selectedToken.symbol : 'ETH'}`);

    window._uniswapQuote = { amountOut: amountOut.toString(), isBuy, fee };
  } catch (e) {
    log("Uniswap quote failed (no direct pool?):", e.message || e);
  }
}

async function executeUniswapTrade(isBuy) {
  if (!window._uniswapQuote) {
    await getUniswapQuote(isBuy);
    if (!window._uniswapQuote) return;
  }

  const slippage = parseFloat(document.getElementById("slippage")?.value || 0.5) / 100;
  const minOut = BigInt(Math.floor(Number(window._uniswapQuote.amountOut) * (1 - slippage)));

  const amountIn = ethers.parseUnits(document.getElementById("tradeAmount").value, isBuy ? 18 : window.selectedToken.decimals);

  const params = {
    tokenIn: isBuy ? WETH : window.selectedToken.contract,
    tokenOut: isBuy ? window.selectedToken.contract : WETH,
    fee: window._uniswapQuote.fee,
    recipient: userAddress,
    deadline: Math.floor(Date.now() / 1000) + 1800,
    amountIn,
    amountOutMinimum: minOut,
    sqrtPriceLimitX96: 0
  };

  try {
    // Approve if selling ERC20
    if (!isBuy) {
      const token = new ethers.Contract(window.selectedToken.contract, ERC20_ABI, signer);
      const allowance = await token.allowance(userAddress, UNISWAP_ROUTER);
      if (allowance < amountIn) {
        log("Approving Uniswap router...");
        const tx = await token.approve(UNISWAP_ROUTER, ethers.MaxUint256);
        await tx.wait();
        log("Approved");
      }
    }

    const router = new ethers.Contract(UNISWAP_ROUTER, ROUTER_ABI, signer);
    const tx = await router.exactInputSingle(params, { value: isBuy ? amountIn : 0 });
    log(`Uniswap ${isBuy ? 'Buy' : 'Sell'} TX sent: ${tx.hash}`);
    await tx.wait();
    log("Uniswap trade completed");
  } catch (e) {
    log("Uniswap execute error:", e.message || e);
  }
}

// Buttons (same as before)
document.addEventListener("DOMContentLoaded", () => {
  const tradeBox = document.getElementById("tradeBox");
  if (!tradeBox) return;

  const section = document.createElement("div");
  section.className = "mt-6 pt-4 border-t border-gray-600";
  section.innerHTML = `
    <p class="text-sm text-yellow-400 mb-3">Uniswap Fallback (Ethereum only – direct pool)</p>
    <button id="uniswapQuoteBtn" class="px-4 py-2 bg-purple-600 rounded mr-2">Uniswap Quote</button>
    <button id="uniswapBuyBtn" class="px-4 py-2 bg-purple-600 rounded mr-2">Uniswap Buy</button>
    <button id="uniswapSellBtn" class="px-4 py-2 bg-purple-600 rounded">Uniswap Sell</button>
  `;
  tradeBox.appendChild(section);

  document.getElementById("uniswapQuoteBtn")?.addEventListener("click", () => getUniswapQuote(true));
  document.getElementById("uniswapBuyBtn")?.addEventListener("click", () => executeUniswapTrade(true));
  document.getElementById("uniswapSellBtn")?.addEventListener("click", () => executeUniswapTrade(false));
});