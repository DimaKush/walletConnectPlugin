import { getAddressFromAccount } from "@walletconnect/utils";
import * as state from "../state.js";

const LOG = "[wc_send_transaction]";
const ETH_ADDRESS_REGEX = /^0x[a-fA-F0-9]{40}$/;
const HEX_REGEX = /^0x[a-fA-F0-9]*$/;
const MAX_DATA_BYTES = 128 * 1024;

const MAX_ETH_STRING_LEN = 100;

function ethStringToWeiHex(eth: string): string {
  const trimmed = eth.trim();
  if (trimmed.length > MAX_ETH_STRING_LEN) throw new Error("ETH string too long");
  if (!/^\d+(\.\d*)?$/.test(trimmed)) throw new Error("Invalid ETH format");
  const [intPart, decPart = ""] = trimmed.split(".");
  if (decPart.length > 18) throw new Error("At most 18 decimal places");
  const significant = (intPart + decPart).replace(/^0+/, "") || "0";
  if (significant === "0") return "0x0";
  const zerosToAdd = 18 - decPart.length;
  const weiStr = significant + "0".repeat(zerosToAdd);
  const wei = BigInt(weiStr);
  const MAX_WEI = 2n ** 256n - 1n;
  if (wei > MAX_WEI) throw new Error("Value exceeds max (2^256-1 wei)");
  return "0x" + wei.toString(16);
}

function getSessionAddresses(session: { namespaces?: Record<string, { accounts?: string[] }> }): string[] {
  const eip = session.namespaces?.eip155 as { accounts?: string[] } | undefined;
  const accounts = eip?.accounts ?? [];
  const out: string[] = [];
  for (const a of accounts) {
    try {
      out.push(getAddressFromAccount(a).toLowerCase());
    } catch {
      /* skip malformed */
    }
  }
  return out;
}

function getSessionChains(session: { namespaces?: Record<string, { chains?: string[] }> }): string[] {
  const eip = session.namespaces?.eip155 as { chains?: string[] } | undefined;
  return eip?.chains ?? [];
}

export async function runWcSendTransaction(args: {
  from: string;
  to: string;
  value?: string;
  valueEth?: string;
  data?: string;
  gasLimit?: string;
  chainId?: string;
}): Promise<string> {
  console.error(`${LOG} run from=${args.from?.slice(0, 10)}... to=${args.to?.slice(0, 10)}... value=${args.value?.slice(0, 20)}`);
  const client = state.signClient;
  const session = state.activeSession;
  if (!client || !session) {
    console.error(`${LOG} no client or session`);
    return "Error: No active session. Run wc_init, wc_connect, approve in wallet, then wc_get_session.";
  }
  const fromAddr = args.from.startsWith("0x") ? args.from.toLowerCase() : "0x" + args.from.toLowerCase();
  if (!ETH_ADDRESS_REGEX.test(fromAddr)) {
    console.error(`${LOG} invalid from address`);
    return "Error: Invalid from address (expected 0x + 40 hex chars).";
  }
  const allowed = getSessionAddresses(session);
  if (!allowed.includes(fromAddr)) {
    console.error(`${LOG} from not in session allowed=${allowed.length}`);
    return `Error: from address ${fromAddr} is not in the connected session. Allowed: ${allowed.join(", ")}.`;
  }
  const toAddr = args.to.startsWith("0x") ? args.to : "0x" + args.to;
  if (!ETH_ADDRESS_REGEX.test(toAddr)) {
    console.error(`${LOG} invalid to address`);
    return "Error: Invalid to address (expected 0x + 40 hex chars).";
  }
  if (!args.value && !args.valueEth) return "Error: provide value (wei hex/decimal) or valueEth (e.g. 0.00018).";
  let valueHex: string;
  try {
    if (args.valueEth != null) {
      valueHex = ethStringToWeiHex(args.valueEth);
    } else {
      const v = args.value!;
      const val = v.startsWith("0x") ? BigInt(v) : BigInt(v);
      if (val < 0n) return "Error: value cannot be negative.";
      const MAX_WEI = 2n ** 256n - 1n;
      if (val > MAX_WEI) return "Error: value exceeds max (2^256-1 wei).";
      valueHex = "0x" + val.toString(16);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return `Error: Invalid value: ${msg}. Use value (hex wei) or valueEth (e.g. "0.00018").`;
  }
  if (args.data) {
    if (!HEX_REGEX.test(args.data)) {
      return "Error: data must be hex string (0x...).";
    }
    if (args.data.length > 2 + MAX_DATA_BYTES * 2) {
      return `Error: data too long (max ${MAX_DATA_BYTES} bytes).`;
    }
  }
  const sessionChains = getSessionChains(session);
  const chainId =
    args.chainId ?? sessionChains[0] ?? "eip155:1";
  if (!sessionChains.includes(chainId)) {
    console.error(`${LOG} chainId not in session`);
    return `Error: chainId ${chainId} is not in this session. Allowed: ${sessionChains.join(", ")}.`;
  }
  const MAX_GAS = 0x1fffffff;
  const MAX_GAS_STR_LEN = 30;
  let gasHex: string | undefined;
  if (args.gasLimit) {
    if (args.gasLimit.length > MAX_GAS_STR_LEN) return "Error: gasLimit string too long.";
    if (HEX_REGEX.test(args.gasLimit)) {
      try {
        const g = BigInt(args.gasLimit);
        if (g > BigInt(MAX_GAS)) return `Error: gasLimit exceeds max (${MAX_GAS}).`;
        gasHex = args.gasLimit;
      } catch {
        return "Error: Invalid gasLimit (use hex 0x... or decimal).";
      }
    } else {
      try {
        const g = BigInt(args.gasLimit);
        if (g < 0n || g > BigInt(MAX_GAS)) return `Error: gasLimit must be 0..${MAX_GAS}.`;
        gasHex = "0x" + g.toString(16);
      } catch {
        return "Error: Invalid gasLimit (use hex 0x... or decimal).";
      }
    }
  }
  const tx: Record<string, string> = {
    from: fromAddr,
    to: toAddr,
    value: valueHex,
  };
  if (args.data) tx.data = args.data;
  if (gasHex) tx.gas = gasHex;
  try {
    const result = await client.request({
      topic: session.topic,
      chainId,
      request: {
        method: "eth_sendTransaction",
        params: [tx],
      },
    });
    console.error(`${LOG} eth_sendTransaction ok`);
    return typeof result === "string" ? result : JSON.stringify(result);
  } catch (e) {
    const msg =
      e instanceof Error
        ? e.message
        : typeof (e as { message?: string })?.message === "string"
          ? (e as { message: string }).message
          : typeof e === "object" && e !== null
            ? JSON.stringify(e)
            : String(e);
    console.error(`${LOG} eth_sendTransaction failed:`, msg);
    return `eth_sendTransaction failed: ${msg}`;
  }
}
