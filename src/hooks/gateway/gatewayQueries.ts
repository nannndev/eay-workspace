import { useQuery } from '@tanstack/react-query';
import { GatewayConfig } from '../../types/gateway';
import {
  getAccountsUsage,
  getAssistantSettings,
  getGatewayAnalytics,
  getGatewayStats,
  getRoutingSettings,
  getSubagentTree,
  getTelegramAccount,
  getTelegramStatus,
  listAccounts,
  listAgents,
  listApprovals,
  listBuiltinMcpServers,
  listCombos,
  listGatewaySessions,
  listMcpServers,
  listModels,
  listProjects,
  listProviders,
  listSkills,
  listTeams,
  listTelegramChats,
  listUsageLogs,
  listVirtualKeys,
} from '../../lib/gateway';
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
export const useBuiltinMcpServers = () =>
  useGatewayResource('builtinMcpServers', listBuiltinMcpServers);
export const useProviders = () => useGatewayResource('providers', listProviders);
export const useAccounts = () =>
  useGatewayResource('accounts', async (c) => (await listAccounts(c)).accounts);
export const useAccountUsage = () => {
  const { config, isConnected } = useGateway();
  return useQuery({
    queryKey: gwKey(config, 'accountUsage'),
    queryFn: () => getAccountsUsage(config),
    enabled: isConnected,
    staleTime: 15_000,
    refetchOnMount: 'always',
  });
};
export const useAssistantSettings = () => useGatewayResource('assistant', getAssistantSettings);
export const useRoutingSettings = () => useGatewayResource('routingSettings', getRoutingSettings);
export const useSubagentTree = () => useGatewayResource('subagentTree', getSubagentTree);
export const useApprovals = () => useGatewayResource('approvals', listApprovals);
/** Read again every few seconds while shown: an agent can start a clean-up too. */
export const useTelegramAccount = () => {
  const { config, isConnected } = useGateway();
  return useQuery({
    queryKey: gwKey(config, 'telegramAccount'),
    queryFn: () => getTelegramAccount(config),
    enabled: isConnected,
    refetchInterval: 3_000,
  });
};
export const useTelegramChats = (signedIn: boolean) => {
  const { config, isConnected } = useGateway();
  return useQuery({
    queryKey: gwKey(config, 'telegramChats'),
    queryFn: () => listTelegramChats(config),
    enabled: isConnected && signedIn,
  });
};
/** Read again every few seconds while shown: linking an account happens in Telegram, not here. */
export const useTelegramStatus = () => {
  const { config, isConnected } = useGateway();
  return useQuery({
    queryKey: gwKey(config, 'telegram'),
    queryFn: () => getTelegramStatus(config),
    enabled: isConnected,
    refetchInterval: 3_000,
  });
};
export const useStats = () => {
  const { config, isConnected } = useGateway();
  return useQuery({
    queryKey: gwKey(config, 'stats'),
    queryFn: () => getGatewayStats(config),
    enabled: isConnected,
    staleTime: 10_000,
    refetchOnMount: 'always',
  });
};
export const useAnalytics = (days: number | null = 7, app: string | null = null) => {
  const { config, isConnected } = useGateway();
  const key = gwKey(config, 'analytics');
  return useQuery({
    queryKey: [...key, days, app] as const,
    queryFn: () => getGatewayAnalytics(config, days, app),
    // Keep the charts on screen while another range or app loads, but never another gateway's data.
    placeholderData: (previous, query) =>
      key.every((part, i) => query?.queryKey[i] === part) ? previous : undefined,
    enabled: isConnected,
    staleTime: 10_000,
    refetchOnMount: 'always',
  });
};
export const useVirtualKeys = () => useGatewayResource('virtualKeys', listVirtualKeys);
export const useUsageLogs = () => {
  const { config, isConnected } = useGateway();
  return useQuery({
    queryKey: gwKey(config, 'usageLogs'),
    queryFn: () => listUsageLogs(config, 100),
    enabled: isConnected,
    staleTime: 10_000,
    refetchOnMount: 'always',
  });
};
export const useGatewaySessions = () =>
  useGatewayResource('gatewaySessions', (c) => listGatewaySessions(c, 100));
