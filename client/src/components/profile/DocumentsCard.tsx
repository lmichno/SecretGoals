import { ChevronRight, FileText, Mail, Shield } from 'lucide-react'
import { Card } from '../ui'

const CONTACT_EMAIL = 'admin@pamelo.pl'

const LINKS = [
  { href: '/polityka-prywatnosci.html', label: 'Polityka prywatności', icon: Shield, newTab: true },
  { href: '/regulamin.html', label: 'Regulamin', icon: FileText, newTab: true },
  { href: `mailto:${CONTACT_EMAIL}`, label: 'Napisz do nas', icon: Mail, newTab: false },
]

/** Dokumenty z rejestracji (statyczne strony z client/public) i kontakt do zespołu. */
export function DocumentsCard() {
  return (
    <Card aria-label="Dokumenty i kontakt" className="gap-1.5">
      <h2 className="m-0 font-sans text-label-lg font-semibold">Dokumenty i kontakt</h2>
      <ul className="m-0 flex list-none flex-col p-0">
        {LINKS.map(({ href, label, icon: Icon, newTab }) => (
          <li key={href} className="border-b border-border last:border-b-0">
            <a
              href={href}
              {...(newTab ? { target: '_blank', rel: 'noopener' } : {})}
              className="flex min-h-12 items-center gap-3 text-body text-text no-underline hover:text-accent-light"
            >
              <Icon size={18} className="shrink-0 text-muted" aria-hidden="true" />
              <span className="flex-1">{label}</span>
              <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden="true" />
            </a>
          </li>
        ))}
      </ul>
      <p className="m-0 text-small leading-[1.45] text-muted">
        Chcesz usunąć konto? Napisz na {CONTACT_EMAIL}.
      </p>
    </Card>
  )
}
