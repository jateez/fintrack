const PROVIDER_PATTERNS: Record<string, RegExp> = {
  gopay: /gopay|gojek/i,
  shopeepay: /shopee/i,
  jago: /\bjago\b/i,
  bca: /\b(?:my)?bca\b/i,
  bri: /\bbri(?:mo)?\b/i,
}

export function providerIn(text: string): string | null {
  const match = Object.entries(PROVIDER_PATTERNS).find(([, pattern]) => pattern.test(text))
  return match?.[0] ?? null
}
