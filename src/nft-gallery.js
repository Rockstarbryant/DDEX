// src/nft-gallery.js – Fast + Progress Visibility (Alchemy optimized)

const ALCHEMY_KEY = "Q2yshQ_-U-fUSkWeuebk_R18kGpxebkN";  // Your key

const ALCHEMY_NFT_URL = "https://eth-mainnet.g.alchemy.com/nft/v3";

const SUPPORTED_CHAINS = ["ethereum", "polygon", "arbitrum", "optimism", "base", "avalanche"];

async function fetchFloorPrice(contract) {
  try {
    const info = await findTokenByContract(contract);
    if (!info?.id) return 'N/A';
    const res = await fetch(`${COINGECKO_BASE}/nfts/${info.id}`);
    const data = await res.json();
    return data.market_data?.floor_price?.usd?.toFixed(4) || 'N/A';
  } catch (e) {
    return 'N/A';
  }
}

async function loadNFTs() {
  const input = document.getElementById("nftSearchInput").value.trim().toLowerCase();
  const chain = document.getElementById("nftChain").value;
  const title = document.getElementById("nftResultTitle");
  const gallery = document.getElementById("nftGallery");
  const result = document.getElementById("nftResult");

  if (!input) return;

  title.textContent = 'Preparing...';
  gallery.innerHTML = '';
  result.classList.remove("hidden");

  if (!SUPPORTED_CHAINS.includes(chain)) {
    title.textContent = 'Chain not supported';
    log("✗ Use Ethereum, Polygon, Arbitrum, Optimism, Base, or Avalanche");
    return;
  }

  const startTime = Date.now();

  if (input.length > 42 && ethers.isAddress(input)) {
    // Wallet mode – fast list + cached images
    log(`🔍 Loading NFTs for ${input.slice(0,6)}...${input.slice(-4)} on ${chain} (fast mode)`);

    try {
      // No metadata = super fast list fetch
      const url = `${ALCHEMY_NFT_URL}/${ALCHEMY_KEY}/getNFTsForOwner?owner=${input}&withMetadata=false&pageSize=100`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Alchemy HTTP ${res.status}`);
      const data = await res.json();
      const nfts = data.ownedNfts || [];

      if (nfts.length === 0) {
        title.textContent = 'No NFTs found';
        log("No NFTs owned");
        return;
      }

      title.textContent = `Processing ${nfts.length} NFTs...`;
      log(`Received list of ${nfts.length} NFTs – loading images & floors...`);

      let processed = 0;
      const progressInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const percent = nfts.length > 0 ? Math.round((processed / nfts.length) * 100) : 100;
        log(`Progress: ${processed}/${nfts.length} (${percent}%) – ${elapsed}s elapsed`);
      }, 2000);

      const floorPromises = nfts.map(nft => fetchFloorPrice(nft.contract.address));

      for (let i = 0; i < nfts.length; i++) {
        const nft = nfts[i];
        const floor = await floorPromises[i];

        // Use Alchemy cached image if available
        const image = nft.media?.[0]?.gateway || nft.image?.cachedUrl || nft.image?.originalUrl || 'https://via.placeholder.com/300?text=No+Image';

        const card = document.createElement("div");
        card.className = "bg-gray-800/50 p-3 rounded-lg border-l-4 border-pink-500";
        card.innerHTML = `
          <img src="${image}" class="w-full rounded-md mb-2" onerror="this.src='https://via.placeholder.com/300?text=No+Image'" />
          <p class="font-medium truncate">${nft.title || nft.name || 'Unnamed'} #${nft.tokenId}</p>
          <p class="text-xs truncate">Contract: ${nft.contract.address}</p>
          <p class="text-xs">Floor: $${floor}</p>
        `;
        gallery.appendChild(card);

        processed++;
      }

      clearInterval(progressInterval);
      const totalTime = Math.floor((Date.now() - startTime) / 1000);
      log(`✓ Complete! Loaded ${nfts.length} NFTs in ${totalTime}s`);
      title.textContent = `Wallet ${input.slice(0,6)}...${input.slice(-4)} – ${nfts.length} NFTs (${totalTime}s)`;
    } catch (e) {
      log(`✗ Error: ${e.message}`);
      title.textContent = 'Failed – check key/network';
    }
  } else if (ethers.isAddress(input)) {
    // Contract mode – keep your existing (fast enough for samples)
    log("Contract mode – loading sample gallery...");
    // Your existing contract code here
  } else {
    title.textContent = 'Invalid input';
  }
}

// DOM
document.addEventListener("DOMContentLoaded", () => {
  const chainSel = document.getElementById("nftChain");
  SUPPORTED_CHAINS.forEach(c => {
    const opt = document.createElement("option");
    opt.value = c;
    opt.textContent = CHAINS[c]?.name || c;
    chainSel.appendChild(opt);
  });
  chainSel.value = "ethereum";

  document.getElementById("loadNftsBtn")?.addEventListener("click", loadNFTs);
});