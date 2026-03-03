import { getAddressFromAccount } from "@walletconnect/utils";
import * as state from "../state.js";

const LOG = "[wc_sign_message]";
const ETH_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;
const MAX_MESSAGE_BYTES = 32 * 1024;

function getSessionAddresses(session: { namespaces?: Record<string, { accounts?: string[] }> }): string[] {
  const eip = session.namespaces?.eip155 as { accounts?: string[] } | undefined;
  const accounts = eip?.accounts ?? [];
  const out: string[] = [];
  for (const a of accounts) {
    try {
      out.push(getAddressFromAccount(a).toLowerCase());
    } catch {
      /* skip malformed account */
    }
  }
  return out;
}

function getSessionChains(session: { namespaces?: Record<string, { chains?: string[] }> }): string[] {
  const eip = session.namespaces?.eip155 as { chains?: string[] } | undefined;
  return eip?.chains ?? [];
}

function toHexUtf8(message: string): string {
  return "0x" + Buffer.from(message, "utf8").toString("hex");
}

export async function runWcSignMessage(args: {
  message: string;
  address: string;
  chainId?: string;
}): Promise<string> {
  console.error(`${LOG} run address=${args.address?.slice(0, 10)}... messageLen=${args.message?.length ?? 0}`);
  const client = state.signClient;
  const session = state.activeSession;
  if (!client || !session) {
    console.error(`${LOG} no client or session`);
    return "Error: No active session. Run wc_init, wc_connect, approve in wallet, then wc_get_session.";
  }
  const addr = args.address.startsWith("0x") ? args.address.toLowerCase() : "0x" + args.address.toLowerCase();
  if (!ETH_ADDRESS_REGEX.test(addr)) {
    console.error(`${LOG} invalid address format`);
    return "Error: Invalid address format (expected 0x + 40 hex chars).";
  }
  const allowed = getSessionAddresses(session);
  if (!allowed.includes(addr)) {
    console.error(`${LOG} address not in session allowed=${allowed.length}`);
    return `Error: Address ${addr} is not in the connected session. Allowed: ${allowed.join(", ")}.`;
  }
  const sessionChains = getSessionChains(session);
  const chainId = args.chainId ?? sessionChains[0] ?? "eip155:1";
  if (!sessionChains.includes(chainId)) {
    console.error(`${LOG} chainId not in session`);
    return `Error: chainId ${chainId} is not in this session. Allowed: ${sessionChains.join(", ")}.`;
  }
  const msgHex = toHexUtf8(args.message);
  if (msgHex.length > 2 + MAX_MESSAGE_BYTES * 2) {
    console.error(`${LOG} message too long`);
    return `Error: Message too long (max ${MAX_MESSAGE_BYTES} bytes).`;
  }
  const params = [msgHex, addr];
  try {
    const result = await client.request({
      topic: session.topic,
      chainId,
      request: {
        method: "personal_sign",
        params,
      },
    });
    console.error(`${LOG} personal_sign ok`);
    return typeof result === "string" ? result : JSON.stringify(result);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`${LOG} personal_sign failed:`, msg);
    return `personal_sign failed: ${msg}`;
  }
}
