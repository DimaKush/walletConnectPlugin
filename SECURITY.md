# Security

## Threat model

- **Trust boundary**: The MCP server runs as a subprocess of Cursor. Only the Cursor client (and thus the user / AI agent with access to the workspace) can invoke tools. The wallet is a second trust boundary: the user must approve every connection, sign, and transaction in their wallet app.
- **Sensitive data**: Connection URI (one-time), session topic, session accounts and chains, and any returned signatures or tx hashes. No private keys ever touch this plugin.

## Mitigations

### Relay and init

- **Relay URL**: Only allowlisted hosts are accepted (`relay.walletconnect.com`, `relay.walletconnect.org`, `relay.reown.com`). Custom relay URLs are rejected to avoid MITM or malicious relay use.
- **projectId**: Not logged in full; only the first 8 characters are echoed in success messages. Stored only in memory for the lifetime of the SignClient.
- **Metadata name**: Truncated to 128 characters to avoid abuse.

### Session and requests

- **Session accounts**: For `wc_sign_message` and `wc_send_transaction`, the address (sign) or `from` (send) must belong to the current session’s `eip155.accounts`. Requests for other addresses are rejected before calling the wallet.
- **chainId**: For sign and send, the requested `chainId` must be one of the session’s approved chains. Prevents sending requests to a chain the user did not authorize for this session.
- **Switch chain**: `chainId` must be a non‑negative safe integer; only chains present in the session can be switched to (existing check).

### Input validation and limits

- **Addresses**: Must match `0x` + 40 hex characters. Normalized to lowercase.
- **personal_sign message**: Max 32 KiB (UTF‑8 bytes). Hex‑encoded before sending.
- **eth_sendTransaction**: `value` must be non‑negative and ≤ 2^256−1 wei. `valueEth` string max 100 chars (DoS). `data` must be hex; max 128 KiB (payload). `gasLimit` hex or decimal; max value 0x1fffffff; max string length 30 chars.
- **wc_connect chains**: Max 50 chains; each must match `eip155:N`. Prevents huge or malformed arrays.
- **getSessionAddresses**: Malformed CAIP-10 account strings are skipped (try/catch per account) so one bad entry does not crash the process.

### No dynamic execution

- No `eval`, `new Function`, or dynamic `require` of user input. All tool arguments are validated (Zod) and passed as data to WalletConnect APIs.

### Error output

- Only `Error.message` (or stringified errors) is returned to the client. No stack traces or internal paths. `main().catch(console.error)` logs the error object to stderr (process only).

### Dependencies

- Use `npm audit` regularly. Dependencies: `@modelcontextprotocol/sdk`, `@walletconnect/sign-client`, `@walletconnect/utils`, `zod`.

## Reporting

If you find a vulnerability, please report it privately (e.g. via [GitHub Security Advisories](https://github.com/DimaKush/walletConnectPlugin/security/advisories/new)) rather than opening a public issue.
