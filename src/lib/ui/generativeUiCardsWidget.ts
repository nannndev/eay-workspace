export function isGenerativeWidgetLang(lang: string): boolean {
  const n = lang.trim().toLowerCase();
  return (
    n === 'widget' ||
    n === 'ui' ||
    n === 'eay-ui' ||
    n === 'html-widget' ||
    n === 'svg' ||
    n === 'chart'
  );
}

export function buildWidgetSrcDoc(code: string, widgetId: string): string {
  const style = typeof window !== 'undefined' ? getComputedStyle(document.documentElement) : null;
  const bg = style?.getPropertyValue('--bg-canvas').trim() || '#0e1014';
  const surface = style?.getPropertyValue('--bg-surface').trim() || '#15181f';
  const text = style?.getPropertyValue('--text-primary').trim() || '#e6e8ee';
  const muted = style?.getPropertyValue('--text-muted').trim() || '#8b92a5';
  const border = style?.getPropertyValue('--border-subtle').trim() || 'rgba(255,255,255,0.09)';
  const accent = style?.getPropertyValue('--accent').trim() || '#6366f1';

  const resizeScript = `<script>
(function(){
  var id=${JSON.stringify(widgetId)};
  function post(){
    var h=Math.max(document.documentElement.scrollHeight,document.body?document.body.scrollHeight:0);
    if(h>0) parent.postMessage({type:'eay-widget-height',id:id,height:h},'*');
  }
  window.addEventListener('load',post);
  if(typeof ResizeObserver!=='undefined'){
    new ResizeObserver(post).observe(document.documentElement);
  }
  setTimeout(post,60); setTimeout(post,250);
})();
</script>`;

  if (/<html[\s>]/i.test(code)) {
    return code.includes('</body>')
      ? code.replace('</body>', `${resizeScript}</body>`)
      : `${code}${resizeScript}`;
  }

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  :root {
    --bg-canvas: ${bg};
    --bg-surface: ${surface};
    --text-primary: ${text};
    --text-muted: ${muted};
    --border-subtle: ${border};
    --accent: ${accent};
    color-scheme: dark;
  }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 12px;
    background: transparent;
    color: var(--text-primary);
    font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif;
    font-size: 13px;
    line-height: 1.5;
  }
  svg {
    max-width: 100%;
    height: auto;
    display: block;
    margin: 0 auto;
  }
  a { color: var(--accent); }
  button {
    font: inherit;
    color: inherit;
    cursor: pointer;
  }
</style>
</head>
<body>${code}${resizeScript}</body>
</html>`;
}
