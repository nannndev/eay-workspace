export interface GatewayStats {
  requests: number;
  input_tokens: number;
  cached_tokens?: number;
  output_tokens: number;
  errors: number;
  active_keys: number;
  connected_providers: number;
}

export interface GatewayAnalytics {
  days?: Array<{
    date: string;
    requests: number;
    input: number;
    output: number;
    cached?: number;
    cost: number;
  }>;
  models?: Array<{
    model: string;
    provider: string;
    tokens: number;
    cost: number;
  }>;
  agents?: Array<{
    agent: string;
    requests: number;
    tokens: number;
    cost: number;
  }>;
  teams?: Array<{
    id: string;
    name: string;
    requests: number;
    tokens: number;
    cost: number;
  }>;
  /** Every app in the range (null = unknown). Older cores do not send it. */
  apps?: Array<{
    app: string | null;
    requests: number;
    tokens: number;
    cost: number;
  }>;
}
