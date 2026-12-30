import React, { useMemo, useState } from 'react';
import { CustomSelect } from '../../ui/CustomSelect';
import { filterTelegramChats, TelegramChat, TelegramChatFilter, TelegramChatList, TelegramFolderEdit } from '../../../lib/gateway';
import { CARD, DANGER, INPUT, SECONDARY, TEXT } from './styles';

const KIND_LABEL = { private: 'Private', bot: 'Bot', group: 'Group', channel: 'Channel' } as const;
const PAGE = 200;
const NO_FILTER: TelegramChatFilter = { query: '', kind: '', folder: '', inactiveDays: 0 };

interface TelegramChatsProps {
  list: TelegramChatList;
  busy: boolean;
  cleaning: boolean;
  /** Each returns false when it failed; the selection is kept then. */
  onRemove: (ids: string[]) => Promise<boolean>;
  onEditFolder: (edit: TelegramFolderEdit) => Promise<boolean>;
  onDeleteFolder: (id: number) => Promise<boolean>;
}

const leaves = (c: TelegramChat) => c.kind === 'group' || c.kind === 'channel';
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const TelegramChats: React.FC<TelegramChatsProps> = ({ list, busy, cleaning, onRemove, onEditFolder, onDeleteFolder }) => {
  const [filter, setFilter] = useState(NO_FILTER);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [shown, setShown] = useState(PAGE);
  const [confirming, setConfirming] = useState<'remove' | 'folder' | null>(null);
  const [folderName, setFolderName] = useState('');

  const matches = useMemo(() => filterTelegramChats(list.chats, filter), [list.chats, filter]);
  // Chats that are gone since they were ticked drop out by themselves.
  const chosen = list.chats.filter((c) => selected.has(c.id));
  const removable = chosen.filter((c) => !c.owner);
  const hidden = chosen.length - matches.filter((c) => selected.has(c.id)).length;
  const allChosen = matches.length > 0 && matches.every((c) => selected.has(c.id));
  const folder = list.folders.find((f) => String(f.id) === filter.folder);
  const folderNames = new Map(list.folders.map((f) => [f.id, f.name]));

  const change = (next: Partial<TelegramChatFilter>) => {
    setFilter({ ...filter, ...next });
    setShown(PAGE);
    setConfirming(null);
  };
  const select = (ids: string[], on: boolean) => {
    const next = new Set(selected);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    setSelected(next);
    setConfirming(null);
  };
  const finish = (ok: boolean) => {
    if (!ok) return;
    setSelected(new Set());
    setConfirming(null);
    setFolderName('');
  };
  const ids = chosen.map((c) => c.id);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          aria-label="Search chats"
          placeholder="Search names, e.g. slot, gacor, promo"
          value={filter.query}
          onChange={(e) => change({ query: e.target.value })}
          className={`${INPUT} flex-1 basis-56`}
        />
        <CustomSelect
          ariaLabel="Type"
          value={filter.kind}
          onChange={(kind) => change({ kind: kind as TelegramChatFilter['kind'] })}
          options={[{ value: '', label: 'All types' }, ...Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))]}
        />
        <CustomSelect
          ariaLabel="Folder"
          value={filter.folder}
          onChange={(value) => change({ folder: value })}
          options={[
            { value: '', label: 'All folders' },
            { value: 'none', label: 'No folder' },
            ...list.folders.map((f) => ({ value: String(f.id), label: f.name })),
          ]}
        />
        <CustomSelect
          ariaLabel="Last active"
          value={String(filter.inactiveDays)}
          onChange={(days) => change({ inactiveDays: Number(days) })}
          options={[
            { value: '0', label: 'Active any time' },
            { value: '30', label: 'Quiet for a month' },
            { value: '90', label: 'Quiet for 3 months' },
            { value: '365', label: 'Quiet for a year' },
          ]}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 min-h-8">
        <p className={`${TEXT} mr-auto`} aria-live="polite">
          {chosen.length === 0
            ? count(matches.length, 'chat')
            : `${chosen.length} selected${hidden > 0 ? `, ${hidden} not shown by this filter` : ''}`}
        </p>
        {chosen.length > 0 && (
          <>
            <input
              list="telegram-folders"
              aria-label="Folder name"
              placeholder="Folder name"
              maxLength={12}
              value={folderName}
              onChange={(e) => setFolderName(e.target.value)}
              className={`${INPUT} w-32`}
            />
            <datalist id="telegram-folders">
              {list.folders.map((f) => (
                <option key={f.id} value={f.name} />
              ))}
            </datalist>
            <button
              type="button"
              disabled={busy || !folderName.trim()}
              onClick={() => void onEditFolder({ name: folderName.trim(), add: ids }).then(finish)}
              className={SECONDARY}
            >
              Add to folder
            </button>
            {folder && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onEditFolder({ id: folder.id, remove: ids }).then(finish)}
                className={SECONDARY}
              >
                Take out of {folder.name}
              </button>
            )}
            <button
              type="button"
              disabled={busy || cleaning || removable.length === 0}
              title={removable.length === 0 ? 'You own these. EAY never leaves a group or channel you own.' : undefined}
              onClick={() => setConfirming('remove')}
              className={DANGER}
            >
              Leave or delete…
            </button>
            <button type="button" onClick={() => finish(true)} className={SECONDARY}>
              Clear
            </button>
          </>
        )}
        {folder && chosen.length === 0 && (
          <button type="button" disabled={busy} onClick={() => setConfirming('folder')} className={SECONDARY}>
            Delete folder…
          </button>
        )}
      </div>

      {confirming === 'remove' && removable.length > 0 && (
        <div role="group" aria-label="Confirm" className={`${CARD} grid gap-3 border-[var(--status-err)]`}>
          <p className="text-xs text-[var(--text-primary)] m-0">
            {[
              removable.some(leaves) && `Leave ${count(removable.filter(leaves).length, 'group or channel', 'groups and channels')}`,
              removable.some((c) => !leaves(c)) && `delete ${count(removable.filter((c) => !leaves(c)).length, 'private or bot chat')}`,
            ]
              .filter(Boolean)
              .join(' and ')
              .replace(/^d/, 'D')}
            ? This cannot be undone. Private chats are deleted on your side only.
            {chosen.length > removable.length && ` ${count(chosen.length - removable.length, 'chat')} you own will be kept.`}
          </p>
          <ul className={`${TEXT} max-h-40 overflow-y-auto pl-4 list-disc`}>
            {removable.map((c) => (
              <li key={c.id}>{c.name}</li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={() => void onRemove(ids).then(finish)} className={DANGER}>
              Remove {count(removable.length, 'chat')}
            </button>
            <button type="button" onClick={() => setConfirming(null)} className={SECONDARY}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {confirming === 'folder' && folder && (
        <div role="group" aria-label="Confirm" className={`${CARD} flex flex-wrap items-center gap-2`}>
          <p className={`${TEXT} mr-auto`}>Delete the folder {folder.name}? Its chats stay.</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onDeleteFolder(folder.id).then((ok) => ok && change({ folder: '' }))}
            className={DANGER}
          >
            Delete folder
          </button>
          <button type="button" onClick={() => setConfirming(null)} className={SECONDARY}>
            Cancel
          </button>
        </div>
      )}

      <div className="overflow-x-auto rounded-[var(--radius-sm)] border border-[var(--border-subtle)]">
        <table className="w-full text-xs text-left border-collapse">
          <thead className="text-[var(--text-muted)] bg-[var(--bg-elevated)]/60">
            <tr>
              <th className="p-2.5 w-8">
                <input
                  type="checkbox"
                  aria-label={`Select all ${matches.length} chats of this filter`}
                  checked={allChosen}
                  disabled={matches.length === 0}
                  onChange={(e) => select(matches.map((c) => c.id), e.target.checked)}
                  className="accent-[var(--accent)]"
                />
              </th>
              <th className="p-2.5 font-medium">Name</th>
              <th className="p-2.5 font-medium">Type</th>
              <th className="p-2.5 font-medium">Folders</th>
              <th className="p-2.5 font-medium whitespace-nowrap">Last active</th>
            </tr>
          </thead>
          <tbody>
            {matches.slice(0, shown).map((c) => (
              <tr key={c.id} className="border-t border-[var(--border-subtle)] text-[var(--text-secondary)]">
                <td className="p-2.5">
                  <input
                    type="checkbox"
                    aria-label={`Select ${c.name}`}
                    checked={selected.has(c.id)}
                    onChange={(e) => select([c.id], e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                </td>
                <td className="p-2.5 max-w-80 truncate text-[var(--text-primary)]" title={c.name}>
                  {c.name}
                  {(c.owner || c.archived) && (
                    <span className="ml-2 text-[10.5px] text-[var(--text-muted)]">
                      {[c.owner && 'You own this', c.archived && 'Archived'].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </td>
                <td className="p-2.5">{KIND_LABEL[c.kind]}</td>
                <td className="p-2.5">{c.folders.map((id) => folderNames.get(id)).join(', ')}</td>
                <td className="p-2.5 whitespace-nowrap tabular-nums">
                  {c.last_active === null
                    ? '–'
                    : new Date(c.last_active * 1000).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {matches.length === 0 && <p className="p-4 text-center text-xs text-[var(--text-muted)] m-0">No chat matches.</p>}
      </div>
      {matches.length > shown && (
        <button type="button" onClick={() => setShown(shown + PAGE)} className={`${SECONDARY} justify-self-center`}>
          Show more ({matches.length - shown} left)
        </button>
      )}
    </div>
  );
};
