const STEPS = [1, 2, 2.5, 5, 10]

/** Round axis ticks from zero to just above `max`. */
export function axisTicks(max: number, count = 3): number[] {
  if (max <= 0) return [0]
  const rough = max / count
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step = magnitude * STEPS.find((candidate) => candidate * magnitude >= rough)!
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, index) => index * step)
}
