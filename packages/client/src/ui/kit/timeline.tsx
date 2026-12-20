import { type Accessor, createContext, createMemo, createSignal, For, type JSX, onCleanup, onMount, Show, splitProps, useContext } from 'solid-js'
import { isSelected, rulerTicks, type TimelineRef, type TimelineSelection } from '#client/client/timelineMath'
import { cn } from './cn'
import {
	createTimelineDrag,
	type TimelineDragMachine,
	type TimelineEdit,
	type TimelineItems,
	type TimelinePointer,
	type TimelineRowLayout as Row
} from './timelineDrag'

/*
 * The kit's timeline (E2E plan AN0): lanes of keys and clips over time, a ruler with markers and an in and out, the
 * playhead, and what the pointer does in them (`createTimelineDrag`), said as edits that are data. Given `pps` it is the
 * ruled sort, as long as its time at a zoom, scrolled, with a ruler (the Cinematic panel's); without, it fits its time to
 * its width, with bars in a row each (the Effects panel's). What a lane is and how it looks may be left to it
 * (`TimelineLane`s and `onEdit`) or drawn by the host with the parts (`lane`, `TimelineRow`, `TimelineKeyframe`, `TimelineClip`,
 * `TimelineEdge`, and an adapter of its own: `drag`)
 */

/** What the parts of a timeline read of it */
const Scale = createContext<{ fits: () => boolean; place: (at: number) => string; rulerHeight: () => number }>()

const useScale = () => {
	const scale = useContext(Scale)
	if (!scale) throw new Error('a part of a timeline goes inside a Timeline')
	return scale
}

/**
 * A key or a clip on a lane, as data
 *
 * @beta
 */
export interface TimelineItem {
	/** The time the item starts at, in seconds */
	at: number
	/** Seconds it lasts: a clip. With none it is a key, unless `kind` says otherwise */
	for?: number
	/** Whether it is drawn as a key (a point) or a clip (a stretch of `for` seconds) */
	kind?: 'key' | 'clip'
	/** The words drawn on it */
	label?: string
	/** Its colour, any CSS colour */
	color?: string
	/** What its tooltip says */
	tip?: string
}

/**
 * A lane, as data
 *
 * @beta
 */
export interface TimelineLane {
	/** The lane's id, unique among the lanes */
	id: string
	/** The keys and clips on the lane */
	items: readonly TimelineItem[]
	/** How high its row is, in pixels (the timeline's `rowHeight` by default) */
	height?: number
	/** Whether what is on the lane cannot be dragged */
	locked?: boolean
}

/**
 * A marker on a timeline's ruler
 *
 * @beta
 */
export interface TimelineMarker {
	/** The time the marker is at, in seconds */
	at: number
	/** The marker's name, drawn on the ruler and in its tooltip */
	name: string
	/** A section starts here: drawn stronger */
	kind?: string
	/** Its colour, any CSS colour */
	color?: string
}

/**
 * The stretch between a timeline's in and out points
 *
 * @beta
 */
export interface TimelineInOut {
	/** The time the stretch starts at, in seconds */
	from: number
	/** The time the stretch ends at, in seconds */
	to: number
	/** Whether it is played over and over: drawn lit */
	on?: boolean
}

/**
 * What a `Timeline` is given. Anything else goes on its element
 *
 * @beta
 */
export interface TimelineProps<L = TimelineLane> extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'children' | 'onPointerDown'> {
	/** The lanes, top to bottom; `TimelineLane`s are drawn by the timeline itself */
	lanes: readonly L[]
	/** The seconds it shows */
	span: number
	/** Pixels a second: a ruled timeline, scrolled. With none it fits `span` to its width */
	pps?: number
	/** A lane's row, drawn by the host (`TimelineRow` and the items' parts): `TimelineLane`s are drawn by themselves */
	lane?: (lane: L, index: Accessor<number>) => JSX.Element
	/** What a lane's drawn items are not told: how many pixels of rows there are, where the host lays them out itself */
	height?: number
	/** Pixels before the start of time, so a key at 0 is drawn whole (ruled) */
	gutter?: number
	/** How tall the ruler is, in pixels */
	rulerHeight?: number
	/** How tall a lane's row is, in pixels, where the lane says none of its own */
	rowHeight?: number
	/** The marks on the ruler */
	markers?: readonly TimelineMarker[]
	/** The time of the playhead, in seconds; none is drawn when left out */
	playhead?: number
	/** The stretch between the in and out points, drawn on the ruler */
	inOut?: TimelineInOut
	/** The items drawn as selected */
	selection?: TimelineSelection
	/** Frames a second of the ruler's ticks */
	fps?: number
	/** What the host says of what asks for an edit: `TimelineLane`s are edited through this, by the drag it makes itself */
	onEdit?: (edit: TimelineEdit) => void
	/** The drag, a host's over an adapter of its own (`createTimelineDrag`) */
	drag?: TimelineDragMachine
	/** Nothing is dragged in it */
	readOnly?: boolean
	/** The pointer going down, before it grabs anything: false leaves it alone */
	onPress?: (event: PointerEvent) => boolean | void
	/** What the wheel zooms to, about a time (ruled) */
	onZoom?: (pps: number, around: number) => void
	/** A marker double-clicked */
	onMarkerOpen?: (index: number) => void
	/** What is in view: where it is scrolled, how big it is (ruled) */
	view?: { left: number; top: number; width: number; height: number }
	/** Told where the view is scrolled to and how big it is, when either changes */
	onView?: (view: { left: number; top: number; width: number; height: number }) => void
	/** Its scrolling box as it is made, and none as it goes (ruled) */
	onScroller?: (box: HTMLDivElement | undefined) => void
	/** What the ruler says of itself, and how its tooltip is placed */
	rulerTip?: string
	/** The words of a marker's tooltip */
	markerTip?: (marker: TimelineMarker) => string
	/** The words of the in and out stretch's tooltip */
	inOutTip?: () => string
	/** Props of what holds the rows, where the pointer goes (a host's own hover) */
	contentProps?: Pick<JSX.HTMLAttributes<HTMLDivElement>, 'onPointerOver' | 'onPointerLeave'>
	/** What lies over the rows, beside them: an empty state, what floats */
	children?: JSX.Element
}

/**
 * A lane's row of a ruled timeline: where its items go
 *
 * @beta
 */
export function TimelineRow(props: { lane: string; top: number; height: number; class?: string; children?: JSX.Element }) {
	const scale = useScale()
	return (
		<div
			class={cn('absolute inset-x-0 border-b border-border', props.class)}
			style={{ top: `${scale.rulerHeight() + props.top}px`, height: `${props.height}px` }}
			data-lane-row={props.lane}
		>
			{props.children}
		</div>
	)
}

/** What marks an item as the timeline's, for what the pointer goes down on */
const itemMarks = (ref: TimelineRef, picked: boolean | undefined) => ({
	'data-item': '',
	'data-lane': ref.lane,
	'data-index': ref.index,
	'data-picked': picked ? '' : undefined
})

/**
 * A key on a lane
 *
 * @beta
 */
export function TimelineKeyframe(
	props: { at: number; item: TimelineRef; picked?: boolean; color?: string; class?: string } & Omit<
		JSX.HTMLAttributes<HTMLSpanElement>,
		'class' | 'style'
	>
) {
	const [own, rest] = splitProps(props, ['at', 'item', 'picked', 'color', 'class'])
	const scale = useScale()
	return (
		<span
			{...rest}
			class={cn(
				'absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-grab border',
				own.picked ? 'border-foreground' : 'border-black/40',
				own.class
			)}
			style={{ left: scale.place(own.at), background: own.color }}
			{...itemMarks(own.item, own.picked)}
		/>
	)
}

/**
 * A clip on a lane: `width` in pixels (ruled), or from `at` `to` a time (fitted)
 *
 * @beta
 */
export function TimelineClip(
	props: {
		at: number
		item: TimelineRef
		width?: number
		to?: number
		picked?: boolean
		color?: string
		class?: string
		children?: JSX.Element
	} & Omit<JSX.HTMLAttributes<HTMLSpanElement>, 'class' | 'style' | 'children'>
) {
	const [own, rest] = splitProps(props, ['at', 'item', 'width', 'to', 'picked', 'color', 'class', 'children'])
	const scale = useScale()
	return (
		<span
			{...rest}
			class={
				scale.fits()
					? cn('absolute inset-y-0.5 rounded-sm', own.picked ? 'bg-accent' : 'bg-accent-soft', own.class)
					: cn(
							'absolute cursor-grab overflow-hidden rounded-[3px] border px-1.5 text-[11px] whitespace-nowrap text-black/85',
							own.picked ? 'border-foreground ring-1 ring-foreground' : 'border-black/30',
							own.class
						)
			}
			style={
				scale.fits()
					? { left: scale.place(own.at), width: `max(3px, calc(${scale.place(own.to ?? own.at)} - ${scale.place(own.at)}))` }
					: { left: scale.place(own.at), width: `${own.width ?? 0}px`, background: own.color }
			}
			{...itemMarks(own.item, own.picked)}
		>
			{own.children}
		</span>
	)
}

/**
 * An edge of a clip, by which it is trimmed
 *
 * @beta
 */
export function TimelineEdge(props: { edge: 'start' | 'end'; class?: string } & Omit<JSX.HTMLAttributes<HTMLSpanElement>, 'class' | 'style'>) {
	const [own, rest] = splitProps(props, ['edge', 'class'])
	const scale = useScale()
	return (
		<span
			{...rest}
			class={cn(
				scale.fits()
					? cn('absolute inset-y-0 w-1.5 cursor-ew-resize', own.edge === 'end' ? '-right-0.5' : '-left-0.5')
					: cn('absolute inset-y-0 cursor-ew-resize', own.edge === 'end' ? 'right-0' : 'left-0'),
				own.class
			)}
			style={scale.fits() ? undefined : { width: '5px' }}
			data-edge={own.edge}
		/>
	)
}

/** The ruler of a ruled timeline: its ticks in view, its in and out and its markers. Kept at the top as the rows scroll */
function Ruler(props: {
	pps: number
	fps: number | undefined
	view: { left: number; width: number }
	height: number
	gutter: number
	markers: readonly TimelineMarker[]
	selection: TimelineSelection | undefined
	inOut: TimelineInOut | undefined
	tip: string | undefined
	markerTip: ((marker: TimelineMarker) => string) | undefined
	inOutTip: (() => string) | undefined
}) {
	const ticks = createMemo(() =>
		rulerTicks(Math.max(0, props.view.left / props.pps - 1), (props.view.left + props.view.width) / props.pps + 1, props.pps, {
			...(props.fps !== undefined && { fps: props.fps })
		})
	)
	const marked = (index: number) => !!props.selection?.markers.includes(index)
	return (
		<div
			class='sticky top-0 z-20 border-b border-border bg-panel-deep'
			style={{ height: `${props.height}px` }}
			data-ruler
			data-tip={props.tip}
			data-tip-placement={props.tip ? 'bottom' : undefined}
		>
			<Show when={props.inOut}>
				{(stretch) => (
					<span
						class={cn('absolute inset-y-0 border-x', stretch().on ? 'border-accent bg-accent-soft' : 'border-border-strong bg-panel')}
						style={{ left: `${props.gutter + stretch().from * props.pps}px`, width: `${Math.max(0, (stretch().to - stretch().from) * props.pps)}px` }}
						data-loop={stretch().on ? 'on' : 'off'}
						data-tip={props.inOutTip?.()}
					/>
				)}
			</Show>
			<For each={ticks()}>
				{(tick) => (
					<span
						class={cn('absolute bottom-0 w-px', tick.major ? 'h-2.5 bg-border-strong' : 'h-1.5 bg-border')}
						style={{ left: `${props.gutter + tick.at * props.pps}px` }}
					>
						<Show when={tick.label}>
							<span class='absolute top-[-15px] left-1 font-mono text-[10px] whitespace-nowrap text-faint-foreground'>{tick.label}</span>
						</Show>
					</span>
				)}
			</For>
			<For each={props.markers}>
				{(marker, index) => (
					<span
						class={cn(
							'absolute top-0 z-10 flex h-full cursor-grab items-start pl-1 text-[10px] whitespace-nowrap',
							marked(index()) ? 'text-accent' : 'text-muted-foreground'
						)}
						style={{ left: `${props.gutter + marker.at * props.pps - 1}px` }}
						data-marker={marker.name}
						data-marker-index={index()}
						data-picked={marked(index()) ? '' : undefined}
						data-tip={props.markerTip?.(marker)}
					>
						<span
							class={cn('absolute top-0 left-0 h-full', marker.kind === 'section' ? 'w-1' : 'w-0.5')}
							style={{ background: marker.color ?? 'currentColor' }}
						/>
						<span
							class={cn('mt-px rounded-sm bg-panel-deep px-0.5', marker.kind === 'section' && 'font-semibold')}
							data-section={marker.kind === 'section' || undefined}
						>
							{marker.kind === 'section' ? `§ ${marker.name}` : marker.name}
						</span>
					</span>
				)}
			</For>
		</div>
	)
}

const isClip = (item: TimelineItem) => (item.kind ? item.kind === 'clip' : item.for !== undefined)
const endOf = (item: TimelineItem) => item.at + (item.for ?? 0)

/** The adapter of a timeline of `TimelineLane`s, its edits said by `onEdit` */
function itemsOf(props: TimelineProps<TimelineLane>, rowHeight: () => number): TimelineItems {
	const lanes = () => props.lanes
	const rows = (): Row[] => {
		let top = 0
		return lanes().map((lane) => {
			const height = lane.height ?? rowHeight()
			const row = { lane: lane.id, top, height }
			top += height
			return row
		})
	}
	const itemAt = (ref: TimelineRef) => lanes().find((lane) => lane.id === ref.lane)?.items[ref.index]
	const edit = (made: TimelineEdit) => props.onEdit?.(made)
	const selection = () => props.selection ?? { items: [], markers: [] }
	return {
		pps: () => props.pps ?? 60,
		...(props.fps !== undefined && { fps: () => props.fps! }),
		rows,
		laneIndex: (lane) => lanes().findIndex((each) => each.id === lane),
		selection,
		span(ref) {
			const item = itemAt(ref)
			return item && { at: item.at, end: endOf(item) }
		},
		markerAt: (index) => props.markers?.[index]?.at ?? 0,
		locked: (lane) => !!lanes().find((each) => each.id === lane)?.locked,
		targets(except) {
			const out = [0]
			for (const lane of lanes())
				lane.items.forEach((item, index) => {
					if (except && isSelected(except, { lane: lane.id, index })) return
					out.push(item.at)
					if (endOf(item) !== item.at) out.push(endOf(item))
				})
			props.markers?.forEach((marker, index) => {
				if (!except?.markers.includes(index)) out.push(marker.at)
			})
			if (props.playhead !== undefined) out.push(props.playhead)
			return out.sort((a, b) => a - b)
		},
		markerTimes: () => (props.markers ?? []).map((marker) => marker.at).sort((a, b) => a - b),
		inBox(box) {
			const [from, to] = box.from < box.to ? [box.from, box.to] : [box.to, box.from]
			const items: TimelineRef[] = []
			for (const lane of lanes()) {
				if (!box.lanes.includes(lane.id) || lane.locked) continue
				lane.items.forEach((item, index) => {
					if (item.at <= to && endOf(item) >= from) items.push({ lane: lane.id, index })
				})
			}
			const markers = box.markers ? (props.markers ?? []).flatMap((marker, index) => (marker.at >= from && marker.at <= to ? [index] : [])) : []
			return { items, markers }
		},
		edit
	}
}

/**
 * Lanes of keys and clips over time. Given `TimelineLane`s and `onEdit` it is whole: drawn, dragged, and what is dragged
 * said as edits; a host with looks of its own draws the rows (`lane`) and gives the drag (`drag`)
 *
 * @beta
 */
export function Timeline<L = TimelineLane>(props: TimelineProps<L>) {
	const [own, rest] = splitProps(props, [
		'lanes',
		'span',
		'pps',
		'lane',
		'height',
		'gutter',
		'rulerHeight',
		'rowHeight',
		'markers',
		'playhead',
		'inOut',
		'selection',
		'fps',
		'onEdit',
		'drag',
		'readOnly',
		'onPress',
		'onZoom',
		'onMarkerOpen',
		'view',
		'onView',
		'onScroller',
		'rulerTip',
		'markerTip',
		'inOutTip',
		'contentProps',
		'children',
		'class'
	])
	const fits = () => own.pps === undefined
	const pps = () => own.pps ?? 0
	const gutter = () => own.gutter ?? 10
	const rulerHeight = () => own.rulerHeight ?? 28
	const rowHeight = () => own.rowHeight ?? (fits() ? 16 : 30)
	const place = (at: number) => (fits() ? `${Math.min(100, (at / own.span) * 100)}%` : `${gutter() + at * pps()}px`)
	const plain = () => own.lanes as unknown as readonly TimelineLane[]
	const drag = own.drag ?? createTimelineDrag(itemsOf(props as unknown as TimelineProps<TimelineLane>, rowHeight))
	const rowsHigh = () => own.height ?? plain().reduce((sum, lane) => sum + (lane.height ?? rowHeight()), 0)
	const [viewed, setViewed] = createSignal({ left: 0, top: 0, width: 800, height: 200 })
	const view = () => own.view ?? viewed()
	let scroller: HTMLDivElement | undefined
	let content: HTMLDivElement | undefined

	// ---- the pointer

	const pointerOf = (event: PointerEvent): TimelinePointer => {
		if (fits()) return { x: event.clientX, y: 0, free: true }
		const rect = content!.getBoundingClientRect()
		return {
			x: event.clientX - rect.left - gutter(),
			y: event.clientY - rect.top - rulerHeight(),
			shift: event.shiftKey,
			alt: event.altKey,
			free: event.ctrlKey || event.metaKey
		}
	}
	const refOf = (element: Element | null): TimelineRef | undefined => {
		const found = element?.closest<HTMLElement>('[data-item]')
		return found ? { lane: found.dataset.lane!, index: Number(found.dataset.index) } : undefined
	}
	const edgeOf = (target: Element) => target.closest<HTMLElement>('[data-edge]')?.dataset.edge as 'start' | 'end' | undefined
	// held until it is let go of, wherever the pointer has gone
	const moved = (event: PointerEvent) => {
		const left = drag.move(pointerOf(event), event.clientX)
		if (left !== undefined && scroller) scroller.scrollLeft = left
	}
	const up = (event: PointerEvent) => {
		letGo()
		if (content?.hasPointerCapture?.(event.pointerId)) content.releasePointerCapture(event.pointerId)
		drag.release(event.shiftKey)
	}
	const cancelled = () => {
		letGo()
		drag.cancel()
	}
	const hold = () => {
		window.addEventListener('pointermove', moved)
		window.addEventListener('pointerup', up)
		window.addEventListener('pointercancel', cancelled)
	}
	const letGo = () => {
		window.removeEventListener('pointermove', moved)
		window.removeEventListener('pointerup', up)
		window.removeEventListener('pointercancel', cancelled)
	}
	onCleanup(letGo)

	const pressedRuled = (event: PointerEvent) => {
		if (own.onPress?.(event) === false) return
		// the middle button pans the timeline
		if (event.button === 1) {
			event.preventDefault()
			drag.pan(event.clientX, scroller!.scrollLeft)
			content!.setPointerCapture(event.pointerId)
			return hold()
		}
		if (event.button !== 0) return
		content!.setPointerCapture(event.pointerId)
		const target = event.target as Element
		const pointer = pointerOf(event)
		// the ruler: a marker grabbed, or the playhead put where it is pressed; below it, an item (by an edge), or nothing
		const marker = pointer.y < 0 ? target.closest<HTMLElement>('[data-marker-index]') : null
		const ref = pointer.y < 0 ? undefined : refOf(target)
		drag.press(
			pointer,
			marker
				? { on: 'marker', index: Number(marker.dataset.markerIndex) }
				: pointer.y < 0
					? { on: 'ruler' }
					: ref
						? { on: 'item', ref, ...(edgeOf(target) && { edge: edgeOf(target)! }) }
						: { on: 'rows' }
		)
		hold()
	}
	const pressedFitted = (event: PointerEvent) => {
		const target = event.target as Element
		const ref = refOf(target)
		if (own.readOnly || !ref || own.onPress?.(event) === false) return
		event.preventDefault()
		drag.press(pointerOf(event), { on: 'item', ref, ...(edgeOf(target) && { edge: edgeOf(target)! }) })
		hold()
	}
	/** A double-click on a lane's row puts a new item there; on a marker, it is opened */
	const doubleClicked = (event: MouseEvent) => {
		const pointer = pointerOf(event as PointerEvent)
		const target = event.target as Element
		const marker = target.closest<HTMLElement>('[data-marker-index]')
		if (marker) return own.onMarkerOpen?.(Number(marker.dataset.markerIndex))
		if (pointer.y < 0 || refOf(target)) return
		drag.add(pointer)
	}
	/** The wheel: with Ctrl (a pinch) or over the ruler it zooms about the pointer; with Shift it goes along in time */
	const wheeled = (event: WheelEvent) => {
		const rect = content!.getBoundingClientRect()
		const x = event.clientX - rect.left - gutter()
		const y = event.clientY - rect.top - rulerHeight()
		const overflows = scroller!.scrollHeight > scroller!.clientHeight + 1
		if (event.ctrlKey || event.metaKey || y < 0 || (!overflows && !event.shiftKey && Math.abs(event.deltaY) > Math.abs(event.deltaX))) {
			event.preventDefault()
			own.onZoom?.(pps() * Math.exp(-event.deltaY * 0.0025), x / pps())
		} else if (event.shiftKey) {
			event.preventDefault()
			scroller!.scrollLeft += event.deltaY || event.deltaX
		}
	}
	// Escape while something is dragged: the drag let go of, what it moved back, before Escape means anything else
	const escape = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || !drag.grabbed()) return
		event.preventDefault()
		event.stopImmediatePropagation()
		cancelled()
	}
	window.addEventListener('keydown', escape, true)
	onCleanup(() => window.removeEventListener('keydown', escape, true))

	// ---- what is in view

	const scrolled = () => {
		const now = { left: scroller!.scrollLeft, top: scroller!.scrollTop, width: scroller!.clientWidth, height: scroller!.clientHeight }
		setViewed(now)
		own.onView?.(now)
	}
	onMount(() => {
		if (!scroller) return
		// at the next frame: what it lays out again is not done inside the observer's call
		let asked = 0
		const sized = new ResizeObserver(() => {
			if (!asked) asked = requestAnimationFrame(() => ((asked = 0), scroller && scrolled()))
		})
		sized.observe(scroller)
		own.onScroller?.(scroller)
		onCleanup(() => {
			cancelAnimationFrame(asked)
			sized.disconnect()
		})
	})
	onCleanup(() => own.onScroller?.(undefined))

	// ---- lanes given as data

	const plainLane = (lane: TimelineLane, index: Accessor<number>) => (
		<Show
			when={!fits()}
			fallback={
				<div class='relative h-4 w-full' data-lane-row={lane.id}>
					<For each={lane.items}>{(item, at) => plainItem(lane, item, at)}</For>
				</div>
			}
		>
			<TimelineRow
				lane={lane.id}
				top={plain()
					.slice(0, index())
					.reduce((sum, each) => sum + (each.height ?? rowHeight()), 0)}
				height={lane.height ?? rowHeight()}
			>
				<For each={lane.items}>{(item, at) => plainItem(lane, item, at)}</For>
			</TimelineRow>
		</Show>
	)
	const plainItem = (lane: TimelineLane, item: TimelineItem, at: Accessor<number>) => {
		const ref = () => ({ lane: lane.id, index: at() })
		const picked = () => !!own.selection && isSelected(own.selection, ref())
		return isClip(item) ? (
			<TimelineClip
				at={item.at}
				to={endOf(item)}
				width={Math.max((item.for ?? 0) * pps(), item.for ? 4 : 28)}
				item={ref()}
				picked={picked()}
				class='top-[3px] bottom-[3px] leading-[22px]'
				data-tip={item.tip}
				{...(item.color !== undefined && { color: item.color })}
			>
				{item.label}
				<TimelineEdge edge='start' />
				<TimelineEdge edge='end' />
			</TimelineClip>
		) : (
			<TimelineKeyframe at={item.at} item={ref()} picked={picked()} data-tip={item.tip} {...(item.color !== undefined && { color: item.color })} />
		)
	}
	const laneOf = (lane: L, index: Accessor<number>) => (own.lane ? own.lane(lane, index) : plainLane(lane as unknown as TimelineLane, index))

	return (
		<Scale.Provider value={{ fits, place, rulerHeight }}>
			<Show
				when={!fits()}
				fallback={
					<div
						{...rest}
						class={cn('relative grid gap-px overflow-hidden rounded-md border border-border bg-panel-deep p-1', own.class)}
						onPointerDown={pressedFitted}
						data-v12-timeline
					>
						<For each={own.lanes}>{laneOf}</For>
						{own.children}
						<span
							class='pointer-events-none absolute inset-y-0 w-px bg-foreground'
							style={{ left: `calc(4px + (100% - 8px) * ${Math.min(1, (own.playhead ?? 0) / own.span)})` }}
							data-playhead
						/>
					</div>
				}
			>
				<div {...rest} ref={scroller} class={cn('relative h-full overflow-auto', own.class)} onScroll={scrolled} data-v12-timeline>
					<div
						ref={content}
						class='relative select-none'
						style={{
							width: `${gutter() + own.span * pps()}px`,
							height: `${rulerHeight() + rowsHigh() + rowHeight()}px`,
							'min-width': '100%',
							'min-height': '100%'
						}}
						onPointerDown={pressedRuled}
						onDblClick={doubleClicked}
						onWheel={wheeled}
						onAuxClick={(event) => event.preventDefault()}
						{...own.contentProps}
					>
						<Ruler
							pps={pps()}
							fps={own.fps}
							view={view()}
							height={rulerHeight()}
							gutter={gutter()}
							markers={own.markers ?? []}
							selection={own.selection}
							inOut={own.inOut}
							tip={own.rulerTip}
							markerTip={own.markerTip}
							inOutTip={own.inOutTip}
						/>
						<For each={own.lanes}>{laneOf}</For>
						{own.children}
						<Show when={own.playhead !== undefined}>
							<span
								class='pointer-events-none absolute top-0 z-30 w-px bg-accent'
								style={{ left: place(own.playhead ?? 0), height: `${rulerHeight() + rowsHigh() + rowHeight()}px` }}
								data-playhead
							>
								<span class='absolute -top-px -left-[5px] size-[11px] rotate-45 bg-accent' />
							</span>
						</Show>
						<Show when={drag.box()}>
							{(drawn) => (
								<span
									class='pointer-events-none absolute z-30 border border-accent bg-accent-soft'
									style={{
										left: `${gutter() + drawn().x}px`,
										top: `${rulerHeight() + drawn().y}px`,
										width: `${drawn().width}px`,
										height: `${drawn().height}px`
									}}
								/>
							)}
						</Show>
					</div>
				</div>
			</Show>
		</Scale.Provider>
	)
}
