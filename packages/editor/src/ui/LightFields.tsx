import { Show } from 'solid-js'

import { Checkbox, ColorField, Label, NumberField, Select, Slider } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import type { MapLightSource } from '@v12-engine/client'

/** What of a light the fields set: a map's light (`MapLightSource`) and a model's (`ModelLightDef`) have all of it */
export type LightFieldsValue = Pick<
	MapLightSource,
	'kind' | 'color' | 'intensity' | 'range' | 'specular' | 'direction' | 'angle' | 'focus' | 'flicker' | 'priority' | 'on' | 'halo'
> & { when?: MapLightSource['when'] | 'night' | 'always' | ((...args: never[]) => number) }

const WARM: [number, number, number] = [1, 0.78, 0.5]
const hexOf = (rgb: readonly number[]) =>
	`#${rgb
		.map((c) =>
			Math.round(Math.min(1, Math.max(0, c)) * 255)
				.toString(16)
				.padStart(2, '0')
		)
		.join('')}`
const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
/** Colours a light often is: a flame, a lamp, the moon, magic */
const SWATCHES = ['#ffb066', '#ffd9a0', '#fff4e0', '#a8c8ff', '#6fe0ff', '#9dff8a', '#d58bff', '#ff5a3c']

const row = 'grid grid-cols-[92px_1fr] items-center gap-2'
const name = 'text-muted-foreground'

/**
 * Every setting of a light, as fields: whether it is on, a point or a spot, its colour, how bright, how far it
 * reaches, how much it shines, when it is on (at night, always, or between two hours where `hours` says so), how it
 * flickers, a spot's cone, and which are drawn first. What is left out is shown as its default
 *
 * @beta
 */
export function LightFields(props: {
	value: LightFieldsValue
	onChange: (change: Partial<LightFieldsValue>) => void
	/** A map's light: on between two hours too */
	hours?: boolean
	class?: string
}) {
	const v = () => props.value
	const set = props.onChange
	const flicker = () => {
		const f = v().flicker
		return typeof f === 'number' ? { amount: f, speed: 1 } : { amount: f?.amount ?? 0, speed: f?.speed ?? 1 }
	}
	const when = () => {
		const w = v().when
		return typeof w === 'object' ? 'hours' : typeof w === 'function' ? 'code' : (w ?? 'night')
	}
	const hours = () => (typeof v().when === 'object' ? (v().when as { from: number; to: number }) : { from: 20, to: 6 })
	const direction = () => v().direction ?? [0, -1, 0]
	return (
		<div class={cn('grid gap-1.5', props.class)} data-light-fields>
			<Label class='flex items-center gap-2'>
				<Checkbox checked={v().on !== false} onValue={(on) => set({ on: on ? undefined : false })}>
					On
				</Checkbox>
				<span class='text-[12px] text-faint-foreground'>{v().on === false ? 'put out' : ''}</span>
			</Label>
			<div class={row}>
				<span class={name}>Shape</span>
				<Select
					size='sm'
					aria-label='Shape of the light'
					value={v().kind ?? 'point'}
					options={[
						{ value: 'point', label: 'All around (point)' },
						{ value: 'spot', label: 'A cone (spot)' }
					]}
					onValue={(kind) => set({ kind: kind === 'point' ? undefined : (kind as 'spot') })}
				/>
			</div>
			<div class={row}>
				<span class={name}>Colour</span>
				<ColorField value={hexOf(v().color ?? WARM)} swatches={SWATCHES} typed onCommit={(hex) => set({ color: rgbOf(hex) })} />
			</div>
			<div class={row} data-tip='How bright: 1 a lamp, 3 a fire, more stands out by day'>
				<span class={name}>Brightness</span>
				<Slider min={0} max={10} step={0.05} value={v().intensity ?? 1} onCommit={(intensity) => set({ intensity })} />
			</div>
			<div class={row} data-tip='A glowing ball where it is, in its colour, this wide: the light itself seen, by day too. 0 none'>
				<span class={name}>Glowing ball</span>
				<Slider min={0} max={3} step={0.05} value={v().halo ?? 0} onCommit={(halo) => set({ halo: halo || undefined })} />
			</div>
			<div class={row} data-tip='How far it reaches, in cells: nothing past it is lit'>
				<span class={name}>Reach</span>
				<Slider min={0.5} max={40} step={0.5} value={v().range ?? 8} onCommit={(range) => set({ range })} />
			</div>
			<div
				class={row}
				data-tip='How much it shines on what is smooth and shiny (water, metal), of its colour: the ground and most models are not, and show nothing of it'
			>
				<span class={name}>Shine</span>
				<Slider min={0} max={1} step={0.05} value={v().specular ?? 0.25} onCommit={(specular) => set({ specular })} />
			</div>
			<div class={row}>
				<span class={name}>When</span>
				<Select
					size='sm'
					aria-label='When it is on'
					value={when()}
					disabled={when() === 'code'}
					options={[
						{ value: 'night', label: 'At night' },
						{ value: 'always', label: 'Always' },
						...(props.hours ? [{ value: 'hours', label: 'Between hours' }] : []),
						...(when() === 'code' ? [{ value: 'code', label: "As the game's code says" }] : [])
					]}
					onValue={(value) => set({ when: value === 'night' ? undefined : value === 'hours' ? hours() : (value as 'always') })}
				/>
			</div>
			<Show when={when() === 'night'}>
				<p class='text-[12px] text-faint-foreground'>Off by day: it comes up as the sun goes down. "Always" to see it now.</p>
			</Show>
			<Show when={when() === 'hours'}>
				<div class={row} data-tip='On from this hour, off at that: over midnight when the first is the later'>
					<span class={name}>From, to</span>
					<div class='flex gap-1'>
						<NumberField size='sm' min={0} max={24} step={0.5} value={hours().from} onValue={(from) => set({ when: { ...hours(), from } })} />
						<NumberField size='sm' min={0} max={24} step={0.5} value={hours().to} onValue={(to) => set({ when: { ...hours(), to } })} />
					</div>
				</div>
			</Show>
			<div class={row} data-tip='How much it flickers: a torch about a quarter, a lamp a little, none steady'>
				<span class={name}>Flicker</span>
				<Slider
					min={0}
					max={1}
					step={0.01}
					value={flicker().amount}
					onCommit={(amount) => set({ flicker: amount ? { ...flicker(), amount } : undefined })}
				/>
			</div>
			<Show when={flicker().amount > 0}>
				<div class={row} data-tip='How fast it flickers: 1 a fire'>
					<span class={name}>Its speed</span>
					<Slider min={0.1} max={4} step={0.05} value={flicker().speed} onCommit={(speed) => set({ flicker: { ...flicker(), speed } })} />
				</div>
			</Show>
			<Show when={v().kind === 'spot'}>
				<div class={row} data-tip='How wide its cone is'>
					<span class={name}>Cone</span>
					<Slider
						min={0.05}
						max={3}
						step={0.01}
						show={(a) => `${Math.round((a * 180) / Math.PI)}°`}
						value={v().angle ?? 0.8}
						onCommit={(angle) => set({ angle })}
					/>
				</div>
				<div class={row} data-tip='How its light falls to the cone’s edge: 0 even, more tight in the middle'>
					<span class={name}>Focus</span>
					<Slider min={0} max={20} step={0.1} value={v().focus ?? 2} onCommit={(focus) => set({ focus })} />
				</div>
				{(['x', 'y', 'z'] as const).map((axis, i) => (
					<div class={row} data-tip='Which way it shines'>
						<span class={name}>Towards {axis}</span>
						<Slider
							min={-1}
							max={1}
							step={0.01}
							value={direction()[i]}
							onCommit={(value) => {
								const next = [...direction()] as [number, number, number]
								next[i] = value
								set({ direction: next })
							}}
						/>
					</div>
				))}
			</Show>
			<div class={row} data-tip='Drawn first where not all are (a lower quality): higher first, then the nearest'>
				<span class={name}>Priority</span>
				<NumberField size='sm' step={1} value={v().priority ?? 0} onValue={(priority) => set({ priority: priority || undefined })} />
			</div>
		</div>
	)
}
