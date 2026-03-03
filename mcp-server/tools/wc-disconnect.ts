import * as state from "../state.js";

const LOG = "[wc_disconnect]";

export async function runWcDisconnect(): Promise<string> {
  console.error(`${LOG} run`);
  const client = state.signClient;
  const session = state.activeSession;
  if (!client) {
    console.error(`${LOG} client not initialized`);
    return "WalletConnect client not initialized.";
  }
  if (!session) {
    state.setActiveSession(null);
    console.error(`${LOG} no active session`);
    return "No active session to disconnect.";
  }
  try {
    await client.disconnect({
      topic: session.topic,
      reason: { code: 0, message: "User disconnected" },
    });
    state.setActiveSession(null);
    console.error(`${LOG} session disconnected topic=${session.topic?.slice(0, 16)}...`);
    return "Session disconnected.";
  } catch (e) {
    state.setActiveSession(null);
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`${LOG} disconnect error (cleared local session):`, msg);
    return `Disconnect reported: ${msg}`;
  }
}
