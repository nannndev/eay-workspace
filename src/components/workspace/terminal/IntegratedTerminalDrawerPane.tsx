import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import { WebLinksAddon } from '@xterm/addon-web-links';
import { SearchAddon } from '@xterm/addon-search';
import { GatewayConfig } from '../../../types/gateway';
import {
  PaneApi,
  TerminalTab,
  buildPtyUrl,
  isMac,
  readTheme,
} from '../../../lib/workspace/terminal/integratedTerminalDrawerPty';

interface PaneProps {
  config: GatewayConfig;
  projectId: string;
  active: boolean;
  onStatus: (patch: Partial<TerminalTab>) => void;
  onIdleAfterOutput: () => void;
  onShortcut: (action: 'find' | 'newTab' | 'closeTab') => void;
}

export const TerminalPane = React.forwardRef<PaneApi, PaneProps>(
  ({ config, projectId, active, onStatus, onIdleAfterOutput, onShortcut }, ref) => {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const termRef = useRef<Terminal | null>(null);
    const fitRef = useRef<FitAddon | null>(null);
    const searchRef = useRef<SearchAddon | null>(null);
    const wsRef = useRef<WebSocket | null>(null);
    // Latest callbacks without re-running the connect effect.
    const cb = useRef({ onStatus, onIdleAfterOutput, onShortcut });
    cb.current = { onStatus, onIdleAfterOutput, onShortcut };

    const send = (data: string) => {
      const ws = wsRef.current;
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'input', data }));
    };

    useImperativeHandle(ref, () => ({
      clear: () => termRef.current?.clear(),
      focus: () => termRef.current?.focus(),
      copySelection: () => {
        const sel = termRef.current?.getSelection();
        if (sel) void navigator.clipboard?.writeText(sel).catch(() => {});
      },
      paste: () => {
        void navigator.clipboard
          ?.readText()
          .then((t) => t && termRef.current?.paste(t))
          .catch(() => {});
      },
      selectAll: () => termRef.current?.selectAll(),
      write: (data: string) => send(data),
      getText: () => {
        const term = termRef.current;
        if (!term) return '';
        const sel = term.getSelection();
        if (sel) return sel;
        const buf = term.buffer.active;
        const lines: string[] = [];
        const end = buf.baseY + buf.cursorY;
        for (let i = Math.max(0, end - 200); i <= end; i++) {
          lines.push(buf.getLine(i)?.translateToString(true) ?? '');
        }
        return lines.join('\n').trim();
      },
      findNext: (q) => void searchRef.current?.findNext(q, { incremental: true }),
      findPrev: (q) => void searchRef.current?.findPrevious(q),
      clearSearch: () => searchRef.current?.clearDecorations(),
    }));

    useEffect(() => {
      const host = hostRef.current;
      if (!host) return;
      const css = getComputedStyle(document.documentElement);
      const term = new Terminal({
        cursorBlink: true,
        fontFamily: css.getPropertyValue('--font-mono').trim() || 'ui-monospace, monospace',
        fontSize: 12.5,
        lineHeight: 1.25,
        scrollback: 10000,
        allowProposedApi: true,
        macOptionIsMeta: true,
        theme: readTheme(),
      });
      const fit = new FitAddon();
      const search = new SearchAddon();
      term.loadAddon(fit);
      term.loadAddon(search);
      term.loadAddon(new WebLinksAddon((_e, uri) => window.open(uri, '_blank', 'noopener')));
      term.open(host);
      termRef.current = term;
      fitRef.current = fit;
      searchRef.current = search;
      try {
        fit.fit();
      } catch {
        /* host not laid out yet */
      }

      // Copy/paste and app shortcuts that a browser terminal must handle itself.
      term.attachCustomKeyEventHandler((e) => {
        if (e.type !== 'keydown') return true;
        const mod = isMac ? e.metaKey : e.ctrlKey && e.shiftKey;
        const key = e.key.toLowerCase();
        if (mod && key === 'c' && term.hasSelection()) {
          void navigator.clipboard?.writeText(term.getSelection()).catch(() => {});
          term.clearSelection();
          return false;
        }
        if (mod && key === 'v') return true; // let the browser fire a paste event
        if (mod && key === 'f') {
          e.preventDefault();
          cb.current.onShortcut('find');
          return false;
        }
        if (isMac && e.metaKey && key === 'k') {
          term.clear();
          return false;
        }
        if (isMac && e.metaKey && key === 't') {
          e.preventDefault();
          cb.current.onShortcut('newTab');
          return false;
        }
        if (isMac && e.metaKey && key === 'w') {
          e.preventDefault();
          cb.current.onShortcut('closeTab');
          return false;
        }
        return true;
      });

      cb.current.onStatus({ status: 'connecting', error: undefined, exitCode: undefined });
      term.writeln('\x1b[2mConnecting to project shell…\x1b[0m');
      const ws = new WebSocket(buildPtyUrl(config, projectId, term.cols, term.rows));
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;
      let opened = false;
      let idleTimer: number | undefined;

      ws.onopen = () => {
        opened = true;
        term.reset();
        cb.current.onStatus({ status: 'open' });
        ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
      };
      ws.onmessage = (ev) => {
        if (typeof ev.data === 'string') {
          try {
            const msg = JSON.parse(ev.data);
            if (msg.type === 'exit') {
              term.writeln(`\r\n\x1b[2m[process exited${msg.code != null ? ` with code ${msg.code}` : ''}]\x1b[0m`);
              cb.current.onStatus({ status: 'exited', exitCode: msg.code });
            }
          } catch {
            term.write(ev.data);
          }
          return;
        }
        term.write(new Uint8Array(ev.data as ArrayBuffer));
        // No command boundaries in a PTY: refresh the file tree once output settles.
        window.clearTimeout(idleTimer);
        idleTimer = window.setTimeout(() => cb.current.onIdleAfterOutput(), 1200);
      };
      ws.onerror = () => {
        if (!opened) {
          const msg = 'Could not open a shell. Is eay-gateway running and up to date (needs /pty support)?';
          term.writeln(`\r\n\x1b[31m${msg}\x1b[0m`);
          cb.current.onStatus({ status: 'error', error: msg });
        }
      };
      ws.onclose = () => {
        if (opened) cb.current.onStatus({ status: 'exited' });
      };

      const dataSub = term.onData(send);
      const titleSub = term.onTitleChange((t) => t && cb.current.onStatus({ title: t.slice(0, 40) }));

      const ro = new ResizeObserver(() => {
        if (!host.offsetWidth || !host.offsetHeight) return; // hidden tab
        try {
          fit.fit();
        } catch {
          return;
        }
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'resize', cols: term.cols, rows: term.rows }));
        }
      });
      ro.observe(host);

      // Follow app theme switches (class / data-theme / inline token changes on <html>).
      const mo = new MutationObserver(() => {
        term.options.theme = readTheme();
      });
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-theme'] });

      return () => {
        window.clearTimeout(idleTimer);
        ro.disconnect();
        mo.disconnect();
        dataSub.dispose();
        titleSub.dispose();
        ws.onclose = null;
        ws.close();
        term.dispose();
        termRef.current = null;
        wsRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [config.baseUrl, config.adminToken, projectId]);

    useEffect(() => {
      if (!active) return;
      requestAnimationFrame(() => {
        try {
          fitRef.current?.fit();
        } catch {
          /* ignore */
        }
        termRef.current?.focus();
      });
    }, [active]);

    return (
      <div
        className={`absolute inset-0 px-2 pt-1.5 pb-0.5 ${active ? '' : 'invisible pointer-events-none'}`}
        aria-hidden={!active}
      >
        <div ref={hostRef} className="h-full w-full" />
      </div>
    );
  }
);
TerminalPane.displayName = 'TerminalPane';
