/**
 * A meter of how fast the game is made, for the performance examples' cards: frames a second and the milliseconds
 * from one frame to the next (the slowest of the last half second too), the CPU's work of a frame and the
 * simulation's part of it, and the draws a frame takes. The CPU's work is timed by phases of the frame of our own
 * (`GameView.framePhases`), one before the client's first phase and one after its last, and two round `simulate`; the
 * draws are counted by the renderer that draws them (`../common/drawn.ts`: the renderer's `stats()`). `metered` adds the phases to an example's look; `startMeter`,
 * in its `ready`, starts adding up; the card's readouts (`meterReadouts`) say what it found
 */
import type { GameClientApi, GameView } from '@v12-engine/client'
import { type ExampleControl, readout } from '../../shell/look'
import { afterFrames } from '../common/drawn'

/** What the meter has measured over the last half second */
export interface Measured {
	/** Frames drawn a second */
	fps: number
	/** Milliseconds from one frame to the next, on average */
	frameMs: number
	/** The slowest frame of the last half second, in milliseconds */
	worstMs: number
	/** Milliseconds of the CPU's work a frame: every phase of the client's, the picture's draw calls with them */
	cpuMs: number
	/** Of it, the simulation's: the world stepped and its snapshot taken (`simulate`) */
	simMs: number
	/** Draws a frame: the view and every shadow pass */
	draws: number
}

/** The sums of the half second under way, and what they last came to */
interface Meter {
	measured: Measured
	frameAt: number
	simAt: number
	cpu: number
	sim: number
	stop(): void
}

/** The meter of each client playing an example now */
const meters = new WeakMap<GameClientApi, Meter>()

/** An example's look with the meter's phases of the frame: what times the CPU's work and the simulation's */
export function metered(view: GameView<any>): GameView<any> {
	const now = () => performance.now()
	return {
		...view,
		framePhases: [
			...(view.framePhases ?? []),
			{
				name: 'performance.frameStart',
				before: 'measure',
				run: (_frame, client) => void (meters.get(client) && (meters.get(client)!.frameAt = now()))
			},
			{ name: 'performance.simStart', before: 'simulate', run: (_frame, client) => void (meters.get(client) && (meters.get(client)!.simAt = now())) },
			{
				name: 'performance.simEnd',
				after: 'simulate',
				run: (_frame, client) => {
					const meter = meters.get(client)
					if (meter) meter.sim += now() - meter.simAt
				}
			},
			{
				name: 'performance.frameEnd',
				after: 'hud',
				run: (_frame, client) => {
					const meter = meters.get(client)
					if (meter) meter.cpu += now() - meter.frameAt
				}
			}
		]
	}
}

/** Starts adding up the client's frames; what it gives back stops it */
export function startMeter(client: GameClientApi): () => void {
	meters.get(client)?.stop()
	const measured: Measured = { fps: 0, frameMs: 0, worstMs: 0, cpuMs: 0, simMs: 0, draws: 0 }
	let last = performance.now()
	let since = last
	let frames = 0
	let gaps = 0
	let worst = 0
	let draws = 0
	const stopFrames = afterFrames(client, (drawn) => {
		const now = performance.now()
		const gap = now - last
		last = now
		frames++
		gaps += gap
		worst = Math.max(worst, gap)
		draws += drawn
		if (now - since < 500) return
		measured.fps = (frames * 1000) / (now - since)
		measured.frameMs = gaps / frames
		measured.worstMs = worst
		measured.cpuMs = meter.cpu / frames
		measured.simMs = meter.sim / frames
		measured.draws = Math.round(draws / frames)
		since = now
		frames = gaps = worst = draws = meter.cpu = meter.sim = 0
	})
	const meter: Meter = {
		measured,
		frameAt: last,
		simAt: last,
		cpu: 0,
		sim: 0,
		stop: () => {
			stopFrames()
			if (meters.get(client) === meter) meters.delete(client)
		}
	}
	meters.set(client, meter)
	return meter.stop
}

/** What the client's meter has measured, if it is measuring */
export const meterOf = (client: GameClientApi): Measured | undefined => meters.get(client)?.measured

/** The meter's lines on a card: frames a second and frame time, the CPU's work and the simulation's, draws */
export function meterReadouts(): ExampleControl[] {
	return [
		readout(
			'Frames a second',
			(client) => {
				const m = meterOf(client)
				return m ? `${m.fps.toFixed(0)} fps · ${m.frameMs.toFixed(1)} ms (worst ${m.worstMs.toFixed(0)})` : '…'
			},
			'Frames drawn a second, the time between them, and the slowest frame of late'
		),
		readout(
			'CPU a frame · of it the simulation',
			(client) => {
				const m = meterOf(client)
				return m ? `${m.cpuMs.toFixed(1)} ms · ${m.simMs.toFixed(1)} ms` : '…'
			},
			'What the page’s own work takes a frame, and how much of that is the game’s rules (the rest is drawing)'
		),
		readout(
			'Draws a frame',
			(client) => {
				const m = meterOf(client)
				return m ? String(m.draws) : '…'
			},
			'Draw calls the graphics card is sent a frame: fewer is cheaper, and a baked crowd is a handful'
		)
	]
}

/** How many of the world's units are alive, by what they are (a type's id, or any of them), as the player sees them */
export function countUnits(client: GameClientApi, test: (type: string) => boolean = () => true): number {
	let count = 0
	for (const each of client.session.snapshot().entities) if (each.health > 0 && test(each.type)) count++
	return count
}
