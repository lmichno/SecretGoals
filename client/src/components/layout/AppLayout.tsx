import { NavLink, useLocation, useOutlet, useSearchParams } from 'react-router'
import { AnimatePresence, motion } from 'motion/react'
import { enter, exit } from '../../lib/motion'
import { Avatar, cn } from '../ui'
import { ErrorBoundary } from '../ErrorBoundary'
import { useAuth } from '../../hooks/useAuth'
import { FEED_FILTER_TABS, parseFeedFilterParam } from '../../utils/communityFormat'
import type { FeedFilter } from '../../api/community'
import { DISABLED_NAV_HINT, NAV_ITEMS } from './navItems'
import { OfflineBanner } from './OfflineBanner'

/**
 * Wspólny układ zalogowanej części aplikacji (UI_GUIDE, pkt 3.8):
 * desktop (od lg) pasek boczny 240 px, mobile dolna nawigacja 84 px.
 * Na trasie /spolecznosc używamy h-dvh + flex-col (mobile) / flex-row (desktop),
 * żeby pełnoekranowy feed scroll-snap zajmował dokładnie dostępną przestrzeń (flex-1 min-h-0).
 */
export function AppLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const outlet = useOutlet()
  const [searchParams, setSearchParams] = useSearchParams()
  if (!user) return null

  // Podstrony tej samej zakładki (np. /cele/nowy) nie montują jej od nowa.
  const section = location.pathname.split('/')[1]
  const isCommunity = location.pathname === '/spolecznosc'
  const activeFilter = parseFeedFilterParam(searchParams.get('filter'))

  const handleSelectFilter = (next: FeedFilter) => {
    setSearchParams(
      (prev) => {
        const updated = new URLSearchParams(prev)
        if (next === 'all') {
          updated.delete('filter')
        } else {
          updated.set('filter', next)
        }
        return updated
      },
      { replace: true }
    )
  }

  return (
    <div
      className={cn(
        'bg-bg text-text',
        isCommunity
          ? 'flex h-dvh flex-col overflow-hidden lg:flex-row'
          : 'min-h-screen overflow-x-clip lg:flex'
      )}
    >
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:gap-7 lg:border-r lg:border-border lg:bg-chrome lg:px-5 lg:py-7">
        <span className="font-display text-title font-extrabold tracking-[-0.01em]">
          Secret Goals
        </span>
        <nav aria-label="Główna nawigacja" className="flex flex-col gap-1">
          {NAV_ITEMS.filter((item) => !item.mobileOnly).map(
            ({ to, label, icon: Icon, disabled }) =>
              disabled ? (
                <span
                  key={to}
                  aria-disabled="true"
                  title={DISABLED_NAV_HINT}
                  className="flex h-11 cursor-not-allowed items-center gap-3 rounded-chip px-3 text-body font-medium text-text-secondary opacity-50"
                >
                  <Icon size={20} aria-hidden="true" />
                  <span>{label}</span>
                </span>
              ) : (
                <NavLink
                  key={to}
                  to={to}
                  className={({ isActive }) =>
                    cn(
                      'flex h-11 items-center gap-3 rounded-chip px-3 text-body no-underline',
                      isActive
                        ? 'bg-accent-subtle font-semibold text-accent hover:text-accent'
                        : 'font-medium text-text-secondary hover:text-text'
                    )
                  }
                >
                  <Icon size={20} aria-hidden="true" />
                  <span>{label}</span>
                </NavLink>
              )
          )}
        </nav>

        {isCommunity && (
          <div className="flex flex-col gap-1.5">
            <span className="px-3 text-caption font-semibold uppercase tracking-[0.06em] text-muted">
              Feed
            </span>
            <div role="tablist" aria-label="Filtr feedu" className="flex flex-col gap-1">
              {FEED_FILTER_TABS.map((tab) => {
                const selected = tab.id === activeFilter
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => handleSelectFilter(tab.id)}
                    className={cn(
                      'flex h-10 cursor-pointer items-center rounded-chip px-3 text-left text-ui',
                      selected
                        ? 'bg-accent-subtle font-semibold text-accent'
                        : 'bg-transparent font-medium text-text-secondary hover:text-text'
                    )}
                  >
                    {tab.label}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <nav aria-label="Konto" className="mt-auto">
          <NavLink
            to="/profil"
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded-control border p-3 text-text no-underline transition-colors hover:text-text',
                isActive
                  ? 'border-transparent bg-accent-subtle'
                  : 'border-border bg-surface hover:border-border-strong'
              )
            }
          >
            {({ isActive }) => (
              <>
                <Avatar alias={user.alias} className="size-9 rounded-chip" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-ui font-semibold">{user.alias}</span>
                  <span className={cn('text-caption', isActive ? 'text-accent' : 'text-muted')}>
                    Twój profil
                  </span>
                </span>
              </>
            )}
          </NavLink>
        </nav>
      </aside>

      <div
        className={cn(
          'min-w-0 flex-1',
          isCommunity ? 'flex min-h-0 flex-col overflow-hidden' : 'pb-[84px] lg:pb-0'
        )}
      >
        <OfflineBanner />
        <ErrorBoundary variant="section" resetKey={location.pathname}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={section}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0, transition: enter('base') }}
              exit={{ opacity: 0, transition: exit('fast') }}
              className={isCommunity ? 'flex min-h-0 flex-1 flex-col' : undefined}
            >
              {outlet}
            </motion.div>
          </AnimatePresence>
        </ErrorBoundary>
      </div>

      <nav
        aria-label="Główna nawigacja"
        className={cn(
          'z-40 flex h-[84px] max-w-full items-start justify-around border-t border-border bg-chrome pt-2 lg:hidden',
          isCommunity ? 'shrink-0' : 'fixed inset-x-0 bottom-0'
        )}
      >
        {NAV_ITEMS.map(({ to, label, icon: Icon, disabled }) =>
          disabled ? (
            <span
              key={to}
              aria-disabled="true"
              title={DISABLED_NAV_HINT}
              className="flex min-h-12 min-w-[72px] cursor-not-allowed flex-col items-center gap-1 text-caption font-medium text-muted opacity-50"
            >
              <Icon size={24} aria-hidden="true" />
              <span>{label}</span>
            </span>
          ) : (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                cn(
                  'flex min-h-12 min-w-[72px] flex-col items-center gap-1 text-caption no-underline',
                  isActive
                    ? 'font-semibold text-accent hover:text-accent'
                    : 'font-medium text-muted hover:text-text'
                )
              }
            >
              <Icon size={24} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          )
        )}
      </nav>
    </div>
  )
}
