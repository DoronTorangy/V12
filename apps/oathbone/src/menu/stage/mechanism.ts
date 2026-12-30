/**
 * The mechanisms a setting is set with: made things of the scenery (`public/models/harrowfell`) whose clip stands where the
 * setting does, a zone about the moving part that the pointer takes hold of, and a tag at the foot that says what it is and
 * what it is at. A weight on its chain or a bead on its rail for an amount; a lever for a yes or no; a ship's wheel for
 * something turned up and down by steps
 */
import { clamp, ease } from './motion'
import { CHARRED } from './paint'
import { plate } from './plate'
import { prop } from './prop'
import type { Parts, Stage } from './stage'
import { zone } from './zone'

export interface MechanismDef {
	id: string
	label: string
	at: { x: number; z: number }
	facing: number
	/** Where it stands now, 0 to 1 */
	get(): number
	/** Taken hold of and moved to a share: left out for one that is only pressed (a lever: its control runs) */
	set?(share: number): void
	/** What it is at, in words: under its name on the tag */
	shown?(): string
	scale?: number
}

interface Kind {
	model: string
	clip: string
	/** The zone about its moving part, in the model's own metres: its middle, its width and height */
	zone: { x: number; y: number; z: number; width: number; height: number }
	/** Which way the zone is slid for more: up it, across it, or not at all */
	slides: 'up' | 'across' | 'none'
	/** Where the tag lies, at its foot, and how wide it is */
	tag: { x: number; z: number; width: number }
	stuff: 'wood' | 'iron'
	/** How quickly the part follows what it is set to */
	follows: number
	/** How many turns of its clip a whole way is: a wheel goes round more than once */
	turns?: number
}

const KINDS = {
	weight: {
		model: 'harrowfell/slider_weight',
		clip: 'slide',
		zone: { x: 0.42, y: 1.1, z: 0.1, width: 0.6, height: 1.6 },
		slides: 'up',
		tag: { x: 0.3, z: 0.62, width: 1.12 },
		stuff: 'iron',
		follows: 7
	},
	bead: {
		model: 'harrowfell/slider_bead',
		clip: 'slide',
		zone: { x: 0, y: 0.62, z: 0.08, width: 1.75, height: 0.6 },
		slides: 'across',
		tag: { x: 0, z: 0.85, width: 1.58 },
		stuff: 'wood',
		follows: 9
	},
	lever: {
		model: 'harrowfell/lever',
		clip: 'pull',
		zone: { x: 0, y: 0.95, z: 0, width: 0.8, height: 1.75 },
		slides: 'none',
		tag: { x: 0, z: 0.7, width: 1.2 },
		stuff: 'iron',
		follows: 11
	},
	wheel: {
		model: 'harrowfell/ship_wheel',
		clip: 'turn',
		zone: { x: 0, y: 1.42, z: 0.3, width: 1.5, height: 1.5 },
		slides: 'across',
		tag: { x: 0, z: 0.75, width: 1.42 },
		stuff: 'wood',
		follows: 3,
		turns: 2
	}
} satisfies Record<string, Kind>

/** A mechanism on the stage: see the file's head */
export async function mechanism(stage: Stage, parts: Parts, kind: keyof typeof KINDS, def: MechanismDef): Promise<void> {
	const made: Kind = KINDS[kind]
	const scale = def.scale ?? 1
	const body = await prop(stage, parts, { model: made.model, at: def.at, facing: def.facing, scale })
	if (!body) return
	const { touch } = await zone(stage, parts, {
		id: def.id,
		at: body.point(made.zone.x, made.zone.y, made.zone.z),
		facing: def.facing,
		width: made.zone.width * scale,
		height: made.zone.height * scale,
		touch: { stuff: made.stuff, delay: 0.12 },
		...(def.set &&
			made.slides !== 'none' && {
				slid: (across, up) => {
					// (a hand's width at either end is the end: nobody has to hit the last pixel)
					const share = clamp(((made.slides === 'up' ? up : across) - 0.12) / 0.76, 0, 1)
					if (Math.abs(share - def.get()) > 0.004) def.set?.(share)
				}
			})
	})
	const foot = body.point(made.tag.x, 0.31, made.tag.z)
	await plate(stage, parts, {
		says: () => [
			{ words: def.label, size: 0.34 },
			{ words: def.shown?.() ?? '', size: 0.42 }
		],
		at: foot,
		facing: def.facing,
		lean: 0.45,
		width: made.tag.width * scale,
		height: 0.62 * scale,
		wood: CHARRED,
		painted: true,
		// (a weight is slid up and down, which its tag is not)
		...(made.slides !== 'up' && { of: touch }),
		chosen: () => touch.lit,
		seed: def.id.length * 5
	})
	let stands = def.get()
	let ticked = stands
	stage.add({
		frame(dt) {
			const want = def.get()
			stands = stage.still ? want : ease(stands, want, made.follows, dt)
			body.at(made.clip, made.turns ? (((stands * made.turns) % 1) + 1) % 1 : stands)
			// a tick of its stuff every tenth of the way it is moved
			if (Math.abs(want - ticked) >= 0.1) {
				ticked = want
				stage.sound(made.stuff === 'iron' ? 'press-iron' : 'press-wood', 0.5)
			}
		}
	})
}
