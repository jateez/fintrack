export type Tab = 'overview' | 'activity' | 'review' | 'settings'

type Props = {
  tab: Tab
  reviewCount: number
  onSelect: (tab: Tab) => void
  onAdd: () => void
}

const ICONS: Record<Tab, string> = {
  overview: 'M12 3a9 9 0 1 0 9 9h-9z M16 3.9A9 9 0 0 1 20.1 8H16z',
  activity: 'M4 6h16 M4 12h16 M4 18h10',
  review: 'M4 13l3-8h10l3 8v6H4z M4 13h5l1 3h4l1-3h5',
  settings: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 5v4 M9 15v4',
}

export function TabBar({ tab, reviewCount, onSelect, onAdd }: Props) {
  const item = (name: Tab, label: string) => (
    <button
      type="button"
      onClick={() => onSelect(name)}
      aria-current={tab === name ? 'page' : undefined}
      className="relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted transition hover:text-ink aria-[current=page]:font-bold aria-[current=page]:text-accent"
    >
      <Icon path={ICONS[name]} />
      {label}
      {name === 'review' && reviewCount > 0 && (
        <span className="absolute top-1 left-1/2 ml-2 min-w-5 rounded-md border border-line bg-accent px-1 text-center text-[10px] leading-4 font-bold text-on-accent">
          {reviewCount}
          <span className="sr-only"> to review</span>
        </span>
      )}
    </button>
  )

  return (
    <nav className="fixed inset-x-0 bottom-0 border-t-2 border-line bg-card/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-lg items-center px-1">
        {item('overview', 'Overview')}
        {item('activity', 'Activity')}
        <button
          type="button"
          onClick={onAdd}
          aria-label="Add transaction"
          className="mx-2 grid size-12 shrink-0 place-items-center rounded-xl border-2 border-line bg-accent text-on-accent shadow-brutal-sm transition hover:translate-x-0.5 hover:translate-y-0.5 hover:shadow-none active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
        >
          <Icon path="M12 5v14 M5 12h14" />
        </button>
        {item('review', 'Review')}
        {item('settings', 'Settings')}
      </div>
    </nav>
  )
}

function Icon({ path }: { path: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-5"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={path} />
    </svg>
  )
}
