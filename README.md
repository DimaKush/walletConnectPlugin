# WalletConnect Cursor Plugin

Cursor Marketplace plugin that integrates **WalletConnect (Reown AppKit)** as an MCP server and skills so AI agents can help you build wallet connection, signing, and transaction flows without leaving the editor.

## Installation

```bash
/add-plugin walletconnect
```

## What’s included

- **MCP server** (`mcp-server/`): Tools for session init, connect (URI/QR), get session, sign message, send transaction, switch chain, disconnect.
- **Skills** (`skills/walletconnect/`): Agent instructions for AppKit setup (wagmi/ethers), Reown Dashboard projectId, multichain, errors, and testing.
- **Rules** (`rules/walletconnect.mdc`): Cursor rules for WalletConnect/Reown best practices and code style.

## Quick start

1. **Install the plugin** — `/add-plugin walletconnect` or from the Cursor Marketplace.
2. **MCP server** — The plugin’s `.mcp.json` runs `npx -y walletconnect-mcp-server` (published on npm). No path setup: Cursor starts the server via npx. Restart Cursor or reload MCP if needed.
3. **Use the plugin** — Use the **WalletConnect** skill when you want the agent to help with AppKit, connection flows, or the MCP tools (`wc_init`, `wc_connect`, etc.).

**Developing the MCP server (clone repo):** Run `cd mcp-server && npm install && npm run build`. To test locally without npm, add to `~/.cursor/mcp.json`: `"command": "node"`, `"args": ["/path/to/walletConnectPlugin/mcp-server/dist/index.js"]`.

**Plugin maintainers:** For “install and go”, the MCP server must be on npm. From `mcp-server/`: `npm run build && npm publish` (name `walletconnect-mcp-server`; if taken, use a scoped package e.g. `@yourname/walletconnect-mcp` and set that in the plugin’s `.mcp.json`).

## MCP tools

| Tool | Purpose |
|------|--------|
| `wc_init` | Initialize WalletConnect with Reown Dashboard `projectId` (required first). |
| `wc_connect` | Create connection session; returns URI and a QR image. If the client doesn’t show the image, open `demo/qr.html` and paste the URI. |
| `wc_get_session` | Get active session (accounts, chains); **poll every 5 s** after wc_connect until session or ~60 s; do not wait for "ready". |
| `wc_sign_message` | Request `personal_sign` (message, address, optional chainId). |
| `wc_send_transaction` | Request `eth_sendTransaction` (from, to, value, optional data/gasLimit, chainId). |
| `wc_switch_chain` | Request `wallet_switchEthereumChain`. **chainId is decimal** (e.g. `1`, `137`), not `eip155:1`. |
| `wc_disconnect` | Disconnect and clear the current session. |

Get a **projectId** at [Reown Dashboard](https://dashboard.reown.com). Docs: [AppKit overview](https://docs.reown.com/appkit/overview), [AppKit React](https://docs.reown.com/appkit/react/core/installation).

**Using MCP from chat:** After `wc_connect`, the user must approve in the wallet and poll `wc_get_session` every 5 s until a session is returned (up to ~60 s); do not wait for the user to type "ready". If you see “Proposal expired”, run the CLI demo (`cd mcp-server && npm run demo`) for same-process testing without chat delay.

## Tech stack

- Node.js 18+
- TypeScript
- `@modelcontextprotocol/sdk` (MCP server, stdio transport)
- `@walletconnect/sign-client`, `@walletconnect/utils`

## Security

See [SECURITY.md](SECURITY.md) for threat model and mitigations. Summary:

- **No private keys**: The MCP server never sees or stores private keys; signing and sending are approved in the user’s wallet.
- **Session data**: Session (topic, accounts, chains) and the connection URI are sensitive. The URI is short-lived; do not log it or expose it beyond the device that scans the QR or opens the deeplink.
- **projectId**: Get it from [Reown Dashboard](https://dashboard.reown.com); do not hardcode it in shared repos. The server only echoes the first 8 characters in success messages. Demo scripts and the React demo use a fallback projectId for convenience; for production create your own and use env (e.g. `WC_PROJECT_ID`, `VITE_WC_PROJECT_ID` in the demo app).
- **Sign/send**: `wc_sign_message` and `wc_send_transaction` only accept addresses that belong to the current session; invalid or non-session addresses are rejected before calling the wallet.
- **Inputs**: Addresses and hex fields (value, data, gasLimit) are validated; invalid format returns an error.

## License

MIT
