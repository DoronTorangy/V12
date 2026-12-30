import { Progress } from '#client/ui/kit/progress'
import { For, type JSX, Show } from 'solid-js'
import { cn } from '#client/ui/kit/cn'
import { healthTone, type HudTone, toneColor } from './looks'

/** How tall a bar is: `xs` 4 px under a portrait, `sm` 6 px, `md` 12 px with its numbers on it, `lg` 17 px, `xl` 25 px @beta */
export type BarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl'

const HEIGHT: Record<BarSize, string> = { xs: 'h-1', sm: 'h-1.5', md: 'h-3', lg: 'h-[17px]', xl: 'h-[25px]' }

/** How big the words on a bar are, by its size */
const WORDS: Record<BarSize, string> = { xs: 'text-[9px]', sm: 'text-[9px]', md: 'text-[9.5px]', lg: 'text-[13px]', xl: 'text-[16px]' }

/** A bar's fill, lit along its top and dark along its foot, in its colour (`--vg-bar`, set where it is drawn) */
const fill = 'bg-[linear-gradient(180deg,color-mix(in_srgb,var(--vg-bar)_62%,white),var(--vg-bar)_55%,color-mix(in_srgb,var(--vg-bar)_55%,black))]'

/** What a `Bar` is given @beta */
export interface BarProps {
	/** How much is filled, in the same unit as `max` */
	value: number
	/** 1 when left out: `value` is then a part */
	max?: number
	/** What it is coloured by: a tone of the theme, `'health'` by how much is left (green, yellow, red), or a CSS colour */
	tone?: HudTone | 'health-auto' | (string & {})
	/** How tall it is: `sm` when left out; a bar with a `label` or `trailing` words is never under `md`, which holds them */
	size?: BarSize
	/** What more it holds after the value, drawn in its own colour: a shield after the health */
	extra?: { value: number; color?: string }
	/** Words on the bar, in its middle: `864 / 1,100` */
	label?: JSX.Element
	/** Words at its right end: `+6.2` */
	trailing?: JSX.Element
	/** A line every so much of it: a mark every 100 health */
	ticks?: number
	/** What it is, for who cannot see it: "Health" */
	name?: string
	/** CSS classes added to the bar's element */
	class?: string
}

const TONES = new Set<string>([
	'health',
	'health-mid',
	'health-low',
	'mana',
	'xp',
	'progress',
	'accent',
	'danger',
	'success',
	'gold',
	'muted',
	'physical',
	'magic',
	'defense',
	'resist'
])

/**
 * A bar that fills, on Ark's Progress: health, mana, experience, how far along. Its colour is a tone of the theme (or
 * health's own, by what is left), and it can carry its numbers, a shield after the value, and marks along it
 *
 * @beta
 */
export function Bar(props: BarProps): JSX.Element {
	const max = () => Math.max(props.max ?? 1, Number.EPSILON)
	const total = () => max() + (props.extra?.value ?? 0)
	const part = (value: number) => `${Math.max(0, Math.min(1, value / total())) * 100}%`
	const color = () => {
		const tone = props.tone ?? 'progress'
		if (tone === 'health-auto') return toneColor(healthTone(props.value / max()))
		return TONES.has(tone) ? toneColor(tone as HudTone) : tone
	}
	// words on it: tall enough to hold them (B54: an `sm` bar cut its label to a line)
	const size = () => {
		const size = props.size ?? 'sm'
		return (props.label !== undefined || props.trailing !== undefined) && (size === 'xs' || size === 'sm') ? 'md' : size
	}
	// between the ends: none on the right edge
	const marks = () => (props.ticks && props.ticks > 0 ? Math.min(Math.ceil(total() / props.ticks) - 1, 60) : 0)
	return (
		<Progress.Root
			class={cn('relative w-full', props.class)}
			value={Math.max(0, Math.min(props.value, max()))}
			min={0}
			max={max()}
			aria-label={props.name}
			data-bar={size()}
		>
			<Progress.Track class={cn('vg-trough relative w-full overflow-hidden', HEIGHT[size()])}>
				{/* Ark's range is as wide as the value of the max; with something after it, the parts are of the whole */}
				<Show
					when={props.extra?.value}
					fallback={<Progress.Range class={cn('absolute inset-y-0 left-0 transition-[width] duration-150', fill)} style={{ '--vg-bar': color() }} />}
				>
					<span
						class={cn('absolute inset-y-0 left-0 transition-[width] duration-150', fill)}
						style={{ width: part(props.value), '--vg-bar': color() }}
					/>
					<span
						class='absolute inset-y-0'
						style={{ left: part(props.value), width: part(props.extra!.value), background: props.extra!.color ?? 'var(--vg-foreground)' }}
					/>
				</Show>
				<Show when={marks()}>
					<For each={Array.from({ length: marks() }, (_, index) => index + 1)}>
						{(mark) => <span class='pointer-events-none absolute inset-y-0 w-px bg-black/55' style={{ left: part(mark * props.ticks!) }} />}
					</For>
				</Show>
				<Show when={props.label}>
					<span
						class={cn(
							'vg-engraved pointer-events-none absolute inset-0 grid place-content-center leading-none font-bold text-white tabular-nums',
							WORDS[size()]
						)}
					>
						{props.label}
					</span>
				</Show>
				<Show when={props.trailing}>
					<span class='vg-engraved pointer-events-none absolute inset-y-0 right-1.5 grid place-content-center text-[9px] leading-none font-bold text-white/90 tabular-nums'>
						{props.trailing}
					</span>
				</Show>
			</Progress.Track>
		</Progress.Root>
	)
}
