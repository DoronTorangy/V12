import { createSignal, For, onCleanup, Show } from 'solid-js'
import { clientSums } from '#editor/editor/sides'
import type { FxCurve, FxDef, FxPart, FxParams, Gradient } from '@v12-engine/client'
import { keyOverAt, moveOverKey, OVER_CHANNELS, type OverChannel, type OverKey, overKeysOf, overOf } from '#editor/editor/fxCurves'
import { FX_PART_KINDS, fxPartKind } from '#editor/editor/fxModel'
import {
	Button,
	createTimelineDrag,
	Label,
	SearchField,
	Slider,
	Timeline,
	TimelineClip,
	TimelineEdge,
	type TimelineItems,
	TimelineKeyframe,
	cn,
	filterBy
} from '@v12-engine/client/kit'
import { round } from './FxKnobs'
import { sliderRow } from './shared'

/*
 * The Effects panel's timeline (design review D18), the kit's, its time fitted to its width: its parts as bars over time,
 * found by name when there are many, picked by a click, and the playhead scrubbed, played to as it is dragged (AU2). A
 * part of the effect's own is moved by dragging its bar, lengthened by dragging its end; focused, the arrows move it and
 * Alt with them lengthen it (Shift: further). The keys of what goes over a part's time (FX1) are on its bar: those of what
 * is shown of the part picked are dragged along it, picked by a press, and one is added by a double-click on the bar. What
 * is picked, played and written is the model's
 */

/** Seconds an arrow moves a bar: a twentieth, half of one with Shift */
const STEP = 0.05

/** Pixels a press goes before it is a drag, not a click */
const DRAG_FROM = 3

/** What a part is called on the timeline: its kind, and the effect it plays or the name its particles go by */
function laneLabel(part: FxPart): string {
	const kind = fxPartKind(part)
	const label = FX_PART_KINDS[kind]?.label ?? kind
	if ('fx' in part) return `${label}: ${typeof part.fx === 'string' ? part.fx : (part.fx.about?.split(/[:,]/)[0] ?? 'its own')}`
	if ('particles' in part && part.particles.name) return `${label}: ${part.particles.name}`
	if ('model' in part) return `${label}: ${part.model.src}`
	return label
}

/**
 * The parts of an effect on its timeline, each a bar from where it starts for as long as it lasts, and the playhead
 *
 * @internal
 */
export function FxTimeline(props: {
	parts: readonly FxPart[]
	params: FxParams
	span: number
	/** Seconds the effect lasts, what a part with no `for` of its own goes over */
	length: number
	time: number
	/** Nothing picked: the playhead is not shown and the timeline answers nothing */
	idle?: boolean
	/** Seconds from the effect's start to each mark of the clip it is played in time with, where the part waits for one (`PartTiming.mark`) */
	marks?: Readonly<Record<string, number>>
	resolve: (effect: string | FxDef) => FxDef | undefined
	picked: number | undefined
	onPick: (index: number) => void
	/** The playhead put at a moment: `live` as it is dragged, not yet let go */
	onScrub: (to: number, live?: boolean) => void
	/** Whether the parts are the effect's own, their bars dragged: told where one is let go (`merge`: by the arrows) */
	editable?: boolean
	onTiming?: (index: number, timing: { at?: number; for?: number }, merge?: boolean) => void
	/** What of the part picked its keys are dragged of */
	channel?: OverChannel
	/** A key of it picked */
	onKey?: (index: number, channel: OverChannel, key: number) => void
	/** What goes over a part's time changed by its keys */
	onOver?: (index: number, channel: OverChannel, value: FxCurve | Gradient) => void
}) {
	const [words, setWords] = createSignal('')
	/** A bar as it is dragged: where it starts and ends while it is, told once let go */
	const [dragged, setDragged] = createSignal<{ index: number; at: number; end: number }>()
	// the playhead as it is dragged: played to once a frame at most, the last place it was at
	let wanted: number | undefined
	let frame = 0
	// where it was last slid to: a slider let go in the frame it moved in tells the value it was given (the old time), not this
	let latest: number | undefined
	const scrubLive = (to: number) => {
		wanted = to
		latest = to
		if (frame) return
		frame = requestAnimationFrame(() => {
			frame = 0
			if (wanted !== undefined) props.onScrub(wanted, true)
			wanted = undefined
		})
	}
	onCleanup(() => cancelAnimationFrame(frame))
	const r = (n: number) => Math.round(n * 1000) / 1000
	const lengthOf = (part: FxPart) => clientSums().fxLength({ parts: [part] }, props.params, props.resolve, props.marks)
	/** Where the part starts on the timeline, and how far of that is the mark it waits for (its `at` is after it) */
	const startOf = (part: FxPart) => clientSums().partStart(part, props.marks)
	const afterMark = (part: FxPart) => startOf(part) - (part.at ?? 0)
	let root!: HTMLDivElement
	/** The bar grabbed: where it was as it was */
	let grabbed: { start: number; end: number } | undefined
	/** A key as it is dragged: when in its part, told once let go */
	const [keyDragged, setKeyDragged] = createSignal<{ part: number; key: OverKey; t: number }>()
	let keyGrabbed: { part: number; key: OverKey } | undefined
	const lifeOf = (part: FxPart) => clientSums().partLife(part, props.length, props.params, props.marks)
	/** The keys on a part's bar, as long as it has an end for them to be between; a key's item is its place among them, after the bar */
	const keysOf = (part: FxPart) => (Number.isFinite(lifeOf(part)) && lifeOf(part) > 0 ? overKeysOf(part, props.params) : [])
	const channelOf = (id: OverChannel) => OVER_CHANNELS.find((channel) => channel.id === id)!
	/** The parts as the kit's timeline reads them: a part a lane, by its place, its bar alone moved */
	const items: TimelineItems = {
		// (as wide as a lane is now, the fitted timeline's zoom)
		pps: () => Math.max(1, root.querySelector('[data-fx-lane]')?.getBoundingClientRect().width ?? 1) / props.span,
		rows: () => props.parts.map((_, index) => ({ lane: String(index), top: 0, height: 1 })),
		laneIndex: Number,
		selection: () => ({ items: [], markers: [] }),
		span(ref) {
			const part = props.parts[Number(ref.lane)]
			if (ref.index > 0) {
				const key = part && keysOf(part)[ref.index - 1]
				if (!key) return undefined
				const at = startOf(part) + key.t * lifeOf(part)
				return { at, end: at }
			}
			return part && { at: startOf(part), end: lengthOf(part) }
		},
		markerAt: () => 0,
		targets: () => [],
		markerTimes: () => [],
		inBox: () => ({ items: [], markers: [] }),
		edit(asked) {
			if (asked.kind === 'select') {
				if (asked.selection !== 'all' && asked.selection.items[0]) {
					const { lane, index } = asked.selection.items[0]
					props.onPick(Number(lane))
					const key = index > 0 ? keysOf(props.parts[Number(lane)])[index - 1] : undefined
					if (key) props.onKey?.(Number(lane), key.channel, key.index)
				}
				return
			}
			if (asked.kind !== 'move' && asked.kind !== 'trim') return
			const index = Number(asked.ref!.lane)
			const part = props.parts[index]
			if (asked.ref!.index > 0) {
				if (asked.kind !== 'move') return
				if (asked.phase === 'start') {
					const key = keysOf(part)[asked.ref!.index - 1]
					keyGrabbed = key && { part: index, key }
					return
				}
				if (!keyGrabbed) return
				const { key } = keyGrabbed
				if (asked.phase === 'live') {
					setKeyDragged({ part: index, key, t: key.t + asked.dt / lifeOf(part) })
					return
				}
				const was = keyDragged()
				setKeyDragged(undefined)
				keyGrabbed = undefined
				if (asked.phase === 'done' && was) {
					props.onOver?.(index, key.channel, moveOverKey(key.channel, overOf(part, props.params)[key.channel]!, key.index, was.t))
					props.onKey?.(index, key.channel, key.index)
				}
				return
			}
			if (asked.phase === 'start') {
				grabbed = { start: startOf(part), end: lengthOf(part) }
				return
			}
			const was = dragged()
			if (asked.phase === 'live') {
				const { start, end } = grabbed!
				if (asked.kind === 'trim') setDragged({ index, at: start, end: Math.max(start + 0.01, r(end + asked.dt)) })
				else {
					const at = Math.max(afterMark(part), r(start + asked.dt))
					setDragged({ index, at, end: at + (Number.isFinite(end) ? end - start : Infinity) })
				}
				return
			}
			setDragged(undefined)
			if (asked.phase !== 'done' || !was) return
			props.onTiming!(index, asked.kind === 'trim' ? { for: r(was.end - was.at) } : { at: r(was.at - afterMark(part)) })
		}
	}
	const drag = createTimelineDrag(items, { pick: 'release', trimFrom: DRAG_FROM })
	const keyDown = (event: KeyboardEvent, index: number, part: FxPart, start: number, end: number) => {
		if (!props.editable || !props.onTiming || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return
		const by = (event.key === 'ArrowLeft' ? -1 : 1) * STEP * (event.shiftKey ? 10 : 1)
		if (event.altKey) {
			if (!Number.isFinite(end) || typeof part.for === 'function') return
			props.onTiming(index, { for: Math.max(0.01, r(end - start + by)) }, true)
		} else props.onTiming(index, { at: Math.max(0, r(start + by - afterMark(part))) }, true)
		event.preventDefault()
	}
	return (
		<div class={cn('mt-1.5', { 'opacity-50': props.idle })} inert={props.idle} ref={root} data-fx-timeline>
			{/* (an effect of a few parts is read at a glance: the field comes with many) */}
			<Show when={props.parts.length > 4}>
				<SearchField size='sm' value={words()} onValue={setWords} placeholder='Find a part' aria-label='Find a part' class='mb-1' data-fx-search />
			</Show>
			<Timeline
				lanes={props.parts}
				span={props.span}
				playhead={props.idle ? undefined : props.time}
				drag={drag}
				readOnly={!props.editable || !props.onTiming}
				lane={(part, index) => {
					const own = () => (dragged()?.index === index() ? dragged() : undefined)
					const start = () => own()?.at ?? startOf(part)
					const end = () => own()?.end ?? lengthOf(part)
					// (the others keep their place among the parts, which is what picking one goes by)
					return (
						<Show when={filterBy([part], words(), laneLabel).length}>
							<Button
								variant='bare'
								class='relative h-4 w-full text-left'
								data-fx-lane={index()}
								onClick={(event) => {
									// a press on its bar is the bar's (picked as it is let go where it did not move)
									if (!props.editable || !(event.target as Element).closest('[data-fx-bar]')) props.onPick(index())
								}}
								onDblClick={(event) => {
									// a key added where it is double-clicked, of what is shown of the part picked
									if (!props.editable || !props.onOver || !props.channel || props.picked !== index()) return
									if ((event.target as Element).closest('[data-fx-key]')) return
									const life = lifeOf(part)
									if (!Number.isFinite(life) || life <= 0) return
									const rect = event.currentTarget.getBoundingClientRect()
									const moment = ((event.clientX - rect.left) / Math.max(1, rect.width)) * props.span
									const t = Math.min(1, Math.max(0, (moment - startOf(part)) / life))
									const channel = props.channel
									const made = keyOverAt(channel, overOf(part, props.params)[channel], Math.round(t * 1000) / 1000)
									props.onOver(index(), channel, made.value)
									props.onKey?.(index(), channel, made.index)
								}}
								onKeyDown={(event) => keyDown(event, index(), part, startOf(part), end())}
								tip={`${laneLabel(part)}: ${part.mark !== undefined ? `from ${round(start())} s (${part.at ? `${round(part.at)} s after ` : 'at '}the ${part.mark} mark)` : `from ${round(start())} s`}${Number.isFinite(end()) ? ` to ${round(end())} s` : ', for as long as it plays'}${props.editable ? '. Drag it to move it, its end to lengthen it; the arrows move it, with Alt lengthen it' : ''}`}
							>
								<TimelineClip
									at={start()}
									to={Number.isFinite(end()) ? end() : props.span}
									item={{ lane: String(index()), index: 0 }}
									picked={props.picked === index()}
									class={cn({ 'cursor-grab touch-none': props.editable, 'outline-1 outline-foreground': !!own() })}
									data-fx-bar={index()}
								>
									<Show when={props.editable && Number.isFinite(end()) && typeof part.for !== 'function'}>
										<TimelineEdge edge='end' data-fx-bar-end={index()} />
									</Show>
								</TimelineClip>
								<span class='relative truncate pl-1 text-[10px] leading-4 text-foreground'>{laneLabel(part)}</span>
								<For each={keysOf(part)}>
									{(key, order) => {
										const grabbable = () => !!props.editable && props.picked === index() && props.channel === key.channel
										/** Where it is drawn: as it is dragged, and as its bar is */
										const moment = () => {
											const drawn = keyDragged()
											const dragged = drawn?.part === index() && drawn.key.channel === key.channel && drawn.key.index === key.index
											const life = own() && Number.isFinite(own()!.end) ? own()!.end - own()!.at : lifeOf(part)
											return start() + (dragged ? Math.min(1, Math.max(0, drawn.t)) : key.t) * life
										}
										return (
											<TimelineKeyframe
												at={moment()}
												item={{ lane: String(index()), index: order() + 1 }}
												color={channelOf(key.channel).color}
												picked={grabbable()}
												// (only what is shown of the part picked is grabbed: the rest is seen, its presses are the bar's)
												class={cn('size-2!', grabbable() ? 'z-2 touch-none' : 'pointer-events-none z-1 opacity-60')}
												data-fx-key={`${key.channel}:${key.index}`}
											/>
										)
									}}
								</For>
							</Button>
						</Show>
					)
				}}
			/>
			<Label class={sliderRow} data-tip='Scrub: played again from the start to here'>
				<span class='text-muted-foreground'>{Math.min(props.time, props.span).toFixed(2)} s</span>
				<Slider
					min={0}
					max={props.span}
					step={0.05}
					value={Math.min(props.time, props.span)}
					show={false}
					disabled={props.idle}
					onValue={scrubLive}
					onCommit={(value) => {
						cancelAnimationFrame(frame)
						frame = 0
						wanted = undefined
						const to = latest ?? value
						latest = undefined
						props.onScrub(to)
					}}
					data-fx-scrub
				/>
			</Label>
		</div>
	)
}
