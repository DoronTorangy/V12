import type { CinematicPose } from './RtsCamera'
import type { GameClientApi } from './clientApi'
import { QUALITY_PRESETS, type QualityPreset } from './quality'

/*
 * The card measured by a flight of the camera: the probe of a first run (the preset to start at) and the "Test graphics"
 * of the settings (a verdict on the preset that is on). Fetched only when one of them runs, with the Quality class
 */

/** Frames a second a preset must keep, to be kept: a little under what a 60 Hz screen shows */
export const KEEP_FPS = 50
/** Under this a preset is too heavy by two steps: a card that cannot keep half of the budget */
export const FAR_FPS = 28

/**
 * What a flight of the camera measured (`Quality.test`, `Quality.probed`)
 *
 * @beta
 */
export interface GraphicsTest {
	/** The preset the flight was drawn at */
	preset: QualityPreset
	/** Seconds of frames counted (the first moments, while shaders are made, are not) */
	seconds: number
	/** Frames counted */
	frames: number
	/** The median frame, in milliseconds */
	ms: number
	/** Frames a second at the median frame */
	fps: number
	/** Frames a second at the slowest 5 % of frames: what a hitch feels like */
	low: number
	/** The preset that suits the card: `preset` where it kept its frames, else a lower one */
	verdict: QualityPreset
	/** Whether `preset` kept its frames (no lower preset is better) */
	keeps: boolean
}

/**
 * The preset a card suits, from the median frame of a flight at `preset`: the same where it keeps `KEEP_FPS` (or 90 % of
 * the player's cap, where that is lower), one lower under that, two lower under `FAR_FPS`
 */
export function verdictOf(preset: QualityPreset, fps: number, cap = 0): QualityPreset {
	const scale = cap > 0 ? Math.min(1, (cap * 0.9) / KEEP_FPS) : 1
	const steps = fps >= KEEP_FPS * scale ? 0 : fps >= FAR_FPS * scale ? 1 : 2
	return QUALITY_PRESETS[Math.max(0, QUALITY_PRESETS.indexOf(preset) - steps)]
}

/** The frames (milliseconds) as a result of a flight at `preset` */
export function summarise(preset: QualityPreset, frames: readonly number[], cap = 0): GraphicsTest {
	const sorted = [...frames].sort((a, b) => a - b)
	const at = (share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 1000
	const ms = at(0.5)
	const fps = 1000 / ms
	const verdict = verdictOf(preset, fps, cap)
	const seconds = frames.reduce((sum, frame) => sum + frame, 0) / 1000
	return { preset, seconds, frames: frames.length, ms, fps, low: 1000 / at(0.95), verdict, keeps: verdict === preset }
}

/**
 * Where the camera is, `t` (0 to 1) of the way along the fixed flight from `start`: a quarter turn about the point it
 * looked at, and a drift of 30 ground units out and back, so the same ground and the same crowd come into view whatever the
 * player's hands did
 */
export function flightPose(start: CinematicPose, t: number): CinematicPose {
	const turn = t * (Math.PI / 2)
	return { ...start, x: start.x + Math.sin(t * Math.PI) * 30, z: start.z + Math.sin(t * Math.PI * 2) * 12, yaw: start.yaw + turn }
}

/** Seconds before the first frame counted (shaders made for the preset), and the longest frame that is a frame and not the tab being away */
const WARM = 0.6
const STALL = 3

/**
 * Flies the camera over where it stands for `seconds` of the clock, holding the game still, and gives the frames it
 * drew: at `preset` where `use`, else as the knobs are (and called `preset`). The quality, the camera and the game's
 * pace are put back after. Null when the page was hidden or the menu opened meanwhile. A card too slow to draw ten frames
 * is told by the frames it did (or by the time it took to draw one)
 */
export async function fly(client: GameClientApi, seconds: number, preset: QualityPreset, use: boolean): Promise<GraphicsTest | null> {
	const { quality, camera } = client
	// the renderer's frames, and the milliseconds since the last of each (`renderer.onFrame`)
	const renderer = (client as unknown as { lite: { onFrame(step: (deltaMs: number) => void): () => void } }).lite
	const knobs = quality.get()
	const start = camera.pose()
	const held = camera.held
	const pace = client.session.can.pace
	const speed = pace?.speed
	const frames: number[] = []
	let aborted = false
	if (use && quality.preset() !== preset) quality.usePreset(preset)
	camera.held = true
	if (pace) pace.speed = 0
	const began = performance.now()
	try {
		await new Promise<void>((done) => {
			const stop = renderer.onFrame((deltaMs) => {
				const dt = deltaMs / 1000
				const passed = (performance.now() - began) / 1000
				if (document.hidden || client.menu.open()) aborted = true
				else if (passed > WARM && dt <= STALL) frames.push(dt * 1000)
				const along = Math.max(0, passed - WARM) / seconds
				camera.setPose(flightPose(start, Math.min(1, along)))
				if (aborted || along >= 1) {
					stop()
					done()
				}
			})
		})
	} finally {
		camera.setPose(start)
		camera.held = held
		if (pace && speed !== undefined) pace.speed = speed
		quality.set(knobs)
	}
	return aborted ? null : summarise(preset, frames.length ? frames : [seconds * 1000], client.maxFps)
}
