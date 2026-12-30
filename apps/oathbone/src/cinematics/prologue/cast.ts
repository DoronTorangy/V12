/**
 * Who and what the prologue is played with, and the small things all its parts need: a model by somebody's name, a thing of the war's
 * scenery by its file, somebody there only for a span of the film, a line of the narrator's, and the few gestures this film has that
 * no other needs (a hand that lowers a child's arm, a bone held up, a wave thought better of)
 */
import type { ModelDef } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { acting, actingStrides, looks } from 'folk/view'
import type { Word } from '../../words/en'
import { type Actor, chance, type Film, GESTURES, line, type LineHow } from '../kit'

export type Folk = keyof typeof looks

/**
 * Who has a file of the clips made for films beside its model (`packages/folk/art/ACTING.md`): the others play what the game has, and
 * every clip named in this film is named with what stands in for it
 */
const FILMED: ReadonlySet<string> = new Set([
	...['netmender', 'ashraker', 'flockhand', 'shoalguard', 'gustcleaver', 'reefpiker', 'barbcaster', 'shardrunner', 'emberwright'],
	...['salt_villager_1', 'salt_villager_2', 'salt_villager_3', 'kiln_mother', 'kiln_child_1', 'kiln_child_3']
])

/** The model of one of the folk: with the clips for films where it has them; `armed: false` with empty hands */
export function body(type: Folk, how: { armed?: boolean } = {}): ModelDef {
	if (FILMED.has(type)) return acting(type, how)
	const model = looks[type].model as ModelDef
	return how.armed === false ? { ...model, hold: [] } : model
}

/** The same holding something else in the right hand: the bone */
export const holding = (type: Folk, thing: string): ModelDef => ({
	...body(type, { armed: false }),
	hold: [{ src: `harrowfell/${thing}.glb`, at: 'handslot.r' }]
})

/** One of the folk in the film: its model, the length of its steps in the walks made for films, a player's colour */
export const one = (
	film: Film,
	type: Folk,
	how: { at?: Vec2; owner?: number; armed?: boolean; holds?: string; scale?: number } = {}
): Promise<Actor> =>
	film.actor(how.holds ? holding(type, how.holds) : body(type, how), {
		at: how.at ?? NOWHERE,
		owner: how.owner,
		scale: how.scale,
		strides: actingStrides(type, how.scale)
	})
/** So many of them */
export const many = (film: Film, type: Folk, count: number, how: { owner?: number; armed?: boolean } = {}): Promise<Actor[]> =>
	film.crowd(body(type, how), Array<Vec2>(count).fill(NOWHERE), { owner: how.owner, strides: actingStrides(type) })
/** Where somebody is who is not in the picture yet: far off the field, behind the far woods */
const NOWHERE: Vec2 = { x: 24, z: 24 }

/** A thing of the land's scenery (`public/models/harrowfell`), so many times its size */
export const scenery = (name: string, scale = 1): ModelDef => ({ src: `harrowfell/${name}.glb`, scale })

/** Is there only between two seconds of the world (none: from the first, to the last) */
export function between<T extends Actor | undefined>(who: T, from: number | undefined, until?: number): T {
	if (!who) return who
	if (from !== undefined) who.fade(-1e6, 0, 0).fade(from, 1, 0)
	if (until !== undefined) who.fade(until, 0, 0)
	return who
}

/** Places for so many about a middle, in loose rows `wide` across, the first row nearest to where they `face` (radians) */
export function rows(middle: Vec2, count: number, wide: number, facing: number, seed = 1, apart = 1.7): Vec2[] {
	const [ahead, across] = [
		{ x: Math.sin(facing), z: Math.cos(facing) },
		{ x: Math.cos(facing), z: -Math.sin(facing) }
	]
	const each = Math.max(1, Math.round(wide / apart))
	return Array.from({ length: count }, (_, i) => {
		const [row, place] = [Math.floor(i / each), i % each]
		const aside = (place - (each - 1) / 2) * apart + (chance(seed * 31 + i) - 0.5) * apart * 0.6 + (row % 2) * apart * 0.4
		const back = row * apart * 1.15 + (chance(seed * 17 + i * 3) - 0.5) * apart * 0.7
		return { x: middle.x + across.x * aside - ahead.x * back, z: middle.z + across.z * aside - ahead.z * back }
	})
}

/** A line of the one who tells it: nobody of the film says it or hears it, and it stands for as long as it takes to read */
export const tells = (film: Film, at: number, words: Word, how: number | LineHow = {}): number =>
	line(film, at, 'narrator', { key: words }, { ...(typeof how === 'number' ? { seconds: how } : how), unheard: true })

/** Breath before somebody's mouth, in the cold: every so many seconds of the film, while they are there and on their feet or their knees */
export function breathes(film: Film, who: Actor, from: number, until: number, every: number, much = 1): void {
	for (let at = from + who.seed * 0.5; at < until; at += every * (0.85 + chance(at + who.seed) * 0.3))
		film.at(at, () => {
			const world = film.world(at)
			if (!who.seen(world) || who.down(world)) return
			const [place, facing] = [who.place(world), who.facing(world)]
			film.fx('duel-breath', {
				at: { x: place.x + Math.sin(facing) * 0.3, z: place.z + Math.cos(facing) * 0.3 },
				offset: [0, who.eyesAt(world) - 0.12, 0],
				rotation: facing,
				params: { much }
			})
		})
}

const swing = (at: number, often: number) => Math.sin(at * often * 2 * Math.PI)
/** How far a hand that goes to the mouth and comes away again is on its way there, 0 to 1: once every `every` seconds */
const bite = (at: number, every: number) => Math.max(0, Math.sin(((at % every) / every) * Math.PI * 2 - 0.6)) ** 0.6

Object.assign(GESTURES, {
	/** A child's wave: the whole arm up, the hand from side to side, with all of the body in it (for a child that has no clip of it) */
	wave: (_t: number, at: number) => ({
		arms: 'one',
		arm: { upper: [0.5, 0.72, 0.3], fore: [0.2 + swing(at, 1.5) * 0.5, 1, 0.15] },
		head: [-5, swing(at, 1.5) * 3, swing(at, 1.5) * 4],
		chest: [-2, 0]
	}),
	/** A hand half lifted to wave back, that thinks better of it */
	halfWave: (t: number) => ({ arms: 'one', arm: { upper: [0.3, -0.5 + 0.5 * Math.sin(Math.PI * t), 0.55], fore: [0.15, 0.7, 0.6] }, head: [0, 0] }),
	/** A hand on the shoulder of somebody small who stands before one */
	shoulder: () => ({ arms: 'one', arm: { upper: [0.12, -0.62, 0.78], fore: [0.02, -0.25, 0.97] }, head: [6, 0] }),
	/** A hand laid on somebody small beside one, and pressed down */
	lower: (t: number) => ({
		arms: 'one',
		arm: { upper: [0.55, -0.45 - 0.3 * t, 0.45], fore: [0.75, -0.25 - 0.45 * t, 0.5] },
		head: [14, 0],
		chest: [5, 0]
	}),
	/** What was found, held before one in both eyes' sight */
	holdOut: () => ({ arms: 'one', arm: { upper: [0.3, -0.3, 0.75], fore: [0.1, 0.55, 0.8] }, head: [10, 0] }),
	/** What was found, held up over the head for all to see */
	holdUp: () => ({ arms: 'one', arm: { upper: [0.22, 0.86, 0.34], fore: [0.02, 1, 0.12] }, head: [-12, 0], chest: [-4, 0] }),
	/** The same held out at something far off: the arm straight, the bone its finger */
	pointWith: () => ({ arms: 'one', arm: { upper: [0.18, 0.1, 0.95], fore: [0.04, 0.16, 1] }, head: [-2, 0] }),
	/** Somebody who eats, and looks at nothing: the hand to the mouth, and down again (for who has no clip of it) */
	eat: (_t: number, at: number) => {
		const up = bite(at, 3.1)
		return {
			arms: 'one',
			arm: { upper: [0.3, -0.75 + up * 0.25, 0.5 + up * 0.2], fore: [-0.25 * up + 0.2 * (1 - up), 0.2 + up * 0.75, 0.75 - up * 0.3] },
			head: [9 - up * 5, 0],
			chest: [7, 0]
		}
	},
	/** The head back: what nobody hears */
	cry: (t: number) => ({ head: [-22 * Math.min(1, t * 3), 0], chest: [-8 * Math.min(1, t * 3), 0] })
})
