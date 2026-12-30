/**
 * What the war leaves on the field, year by year: stakes and palisades at the hill's foot, the banner of whoever holds it, carts and
 * engines where they broke down, and graves. First a row of ten where somebody had the time; at the end they are everywhere, and
 * one for each of those we saw fall, where they fell. Each thing is there from the year it came in, and stays
 */
import type { Vec2 } from '@v12-engine/engine'
import { type Actor, chance, type Film } from '../kit'
import { between, scenery } from './cast'
import { DUEL, FIELD, HILL, out, ROUND, STONE, TREE } from './places'
import { type Fallen, YEARS, yearSpan } from './years'
import { WIPES } from './times'

interface Thing {
	model: string
	at: Vec2
	yaw?: number
	scale?: number
}
const thing = (model: string, lies: number, far: number, yaw = 0, scale = 1): Thing => ({ model, at: out(HILL, lies, far), yaw, scale })
/** Where nothing is put down: in the camera's way round the hill (but what is lower than a man), by the stone, and where the two fight at the end */
const free = (place: Vec2, tall: boolean) => {
	const fromHill = Math.hypot(place.x - HILL.x, place.z - HILL.z)
	// (it goes in toward the hill on the side away from the field: `goneIn`)
	if (tall && Math.abs(fromHill - ROUND) < (place.z > HILL.z ? 6.5 : 3.2)) return false
	return (
		Math.hypot(place.x - STONE.x, place.z - STONE.z) > 5 &&
		Math.hypot(place.x - DUEL.x, place.z - DUEL.z) > (tall ? 13 : 3) &&
		Math.hypot(place.x - TREE.x, place.z - TREE.z) > 2.5
	)
}
/** Graves in rows, as somebody dug them who still had the time: so many, from a place, along a heading */
function graveRows(from: Vec2, count: number, degrees: number, seed: number): Thing[] {
	return Array.from({ length: count }, (_, i) => {
		const [row, place] = [Math.floor(i / 6), i % 6]
		const along = out(from, degrees, place * 2.3 + (row % 2) * 1.1 + (chance(seed + i * 3) - 0.5) * 0.5)
		return {
			model: `grave_${1 + ((i + seed) % 3)}`,
			at: out(along, degrees + 90, row * 2.9 + (chance(seed + i * 5) - 0.5) * 0.4),
			yaw: ((degrees + 90) * Math.PI) / 180 + (chance(seed + i) - 0.5) * 0.5
		}
	}).filter((each) => free(each.at, false))
}
/** Graves anyhow, as they are dug when there are too many: so many, within a distance of a place */
function graves(count: number, middle: Vec2, within: number, seed: number): Thing[] {
	return Array.from({ length: count }, (_, i) => ({
		model: `grave_${1 + ((i + seed) % 3)}`,
		at: out(middle, chance(seed * 13 + i * 7) * 360, 2 + chance(seed * 5 + i * 11) * within),
		yaw: chance(seed + i * 17) * 6.3
	})).filter((each) => free(each.at, false))
}

const BANNER = { salt: 'banner_salt', kiln: 'banner_kiln', wind: 'banner_wind' } as const
/** What each year brings: `thing(model, where round the hill, how far from its middle, turned, how large)` */
const BROUGHT: Thing[][] = [
	// winter: the first stakes at the hill's foot, and the first row of graves, for the thirty
	[
		...[150, 172, 194, 216, 238].map((lies, i) => thing('palisade', lies, 13.6, ((lies + 90) * Math.PI) / 180 + (i - 2) * 0.05)),
		...[161, 205, 228].map((lies) => thing('spikes', lies, 16.4, ((lies + 90) * Math.PI) / 180)),
		thing('arrows_1', 186, 19, 0.4),
		thing('arrows_2', 168, 22, 2.2),
		thing('arrows_1', 214, 21, 1.2),
		...graveRows(out(FIELD, 100, 15), 12, 20, 1)
	],
	// summer: engines, and what burnt
	[
		thing('burnt_cart', 141, 20.5, 0.9),
		thing('cart_wheel', 146, 23, 0.3),
		thing('siege_wreck_2', 199, 24.6, 2.4),
		thing('siege_ladder', 178, 12.6, 3.1),
		thing('stakes_1', 158, 25.6, 2.7),
		thing('stakes_1', 226, 24.8, 3.9),
		thing('fallen_arms_1', 190, 17.5, 0.7),
		thing('fallen_arms_2', 170, 15.2, 2.6),
		thing('fallen_arms_3', 212, 18.4, 1.3),
		thing('palisade_broken', 250, 14, 5.9),
		thing('palisade_broken', 128, 14.2, 3.8),
		...graveRows(out(FIELD, 262, 9), 12, 350, 2),
		...graves(8, out(HILL, 300, 24), 7, 3)
	],
	// the autumn night: iron baskets for their fires, a gallows, more of everything
	[
		thing('gallows_1', 133, 26.5, 4.1),
		thing('siege_wreck_1', 242, 25.5, 1.1),
		thing('old_bones_1', 183, 21.8, 0.3),
		thing('bones_1', 205, 15.4, 1.1),
		thing('bones_2', 160, 18.8, 4.2),
		thing('spikes', 139, 16.8, 3.9),
		thing('spikes', 247, 17.2, 5.9),
		...graveRows(out(HILL, 62, 20), 18, 150, 4),
		...graves(10, out(HILL, 8, 25), 8, 5),
		// (and mounds over the old rows, armour the grass has gone through: they fight on top of them)
		thing('burial_mound_2', 112, 27.5, 0.6),
		thing('burial_mound_2', 266, 25, 2.9),
		thing('grave_row_1', 176, 27, 3.2),
		thing('grave_row_3', 204, 27.4, 3.5),
		thing('grave_row_2', 152, 22.6, 2.7),
		thing('old_armour_1', 192, 20.4, 0.9),
		thing('old_armour_2', 221, 16.6, 2.2),
		thing('old_armour_3', 166, 26.4, 4.4),
		thing('banner_fallen_salt', 181, 15.5, 0.6),
		thing('banner_fallen_wind', 233, 21.5, 2.3),
		thing('mass_grave', 96, 23.5, 1.2),
		...graves(14, FIELD, 15, 6),
		...graves(8, out(HILL, 330, 23), 8, 7)
	],
	// the last years: nobody digs rows any more
	[
		thing('stakes_2', 187, 24.6, 3.3),
		thing('stakes_2', 146, 17.6, 2.4),
		thing('dead_horse', 170, 20.6, 1.9),
		thing('standard_torn_1', 209, 13.2, 0.3),
		thing('standard_torn_2', 162, 13, 5.8),
		thing('banner_fallen_kiln', 197, 22.2, 4.1),
		thing('crows_1', 173, 21.5, 2),
		thing('crows_3', 190, 18.9, 0.5),
		thing('crows_2', 148, 21.6, 1),
		...graves(16, FIELD, 17, 8),
		...graves(10, out(HILL, 270, 22), 9, 9),
		...graves(8, out(HILL, 45, 25), 9, 10)
	]
]
/** What is taller than a man, and so stays out of the camera's way */
const TALL = /palisade|stakes|gallows|siege|banner|standard|spikes|cart$/

export async function debris(film: Film, fallen: readonly Fallen[]): Promise<void> {
	const w = (second: number) => film.world(second)
	const put = async ({ model, at, yaw = 0, scale = 1 }: Thing, from: number, until?: number): Promise<Actor | undefined> =>
		free(at, TALL.test(model))
			? between(await film.thing(scenery(model, scale), { at, facing: yaw }), w(from), until === undefined ? undefined : w(until))
			: undefined
	const banner = out(TREE, 150, 3.1)
	const stones = await Promise.all([
		...BROUGHT.flatMap((things, year) => things.map((each) => put(each, WIPES[year]))),
		// the banner of whoever holds the hill, by the oak: another every year
		...YEARS.map(({ holds }, year) => put({ model: BANNER[holds], at: banner, yaw: 0.4 + year }, ...yearSpan(year))),
		// and a grave for each we saw fall, the year after
		...fallen.map(({ year }, i) =>
			film
				.thing(scenery(`grave_${1 + (i % 3)}`), { at: FIELD, facing: chance(i * 3 + 1) * 6.3 })
				.then((grave) => between(grave, w(yearSpan(year)[1])))
		)
	])
	// under the two who are left: standing water that shows the sky, churned mud, the ruts of the last carts, a dead ox nobody ate
	const WET: [model: string, lies: number, far: number, turned: number, scale: number][] = [
		['puddle_1', 40, 2.4, 0.4, 1.5],
		['puddle_2', 200, 3.2, 2.1, 1.7],
		['puddle_1', 300, 5.5, 4, 1.3],
		['puddle_2', 110, 6.5, 1.2, 1.4],
		['mud_1', 150, 1.5, 0.8, 1.6],
		['mud_1', 330, 4, 3.3, 1.4],
		['wheel_tracks_1', 250, 7, 1.9, 1.3],
		['blood_1', 285, 2.6, 0.5, 0.8],
		['dead_ox', 165, 12, 2.6, 1]
	]
	await Promise.all(
		WET.map(([model, lies, far, turned, scale]) =>
			film.thing(scenery(model, scale), { at: out(DUEL, lies, far), facing: turned }).then((each) => between(each, w(WIPES[3])))
		)
	)
	const own = stones.slice(-fallen.length)
	// (where each of them lies is known only once the fights are worked out)
	film.plan(() =>
		fallen.forEach(({ who, year }, i) => {
			const lies = who.place(w(yearSpan(year)[1] - 0.2))
			own[i]?.stand(w(yearSpan(year)[1]), free(lies, false) ? lies : out(lies, 200, 5.5))
		})
	)
}
