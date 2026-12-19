export function projectMonogram(name: string): string {
  const words = name.trim().split(/[\s\-_/]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return name.trim().slice(0, 2).toUpperCase() || 'PR';
}

export function clampFlyoutTop(rawTop: number): number {
  if (typeof window === 'undefined') return Math.max(12, rawTop);
  const maxTop = Math.max(12, window.innerHeight - 440);
  return Math.min(Math.max(12, rawTop - 8), maxTop);
}
