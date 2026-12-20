/**
 * The renderer's frame timed (`Renderer.timePasses`), for the stats window and the quality's offer: on the processor,
 * the parts of its frame by laps of the clock (`FRAME_PARTS`), a frame at a time; on the card, Lite's timestamps on
 * each task of the frame graph, read back a frame or two behind. Both kept for the last second and averaged over it.
 * Off, a lap is the test of a flag.
 */

/**
 * The parts of the renderer's frame on the processor, in their order (`FrameStats.cpu`): the game's own frame (the
 * callbacks of `onFrame`), the side views drawn with every frame, the main view's copies culled and kept, the picture's
 * passes set up and the layers', the sun's cascades culled and kept, the frame's uniforms (the lamps binned with them),
 * the copies sent to the card, and the frame graph encoded and submitted (Lite's)
 *
 * @beta
 */
export const FRAME_PARTS = ['game', 'side views', 'culling', 'picture', 'cascades', 'uniforms', 'uploads', 'encoding'] as const

/** A part of the renderer's frame, by its place in `FRAME_PARTS` */
export const PART = { game: 0, sides: 1, culling: 2, picture: 3, cascades: 4, uniforms: 5, uploads: 6, encoding: 7 } as const

/** What Lite says of a frame's tasks on the card (`getRenderTaskGpuTimings`) */
interface TaskTimings {
	status: string
	frameIndex: number
	tasks: readonly { name: string; durationMs: number }[]
	totalDurationMs: number
}

/** How far back the averages reach, in milliseconds */
const WINDOW = 1000

/** @internal The frame's times, made with the renderer */
export interface FrameTimes {
	/** Whether they are taken */
	on: boolean
	/** The clock, to lap from: 0 while off */
	stamp(): number
	/** The time since `since` added to a part (`PART`), less what was sent to the card meanwhile (`uploads`); the clock back */
	lap(part: number, since: number): number
	/** The time since `since` was spent sending copies to the card: `uploads`, not the part it was spent in */
	sent(since: number): void
	/** The renderer's own update ended (Lite encodes the frame graph after it) */
	updated(): void
	/** The frame was encoded and submitted: its parts kept; and what the card said of a frame before, where it said more */
	frame(card: TaskTimings): void
	/** The parts of a frame on the processor, over the last second: none until a frame was timed */
	cpu(): { name: string; ms: number }[] | undefined
	/** The card's time of a frame over the last second (each frame's span, from its first task's start to its last one's end), and its tasks by name */
	card(): { ms: number; tasks: { name: string; ms: number }[] } | undefined
	/** Forgets what was kept: as it is switched on */
	clear(): void
}

/** Makes the frame's timer of the renderer's parts, on a clock (the page's when left out) @internal */
export function createFrameTimes(now: () => number = () => performance.now()): FrameTimes {
	const parts = new Float64Array(FRAME_PARTS.length)
	let pending = 0
	let updatedAt = 0
	/** The frames of the last second on the processor: when each ended, and its parts */
	const frames: { at: number; parts: Float64Array }[] = []
	const spare: Float64Array[] = []
	/** The frames of the last second the card told: when it was told, the span, the tasks */
	const cards: { at: number; ms: number; tasks: readonly { name: string; durationMs: number }[] }[] = []
	let lastCard = -1
	const times: FrameTimes = {
		on: false,
		stamp: () => (times.on ? now() : 0),
		lap(part, since) {
			if (!times.on) return 0
			const at = now()
			parts[part] += Math.max(0, at - since - pending)
			parts[PART.uploads] += pending
			pending = 0
			return at
		},
		sent(since) {
			if (times.on) pending += now() - since
		},
		updated() {
			if (times.on) updatedAt = now()
		},
		frame(card) {
			if (!times.on) return
			const at = now()
			if (updatedAt) parts[PART.encoding] += at - updatedAt
			updatedAt = 0
			const kept = spare.pop() ?? new Float64Array(FRAME_PARTS.length)
			kept.set(parts)
			parts.fill(0)
			frames.push({ at, parts: kept })
			while (frames.length && at - frames[0].at > WINDOW) spare.push(frames.shift()!.parts)
			if (card.status === 'available' && card.frameIndex !== lastCard && card.tasks.length) {
				lastCard = card.frameIndex
				cards.push({ at, ms: card.totalDurationMs, tasks: card.tasks })
			}
			while (cards.length && at - cards[0].at > WINDOW) cards.shift()
		},
		cpu() {
			if (!frames.length) return undefined
			const sums = new Float64Array(FRAME_PARTS.length)
			for (const frame of frames) for (let p = 0; p < sums.length; p++) sums[p] += frame.parts[p]
			return FRAME_PARTS.map((name, p) => ({ name, ms: sums[p] / frames.length }))
		},
		card() {
			if (!cards.length) return undefined
			let ms = 0
			const byName = new Map<string, number>()
			for (const each of cards) {
				ms += each.ms
				for (const task of each.tasks) byName.set(task.name, (byName.get(task.name) ?? 0) + task.durationMs)
			}
			const tasks = [...byName].map(([name, sum]) => ({ name, ms: sum / cards.length })).sort((a, b) => b.ms - a.ms)
			return { ms: ms / cards.length, tasks }
		},
		clear() {
			parts.fill(0)
			pending = 0
			updatedAt = 0
			frames.length = 0
			cards.length = 0
			lastCard = -1
		}
	}
	return times
}
