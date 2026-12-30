/**
 * The land dying under the war, year by year: the game's layer of cells that says how dead a cell is (`game/lib/withering.ts`), filled
 * by the film instead of by demons, and shown as mud instead of their black (`YEARS`: the scene's own look of it). Where people fight
 * first it goes first, then the field, the hill, and at last everything as far as one sees: the grass shrivels, flowers crumble, the
 * oak and the far woods stand bare
 */
import type { WitherLook } from '@v12-engine/client'
import type { World } from '@v12-engine/engine'
import { WITHERING } from '../../game/lib/withering'
import { chance, type Film } from '../kit'
import { withering } from '../../look/withering'
import { FIELD, HILL } from './places'

/** How dead a cell is that is dead and has snow on it */
const SNOWED = 254

/** How the dead land looks here: trodden mud, the colour gone out of what still stands on it. No veins of fire, no mist of its own */
export const YEARS: WitherLook = {
	layer: WITHERING,
	dead: (value) => (value === SNOWED ? 1 : value / 255),
	// (what "nothing feeds any more" is here what lies under snow)
	fed: (value) => (value === SNOWED ? 0 : 1),
	ground: 'tidalMud',
	scar: 'snow',
	scenery: withering.scenery,
	drain: { light: [0.8, 0.78, 0.76], much: 0.6 },
	mood: 0.12,
	leaf: [0.74, 0.6, 0.38],
	edge: { much: 0 },
	mist: false,
	ease: 0.15
}

/** The world the film plays on, given by its scene as it starts: the film writes the land's dying into it */
export const stage: { world?: World } = {}

/** How much of the land is dead at each second of the film it changes at: 0 none, 1 the field, 2 the hill too, 3 all one sees */
export interface Dying {
	at: number
	much: number
	/** Snow lies on it */
	snow?: boolean
	/** How dead what still lives is, 0 to 255: how much of its green is gone */
	pale?: number
}

/**
 * How early a cell dies, 0 to 3 and past it: by how far it is from the middle of the field, a little by chance, so that the mud has
 * a ragged edge and islands of grass in it
 */
function dies(x: number, z: number): number {
	const fromField = Math.hypot(x - FIELD.x, z - FIELD.z)
	const fromHill = Math.hypot(x - HILL.x, z - HILL.z)
	const ragged = (chance(x * 7 + z * 131) - 0.5) * 0.3 + Math.sin(x * 0.31) * Math.cos(z * 0.27) * 0.25
	return Math.min(fromField / 14, 1.5 + fromHill / 26, 3) + ragged
}

/** Has the land die as the film says: each step at its second, over a few seconds (the look's `ease`), and all of them behind a film started later */
export function dying(film: Film, steps: readonly Dying[]): void {
	for (const step of steps)
		film.set(step.at, () => {
			const { world } = stage
			if (!world) return
			const { width, depth } = world.terrain
			// (half dead for a while before it is all gone: grass that has turned, before mud)
			const [dead, turning, alive]: number[][] = [[], [], []]
			for (let z = 0; z < depth; z++)
				for (let x = 0; x < width; x++) {
					const when = dies(x, z)
					if (when < step.much) dead.push(z * width + x)
					else if (when < step.much + 0.45) turning.push(z * width + x)
					else alive.push(z * width + x)
				}
			// (what was under snow, or trodden the year before, is green again where nobody fought)
			if (step.at > steps[0].at) world.setCells(WITHERING, alive, step.pale ?? 0)
			world.setCells(WITHERING, turning, 120)
			world.setCells(WITHERING, dead, step.snow ? SNOWED : 255)
		})
}
