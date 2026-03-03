import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import * as state from "./state.js";
import { runWcInit } from "./tools/wc-init.js";
import { runWcConnect } from "./tools/wc-connect.js";
import { runWcGetSession } from "./tools/wc-get-session.js";
import { runWcSignMessage } from "./tools/wc-sign-message.js";
import { runWcSendTransaction } from "./tools/wc-send-transaction.js";
import { runWcSwitchChain } from "./tools/wc-switch-chain.js";
import { runWcDisconnect } from "./tools/wc-disconnect.js";

const log = (msg: string, ...args: unknown[]) => {
  process.stderr.write("[walletconnect-mcp] " + msg + (args.length ? " " + args.map(String).join(" ") : "") + "\n");
};

const server = new McpServer({
  name: "walletconnect-mcp",
  version: "1.0.0",
});

server.registerTool(
  "wc_init",
  {
    description:
      "Initialize WalletConnect Sign client with a Reown Dashboard projectId. Get projectId from https://dashboard.reown.com. Call this before wc_connect.",
    inputSchema: {
      projectId: z.string().describe("Reown Dashboard project ID"),
      name: z.string().optional().describe("Optional dApp name for metadata"),
      relayUrl: z.string().optional().describe("Optional relay URL"),
    },
  },
  async (args) => {
    log("tool wc_init called");
    const text = await runWcInit(args);
    if (text.startsWith("Error:")) log("wc_init result:", text);
    else log("wc_init ok");
    return { content: [{ type: "text", text }] };
  }
);

server.registerTool(
  "wc_connect",
  {
    description:
      "Create a connection session and return the WalletConnect URI and a QR code image. Response includes text (URI) and an image (QR). You MUST show the user the QR image and the URI—do not omit the QR. User approves in wallet; then call wc_get_session to confirm.",
    inputSchema: {
      chains: z
        .array(z.string())
        .optional()
        .describe("EIP155 chain IDs, e.g. ['eip155:1','eip155:137']"),
    },
  },
  async (args) => {
    log("tool wc_connect called", args.chains?.length ? `chains=${args.chains.length}` : "default chains");
    const result = await runWcConnect(args);
    if (result.message.startsWith("Error:")) log("wc_connect result:", result.message);
    else log("wc_connect ok", result.uri ? "uri received" : "no uri");
    const content: Array<{ type: "text"; text: string } | { type: "image"; data: string; mimeType: string }> = [
      { type: "text", text: result.message },
    ];
    if (result.uri) {
      try {
        const QRCode = await import("qrcode");
        const dataUrl = await QRCode.toDataURL(result.uri, { type: "image/png", margin: 2, width: 280 });
        const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, "");
        content.push({ type: "image", data: base64, mimeType: "image/png" });
      } catch (e) {
        log("QR generation failed:", e instanceof Error ? e.message : String(e));
      }
    }
    return { content };
  }
);

server.registerTool(
  "wc_get_session",
  {
    description:
      "Get active WalletConnect session: topic, namespaces, accounts, chains. If a connection was just approved, call this to confirm and store the session.",
    inputSchema: {},
  },
  async () => {
    log("tool wc_get_session called");
    const text = await runWcGetSession();
    const isError = text.startsWith("No active session") || text.startsWith("Error:") || text.startsWith("Session ");
    if (isError) log("wc_get_session result:", text.slice(0, 120));
    else log("wc_get_session ok");
    return { content: [{ type: "text", text }] };
  }
);

server.registerTool(
  "wc_sign_message",
  {
    description:
      "Request personal_sign for a message. Requires an active session (wc_connect + user approval, then wc_get_session).",
    inputSchema: {
      message: z.string().describe("UTF-8 message to sign (will be hex-encoded)"),
      address: z.string().describe("Account address (0x...) to sign with"),
      chainId: z.string().optional().describe("EIP155 chain ID, e.g. eip155:1"),
    },
  },
  async (args) => {
    log("tool wc_sign_message called", "address=" + (args.address?.slice(0, 10) ?? "") + "...");
    const text = await runWcSignMessage(args);
    if (text.startsWith("Error:") || text.includes("failed:")) log("wc_sign_message result:", text.slice(0, 100));
    else log("wc_sign_message ok");
    return { content: [{ type: "text", text }] };
  }
);

server.registerTool(
  "wc_send_transaction",
  {
    description:
      "Request eth_sendTransaction. Requires active session. Prefer valueEth (e.g. 0.00018) to avoid wei/hex mistakes; or value (hex wei).",
    inputSchema: {
      from: z.string().describe("Sender address (0x...)"),
      to: z.string().describe("Recipient address (0x...)"),
      value: z.string().optional().describe("Value in wei (hex or decimal string). Omit if using valueEth."),
      valueEth: z.string().optional().describe("Value in ETH as decimal string, e.g. 0.00018. Use this to avoid conversion errors."),
      data: z.string().optional().describe("Optional calldata (hex)"),
      gasLimit: z.string().optional().describe("Optional gas limit (hex)"),
      chainId: z.string().optional().describe("EIP155 chain ID, e.g. eip155:1"),
    },
  },
  async (args) => {
    log("tool wc_send_transaction called", "from=" + (args.from?.slice(0, 10) ?? "") + "...", "to=" + (args.to?.slice(0, 10) ?? "") + "...");
    const text = await runWcSendTransaction(args);
    if (text.startsWith("Error:") || text.includes("failed:")) log("wc_send_transaction result:", text.slice(0, 100));
    else log("wc_send_transaction ok");
    return { content: [{ type: "text", text }] };
  }
);

server.registerTool(
  "wc_switch_chain",
  {
    description:
      "Request wallet_switchEthereumChain. Requires active session. chainId is decimal (e.g. 1, 137), not eip155:1.",
    inputSchema: {
      chainId: z.number().describe("Ethereum chain ID (decimal), e.g. 1 for mainnet, 137 for Polygon"),
    },
  },
  async (args) => {
    log("tool wc_switch_chain called", "chainId=" + args.chainId);
    const text = await runWcSwitchChain(args);
    if (text.startsWith("Error:") || text.includes("failed:")) log("wc_switch_chain result:", text.slice(0, 80));
    else log("wc_switch_chain ok");
    return { content: [{ type: "text", text }] };
  }
);

server.registerTool(
  "wc_disconnect",
  {
    description: "Disconnect and delete the current WalletConnect session.",
    inputSchema: {},
  },
  async () => {
    log("tool wc_disconnect called");
    const text = await runWcDisconnect();
    log("wc_disconnect result:", text);
    return { content: [{ type: "text", text }] };
  }
);

function onUncaught(err: unknown) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes("Proposal expired")) {
    state.setPendingApproval(null);
    log("Proposal expired (SDK timer); cleared pending approval. Run wc_connect again for a new URI.");
    return;
  }
  if (msg.includes("Request expired") || msg.includes("Please try again")) {
    log("Request expired (uncaught); tool already returned error. Ignoring.");
    return;
  }
  if (msg.includes("session topic doesn't exist") || msg.includes("No matching key")) {
    log("Stale session event from relay (topic no longer in store); ignoring.");
    return;
  }
  console.error("[walletconnect-mcp] Uncaught:", err);
  process.exit(1);
}

process.on("uncaughtException", onUncaught);
process.on("unhandledRejection", (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason);
  if (msg.includes("Proposal expired")) {
    state.setPendingApproval(null);
    log("Proposal expired (unhandled rejection); cleared pending approval. Run wc_connect again for a new URI.");
    return;
  }
  if (msg.includes("Request expired") || msg.includes("Please try again")) {
    log("Request expired (wallet did not respond in time); tool already returned error to client. Ignoring SDK internal rejection.");
    return;
  }
  if (msg.includes("session topic doesn't exist") || msg.includes("No matching key")) {
    log("Stale session event from relay (topic no longer in store); ignoring.");
    return;
  }
  console.error("[walletconnect-mcp] Unhandled rejection:", reason);
  process.exit(1);
});

async function main() {
  log("starting stdio transport");
  const transport = new StdioServerTransport();
  await server.connect(transport);
  log("connected, ready for tools");
}

main().catch((err) => {
  console.error("[walletconnect-mcp] main failed:", err);
  process.exit(1);
});
