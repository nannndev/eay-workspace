// Typed client for the eay-gateway HTTP API. Split by resource under lib/gateway/; import from here.
// Every network call in the app goes through these functions (see docs/ARCHITECTURE.md).
export * from './gateway/health';
export * from './gateway/projects';
export * from './gateway/keys';
export * from './gateway/sessions';
export * from './gateway/agents';
export * from './gateway/mcp';
export * from './gateway/providers';
export * from './gateway/routing';
export * from './gateway/activity';
export * from './gateway/usage';
export * from './gateway/media';
export * from './gateway/chat';
export { normalizeGatewayBaseUrl } from './gateway/http';
