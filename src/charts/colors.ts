export function seriesColor(color: number | null): string {
  return color === null ? 'var(--axis)' : `var(--series-${color})`
}
