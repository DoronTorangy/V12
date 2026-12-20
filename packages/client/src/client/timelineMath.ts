/*
 * The arithmetic of a timeline (E2E plan AN0): where a time dragged lands, the ticks of a ruler, a time as it is said,
 * what is selected toggled. No page: the kit's `Timeline` and whatever edits what it shows reckon with these
 */

/** The frames a second where none is said */
const FPS = 30

/**
 * Something on a lane of a timeline: the lane's id and its place on the lane
 *
 * @beta
 */
export interface TimelineRef {
	/** Id of the lane the item is on */
	lane: string
	/** Place of the item on its lane, counted from 0 */
	index: number
}

/**
 * What is selected on a timeline: items of its lanes and its markers (by their place)
 *
 * @beta
 */
export interface TimelineSelection {
	/** The items selected, each by its lane and place */
	items: TimelineRef[]
	/** The markers selected, by their place */
	markers: number[]
}

/**
 * Whether an item is selected
 *
 * @beta
 */
export function isSelected(selection: TimelineSelection, ref: TimelineRef): boolean {
	return selection.items.some((each) => each.lane === ref.lane && each.index === ref.index)
}

/**
 * What is selected, with what `more` names taken away where it is there and added where it is not (Shift)
 *
 * @beta
 */
export function toggleSelection(selection: TimelineSelection, more: TimelineSelection): TimelineSelection {
	const items = [...selection.items]
	for (const ref of more.items) {
		const i = items.findIndex((each) => each.lane === ref.lane && each.index === ref.index)
		if (i >= 0) items.splice(i, 1)
		else items.push(ref)
	}
	const markers = [...selection.markers]
	for (const index of more.markers) {
		const i = markers.indexOf(index)
		if (i >= 0) markers.splice(i, 1)
		else markers.push(index)
	}
	return { items, markers }
}

/**
 * Where a time dragged lands: on the nearest of `targets` (sorted) within `within` pixels at the zoom, else on the
 * nearest whole second within as many, else on the nearest frame. With `free` (Alt held), where it is
 *
 * @beta
 */
export function snapTime(
	t: number,
	targets: readonly number[],
	pixelsPerSecond: number,
	options: { within?: number; fps?: number; free?: boolean } = {}
): number {
	if (options.free) return Math.max(0, t)
	const reach = (options.within ?? 6) / pixelsPerSecond
	// the nearest target, by halving: a long cinematic has thousands of them
	let lo = 0
	let hi = targets.length
	while (lo < hi) {
		const mid = (lo + hi) >> 1
		if (targets[mid] < t) lo = mid + 1
		else hi = mid
	}
	let best: number | undefined
	for (const i of [lo - 1, lo]) {
		const target = targets[i]
		if (target !== undefined && Math.abs(target - t) <= reach && (best === undefined || Math.abs(target - t) < Math.abs(best - t))) best = target
	}
	if (best !== undefined) return best
	const second = Math.round(t)
	if (Math.abs(second - t) <= reach) return Math.max(0, second)
	const fps = options.fps ?? FPS
	return Math.max(0, Math.round(t * fps) / fps)
}

/**
 * A tick of the ruler: its time, whether it is a big one with words under it, and those words
 *
 * @beta
 */
export interface RulerTick {
	/** The time of the tick, in seconds */
	at: number
	/** Whether it is a big tick with words under it */
	major: boolean
	/** The words under a big tick, such as `0:05` */
	label?: string
}

/** The steps the ruler's ticks may be apart, in seconds: frames (at `fps`), parts of a second, seconds, minutes */
const stepsOf = (fps: number) => [1 / fps, 2 / fps, 5 / fps, 10 / fps, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300]

/**
 * A time as the ruler and the panel say it: `1:05` for a minute and five seconds, `4s`, and the frames after a dot
 * where it falls between seconds (`4s 12f`)
 *
 * @beta
 */
export function formatTime(t: number, fps = FPS): string {
	const frames = Math.round(t * fps)
	const whole = Math.floor(frames / fps)
	const frame = frames - whole * fps
	const minutes = Math.floor(whole / 60)
	const seconds = whole - minutes * 60
	const time = minutes ? `${minutes}:${String(seconds).padStart(2, '0')}` : `${seconds}s`
	return frame ? `${time} ${frame}f` : time
}

/**
 * The ticks of the ruler between two times at a zoom: small ones at least `minor` pixels apart (a frame apart at the
 * closest, minutes at the furthest), big ones with their time at least `major` pixels apart, on a multiple of the small
 *
 * @beta
 */
export function rulerTicks(
	from: number,
	to: number,
	pixelsPerSecond: number,
	options: { fps?: number; minor?: number; major?: number } = {}
): RulerTick[] {
	const fps = options.fps ?? FPS
	const steps = stepsOf(fps)
	const minor = steps.find((step) => step * pixelsPerSecond >= (options.minor ?? 8)) ?? steps[steps.length - 1]
	const major = steps.find((step) => step >= minor && step * pixelsPerSecond >= (options.major ?? 72) && isMultiple(step, minor)) ?? minor * 10
	const ticks: RulerTick[] = []
	const first = Math.max(0, Math.floor(from / minor))
	const last = Math.ceil(to / minor)
	for (let i = first; i <= last; i++) {
		const at = i * minor
		const isMajor = isMultiple(at, major)
		ticks.push(isMajor ? { at, major: true, label: formatTime(at, fps) } : { at, major: false })
	}
	return ticks
}

const isMultiple = (value: number, step: number) => Math.abs(value / step - Math.round(value / step)) < 1e-6
