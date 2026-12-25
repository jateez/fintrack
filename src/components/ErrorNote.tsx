export function ErrorNote({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="my-3 rounded-lg border-2 border-bad bg-card p-3 text-sm font-medium text-bad shadow-brutal-sm"
    >
      {message}
    </p>
  )
}
