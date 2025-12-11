// src/contract-interactor.js – Full EVM contract interactor

// Common ABIs (extend as needed)
const COMMON_ABIS = {
  erc20: ERC20_ABI,  // Reuse from app.js
  erc721: [
    "function ownerOf(uint256 tokenId) view returns (address)",
    "function tokenURI(uint256 tokenId) view returns (string)",
    "function balanceOf(address owner) view returns (uint256)",
    "function totalSupply() view returns (uint256)"
  ]
  // Add ERC1155, etc.
};

// Auto-detect ABI type (basic heuristic)
async function detectAbi(contractAddr, provider) {
  const code = await provider.getCode(contractAddr);
  if (code === '0x') return null;  // Not a contract

  // Check ERC-20 signature
  if (code.includes(ethers.id("balanceOf(address)").slice(2, 10))) {
    return 'erc20';
  }
  // Check ERC-721
  if (code.includes(ethers.id("ownerOf(uint256)").slice(2, 10))) {
    return 'erc721';
  }
  return null;  // Custom/unknown
}

// Parse function call string (e.g., "balanceOf(address 0x123)")
function parseFunctionCall(funcStr) {
  const [funcName, argsStr] = funcStr.split('(');
  if (!argsStr) return { name: funcName.trim(), args: [] };

  const args = argsStr.slice(0, -1).split(',').map(arg => {
    const [type, value] = arg.trim().split(' ');
    return { type: type || 'address', value: value || arg.trim() };
  });
  return { name: funcName.trim(), args };
}

// DOM binding
document.addEventListener("DOMContentLoaded", () => {
  // Populate chain dropdown
  const chainSel = document.getElementById("contractChain");
  if (chainSel) {
    supportedChains.forEach(chain => {  // Reuse from app.js
      const opt = document.createElement("option");
      opt.value = chain.id;
      opt.textContent = chain.name;
      chainSel.appendChild(opt);
    });
    chainSel.value = "ethereum";
  }

  // Read button (public, no signer needed)
  document.getElementById("readContractBtn")?.addEventListener("click", async () => {
    const addr = document.getElementById("contractAddr").value.trim();
    const chain = document.getElementById("contractChain").value;
    const funcStr = document.getElementById("contractFunc").value.trim();
    const abiJson = document.getElementById("contractAbi").value.trim();

    if (!ethers.isAddress(addr) || !funcStr) return log("✗ Invalid address or function");

    await switchChain(chain);  // Reuse from app.js

    let abi = [];
    if (abiJson) {
      try {
        abi = JSON.parse(abiJson);
      } catch (e) {
        return log("✗ Invalid ABI JSON");
      }
    } else {
      const detected = await detectAbi(addr, provider);
      if (detected) {
        abi = COMMON_ABIS[detected];
        log(`✓ Auto-detected ${detected.toUpperCase()} ABI`);
      } else {
        return log("✗ No ABI provided and auto-detect failed");
      }
    }

    const contract = new ethers.Contract(addr, abi, provider);

    const { name, args } = parseFunctionCall(funcStr);
    const argValues = args.map(a => {
      if (a.type === 'uint256') return BigInt(a.value);
      return a.value;  // Add more type conversions as needed
    });

    try {
      const result = await contract[name](...argValues);
      const formatted = result.toString ? result.toString() : JSON.stringify(result);
      log(`✓ ${name} → ${formatted.slice(0, 50)}${formatted.length > 50 ? '...' : ''}`);
      document.getElementById("contractResult").textContent = formatted;
    } catch (e) {
      log(`✗ Read failed: ${e.message}`);
    }
  });

  // Write button (requires signer)
  document.getElementById("writeContractBtn")?.addEventListener("click", async () => {
    if (!signer) return log("✗ Connect wallet first");

    const addr = document.getElementById("contractAddr").value.trim();
    const chain = document.getElementById("contractChain").value;
    const funcStr = document.getElementById("contractFunc").value.trim();
    const abiJson = document.getElementById("contractAbi").value.trim();

    if (!ethers.isAddress(addr) || !funcStr) return log("✗ Invalid address or function");

    await switchChain(chain);

    let abi = [];
    if (abiJson) {
      try {
        abi = JSON.parse(abiJson);
      } catch (e) {
        return log("✗ Invalid ABI JSON");
      }
    } else {
      const detected = await detectAbi(addr, provider);
      if (detected) {
        abi = COMMON_ABIS[detected];
      } else {
        return log("✗ No ABI for write");
      }
    }

    const contract = new ethers.Contract(addr, abi, signer);

    const { name, args } = parseFunctionCall(funcStr);
    const argValues = args.map(a => {
      if (a.type === 'uint256') return BigInt(a.value);
      return a.value;
    });

    try {
      const tx = await contract[name](...argValues);
      log(`TX sent: ${tx.hash}`);
      await tx.wait();
      log(`✓ ${name} completed`);
      document.getElementById("contractResult").textContent = `TX: ${tx.hash}`;
    } catch (e) {
      log(`✗ Write failed: ${e.message}`);
    }
  });
});