const CONNECTION_FAILURE = /failed to fetch|load failed|networkerror|timed? ?out|network connection/i

export function messageOf(error: unknown): string {
  const message =
    typeof error === 'object' && error && 'message' in error ? String(error.message) : ''
  if (CONNECTION_FAILURE.test(message)) {
    return navigator.onLine
      ? 'Could not reach the server. Try again later.'
      : 'This needs an internet connection.'
  }
  return message || 'Something went wrong. Try again.'
}
