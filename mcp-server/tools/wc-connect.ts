import * as state from "../state.js";

const LOG = "[wc_connect]";
const EIP155_CHAIN_REGEX = /^eip155:\d+$/;
const MAX_CHAINS = 50;

const DEFAULT_NAMESPACE = {
  eip155: {
    methods: [
      "eth_sendTransaction",
      "eth_signTransaction",
      "eth_sign",
      "personal_sign",
      "eth_signTypedData",
      "eth_signTypedData_v4",
      "wallet_switchEthereumChain",
    ],
    chains: [
      "eip155:1",
      "eip155:10",
      "eip155:137",
      "eip155:8453",
      "eip155:42161",
      "eip155:11155111",
      "eip155:84532",
      "eip155:11155420",
      "eip155:421614",
      "eip155:534351",
      "eip155:80002",
    ],
    events: ["chainChanged", "accountsChanged"],
  },
};

export type WcConnectResult = { message: string; uri?: string };

export async function runWcConnect(args: { chains?: string[] }): Promise<WcConnectResult> {
  console.error(`${LOG} run chains=${args.chains?.length ?? "default"}`);
  const client = state.signClient;
  if (!client) {
    console.error(`${LOG} no client, wc_init required`);
    return { message: "Error: Run wc_init with your projectId first." };
  }
  let chains: string[];
  if (args.chains?.length) {
    if (args.chains.length > MAX_CHAINS) {
      console.error(`${LOG} too many chains`);
      return { message: `Error: Too many chains (max ${MAX_CHAINS}).` };
    }
    const invalid = args.chains.filter((c) => typeof c !== "string" || !EIP155_CHAIN_REGEX.test(c));
    if (invalid.length) {
      console.error(`${LOG} invalid chains:`, invalid.slice(0, 3));
      return { message: `Error: Invalid chain format. Use eip155:N (e.g. eip155:1). Invalid: ${invalid.slice(0, 3).join(", ")}.` };
    }
    chains = [...new Set(args.chains)];
  } else {
    chains = DEFAULT_NAMESPACE.eip155.chains;
  }
  console.error(`${LOG} connecting optionalNamespaces chains count=${chains.length}`);
  const namespaces = {
    eip155: {
      ...DEFAULT_NAMESPACE.eip155,
      chains,
    },
  };
  try {
    const { uri, approval } = await client.connect({
      optionalNamespaces: namespaces,
    });
    state.setPendingApproval(approval);
    if (!uri) {
      console.error(`${LOG} no URI returned (existing pairing?)`);
      return { message: "No URI returned (existing pairing?). Check pairings or try without pairingTopic." };
    }
    console.error(`${LOG} uri received, pendingApproval set; user must approve then call wc_get_session`);
    const message = `Connect your wallet: scan the QR below or use the URI in your wallet (WalletConnect → paste link).\n\nURI: ${uri}\n\nAfter connecting, call wc_get_session to confirm.`;
    return { message, uri };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`${LOG} connect failed:`, msg);
    return { message: `wc_connect failed: ${msg}` };
  }
}
