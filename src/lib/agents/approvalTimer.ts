import { GatewayApproval } from '../../types/gateway';

export function approvalExpiresAtMs(expiresAt?: number | null): number | null {
  if (typeof expiresAt !== 'number' || !Number.isFinite(expiresAt) || expiresAt <= 0) {
    return null;
  }
  return expiresAt < 1e12 ? expiresAt * 1000 : expiresAt;
}

export function approvalRemainingSeconds(
  app: GatewayApproval,
  nowMs = Date.now()
): number | null {
  const expMs = approvalExpiresAtMs(app.expires_at);
  if (expMs === null) return null;
  return Math.max(0, Math.ceil((expMs - nowMs) / 1000));
}

export function isApprovalActive(app: GatewayApproval, nowMs = Date.now()): boolean {
  const expMs = approvalExpiresAtMs(app.expires_at);
  if (expMs === null) return true;
  return expMs > nowMs;
}

export { playApprovalChime } from '../audio/soundEffects';
