import { useState } from 'react';
import { McpCatalogItem } from '../../../lib/gateway/mcpCatalog';

export function PluginAvatar({ item }: { item: McpCatalogItem }) {
  const [failed, setFailed] = useState(false);
  if (item.iconUrl && !failed) {
    return (
      <img
        src={item.iconUrl}
        alt=""
        width={22}
        height={22}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-5 h-5 rounded-[4px] object-contain shrink-0"
      />
    );
  }
  return (
    <span className="w-5 h-5 rounded-[4px] bg-[var(--bg-elevated)] border border-[var(--border-strong)] inline-flex items-center justify-center font-mono text-[10px] font-bold text-[var(--text-secondary)] shrink-0">
      {item.name.slice(0, 2).toUpperCase()}
    </span>
  );
}
