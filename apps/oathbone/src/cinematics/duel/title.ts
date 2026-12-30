/**
 * The end of a film: the game's name, in black iron, thrown out of the dark on eight chains that snap taut and hold it; blood hits it, runs down
 * and drips. A world of its own high over the film's map, with its own dark behind it, so that nothing of the map is seen.
 *
 * ```ts
 * await ironTitle(film, 162) // from 162 on, for eleven seconds
 * ```
 */
import type { FxDef } from '@v12-engine/client'
import { liteMake } from '@v12-engine/client/lite'
import type { Vec2 } from '@v12-engine/engine'
import type { Film } from '../kit'
import { hang } from '../kit/chains'
import { clamp, mix, RADIANS } from '../kit/sums'
import { sound } from '../kit/things'
import { hangDef } from './ironname/hung'
import { ironFiles } from './ironname/load'
import { IronName } from './ironname/stand'

/**
 * Seconds of the title, from where it begins: the word is let fly in the dark, its chains stop it (`hang` says when: the hard ones 0.75 s after
 * it flies), the blood comes, and time is slow as it does
 */
export const TITLE = { flies: 0.5, slam: 1.25, blood: 1.78, slow: [1.74, 2.62, 0.3] } as const
/** How long it is where nothing else is said */
const SECONDS = 11
/** How high over the map it hangs, in metres */
const HIGH = 130

/** Shows it from a second of the film on, until `until` (11 seconds later where left out), high over a place of the map; black before it and after it is the film's own */
export async function ironTitle(film: Film, at: number, how: { until?: number; over?: Vec2 } = {}): Promise<void> {
	const { until = at + SECONDS, over: { x, z } = { x: 60, z: 60 } } = how
	const [slows, quickens, rate] = TITLE.slow

	// time: the world slows as the blood is in the air
	const began = film.world(at)
	film.sync([at, began], [at + slows, began + slows], [at + quickens, began + slows + (quickens - slows) * rate])
	const bloodAt = TITLE.slow[0] + (TITLE.blood - TITLE.slow[0]) * rate

	const place: [number, number, number] = [x, film.ground(x, z) + HIGH, z]
	/** The iron on the renderer, there before the film begins (it waits for all it loads) and not drawn until its time */
	let iron: IronName | undefined
	const made = ironFiles().then(
		(files) =>
			new Promise<void>((done, fail) => {
				const holder: FxDef = {
					range: 1e6,
					make: liteMake(({ renderer }) => {
						let over = false
						IronName.make(renderer, files, hang(hangDef), place).then((all) => {
							if (over) all.dispose()
							else iron = all
							done()
						}, fail)
						return {
							update: () => true,
							dispose: () => {
								over = true
								iron?.dispose()
								iron = undefined
							}
						}
					})
				}
				// (an effect may be told whole as well as by its name)
				film.cut.fx(holder as unknown as string, { at: { x, z } })
			})
	)
	film.loading.push(made)

	let last = Number.NaN
	const show = (time: number) => {
		const world = film.world(time) - began
		const s = time - at
		iron?.frame({
			world,
			flies: TITLE.flies,
			blood: bloodAt,
			light: clamp((s - 0.5) / 0.62) ** 1.7 * clamp((until - time) / 0.9),
			rush: s < TITLE.slam ? clamp((s - 0.75) / 0.45) : Math.exp(-(s - TITLE.slam) * 11)
		})
		film.cut.stage.camera.setPose(eyeAt(s, until - at, x, z), Math.abs(time - last) > 0.5 || undefined)
		last = time
	}
	film.flow(at, until, () => {
		film.cut.env.apply({ weather: { kind: 'rain', amount: 0 } })
		return { frame: show, end: () => iron?.hide() }
	})

	// (what the film's tools read of it; the camera itself is `eyeAt`'s, which is kicked)
	const first = eyeAt(0, until - at, x, z)
	film.shot(at, until, { x, z, h: HIGH, distance: first.distance, yaw: 0, pitch: 0, lens: 30 }, { of: [] })
	film.grade(at, { exposure: 1, contrast: 1.2, saturation: 1.05, bloom: 0.55, vignette: 0.55, tintAmount: 0, grain: 0.14, aberration: 0.02 }, 0)
	film.grade(at + TITLE.slam, { aberration: 0.35 }, 0.2)
	film.grade(at + TITLE.slam + 0.7, { aberration: 0.02 }, 0.68)
	film.fade(until - 0.9, until - 0.05, 0, 1)

	// (the slam swells for 0.78 s before it strikes: it is heard coming through the dark; the chains' first snap is at once)
	sound(film, at + TITLE.slam - 0.78, 'title-slam')
	sound(film, at + TITLE.slam, 'title-chains')
	sound(film, at + TITLE.slam + 1.4, 'title-chain-swing')
	sound(film, at + TITLE.blood, 'title-blood')
}

/**
 * Where the camera is so many seconds in: low before the word, thrown back as it stops and shaken by it, then creeping in to the end. Sums, not
 * chances, so that a film made into a file twice is the same twice
 */
function eyeAt(s: number, long: number, x: number, z: number) {
	const since = s - TITLE.slam
	const kick = since < 0 ? 0 : Math.exp(-since * 3.1)
	const shake = (k: number) => kick * kick * (Math.sin(since * 71 + k * 2.1) + 0.6 * Math.sin(since * 113 + k * 5.7))
	const crept = clamp((s - 2) / (long - 2))
	return {
		x: x + 0.2 + shake(1) * 0.09,
		z,
		height: HIGH - 0.12 + shake(2) * 0.13,
		distance: mix(19.2, 15.9, crept * (2 - crept) * 0.35 + crept * 0.65) + (since < 0 ? 0 : 2.6 * (1 - Math.exp(-since * 26)) * kick),
		yaw: (mix(11, 4, crept) + shake(3) * 0.25) * RADIANS,
		pitch: (mix(-9, -5.5, crept) + shake(4) * 0.2) * RADIANS,
		fov: 30,
		roll: (shake(5) * 1.1 + mix(-1.2, 0, crept)) * RADIANS
	}
}
