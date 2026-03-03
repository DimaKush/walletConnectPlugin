import * as state from "../state.js";

const LOG = "[wc_switch_chain]";

const SAFE_CHAIN_ID_MAX = 2 ** 53 - 1;

export async function runWcSwitchChain(args: { chainId: number }): Promise<string> {
  console.error(`${LOG} run chainId=${args.chainId}`);
  const client = state.signClient;
  const session = state.activeSession;
  if (!client || !session) {
    console.error(`${LOG} no client or session`);
    return "Error: No active session.";
  }
  const n = args.chainId;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > SAFE_CHAIN_ID_MAX) {
    console.error(`${LOG} invalid chainId`);
    return `Error: chainId must be an integer 0..${SAFE_CHAIN_ID_MAX}.`;
  }
  const eip155ChainId = `eip155:${n}`;
  const namespaceChains = (session.namespaces?.eip155 as { chains?: string[] })?.chains ?? [];
  if (!namespaceChains.includes(eip155ChainId)) {
    console.error(`${LOG} chain not in session allowed=${namespaceChains.join(",")}`);
    return `Chain ${eip155ChainId} was not requested in this session. Allowed: ${namespaceChains.join(", ")}. Reconnect with wc_connect and include chain "${eip155ChainId}" in chains.`;
  }
  try {
    await client.request({
      topic: session.topic,
      chainId: eip155ChainId,
      request: {
        method: "wallet_switchEthereumChain",
        params: [{ chainId: "0x" + n.toString(16) }],
      },
    });
    console.error(`${LOG} switched to ${eip155ChainId}`);
    return `Switched to chain ${eip155ChainId}.`;
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`${LOG} wallet_switchEthereumChain failed:`, msg);
    return `wallet_switchEthereumChain failed: ${msg}`;
  }
}
