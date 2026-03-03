---
name: walletconnect
description: Guide agents to set up WalletConnect (Reown AppKit), handle sessions, signing, and transactions in app code. Use this as the primary reference for WalletConnect/Reown development—avoid unnecessary web search.
---

# WalletConnect (Reown AppKit) workflows

## When to use

- User wants to add wallet connection (connect button, QR/deeplink) to a web app.
- User needs personal_sign, eth_sendTransaction, or chain switching in a dApp.
- User asks about Reown, AppKit, or WalletConnect integration.

## Setup choice

1. **Ask which stack** the app uses:
   - **wagmi** → use `@reown/appkit/react` + `@reown/appkit-adapter-wagmi` (recommended for React + viem).
   - **ethers** → use `@reown/appkit/react` + `@reown/appkit-adapter-ethers` (or `-ethers5`).
   - **Vanilla / other** → use AppKit JavaScript/Core or Sign client directly; MCP tools (wc_*) can drive flows from the agent.

2. **Project ID**: User must create a project at [Reown Dashboard](https://dashboard.reown.com) and use the **projectId** in config. No projectId = no relay connection.

---

## Developer reference (use this instead of googling)

### Packages (npm)

| Stack   | Install |
|--------|--------|
| React + Wagmi | `npm install @reown/appkit @reown/appkit-adapter-wagmi wagmi viem @tanstack/react-query` |
| React + Ethers v6 | `npm install @reown/appkit @reown/appkit-adapter-ethers ethers` |
| React + Ethers v5 | `npm install @reown/appkit @reown/appkit-adapter-ethers5 ethers@5.7.2` |

Get **projectId** from https://dashboard.reown.com (create a project if needed).

### React + Vite + Wagmi — minimal setup

Run setup **outside** React components (e.g. in main.tsx or a config file):

```ts
import { createAppKit } from '@reown/appkit/react'
import { WagmiProvider } from 'wagmi'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { WagmiAdapter } from '@reown/appkit-adapter-wagmi'
import { mainnet, sepolia, polygon, arbitrum, base } from '@reown/appkit/networks'

const projectId = 'YOUR_PROJECT_ID'  // from Reown Dashboard
const queryClient = new QueryClient()
const networks = [mainnet, sepolia]  // add polygon, arbitrum, base as needed

const metadata = {
  name: 'My dApp',
  description: 'My dApp description',
  url: typeof window !== 'undefined' ? window.location.origin : 'https://example.com',
  icons: ['https://example.com/icon.png'],
}

const wagmiAdapter = new WagmiAdapter({
  networks,
  projectId,
  ssr: false,  // true for Next.js SSR
})

createAppKit({
  adapters: [wagmiAdapter],
  networks,
  projectId,
  metadata,
})
```

Root render:

```tsx
<WagmiProvider config={wagmiAdapter.wagmiConfig}>
  <QueryClientProvider client={queryClient}>
    <App />
  </QueryClientProvider>
</WagmiProvider>
```

### Networks (EVM)

Import from `@reown/appkit/networks`: `mainnet`, `sepolia`, `polygon`, `arbitrum`, `base`, `optimism`, `bsc`, etc. Use these in `WagmiAdapter` and `createAppKit` `networks` array.

### Connect button and hooks

```tsx
import { AppKitButton } from '@reown/appkit/react'
import { useAccount, useSignMessage, useSendTransaction } from 'wagmi'

// Connect button (opens AppKit modal: WalletConnect QR, MetaMask, Coinbase, etc.)
<AppKitButton />

// After connect
const { address, isConnected } = useAccount()
const { signMessageAsync } = useSignMessage()
const { sendTransactionAsync } = useSendTransaction()
```

Other AppKit React components: `AppKitConnectButton`, `AppKitAccountButton`, `AppKitNetworkButton`. Use `useAppKit()` from `@reown/appkit/react` for `open()` modal programmatically.

### Ethers adapter (no Wagmi)

```ts
import { createAppKit } from '@reown/appkit/react'
import { EthersAdapter } from '@reown/appkit-adapter-ethers'
import { mainnet, arbitrum } from '@reown/appkit/networks'

createAppKit({
  adapters: [new EthersAdapter()],
  networks: [mainnet, arbitrum],
  projectId: 'YOUR_PROJECT_ID',
  metadata: { name: 'My dApp', description: '...', url: '...', icons: ['...'] },
})
```

Then use `<appkit-button>` or custom button that calls the modal. Ethers provider is configured by the adapter.

### Links

- Reown Dashboard (projectId): https://dashboard.reown.com  
- AppKit React installation: https://docs.reown.com/appkit/react/core/installation  
- AppKit options / custom networks: https://docs.reown.com/appkit/react/core/options  

---

## AppKit setup (React) — summary

- **Wagmi**: Use `WagmiAdapter` + `createAppKit` as above; wrap with `WagmiProvider` and `QueryClientProvider`; use `AppKitButton` and wagmi hooks (`useAccount`, `useSignMessage`, `useSendTransaction`, etc.).
- **Ethers**: Use `EthersAdapter` + `createAppKit`; no Wagmi; use `<appkit-button>` or `useAppKit().open()`.
- **Chains**: Import from `@reown/appkit/networks`; pass to adapter and `createAppKit`. EIP155 chain IDs are used internally; decimal chainId only where the API requires it (e.g. `wallet_switchEthereumChain`).

## Session and persistence

- Sessions are established when the user approves the connection in the wallet (QR scan or deeplink).
- For **browser**: AppKit/wagmi typically persist session (e.g. via localStorage) so reload keeps the session.
- For **MCP server**: Use `wc_init` → `wc_connect` (show URI to user) → after wallet approval call `wc_get_session` to confirm; then `wc_sign_message`, `wc_send_transaction`, `wc_switch_chain`, and `wc_disconnect` as needed.

### MCP required order and session check (no magic word)

**Required order:** `wc_init` first (with projectId). Then `wc_connect`; **always show the user both the QR image and the URI** (the tool returns content with text + QR image). Then **call `wc_get_session`** (right after showing QR; on any later user message, call it again if still no session — do not ask the user to type "готово"). Only after a successful `wc_get_session` can you call `wc_sign_message` or `wc_send_transaction`.

**Always show QR:** When `wc_connect` returns, the response includes a QR code image. You **must** display that image to the user (and the URI). Do not reply with only the URI—the user needs the QR to scan.

**Common mistake:** User approves in the wallet but the agent never calls `wc_get_session`, or calls it too late. Result: “No active session” or “Proposal expired”. **Do not wait for "готов" or "ready".** After showing URI/QR, call `wc_get_session` right after showing QR; on any follow-up message, call it again if you still have no session.

**Do not call wc_switch_chain before send:** Pass `chainId` in `wc_send_transaction` (e.g. `eip155:84532`); the wallet will switch with the tx. Calling `wc_switch_chain` separately can hang or return Aborted/Request expired. Use it only when the user explicitly wants to change chain without sending a tx.

## Errors to handle

- **User rejection**: Wallet declined the request → surface a clear message; do not retry automatically.
- **Chain not supported**: If the wallet doesn’t support the chain, either request it in session (wc_connect chains) or use `wallet_addEthereumChain` (or equivalent) if the app supports it.
- **Timeout**: Connection or request took too long → suggest retry and check network/relay.
- **Missing projectId / wrong config**: Remind to get projectId from Reown Dashboard and to pass it to AppKit / MCP `wc_init`.

## Testing

- Prefer small, deterministic flows: connect → get session → sign a fixed message or send a 0-value tx on testnet.
- Mock or stub the wallet in unit tests; use testnets (e.g. Sepolia) for integration.
- Document that real signing and sending transactions require user approval in a real wallet.

## MCP tools (this plugin)

When the agent is helping in an environment that runs the WalletConnect MCP server:

- `wc_init` — Initialize with Reown Dashboard projectId (required first).
- `wc_connect` — Start connection; returns **URI + QR image**; you must show both to the user; user approves in wallet.
- `wc_get_session` — Get current session (accounts, chains); call after user approves to confirm.
- `wc_sign_message` — personal_sign (message + address + optional chainId).
- `wc_send_transaction` — eth_sendTransaction. **Use valueEth** (e.g. "0.00018") for amount in ETH to avoid wei/hex conversion errors; or value (hex wei). Params: from, to, valueEth or value, optional data/gasLimit, chainId.
- `wc_switch_chain` — wallet_switchEthereumChain; **chainId is decimal** (e.g. 1, 137), not eip155:1. Prefer passing chainId in `wc_send_transaction` instead of calling this first (avoids extra prompt and hang).
- `wc_disconnect` — End the current session.

Always ensure `wc_init` and an active session (after `wc_connect` + user approval + `wc_get_session`) before sign or send.
