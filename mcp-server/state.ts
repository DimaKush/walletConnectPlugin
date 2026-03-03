import type SignClient from "@walletconnect/sign-client";
import type { SessionTypes } from "@walletconnect/types";

export let signClient: SignClient | null = null;
export let activeSession: SessionTypes.Struct | null = null;
export let pendingApproval: (() => Promise<SessionTypes.Struct>) | null = null;

export function setSignClient(client: SignClient | null): void {
  signClient = client;
}

export function setActiveSession(session: SessionTypes.Struct | null): void {
  activeSession = session;
}

export function setPendingApproval(approval: (() => Promise<SessionTypes.Struct>) | null): void {
  pendingApproval = approval;
}
