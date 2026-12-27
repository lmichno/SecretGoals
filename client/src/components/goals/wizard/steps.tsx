import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import {
  Briefcase,
  Calendar,
  Dumbbell,
  Flame,
  Globe,
  HeartPulse,
  Lock,
  PiggyBank,
  Shapes,
  Target,
  Unlink,
  type LucideIcon,
} from 'lucide-react'
import { CATEGORY_LABELS, type GoalCategory, type GoalType } from '../../../api/goals'
import {
  DEADLINE_PRESETS,
  DESCRIPTION_MAX_LENGTH,
  GOAL_SUGGESTIONS,
  TITLE_MAX_LENGTH,
  WIZARD_STEPS,
  describeDeadline,
  describeMethod,
  maxTargetDay,
  presetDay,
  recommendMethod,
  type DraftErrors,
  type GoalDraft,
  type WizardStep,
} from '../../../utils/goalWizard'
import { formatPln, formatTargetDate } from '../../../utils/progressFormat'
import { InfoNote, TextArea, TextField, cn } from '../../ui'
import { ChoiceChip } from './ChoiceChip'
import { OptionCard } from './OptionCard'

export interface StepProps {
  draft: GoalDraft
  errors: DraftErrors
  today: string
  onChange: (patch: Partial<GoalDraft>) => void
}

const CATEGORY_OPTIONS: Record<GoalCategory, { icon: LucideIcon; description: string }> = {
  nalog: { icon: Unlink, description: 'Rzucam coś albo ograniczam' },
  finanse: { icon: PiggyBank, description: 'Odkładam albo spłacam' },
  sport: { icon: Dumbbell, description: 'Chcę się więcej ruszać' },
  kariera: { icon: Briefcase, description: 'Uczę się, szukam pracy' },
  zdrowie: { icon: HeartPulse, description: 'Sen, jedzenie, spokój' },
  inne: { icon: Shapes, description: 'Coś zupełnie własnego' },
}
const CATEGORIES = Object.keys(CATEGORY_OPTIONS) as GoalCategory[]

const METHOD_OPTIONS: { type: GoalType; icon: LucideIcon; title: string; description: string }[] = [
  {
    type: 'daily_streak',
    icon: Flame,
    title: 'Seria dzienna',
    description: 'Codziennie zaznaczasz dzień i budujesz serię.',
  },
  {
    type: 'weekly_count',
    icon: Calendar,
    title: 'Licznik tygodniowy',
    description: 'Kilka razy w tygodniu, w dni, które Ci pasują.',
  },
  {
    type: 'amount',
    icon: Target,
    title: 'Cel kwotowy',
    description: 'Dopisujesz wpłaty, aż uzbierasz całą kwotę.',
  },
]

const AMOUNT_PRESETS = [1000, 3000, 5000, 10_000]
const WEEKDAYS_COUNT = [1, 2, 3, 4, 5, 6, 7]
const REASON_STARTERS = [
  'Robię to, bo ',
  'Uznam, że się udało, gdy ',
  'W trudniejszy dzień przypomnę sobie, że ',
]

/** Pytanie kroku. Dostaje fokus po przejściu dalej, żeby czytnik ekranu odczytał nowy krok. */
function StepHeader({
  title,
  lead,
  focusOnEnter = true,
}: {
  title: string
  lead: string
  focusOnEnter?: boolean
}) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focusOnEnter) ref.current?.focus({ preventScroll: true })
  }, [focusOnEnter])
  return (
    <div className="flex flex-col gap-2">
      <h2
        ref={ref}
        tabIndex={-1}
        className="m-0 text-heading font-bold text-balance text-text outline-none lg:text-page"
      >
        {title}
      </h2>
      <p className="m-0 text-body leading-normal text-muted">{lead}</p>
    </div>
  )
}

function FieldError({ children }: { children?: string }) {
  if (!children) return null
  return (
    <span role="alert" className="text-small text-danger">
      {children}
    </span>
  )
}

function CategoryStep({ draft, errors, onChange }: StepProps) {
  return (
    <>
      <StepHeader
        title="Nad czym chcesz popracować?"
        lead="Na tej podstawie podpowiemy Ci nazwę i sposób liczenia postępu."
      />
      <fieldset className="m-0 flex min-w-0 flex-col gap-2.5 border-none p-0">
        <legend className="sr-only">Kategoria</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {CATEGORIES.map((category) => (
            <OptionCard
              key={category}
              name="category"
              stacked
              value={category}
              checked={draft.category === category}
              onSelect={() => onChange({ category })}
              title={CATEGORY_LABELS[category]}
              {...CATEGORY_OPTIONS[category]}
            />
          ))}
        </div>
        <FieldError>{errors.category}</FieldError>
      </fieldset>
    </>
  )
}

function TitleStep({ draft, errors, onChange }: StepProps) {
  // Na telefonie klawiatura zasłoniłaby podpowiedzi, więc pole fokusujemy tylko przy myszy.
  const [focusField] = useState(() => window.matchMedia('(pointer: fine)').matches)
  useEffect(() => {
    if (focusField) document.getElementById('sg-gname')?.focus({ preventScroll: true })
  }, [focusField])
  return (
    <>
      <StepHeader
        title="Jak nazwiesz swój cel?"
        lead="Najlepiej krótko i konkretnie."
        focusOnEnter={!focusField}
      />
      <TextField
        label="Nazwa celu"
        id="sg-gname"
        placeholder="Np. Czytanie książki"
        autoComplete="off"
        value={draft.title}
        maxLength={TITLE_MAX_LENGTH}
        onChange={(e) => onChange({ title: e.target.value })}
        error={errors.title}
        labelAside={
          <span className="text-caption text-muted">
            {draft.title.length}/{TITLE_MAX_LENGTH}
          </span>
        }
      />
      <div className="flex flex-col gap-2.5">
        <h3 className="m-0 font-sans text-small font-semibold text-text-secondary">
          Możesz zacząć od jednego z tych
        </h3>
        <div className="flex flex-wrap gap-2">
          {GOAL_SUGGESTIONS[draft.category ?? 'inne'].map(({ title }) => (
            <ChoiceChip
              key={title}
              selected={draft.title === title}
              onClick={() => onChange({ title })}
            >
              {title}
            </ChoiceChip>
          ))}
        </div>
      </div>
    </>
  )
}

function MethodStep({ draft, errors, onChange }: StepProps) {
  const recommended = recommendMethod(draft.category, draft.title)
  const options = [
    ...METHOD_OPTIONS.filter((option) => option.type === recommended.type),
    ...METHOD_OPTIONS.filter((option) => option.type !== recommended.type),
  ]

  const selectType = (type: GoalType) => {
    const value = type === recommended.type ? recommended.targetValue : undefined
    const fallback = type === 'weekly_count' ? '3' : ''
    onChange({
      type,
      targetValue: value !== undefined ? String(value).replace('.', ',') : fallback,
      methodTouched: true,
    })
  }

  return (
    <>
      <StepHeader
        title="Jak będziesz liczyć postęp?"
        lead={`Zaznaczyliśmy sposób, który pasuje do celu „${draft.title.trim()}”. Możesz go zmienić.`}
      />
      <fieldset className="m-0 flex min-w-0 flex-col gap-2.5 border-none p-0">
        <legend className="sr-only">Typ celu</legend>
        {options.map((option) => (
          <OptionCard
            key={option.type}
            name="goalType"
            value={option.type}
            checked={draft.type === option.type}
            onSelect={() => selectType(option.type)}
            icon={option.icon}
            title={option.title}
            description={option.description}
            badge={option.type === recommended.type ? 'Polecane' : undefined}
          >
            {option.type === 'weekly_count' && (
              <WeeklyPicker draft={draft} error={errors.targetValue} onChange={onChange} />
            )}
            {option.type === 'amount' && (
              <AmountPicker draft={draft} error={errors.targetValue} onChange={onChange} />
            )}
          </OptionCard>
        ))}
      </fieldset>
    </>
  )
}

interface ValuePickerProps {
  draft: GoalDraft
  error?: string
  onChange: StepProps['onChange']
}

function WeeklyPicker({ draft, error, onChange }: ValuePickerProps) {
  return (
    <fieldset className="m-0 flex min-w-0 flex-col gap-2 border-none p-0">
      <legend className="mb-2 text-small font-semibold text-text-secondary">
        Ile razy w tygodniu?
      </legend>
      <div className="grid max-w-sm grid-cols-7 gap-1.5">
        {WEEKDAYS_COUNT.map((count) => {
          const checked = draft.targetValue === String(count)
          return (
            <label
              key={count}
              className={cn(
                'flex h-11 cursor-pointer items-center justify-center rounded-chip border text-body font-semibold tabular-nums transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent',
                checked
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-border-strong bg-surface text-text-secondary hover:text-text'
              )}
            >
              <input
                type="radio"
                name="weeklyCount"
                value={count}
                checked={checked}
                onChange={() => onChange({ targetValue: String(count), methodTouched: true })}
                className="sr-only"
              />
              {count}
            </label>
          )
        })}
      </div>
      <FieldError>{error}</FieldError>
    </fieldset>
  )
}

function AmountPicker({ draft, error, onChange }: ValuePickerProps) {
  const setAmount = (targetValue: string) => onChange({ targetValue, methodTouched: true })
  return (
    <div className="flex flex-col gap-2.5">
      <TextField
        label="Kwota docelowa (zł)"
        id="sg-gtarget"
        inputMode="decimal"
        autoComplete="off"
        placeholder="Np. 8000"
        value={draft.targetValue}
        onChange={(e) => setAmount(e.target.value)}
        error={error}
      />
      <div className="flex flex-wrap gap-2">
        {AMOUNT_PRESETS.map((amount) => (
          <ChoiceChip
            key={amount}
            selected={draft.targetValue === String(amount)}
            onClick={() => setAmount(String(amount))}
          >
            {formatPln(amount)}
          </ChoiceChip>
        ))}
      </div>
    </div>
  )
}

function DeadlineStep({ draft, errors, today, onChange }: StepProps) {
  const insight = describeDeadline(draft, today)
  return (
    <>
      <StepHeader
        title="Do kiedy chcesz to zrobić?"
        lead="Termin nie jest obowiązkowy. Bez niego cel po prostu trwa."
      />
      <fieldset
        aria-label="Termin"
        className="m-0 min-w-0 border-none p-0 grid grid-cols-2 gap-2 sm:grid-cols-5"
      >
        <ChoiceChip
          selected={!draft.targetDate}
          onClick={() => onChange({ targetDate: '' })}
          className="col-span-2 text-center sm:col-span-1"
        >
          Bez terminu
        </ChoiceChip>
        {DEADLINE_PRESETS.map(({ days, label }) => {
          const day = presetDay(days, today)
          return (
            <ChoiceChip
              key={days}
              selected={draft.targetDate === day}
              onClick={() => onChange({ targetDate: day })}
              className="text-center"
            >
              {label}
            </ChoiceChip>
          )
        })}
      </fieldset>
      <TextField
        label="Albo wybierz konkretny dzień"
        id="sg-gdate"
        type="date"
        min={today}
        max={maxTargetDay(today)}
        value={draft.targetDate}
        onChange={(e) => onChange({ targetDate: e.target.value })}
        error={errors.targetDate}
      />
      <p
        aria-live="polite"
        className={cn(
          'm-0 text-body-lg leading-normal text-text',
          insight && 'rounded-tile bg-surface px-4 py-3.5'
        )}
      >
        {insight}
      </p>
    </>
  )
}

function ReasonStep({ draft, errors, onChange }: StepProps) {
  const fieldRef = useRef<HTMLDivElement>(null)

  const addStarter = (starter: string) => {
    const current = draft.description.trimEnd()
    const next = current ? `${current}\n${starter}` : starter
    if (next.length > DESCRIPTION_MAX_LENGTH) return
    // Od razu, bo telefon otwiera klawiaturę tylko w trakcie obsługi dotknięcia.
    flushSync(() => onChange({ description: next }))
    const field = fieldRef.current?.querySelector('textarea')
    field?.focus()
    field?.setSelectionRange(next.length, next.length)
  }

  return (
    <>
      <StepHeader
        title="Dlaczego to dla Ciebie ważne?"
        lead="Zapisz to dla siebie na słabszy dzień. Możesz też pominąć ten krok."
      />
      <div ref={fieldRef}>
        <TextArea
          label="Opis (opcjonalnie)"
          id="sg-gdesc"
          rows={5}
          maxLength={DESCRIPTION_MAX_LENGTH}
          value={draft.description}
          onChange={(e) => onChange({ description: e.target.value })}
          error={errors.description}
          labelAside={
            <span className="text-caption text-muted">
              {draft.description.length}/{DESCRIPTION_MAX_LENGTH}
            </span>
          }
        />
      </div>
      <div className="flex flex-col gap-2.5">
        <h3 className="m-0 font-sans text-small font-semibold text-text-secondary">
          Nie wiesz, jak zacząć?
        </h3>
        <div className="flex flex-wrap gap-2">
          {REASON_STARTERS.map((starter) => (
            <ChoiceChip key={starter} onClick={() => addStarter(starter)}>
              {starter.trim()}…
            </ChoiceChip>
          ))}
        </div>
      </div>
      <InfoNote>Opis widzisz tylko Ty, także przy celu publicznym.</InfoNote>
    </>
  )
}

interface SummaryStepProps extends StepProps {
  submitting: boolean
  onEdit: (step: WizardStep) => void
}

function SummaryStep({ draft, submitting, onChange, onEdit }: SummaryStepProps) {
  const rows: { step: WizardStep; label: string; value: string; clamp?: boolean }[] = [
    { step: 'title', label: 'Nazwa', value: draft.title.trim() },
    {
      step: 'category',
      label: 'Kategoria',
      value: draft.category ? CATEGORY_LABELS[draft.category] : '',
    },
    { step: 'method', label: 'Postęp', value: describeMethod(draft) },
    {
      step: 'deadline',
      label: 'Termin',
      value: draft.targetDate ? formatTargetDate(draft.targetDate) : 'Bez terminu',
    },
    {
      step: 'reason',
      label: 'Opis',
      value: draft.description.trim() || 'Bez opisu',
      clamp: true,
    },
  ]
  return (
    <>
      <StepHeader
        title="Wszystko się zgadza?"
        lead="Zdecyduj jeszcze, kto zobaczy ten cel, i możesz zaczynać."
      />
      <dl className="m-0 flex flex-col divide-y divide-border rounded-card border border-border bg-surface px-4">
        {rows.map(({ step, label, value, clamp }) => (
          <div key={step} className="flex items-center gap-3 py-2">
            <dt className="w-19 shrink-0 text-small text-muted">{label}</dt>
            <dd
              className={cn(
                'm-0 min-w-0 flex-1 text-body font-medium wrap-anywhere text-text',
                clamp && 'line-clamp-2'
              )}
            >
              {value}
            </dd>
            <button
              type="button"
              aria-label={`Zmień: ${label}`}
              disabled={submitting}
              onClick={() => onEdit(step)}
              className="-mr-2 h-11 shrink-0 cursor-pointer rounded-chip px-2 text-small font-semibold text-accent-light hover:text-accent-lighter disabled:cursor-not-allowed disabled:opacity-50"
            >
              Zmień
            </button>
          </div>
        ))}
      </dl>
      <fieldset className="m-0 flex min-w-0 flex-col border-none p-0">
        <legend className="mb-2.5 text-small font-semibold text-text-secondary">Widoczność</legend>
        <div className="grid gap-2.5 sm:grid-cols-2">
          <OptionCard
            name="visibility"
            value="public"
            checked={draft.isPublic}
            onSelect={() => onChange({ isPublic: true })}
            disabled={submitting}
            icon={Globe}
            title="Publiczny"
            description="Inni zobaczą Twój alias, nazwę celu i postęp, i będą mogli Cię wesprzeć."
          />
          <OptionCard
            name="visibility"
            value="private"
            checked={!draft.isPublic}
            onSelect={() => onChange({ isPublic: false })}
            disabled={submitting}
            icon={Lock}
            title="Prywatny"
            description="Widzisz go tylko Ty."
          />
        </div>
      </fieldset>
    </>
  )
}

export function WizardStepContent({
  stepIndex,
  ...props
}: SummaryStepProps & { stepIndex: number }): ReactNode {
  switch (WIZARD_STEPS[stepIndex]) {
    case 'category':
      return <CategoryStep {...props} />
    case 'title':
      return <TitleStep {...props} />
    case 'method':
      return <MethodStep {...props} />
    case 'deadline':
      return <DeadlineStep {...props} />
    case 'reason':
      return <ReasonStep {...props} />
    default:
      return <SummaryStep {...props} />
  }
}
