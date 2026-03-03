import { SignClient } from "@walletconnect/sign-client";
import * as state from "../state.js";

const LOG = "[wc_init]";

const ALLOWED_RELAY_HOSTS = new Set([
  "relay.walletconnect.com",
  "relay.walletconnect.org",
  "relay.reown.com",
]);

function isAllowedRelayUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "wss:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function getRelayHost(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

const DEFAULT_METADATA = {
  name: "WalletConnect MCP (Cursor)",
  description: "WalletConnect integration for Cursor AI",
  url: "https://cursor.com",
  icons: ["https://walletconnect.com/walletconnect-logo.png"],
};

export async function runWcInit(args: {
  projectId: string;
  name?: string;
  relayUrl?: string;
}): Promise<string> {
  console.error(`${LOG} run projectId=${args.projectId.slice(0, 8)}...`);
  if (state.signClient) {
    console.error(`${LOG} client already initialized, skipping`);
    return "WalletConnect client already initialized.";
  }
  if (args.projectId.length > 256) {
    console.error(`${LOG} projectId too long`);
    return "Error: projectId too long.";
  }
  if (args.relayUrl) {
    if (!isAllowedRelayUrl(args.relayUrl)) {
      console.error(`${LOG} invalid relayUrl`);
      return "Error: relayUrl must be wss:// or https:// with a valid URL.";
    }
    const host = getRelayHost(args.relayUrl);
    if (!host || !ALLOWED_RELAY_HOSTS.has(host)) {
      console.error(`${LOG} relay not allowed: ${host}`);
      return `Error: Custom relay is not allowed. Use default (omit relayUrl). Allowed: ${[...ALLOWED_RELAY_HOSTS].join(", ")}.`;
    }
  }
  const metadata = {
    ...DEFAULT_METADATA,
    ...(args.name && { name: String(args.name).slice(0, 128) }),
  };
  const initOpts: Parameters<typeof SignClient.init>[0] = {
    projectId: args.projectId,
    metadata,
  };
  if (args.relayUrl) initOpts.relayUrl = args.relayUrl;
  console.error(`${LOG} SignClient.init...`);
  const client = await SignClient.init(initOpts);
  client.on("session_connect", ({ session }) => {
    state.setActiveSession(session);
    state.setPendingApproval(null);
    console.error(`${LOG} session_connect: session stored (topic=${session.topic?.slice(0, 16)}...)`);
  });
  state.setSignClient(client);
  console.error(`${LOG} Sign client initialized`);
  return `WalletConnect Sign client initialized with projectId ${args.projectId.slice(0, 8)}...`;
}
