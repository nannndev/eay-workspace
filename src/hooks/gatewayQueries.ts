import { useQuery } from '@tanstack/react-query';
import { GatewayConfig } from '../types/gateway';
import {
  getAccountsUsage,
  getGatewayAnalytics,
  getGatewayStats,
  getRoutingSettings,
  getSubagentTree,
  listAccounts,
  listAgents,
  listApprovals,
  listCombos,
  listGatewaySessions,
  listMcpServers,
  listModels,
  listProjects,
  listProviders,
  listSkills,
  listTeams,
  listUsageLogs,
  listVirtualKeys,
} from '../lib/gatewayClient';
import { useGateway } from './useGatewayConnection';

/**
 * Query key for a gateway resource. Starts with 'gw' (invalidate everything with ['gw']) and
 * includes the connection, so switching gateway URL or token never shows another gateway's data.
 */
export function gwKey(config: GatewayConfig, resource: string) {
  return ['gw', config.baseUrl, config.adminToken, config.virtualKey, resource] as const;
}

/** A gateway list, fetched only while the gateway is online. Keeps the last data when it goes offline. */
function useGatewayResource<T>(resource: string, fetcher: (config: GatewayConfig) => Promise<T>) {
  const { config, isConnected } = useGateway();
  return useQuery({
    queryKey: gwKey(config, resource),
    queryFn: () => fetcher(config),
    enabled: isConnected,
  });
}

export const useModels = () => useGatewayResource('models', listModels);
export const useCombos = () => useGatewayResource('combos', listCombos);
export const useProjects = () => useGatewayResource('projects', listProjects);
export const useAgents = () => useGatewayResource('agents', listAgents);
export const useTeams = () => useGatewayResource('teams', listTeams);
export const useSkills = () => useGatewayResource('skills', listSkills);
export const useMcpServers = () => useGatewayResource('mcpServers', listMcpServers);
export const useProviders = () => useGatewayResource('providers', listProviders);
export const useAccounts = () =>
  useGatewayResource('accounts', async (c) => (await listAccounts(c)).accounts);
export const useAccountUsage = () => useGatewayResource('accountUsage', getAccountsUsage);
export const useRoutingSettings = () => useGatewayResource('routingSettings', getRoutingSettings);
export const useSubagentTree = () => useGatewayResource('subagentTree', getSubagentTree);
export const useApprovals = () => useGatewayResource('approvals', listApprovals);
export const useStats = () => useGatewayResource('stats', getGatewayStats);
export const useAnalytics = () => useGatewayResource('analytics', (c) => getGatewayAnalytics(c, 7));
export const useVirtualKeys = () => useGatewayResource('virtualKeys', listVirtualKeys);
export const useUsageLogs = () => useGatewayResource('usageLogs', (c) => listUsageLogs(c, 100));
export const useGatewaySessions = () =>
  useGatewayResource('gatewaySessions', (c) => listGatewaySessions(c, 100));
