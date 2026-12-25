export function ErrorNote({ message }: { message: string }) {
  return (
    <p role="alert" className="my-3 rounded-xl border border-bad p-3 text-sm text-bad">
      {message}
    </p>
  )
}
