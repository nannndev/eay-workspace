import type { GatewayApproval } from '../../types/gateway';

/**
 * Tool arguments as text a person can judge: one `key: value` per line, long text with real line
 * breaks. Lines of a multi-line value are indented, so a value cannot pose as another argument.
 */
export function formatApprovalArguments(args: GatewayApproval['arguments'] | null | undefined): string {
  if (!args) return '';
  if (typeof args === 'string') return args;
  return Object.entries(args)
    .map(([key, value]) => {
      const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
      const lines = text.split(/\r\n|[\r\n\u2028\u2029]/);
      return lines.length === 1 ? `${key}: ${text}` : `${key}:\n${lines.map((l) => `  ${l}`).join('\n')}`;
    })
    .join('\n');
}
