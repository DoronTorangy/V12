import { Progress } from '#client/ui/kit/progress'
import { type JSX, Show } from 'solid-js'
import { cn } from '#client/ui/kit/cn'
import { type HudTone, toneColor } from './looks'

/** What a `Ring` is given @beta */
export interface RingProps {
	/** How far around it is filled, 0..1 */
	value: number
	/** How wide it is, in pixels */
	size?: number
	/** How thick the ring is */
	thickness?: number
	/** The colour of the ring, a tone of the theme */
	tone?: HudTone
	/** What is in it: a portrait */
	children?: JSX.Element
	/** What sits on its foot, over the ring: a level */
	badge?: JSX.Element
	/** What it is, for who cannot see it: "Experience" */
	name?: string
	/** CSS classes added to the ring's element */
	class?: string
}

/**
 * A ring that fills around something, on Ark's Progress: the experience around a hero's portrait. A disc of the skin's
 * metal, black inside, the arc of what is filled on the black, and in it what the caller puts (a face, rimmed in
 * black); a badge sits on its foot
 *
 * @beta
 */
export function Ring(props: RingProps): JSX.Element {
	const size = () => props.size ?? 117
	// as the design has it at 140: the arc 62 from the middle, 5 thick; the face 114 across
	const arc = () => Math.round(size() * (124 / 140))
	const thickness = () => props.thickness ?? Math.max(3, Math.round(size() * (5 / 140)))
	// (within the arc, however thick that is)
	const face = () => Math.min(Math.round(size() * (114 / 140)), arc() - 2 * thickness())
	return (
		<Progress.Root
			class={cn('relative', props.class)}
			value={Math.round(Math.max(0, Math.min(1, props.value)) * 1000)}
			min={0}
			max={1000}
			aria-label={props.name}
			style={{ width: `${size()}px`, height: `${size()}px`, '--size': `${arc()}px`, '--thickness': `${thickness()}px` }}
			data-ring
		>
			<div class='vg-metal-fill absolute inset-0 rounded-full shadow-[0_0_0_2px_#000,0_7px_14px_rgb(0_0_0/0.8)]' />
			<Progress.Circle class='absolute -rotate-90' style={{ left: `${(size() - arc()) / 2}px`, top: `${(size() - arc()) / 2}px` }}>
				<Progress.CircleTrack class='fill-black stroke-black' />
				<Progress.CircleRange class='fill-none transition-[stroke-dashoffset] duration-300' style={{ stroke: toneColor(props.tone ?? 'xp') }} />
			</Progress.Circle>
			<div
				class='absolute grid place-content-center overflow-hidden rounded-full border-2 border-black bg-[#06080b]'
				style={{ inset: `${(size() - face()) / 2}px` }}
			>
				{props.children}
			</div>
			<Show when={props.badge}>
				<div class='absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-[20%]'>{props.badge}</div>
			</Show>
		</Progress.Root>
	)
}
