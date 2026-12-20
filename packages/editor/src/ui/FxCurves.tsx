import { createEffect, createMemo, createSignal, Index, Show } from 'solid-js'
import type { FxCurve, Gradient } from '@v12-engine/client'
import {
	addCurveKey,
	addGradientStop,
	alphaOf,
	type CurveKey,
	curveKeys,
	curveOf,
	curveRange,
	gradientCss,
	gradientOf,
	type GradientStop,
	gradientStops,
	withAlpha
} from '#editor/editor/fxCurves'
import { Button, ColorField, cn, NumberField } from '@v12-engine/client/kit'
import { round } from './FxKnobs'
import { Icon } from './icons'
import { iconButton, removeButton } from './shared'

/*
 * The Effects panel's curves and gradients (AU2): a field over a particle's life drawn as it goes, its keys (stops)
 * dragged, added (a double-click, or the button) and taken away, the one picked typed in exactly. Each key is a button:
 * focused, the arrows move it (Shift: further), Delete takes it away. What is dragged is told when it is let go, what
 * the arrows move as they move (one step of the history for as long as they do: `merge`)
 */

/**
 * Follows a drag from a press, as where it is over a box: 0 to 1 across, 0 to 1 down (top to bottom), past its edges
 * kept in. Told `done` as it is let go (`true`) or called off
 */
function follow(event: PointerEvent, box: HTMLElement, move: (x: number, y: number) => void, done: (keep: boolean) => void) {
	event.preventDefault()
	const rect = box.getBoundingClientRect()
	const where = (at: PointerEvent) =>
		move(
			Math.min(1, Math.max(0, (at.clientX - rect.left) / Math.max(1, rect.width))),
			Math.min(1, Math.max(0, (at.clientY - rect.top) / Math.max(1, rect.height)))
		)
	const end = (keep: boolean) => {
		window.removeEventListener('pointermove', where)
		window.removeEventListener('pointerup', up)
		window.removeEventListener('pointercancel', cancel)
		done(keep)
	}
	const up = () => end(true)
	const cancel = () => end(false)
	window.addEventListener('pointermove', where)
	window.addEventListener('pointerup', up)
	window.addEventListener('pointercancel', cancel)
}

/** How far an arrow moves a key across: a hundredth of a life, a tenth with Shift */
const nudge = (event: KeyboardEvent) => (event.shiftKey ? 0.1 : 0.01)

const r3 = (n: number) => Math.round(n * 1000) / 1000

/** Where a key or stop may go, kept between the ones beside it (so the one picked stays the one picked) */
const between = (times: readonly number[], index: number, t: number) =>
	Math.min(index < times.length - 1 ? times[index + 1] : 1, Math.max(index > 0 ? times[index - 1] : 0, t))

/**
 * A curve over a life: the line of it, its keys dragged on it, the one picked typed in
 *
 * @beta
 */
export function CurveEditor(props: {
	name: string
	value: FxCurve
	onSet: (value: FxCurve, merge?: boolean) => void
	/** What it says of what it goes over, in place of a life's */
	about?: string
	/** What its keys' "when" field is called, in place of a life's */
	when?: string
	/** One value a key, not a random between two: what goes by one */
	one?: boolean
	/** The key picked from outside (a key on a timeline) */
	picked?: number
}) {
	let box!: HTMLDivElement
	/** The keys as they are dragged: told once let go */
	const [draft, setDraft] = createSignal<CurveKey[]>()
	const [picked, setPicked] = createSignal(0)
	createEffect(() => props.picked !== undefined && setPicked(props.picked))
	/** The values drawn between, kept as they are while a key is dragged */
	const [heldRange, setHeldRange] = createSignal<[number, number]>()
	const keys = createMemo(() => draft() ?? curveKeys(props.value))
	const range = () => heldRange() ?? curveRange(keys())
	const shown = () => Math.min(picked(), keys().length - 1)
	const x = (t: number) => t * 100
	const y = (value: number) => {
		const [low, high] = range()
		return (1 - (value - low) / (high - low)) * 100
	}
	/** The line from the start to the end of a life, flat before the first key and after the last */
	const line = (of: (key: CurveKey) => number) => {
		const all = keys()
		const points = [`0,${y(of(all[0]))}`, ...all.map((key) => `${x(key.t)},${y(of(key))}`), `100,${y(of(all[all.length - 1]))}`]
		return points.join(' ')
	}
	const random = () => keys().some((key) => key.max !== undefined)
	const set = (next: CurveKey[], merge?: boolean) => props.onSet(curveOf(next), merge)
	const change = (index: number, key: Partial<CurveKey>, merge?: boolean) =>
		set(
			keys().map((each, i) => (i === index ? { ...each, ...key } : each)),
			merge
		)
	const remove = (index: number) => {
		if (keys().length < 2) return
		setPicked(Math.max(0, index - 1))
		set(keys().filter((_, i) => i !== index))
	}
	const add = (t?: number) => {
		const made = addCurveKey(keys(), t === undefined ? undefined : r3(t))
		setPicked(made.index)
		set(made.keys)
	}
	const drag = (event: PointerEvent, index: number) => {
		setPicked(index)
		const [low, high] = range()
		setHeldRange([low, high])
		const start = keys()
		follow(
			event,
			box,
			(across, down) => {
				const times = start.map((key) => key.t)
				const value = r3(high - down * (high - low))
				const was = start[index]
				// a random key keeps how far its most is over its least
				const max = was.max === undefined ? undefined : r3(value + (was.max - was.value))
				setDraft(start.map((key, i) => (i === index ? { t: r3(between(times, index, across)), value, ...(max !== undefined && { max }) } : key)))
			},
			(keep) => {
				const moved = draft()
				setDraft(undefined)
				setHeldRange(undefined)
				if (keep && moved) set(moved)
			}
		)
	}
	const keyDown = (event: KeyboardEvent, index: number) => {
		const key = keys()[index]
		const [low, high] = range()
		const step = ((high - low) / 50) * (event.shiftKey ? 5 : 1)
		const times = keys().map((each) => each.t)
		const by: Record<string, () => void> = {
			ArrowLeft: () => change(index, { t: r3(between(times, index, key.t - nudge(event))) }, true),
			ArrowRight: () => change(index, { t: r3(between(times, index, key.t + nudge(event))) }, true),
			ArrowUp: () => change(index, { value: r3(key.value + step), ...(key.max !== undefined && { max: r3(key.max + step) }) }, true),
			ArrowDown: () => change(index, { value: r3(key.value - step), ...(key.max !== undefined && { max: r3(key.max - step) }) }, true),
			Delete: () => remove(index),
			Backspace: () => remove(index)
		}
		const run = by[event.key]
		if (!run) return
		event.preventDefault()
		run()
	}
	return (
		<div class='mb-1.5 grid gap-1' data-fx-curve={props.name}>
			<div
				ref={box}
				class='relative h-16 rounded-md border border-border bg-panel-deep'
				data-tip={
					props.about ??
					'Over a life, from born (left) to gone (right): drag a key, double-click to add one; a key focused, the arrows move it and Delete takes it away'
				}
				onDblClick={(event) => {
					if (event.target !== box && !(event.target as Element).closest('svg')) return
					const rect = box.getBoundingClientRect()
					add((event.clientX - rect.left) / Math.max(1, rect.width))
				}}
			>
				<svg
					class='pointer-events-none absolute inset-0 size-full overflow-visible'
					viewBox='0 0 100 100'
					preserveAspectRatio='none'
					aria-hidden='true'
				>
					<Show when={random()}>
						<polyline
							points={line((key) => key.max ?? key.value)}
							fill='none'
							stroke='currentColor'
							class='text-accent-soft'
							vector-effect='non-scaling-stroke'
							stroke-dasharray='3 3'
						/>
					</Show>
					<polyline
						points={line((key) => key.value)}
						fill='none'
						stroke='currentColor'
						class='text-accent'
						stroke-width='1.5'
						vector-effect='non-scaling-stroke'
					/>
				</svg>
				<Index each={keys()}>
					{(key, index) => (
						<Button
							variant='bare'
							class={cn(
								'absolute size-2.5 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-full border border-foreground focus-visible:outline-2 focus-visible:outline-accent',
								shown() === index ? 'bg-accent' : 'bg-panel'
							)}
							style={{ left: `${x(key().t)}%`, top: `${y(key().value)}%` }}
							aria-label={`Key ${index + 1} of ${props.name}: at ${round(key().t)}, ${round(key().value)}${key().max === undefined ? '' : ` to ${round(key().max!)}`}`}
							data-fx-curve-key={index}
							onPointerDown={(event) => drag(event, index)}
							onFocus={() => setPicked(index)}
							onKeyDown={(event) => keyDown(event, index)}
						/>
					)}
				</Index>
				<span class='pointer-events-none absolute top-0.5 left-1 font-mono text-[9px] text-faint-foreground'>{round(range()[1])}</span>
				<span class='pointer-events-none absolute bottom-0.5 left-1 font-mono text-[9px] text-faint-foreground'>{round(range()[0])}</span>
			</div>
			<Show when={keys()[shown()]}>
				{(key) => (
					<div class='flex min-w-0 items-center gap-1' data-fx-curve-picked>
						<NumberField
							size='sm'
							class='w-[72px]'
							aria-label={props.when ?? 'When, 0 born to 1 gone'}
							min={0}
							max={1}
							step={0.05}
							value={key().t}
							onValue={(t) =>
								change(shown(), {
									t: between(
										keys().map((each) => each.t),
										shown(),
										t
									)
								})
							}
							data-fx-curve-t
						/>
						<NumberField
							size='sm'
							class='w-[80px]'
							aria-label='Value'
							step={0.05}
							value={key().value}
							onValue={(value) => change(shown(), { value })}
							data-fx-curve-value
						/>
						<Show when={!props.one}>
							<NumberField
								size='sm'
								class='w-[80px]'
								aria-label='To, for a random between'
								placeholder='to…'
								step={0.05}
								value={key().max}
								onValue={(max) => change(shown(), { max })}
								onEmpty={() => change(shown(), { max: undefined })}
								data-fx-curve-max
							/>
						</Show>
						<span class='flex-1' />
						<Button
							variant='bare'
							class={iconButton}
							aria-label='Add a key'
							tip='Add a key, in the widest gap'
							onClick={() => add()}
							data-fx-curve-add
						>
							<Icon name='add' size={14} />
						</Button>
						<Button
							variant='bare'
							class={removeButton}
							aria-label='Take the key away'
							tip='Take the key away'
							disabled={keys().length < 2}
							onClick={() => remove(shown())}
							data-fx-curve-remove
						>
							<Icon name='delete' size={14} />
						</Button>
					</div>
				)}
			</Show>
		</div>
	)
}

/**
 * A colour over a life: the bar of it, its stops dragged along it, the one picked coloured (with how opaque, and another
 * colour for a random between the two)
 *
 * @beta
 */
export function GradientEditor(props: {
	name: string
	value: Gradient
	onSet: (value: Gradient, merge?: boolean) => void
	/** What it says of what it goes over, in place of a life's */
	about?: string
	/** What its stops' "when" field is called, in place of a life's */
	when?: string
	/** The stop picked from outside (a key on a timeline) */
	picked?: number
}) {
	let bar!: HTMLDivElement
	const [draft, setDraft] = createSignal<GradientStop[]>()
	const [picked, setPicked] = createSignal(0)
	createEffect(() => props.picked !== undefined && setPicked(props.picked))
	const stops = createMemo(() => draft() ?? gradientStops(props.value))
	const shown = () => Math.min(picked(), stops().length - 1)
	const set = (next: GradientStop[], merge?: boolean) => props.onSet(gradientOf(next), merge)
	const change = (index: number, stop: Partial<GradientStop>, merge?: boolean) =>
		set(
			stops().map((each, i) => (i === index ? { ...each, ...stop } : each)),
			merge
		)
	const remove = (index: number) => {
		if (stops().length < 2) return
		setPicked(Math.max(0, index - 1))
		set(stops().filter((_, i) => i !== index))
	}
	const add = (t?: number) => {
		const made = addGradientStop(stops(), t === undefined ? undefined : r3(t))
		setPicked(made.index)
		set(made.stops)
	}
	const drag = (event: PointerEvent, index: number) => {
		setPicked(index)
		const start = stops()
		follow(
			event,
			bar,
			(across) =>
				setDraft(
					start.map((stop, i) =>
						i === index
							? {
									...stop,
									t: r3(
										between(
											start.map((each) => each.t),
											index,
											across
										)
									)
								}
							: stop
					)
				),
			(keep) => {
				const moved = draft()
				setDraft(undefined)
				if (keep && moved) set(moved)
			}
		)
	}
	const keyDown = (event: KeyboardEvent, index: number) => {
		const stop = stops()[index]
		const times = stops().map((each) => each.t)
		const by: Record<string, () => void> = {
			ArrowLeft: () => change(index, { t: r3(between(times, index, stop.t - nudge(event))) }, true),
			ArrowRight: () => change(index, { t: r3(between(times, index, stop.t + nudge(event))) }, true),
			Delete: () => remove(index),
			Backspace: () => remove(index)
		}
		const run = by[event.key]
		if (!run) return
		event.preventDefault()
		run()
	}
	/** A checked ground under the bar, for what is not all opaque */
	const checks = 'repeating-conic-gradient(#8884 0% 25%, transparent 0% 50%) 0 0 / 8px 8px'
	return (
		<div class='mb-1.5 grid gap-1' data-fx-gradient={props.name}>
			<div
				ref={bar}
				class='relative h-5 rounded-md border border-border'
				style={{ background: checks }}
				data-tip={
					props.about ??
					'Over a life, from born (left) to gone (right): drag a stop, double-click to add one; a stop focused, the arrows move it and Delete takes it away'
				}
				onDblClick={(event) => {
					if (event.target !== bar && !(event.target as HTMLElement).dataset.fxGradientBar) return
					const rect = bar.getBoundingClientRect()
					add((event.clientX - rect.left) / Math.max(1, rect.width))
				}}
			>
				<div class='absolute inset-0 rounded-[inherit]' style={{ background: gradientCss(stops()) }} data-fx-gradient-bar='1' />
				<Index each={stops()}>
					{(stop, index) => (
						<Button
							variant='bare'
							class={cn(
								'absolute top-1/2 h-6 w-2.5 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none rounded-sm border-2 focus-visible:outline-2 focus-visible:outline-accent',
								shown() === index ? 'border-accent' : 'border-foreground'
							)}
							style={{ left: `${stop().t * 100}%`, background: stop().color }}
							aria-label={`Stop ${index + 1} of ${props.name}: at ${round(stop().t)}, ${stop().color}${stop().other ? ` to ${stop().other}` : ''}`}
							data-fx-gradient-stop={index}
							onPointerDown={(event) => drag(event, index)}
							onFocus={() => setPicked(index)}
							onKeyDown={(event) => keyDown(event, index)}
						/>
					)}
				</Index>
			</div>
			<Show when={stops()[shown()]}>
				{(stop) => (
					<div class='flex min-w-0 flex-wrap items-center gap-1' data-fx-gradient-picked>
						<NumberField
							size='sm'
							class='w-[72px]'
							aria-label={props.when ?? 'When, 0 born to 1 gone'}
							min={0}
							max={1}
							step={0.05}
							value={stop().t}
							onValue={(t) =>
								change(shown(), {
									t: between(
										stops().map((each) => each.t),
										shown(),
										t
									)
								})
							}
							data-fx-gradient-t
						/>
						<ColorField
							value={stop().color.slice(0, 7)}
							onCommit={(hex) => change(shown(), { color: withAlpha(hex, alphaOf(stop().color)) })}
							data-fx-gradient-color
						/>
						<NumberField
							size='sm'
							class='w-[64px]'
							aria-label='How opaque, 0 to 1'
							min={0}
							max={1}
							step={0.05}
							value={alphaOf(stop().color)}
							onValue={(alpha) => change(shown(), { color: withAlpha(stop().color, alpha) })}
							data-fx-gradient-alpha
						/>
						<Show
							when={stop().other}
							fallback={
								<Button
									variant='bare'
									class='text-[11px] text-muted-foreground hover:text-foreground'
									tip='A random between this and another colour, each particle'
									onClick={() => change(shown(), { other: stop().color })}
									data-fx-gradient-random
								>
									to…
								</Button>
							}
						>
							{(other) => (
								<>
									<span class='text-[11px] text-faint-foreground'>to</span>
									<ColorField value={other().slice(0, 7)} onCommit={(hex) => change(shown(), { other: withAlpha(hex, alphaOf(other())) })} />
									<Button
										variant='bare'
										class={removeButton}
										aria-label='One colour, not a random'
										tip='One colour, not a random'
										onClick={() => change(shown(), { other: undefined })}
									>
										<Icon name='close' size={12} />
									</Button>
								</>
							)}
						</Show>
						<span class='flex-1' />
						<Button
							variant='bare'
							class={iconButton}
							aria-label='Add a stop'
							tip='Add a stop, in the widest gap'
							onClick={() => add()}
							data-fx-gradient-add
						>
							<Icon name='add' size={14} />
						</Button>
						<Button
							variant='bare'
							class={removeButton}
							aria-label='Take the stop away'
							tip='Take the stop away'
							disabled={stops().length < 2}
							onClick={() => remove(shown())}
							data-fx-gradient-remove
						>
							<Icon name='delete' size={14} />
						</Button>
					</div>
				)}
			</Show>
		</div>
	)
}
