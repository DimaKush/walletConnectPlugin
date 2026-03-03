import * as state from "../state.js";

const DEFAULT_APPROVAL_TIMEOUT_MS = 300_000;

function tryGetLatestSession(client: NonNullable<typeof state.signClient>) {
  const all = client.session.getAll();
  if (all.length === 0) return null;
  const last = all[all.length - 1];
  state.setActiveSession(last);
  state.setPendingApproval(null);
  return last;
}

export async function runWcGetSession(opts?: { timeoutMs?: number }): Promise<string> {
  const client = state.signClient;
  if (!client) {
    return "Error: Run wc_init first.";
  }
  if (state.pendingApproval) {
    const timeoutMs = opts?.timeoutMs ?? DEFAULT_APPROVAL_TIMEOUT_MS;
    const timeoutPromise = new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error("Approval timeout")), timeoutMs)
    );
    try {
      const session = await Promise.race([state.pendingApproval(), timeoutPromise]);
      state.setActiveSession(session);
      state.setPendingApproval(null);
      return formatSession(session);
    } catch (e) {
      state.setPendingApproval(null);
      const recovered = tryGetLatestSession(client);
      if (recovered) {
        return formatSession(recovered);
      }
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === "Approval timeout" || msg.includes("Proposal expired")) {
        return "Session approval timed out or proposal expired. Run wc_connect again to get a new URI and approve in the wallet within 5 minutes.";
      }
      return `Session approval failed: ${msg}`;
    }
  }
  if (state.activeSession) {
    return formatSession(state.activeSession);
  }
  const recovered = tryGetLatestSession(client);
  if (recovered) {
    return formatSession(recovered);
  }
  return "No active session. Use wc_connect to create one.";
}

function formatSession(session: { topic: string; namespaces: Record<string, unknown> }): string {
  const eip = session.namespaces?.eip155 as
    | { accounts?: string[]; chains?: string[] }
    | undefined;
  const accounts = eip?.accounts ?? [];
  const chains = eip?.chains ?? [];
  return JSON.stringify(
    {
      topic: session.topic,
      accounts,
      chains,
      namespaces: Object.keys(session.namespaces || {}),
    },
    null,
    2
  );
}
