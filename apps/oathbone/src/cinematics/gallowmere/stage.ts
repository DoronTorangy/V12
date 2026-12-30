/** What the films of "The Black Accord" share: Ashka, Oma and Skarneth, the children in their beds, and small lights that a film has to put where a face is */
import type { MapEnvironment, Vec2 } from '@v12-engine/engine'
import { NURSERY } from '../../game/missions/gallowmere/places'
import { environments } from '../../look/environments'
import { type Actor, chance, type Film } from '../kit'
import { at, somebody } from '../causeway/stage'
import { thing } from '../wood/stage'

export { at, backToPlay, faceOf, music, people, says, somebody, sound, staged, towards } from '../causeway/stage'
export { breath, held, thing } from '../wood/stage'

export type Rgb = [number, number, number]
type Light = NonNullable<MapEnvironment['lights']>[number]

export const ashkaAt = (film: Film, place: Vec2, degrees: number, bare = true) => somebody(film, 'cinderhart', place, degrees, { bare })
export const omaAt = (film: Film, place: Vec2, degrees: number) => somebody(film, 'glazemother', place, degrees, { bare: true })
/** Always with empty hands: he has never needed anything in them */
export const skarnethAt = (film: Film, place: Vec2, degrees: number) => somebody(film, 'skarneth', place, degrees, { bare: true, owner: 2 })

/** A light of the film's own, which only it has: a face is lit from one side, never from the camera */
export const lamp = (id: number, place: Vec2, height: number, color: Rgb, intensity: number, range = 7): Light =>
	({ id: 9400 + id, ...place, height, color, intensity, range, when: 'always' }) as Light

export const COLD: Rgb = [0.6, 0.74, 1]
export const WHITE: Rgb = [0.94, 0.97, 1]
export const GOLD: Rgb = [1, 0.7, 0.34]

/** The nursery on the night the last furnace went out: nothing burns, and what light there is comes off the snow, through the vents */
export const BLUE = {
	...environments.wood,
	sky: [0.03, 0.04, 0.08],
	light: {
		...environments.wood.light,
		ambient: 0.82,
		ambientColor: [0.4, 0.53, 0.92],
		ground: [0.16, 0.2, 0.32],
		sun: 0.9,
		sunColor: [0.55, 0.7, 1],
		sunAround: 300,
		sunUp: 38
	},
	fog: { color: [0.035, 0.05, 0.1], start: 12, end: 46 },
	weather: undefined
} satisfies MapEnvironment
/** The same room, and the vaults under it, with every furnace lit */
export const WARM = {
	...BLUE,
	sky: [0.1, 0.06, 0.04],
	light: {
		...BLUE.light,
		ambient: 0.5,
		ambientColor: [1, 0.76, 0.5],
		ground: [0.46, 0.28, 0.16],
		sun: 0.45,
		sunColor: [1, 0.74, 0.42]
	},
	fog: { color: [0.16, 0.09, 0.05], start: 18, end: 60 }
} satisfies MapEnvironment
/** Outside, the same night */
export const SNOW = {
	...environments.wood,
	sky: [0.07, 0.09, 0.16],
	light: {
		...environments.wood.light,
		ambient: 0.7,
		ambientColor: [0.4, 0.5, 0.86],
		ground: [0.26, 0.28, 0.38],
		sun: 0.9,
		sunColor: [0.56, 0.68, 1],
		sunAround: 235,
		sunUp: 40
	},
	fog: { color: [0.08, 0.1, 0.18], start: 26, end: 120 },
	weather: { kind: 'snow', amount: 0.45, size: 0.2 }
} satisfies MapEnvironment

const { x: X, z: Z } = NURSERY
/** Beds stand 1.5 apart along both walls: twelve and twelve. (The other sixteen are round the corner) */
export const bedAt = (k: number, north: boolean): Vec2 => at(X - 8.25 + 1.5 * k, Z + (north ? 2.2 : -2.2))
/** How high one lies in such a bed */
export const LIES = 0.42
/** Which bed the girl lies in whom he sits with: the last but two before the oven, on the north side */
export const HERS = 8

/** All who sleep there, each under a blanket. `empty`: whose bed nobody lies in, by its number on the north side */
export async function sleepers(
	film: Film,
	from = 0,
	empty: readonly number[] = []
): Promise<{ children: Actor[]; hers?: Actor; covers: (Actor | undefined)[] }> {
	const beds = [true, false]
		.flatMap((north) => Array.from({ length: 12 }, (_, k) => ({ k, north, place: bedAt(k, north) })))
		.filter(({ k, north }) => !north || !empty.includes(k))
	const children = await Promise.all(
		beds.map(({ k, north, place }) =>
			somebody(film, 'kiln_child_1', at(place.x, place.z + (north ? 0.05 : -0.05)), north ? 180 : 0, {
				scale: 0.86 + chance(k * 3 + (north ? 1 : 2)) * 0.1,
				bare: true
			})
		)
	)
	for (const each of children) each.play(-20, ['Sleep_Back', 'Sleep'], { loop: true, from: each.seed * 7 }).lift(-20, LIES, 0)
	const covers = await Promise.all(beds.map(({ north, place }) => thing(film, 'nursery_blanket_1', place, { yaw: north ? 180 : 0 })))
	if (from > 0) for (const each of [...children, ...covers]) each?.fade(-30, 0, 0).fade(film.world(from), 1, 0)
	return { children, hers: children[beds.findIndex(({ k, north }) => north && k === HERS)], covers }
}
