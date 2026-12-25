import {
  GatewayAnalytics,
  GatewayConfig,
  GatewayStats,
  GatewayUsageRow,
} from '../../types/gateway';
import { gwFetch } from './http';

export async function getGatewayStats(config: GatewayConfig): Promise<GatewayStats> {
  return gwFetch<GatewayStats>(config, '/gateway/stats');
}

export async function getGatewayAnalytics(
  config: GatewayConfig,
  days: number | null = 7,
  app: string | null = null
): Promise<GatewayAnalytics> {
  const tzOffsetMin = -new Date().getTimezoneOffset();
  // Without `days` the gateway reports all history.
  const daysParam = days === null ? '' : `days=${days}&`;
  const appParam = app === null ? '' : `&app=${encodeURIComponent(app)}`;
  return gwFetch<GatewayAnalytics>(
    config,
    `/gateway/analytics?${daysParam}tz_offset_min=${tzOffsetMin}${appParam}`
  );
}

export async function listUsageLogs(
  config: GatewayConfig,
  limit = 100
): Promise<GatewayUsageRow[]> {
  const data = await gwFetch<{ usage?: GatewayUsageRow[] }>(
    config,
    `/gateway/usage?limit=${limit}`
  );
  return data.usage || [];
}

export async function clearUsageLogs(config: GatewayConfig): Promise<void> {
  await gwFetch(config, '/gateway/usage', { method: 'DELETE' });
}
