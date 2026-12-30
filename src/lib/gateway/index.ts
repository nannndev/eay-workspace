// Typed client for the eay-gateway HTTP API. Split by resource under lib/gateway/; import from here.
// Every network call in the app goes through these functions (see docs/ARCHITECTURE.md).
export * from './health';
export * from './capabilities';
export * from './liveEvents';
export * from './projects';
export * from './keys';
export * from './sessions';
export * from './agents';
export * from './mcp';
export * from './providers';
export * from './routing';
export * from './activity';
export * from './usage';
export * from './media';
export * from './chat';
export * from './github';
export * from './telegramAccount';
export * from './telegram';
export * from './tasks';
export * from './cortex';
export { normalizeGatewayBaseUrl } from './http';
