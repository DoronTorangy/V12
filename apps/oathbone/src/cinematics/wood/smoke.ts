/**
 * Out of the smoke: the ending. First from inside, what she never sees: a sleeping child, a street of fire, an old hand that does not
 * reach far enough. Then outside, where the wagons leave, and those come who lived there
 */
import type { MapDoodad, MapEnvironment, Vec2 } from '@v12-engine/engine'
import { CAMP, HALL, SILK_ROOM, STREET } from '../../game/missions/wood/places'
import { environments } from '../../look/environments'
import { dress, type Actor, type Film, chance, scattered, talk } from '../kit'
import {
	again,
	at,
	carried,
	ENEMY,
	fires,
	growing,
	lampBeside,
	lit,
	mapThings,
	music,
	nameOf,
	people,
	says,
	seen,
	somebody,
	sound,
	staged,
	steps,
	thing,
	towards,
	treesNear
} from './stage'

/** On the road, at the wood's edge: hers towards the wood, theirs out of it */
const HERS = at(CAMP.x - 30, CAMP.z - 3)
const THEIRS = at(HERS.x + 5.2, HERS.z + 0.3)

/** Who comes out of the smoke: most of them never held a needle, and each child walks beside somebody */
const CROWD = ['gloomstitch', 'wood_mother', 'wood_child_1', 'duskneedle', 'wood_elder', 'wood_child_2', 'wood_mother', 'veildancer'] as const

/** Where the bone lies in their hall */
const ALTAR = at(HALL.x, HALL.z + 0.6)

/** The light of what still burns */
const EMBER = { color: [1, 0.38, 0.1] as [number, number, number], flicker: 0.25, when: 'always' as const }

/** In the wood: the fire is on all sides, and lights whoever is there */
const WITHIN = {
	...environments.woodBurning,
	light: { ...environments.woodBurning.light, ambient: 0.7, ambientColor: [0.7, 0.54, 0.6], sun: 1.25, sunAround: 150, sunUp: 30 },
	// (small flakes: a large one before the lens is a pale disc)
	weather: { kind: 'ash', amount: 0.7, size: 0.2 }
} satisfies MapEnvironment
/** On the road: the grey of snow and ash together, and all the red of it behind those who come */
const EDGE = {
	...environments.woodBurning,
	light: {
		...environments.woodBurning.light,
		ambient: 1.02,
		ambientColor: [0.56, 0.57, 0.76],
		ground: [0.4, 0.3, 0.28],
		sun: 1.05,
		sunColor: [1, 0.62, 0.4],
		// (from where it burns: it draws the edges of those who come out of it)
		sunAround: 48,
		sunUp: 24
	},
	fog: { color: [0.27, 0.185, 0.165], start: 9, end: 74 },
	weather: { kind: 'snow', amount: 0.7, size: 0.17 },
	horizon: {
		...environments.woodBurning.horizon,
		sky: { high: [0.12, 0.115, 0.15], low: [0.24, 0.16, 0.15], glow: [0.62, 0.3, 0.18] },
		clouds: { cover: 1.02, lit: [0.2, 0.15, 0.15], shade: [0.075, 0.07, 0.085] }
	}
} satisfies MapEnvironment

export const smoke = staged(83.3, { x: 137, z: 125, radius: 260 }, async (film, cut) => {
	film.set(0, () => cut.env.apply(WITHIN, 0))
	const outside = await inside(film)
	film.set(outside, () => cut.env.apply(EDGE, 0))
	const over = await atTheEdge(film, outside)
	film.seconds = (await digs(film, over)) + 0.2
	film.set(film.seconds - 0.05, () => cut.env.apply(environments.woodBurning, 0))
	await film.warm([0, 7, 14, outside + 1, outside + 8, over + 1])
})

/** A room, a street, a hall. Gives the second at which it is over */
async function inside(film: Film): Promise<number> {
	const { x, z } = SILK_ROOM
	const town = await mapThings('house 1', 'house 2', 'house 3', 'house 4', 'house 5', 'walk 1', 'walk 2', 'walk 3', 'stairs', 'white hall')
	const hall = town.all.find(({ name }) => name === 'white hall')
	film.without(0, film.seconds, town.things)
	/** As it burns, where it is made in steps; else as it is */
	const ruined = town.all.filter((one) => one !== hall).map((like) => again(film, like, `${nameOf(like)}_ruin`))
	const burning = async (like: MapDoodad) => (await again(film, like, `${nameOf(like)}_burning`)) ?? again(film, like)
	const [mother, child, roof, ruin, bone, malcor, fleeing, ...houses] = await Promise.all([
		somebody(film, 'wood_mother', at(x - 5, z - 0.4), 90, { owner: ENEMY, bare: true }),
		somebody(film, 'wood_child_1', at(x + 0.6, z + 1.2), 90, { owner: ENEMY, bare: true }),
		hall && burning(hall),
		hall && thing(film, 'white_hall_ruin', hall, { yaw: 180 }),
		thing(film, 'altar_bone', ALTAR, { yaw: 8, high: 1.6 }),
		somebody(film, 'duskregent', at(HALL.x - 0.4, HALL.z - 5), 0, { owner: ENEMY, bare: true, state: 'scarred' }),
		Promise.all(
			scattered(at((STREET.from.x + STREET.to.x) / 2, STREET.from.z + 2), 14, 2.2, 15, 4).map((place, i) =>
				somebody(film, CROWD[(i * 3 + 1) % CROWD.length], place, 260, { owner: ENEMY, bare: true, state: 'scarred' })
			)
		),
		...town.all.filter((one) => one !== hall).map(burning)
	])
	// (what is left of the street is for the last picture)
	for (const one of await Promise.all(ruined)) one?.fade(0, 0, 0).fade(21, 1, 0)
	for (const one of houses) one?.fade(21, 0, 0).lift(21, -60, 0)
	child.play(0, ['Sleep_Back', 'Sleep', 'Death_A'], { loop: true }).lift(0, 0.42, 0)
	film.grade(0, { exposure: 1.2, contrast: 1.12, saturation: 0.88, vignette: 0.42 })
	dress(film, { until: 21, key: '#ff9a55', rim: '#ff7a38', much: 0.75, air: 'embers' })
	film.fade(0, 1.6, 1, 0)
	lit(film, 1, 6.2, at(x - 1.6, z - 1.2), { high: 2.6, color: '#ffb27a', much: 0.36, range: 6 })
	music(film, 0, 'wood-burns', { crossfade: 1.5 })
	sound(film, 0.2, 'grass-burns', at(x, z + 6), 0.7)

	// light through a wall of silk, too bright, and somebody asleep in it
	fires(
		film,
		[
			[at(x - 4, z + 7), 1.6],
			[at(x + 1, z + 8), 2],
			[at(x + 5, z + 7), 1.7]
		],
		6.4
	)
	film.shot(0, 3.6, { x: x + 0.4, z: z + 1.2, h: 0.9, distance: 5.4, yaw: 8, pitch: 7, lens: 34 }, { to: { distance: 4.4 }, of: [], ease: 'steady' })
	mother.walk(1.2, [at(x - 0.75, z + 1.5)], { speed: 3, clip: 'Running_A' })
	steps(film, mother, 1.2, 3.4, { every: 0.32, volume: 0.35 })
	mother.play(3.5, ['Pick_Up', 'Interact'], { rate: 1.3 })
	child.lift(4.6, 0.7, 0.5).shift(4.6, at(x - 0.1, z + 1.4), 0.5)
	sound(film, 2.4, 'house-cracks', at(x, z + 5), 0.8)
	for (const [time, aside] of [
		[1.4, 1.8],
		[2.9, -1.6],
		[4.3, 0.9]
	])
		film.at(time, () => film.fx('spark-burst', { at: at(x + aside, z + 2.6), offset: [0, 3.4, 0], params: { size: 0.8, color: '#ff8a3a' } }))
	film.shot(
		3.6,
		4.9,
		{ x: x + 0.2, z: z + 1.3, h: 0.95, distance: 3.5, yaw: 322, pitch: 8, lens: 32 },
		{ to: { distance: 2.7 }, of: [], handheld: 0.3 }
	)
	// out, with it on her arm; it has not woken yet
	mother.stand(4.9, at(x - 0.6, z + 0.9), Math.PI + 0.5).walk(4.9, [at(x - 2.2, z - 2.2)], { speed: 2.4, clip: 'Carry_Child_Walk' })
	carried(child, mother, 'Carry_Child_Walk', 4.9, 6.4)
	film.shot(
		4.9,
		6.2,
		{ on: mother, h: mother.eyesAt(0) - 0.3, distance: 3.6, yaw: 12, pitch: 2, lens: 30 },
		{ of: [mother], keep: [child], handheld: 0.4 }
	)

	// the street above the ground is a street of fire. (Heard in the dark first: a fire off the screen does not burn, and needs a second to be one)
	film.fade(5.9, 6.2, 0, 1)
	film.fade(7, 7.5, 1, 0)
	const homes = town.all.filter((one) => one !== hall)
	fires(
		film,
		(await treesNear(at(STREET.from.x + 22, STREET.from.z + 17), 20, 7)).map((place): [Vec2, number] => [place, 2.2]),
		21
	)
	// one of the houses gives way, over their heads
	const gives = 7.7
	const falling = homes.findIndex(({ name }) => name === 'house 2')
	// (as the houses of the game burn, `look/fallen.ts`: each by its own size, no two alike)
	for (const [i, one] of homes.entries())
		film.during(0, i === falling ? gives + 0.35 : 21, () => {
			const walk = /walk|stairs/.test(nameOf(one))
			const burns = film.fx('house-burns', {
				at: { x: one.x, z: one.z },
				params: { ...(walk ? { wide: 5, deep: 2.2, high: 3 } : { wide: 4.4, deep: 3.8, high: 5.4 }), side: i % 2 ? 1 : -1, off: ((i * 7) % 11) / 10 }
			})
			return () => burns?.stop()
		})
	for (const [i, one] of fleeing.entries())
		one.walk(5 + chance(i) * 2, [at(one.place(0).x - 40, one.place(0).z - 2)], { speed: 3.6 + one.seed, clip: 'Running_A' })
	for (const one of fleeing.slice(0, 5)) steps(film, one, 7, 11, { every: 0.3, volume: 0.2 })
	film.shot(
		6.2,
		9.3,
		{ x: STREET.from.x + 18, z: STREET.from.z + 4, h: 2.2, distance: 17, yaw: 69, pitch: 4, lens: 46 },
		{ to: { x: STREET.from.x + 22, distance: 15.4 }, of: [], handheld: 0.25 }
	)
	const remains = await again(film, homes[falling], `${nameOf(homes[falling])}_ruin`)
	remains?.fade(0, 0, 0).fade(gives, 1, 0.25).fade(21, 0, 0)
	houses[falling]?.lift(gives + 0.1, -6, 0.75, 'in').fade(gives + 0.7, 0, 0.15)
	sound(film, gives - 0.5, 'house-cracks', homes[falling], 1)
	sound(film, gives, 'house-falls', homes[falling], 1)
	// (its fire goes down with it, and what it was stands over the street as dust)
	film.at(gives - 0.1, () => {
		const { x: hx, z: hz } = homes[falling]
		film.fx('house-dust', { at: at(hx, hz), params: { wide: 7, deep: 6, high: 7 } })
	})
	film.at(gives + 0.5, () => {
		const { x: hx, z: hz } = homes[falling]
		film.fx('house-dust', { at: at(hx - 1.5, hz - 3), params: { wide: 8, deep: 4, high: 4 } })
		film.fx('dust', { at: at(hx, hz - 2.5), offset: [0, 1, 0], params: { size: 4.5, amount: 40, color: '#8a705c' } })
		for (const high of [0.8, 2.2, 3.8])
			film.fx('spark-burst', { at: at(hx, hz - 1.5), offset: [0, high, 0], params: { size: 2.6, color: '#ff8a3a' } })
		film.cut.shake(0.4)
	})
	lit(film, 9.3, 11, at(STREET.from.x + 13, STREET.from.z + 4.4), { high: 2.2, color: '#ff8a44', much: 0.4 })
	// feet, and somebody whom nobody stops for
	const lies = at(STREET.from.x + 14, STREET.from.z + 2.6)
	const [fallen, ...passing] = await Promise.all([
		somebody(film, 'gloomstitch', lies, 262, { owner: ENEMY, bare: true, state: 'scarred' }),
		...[0, 1, 2].map((i) =>
			somebody(film, CROWD[(i * 2 + 1) % CROWD.length], at(lies.x + 5 + i * 2.1, lies.z + 1.5 + i * 0.5), 265, {
				owner: ENEMY,
				bare: true,
				state: 'scarred'
			})
		)
	])
	for (const one of [fallen, ...passing]) one.fade(0, 0, 0).fade(9.3, 1, 0).fade(11, 0, 0)
	fallen.play(9.3, ['Wounded_Crawl', 'Death_A'], { loop: true, blend: 0 }).shift(11.2, at(lies.x - 0.9, lies.z - 0.1), 1.9, 'steady')
	for (const [i, one] of passing.entries()) one.walk(9.3 - i * 0.15, [at(lies.x - 9, lies.z + 1.3 + i * 0.4)], { speed: 5, clip: 'Running_A' })
	film.shot(
		9.3,
		11,
		{ x: lies.x - 0.4, z: lies.z, h: 0.55, distance: 4.2, yaw: 62, pitch: 4, lens: 36 },
		{ to: { x: lies.x - 0.9 }, of: [], handheld: 0.35, aperture: 3 }
	)
	sound(film, 6.4, 'grass-burns', at(STREET.from.x + 18, STREET.from.z + 6), 1)

	// one bone on an altar, and a hand
	film.grade(11, { exposure: 1.02, saturation: 0.84, vignette: 0.44 }, 0)
	malcor.lift(0, 0.5, 0).walk(10.4, [at(ALTAR.x - 0.38, ALTAR.z - 1.28)], { speed: 1.7 })
	film.shot(
		11,
		13.2,
		// (from the altar: he comes in at the door, and behind him is what burns)
		{ x: HALL.x, z: HALL.z - 3, h: 2.5, distance: 6, yaw: 176, pitch: 2, lens: 42 },
		{ to: { z: HALL.z - 2, h: 2.85, distance: 5.6 }, of: [], handheld: 0.15 }
	)
	// (over his left shoulder, where no sleeve hides it: the bone, and the hand that is laid on it, and stays)
	malcor.play(12.95, ['Touch_Child', 'Interact']).play(14.15, ['Touch_Child', 'Interact'], { from: 1.2, rate: 0.1, blend: 0, then: 'Free_Idle' })
	film.grade(13.2, { exposure: 0.86, saturation: 0.84, vignette: 0.48 }, 0)
	film.grade(15.9, { exposure: 1.02, saturation: 0.84, vignette: 0.44 }, 0)
	film.shot(
		13.2,
		15.9,
		{ x: ALTAR.x, z: ALTAR.z - 0.1, h: 1.85, distance: 1.95, yaw: 62, pitch: 39, lens: 36 },
		{ to: { distance: 1.8 }, of: [], handheld: 0.1 }
	)
	// (the wood before their door burns too)
	fires(
		film,
		(await treesNear(at(HALL.x, HALL.z - 24), 14, 6)).map((place): [Vec2, number] => [place, 2.4]),
		21
	)
	const falls = 16
	// (what is left of the lamps is on the bone)
	const shine = await lampBeside(film, at(ALTAR.x - 0.5, ALTAR.z + 0.4), 2.6, 1.4, 2.6, { when: 'always' })
	shine
		?.lift(0, -60, 0)
		.lift(13.2, 2.5, 0)
		.lift(falls + 0.1, -60, 0)
	sound(film, falls - 0.9, 'great-groans', HALL, 0.5)
	sound(film, falls, 'stone-breaks', HALL, 1)
	sound(film, falls + 0.2, 'house-falls', HALL, 1)
	if (ruin) {
		// (his face is seen from where it lies)
		ruin
			.fade(0, 0, 0)
			.fade(falls + 0.45, 1, 0)
			.fade(18.4, 0, 0)
			.fade(21, 1, 0)
		// (its lamps would still shine if it were only faded)
		roof?.fade(falls + 0.45, 0, 0).lift(falls + 0.45, -60, 0)
	} else roof?.lift(falls, -4.6, 0.7, 'in')
	bone?.lift(falls + 0.5, -1, 0.3)
	malcor
		.lift(falls + 0.3, 0, 0.3)
		.play(falls + 0.1, ['Startled', 'Hit_A'], { then: 'Free_Idle' })
		.shift(falls + 0.65, at(HALL.x - 0.4, HALL.z - 4.4), 0.55)
	film.at(falls + 0.3, () => {
		film.fx('house-dust', { at: HALL })
		film.cut.shake(0.4)
	})
	fires(film, [
		[at(HALL.x - 4.5, HALL.z + 3), 2.2, falls + 0.4],
		[at(HALL.x + 4.5, HALL.z + 3), 2, falls + 0.5]
	])
	film.shot(15.9, 18.4, { x: HALL.x, z: HALL.z - 2, h: 2, distance: 9.6, yaw: 322, pitch: 4, lens: 36 }, { of: [], handheld: 0.5 })
	// (what his hand has brought back: nothing)
	malcor.play(18.3, ['Chains_Off', 'Free_Idle'], { from: 0.7, blend: 0, then: 'Free_Idle' })
	seen(film, 18.4, 21, malcor, HALL, { near: 'breast', aside: 26, pitch: 3, push: 0.86 })
	sound(film, 19, 'heartbeat', HALL, 0.5)
	film.fade(20.2, 21, 0, 1)
	for (const one of [malcor, mother, child, ...fleeing]) one.fade(21, 0, 0)
	return 21
}

/** Snow and ash together; the last wagon; and out of the smoke, without a sound, everybody. Gives the second at which the wagons are gone */
async function atTheEdge(film: Film, from: number): Promise<number> {
	const crowd: Vec2[] = Array.from({ length: 54 }, (_, i) =>
		at(HERS.x + 22 + Math.floor(i / 6) * 2.1 + chance(i) * 1.1, HERS.z - 4.4 + (i % 6) * 1.75 + chance(i + 90) * 0.9)
	)
	const [lost, ashka, fusewick, guards, sylie, malcor, wagon, ahead, burnt] = await Promise.all([
		somebody(film, 'wood_child_2', at(HERS.x + 20, HERS.z + 6), 270, { owner: ENEMY, bare: true, state: 'scarred' }),
		somebody(film, 'cinderhart', HERS, 90, { bare: true }),
		somebody(film, 'fusewick', at(HERS.x - 1.8, HERS.z - 2), 80),
		people(film, 'shardrunner', [at(HERS.x - 2.6, HERS.z + 2.6), at(HERS.x - 3.8, HERS.z + 0.9), at(HERS.x - 3.4, HERS.z - 3.6)], 85),
		somebody(film, 'palewing', at(HERS.x + 20, THEIRS.z), 270, { owner: ENEMY, bare: true, state: 'scarred' }),
		somebody(film, 'duskregent', at(HERS.x + 21.6, THEIRS.z - 1.7), 270, { owner: ENEMY, bare: true, state: 'scarred' }),
		thing(film, 'timber_wagon', at(HERS.x + 9, HERS.z + 3), { yaw: 180 }),
		thing(film, 'timber_wagon', at(HERS.x - 4, HERS.z + 3.2), { yaw: 184 }),
		Promise.all(
			crowd.map((place, i) =>
				somebody(film, CROWD[(i + Math.floor(i / 6) * 2) % CROWD.length], place, 270, {
					owner: ENEMY,
					bare: true,
					state: 'scarred'
				})
			)
		)
	])
	fires(
		film,
		(await treesNear(at(CAMP.x + 8, CAMP.z + 4), 26, 8, 5)).map((place): [Vec2, number, number] => [place, 2.4, from])
	)
	film.grade(from, { exposure: 1.3, contrast: 1.12, saturation: 0.8, vignette: 0.42 }, 0)
	film.fade(from, from + 1, 1, 0)
	sound(film, from, 'squall', undefined, 0.8)
	sound(film, from + 1, 'grass-burns', at(HERS.x + 24, HERS.z), 0.5)
	// (out here there is only the storm: whoever comes out of the smoke comes without a sound)
	music(film, from - 0.6, null, { crossfade: 1.5 })
	for (const [one, far] of [
		[wagon, 30],
		[ahead, 34]
	] as const)
		one?.play(from, 'roll', { loop: true }).shift(from, at(one.place(0).x - far, HERS.z + 2.4), far / 1.9, 'steady')
	// what they come out of: it lies over the road, and goes with the wind
	film.during(from, film.seconds, () => {
		const all = [-6, -1, 4, 9].map((aside, i) =>
			film.fx('smoke', { at: at(HERS.x + 17 + (i % 2) * 3, HERS.z + aside), params: { size: 2.6, darkness: 0.8, rate: 7, color: '#5c4a44' } })
		)
		return () => all.forEach((one) => one?.stop())
	})
	guards[0].play(from, 'Free_Idle', { loop: true })
	film.shot(
		from,
		from + 4.2,
		{ x: HERS.x + 2, z: HERS.z + 1.6, h: 1.1, distance: 11.5, yaw: 78, pitch: 2, lens: 38 },
		{ to: { distance: 10.2 }, of: [], ease: 'steady', handheld: 0.1 }
	)

	// nothing but smoke; then not only smoke
	const comes = from + 4.2
	const stands = sylie.stand(comes, at(THEIRS.x + 10, THEIRS.z), -Math.PI / 2).walk(comes, [THEIRS], { speed: 1.8, clip: 'Walking_A' })
	malcor
		.stand(comes, at(THEIRS.x + 11.4, THEIRS.z - 1.7), -Math.PI / 2)
		.walk(comes, [at(THEIRS.x + 2.6, THEIRS.z - 1.7)], { speed: 1.6, clip: 'Tired_Walk' })
	for (const one of [sylie, malcor]) one.fade(from, 0, 0).fade(comes + 1.5, 1, 1.3)
	// one of them has somebody in her arms who will not walk again
	const bears = burnt.find(({ type }) => type === 'wood_mother')!
	for (const [i, one] of burnt.entries()) {
		if (one === bears) continue
		const { x, z } = one.place(0)
		const rests = at(x - 15.4 + chance(i + 7), z)
		const [walk, speed, stay] = goesAs(one.type, i)
		const begins = comes + Math.floor(i / 6) * 0.35
		// (nearer than they would be by their feet: they are there when the smoke lets them be seen)
		one.stand(from, at(rests.x + speed * (6 + one.seed * 2), z), -Math.PI / 2).fade(from, 0, 0)
		one.fade(begins + 1.8 + one.seed, 1, 1.4).walk(begins, [rests], { speed, clip: walk, then: stay })
	}
	const halts = bears
		.stand(from, at(THEIRS.x + 11, THEIRS.z + 1.9), -Math.PI / 2)
		.walk(comes, [at(THEIRS.x + 1.5, THEIRS.z + 1.9)], { speed: 1.3, clip: 'Carry_Arms_Walk', then: 'Carry_Arms' })
	film.plan(() => {
		carried(lost, bears, 'Carry_Arms_Walk', comes, halts + 0.2)
		lost.play(halts, 'Carried_Arms', { loop: true })
	})
	for (const one of [bears, lost]) one.fade(from, 0, 0).fade(comes + 1.8, 1, 1.4)
	film.shot(
		comes,
		stands + 0.2,
		{ x: HERS.x + 9, z: HERS.z + 0.2, h: 1.5, distance: 9.6, yaw: 86, pitch: 0, lens: 32 },
		{ to: { distance: 8.8 }, of: [], ease: 'steady', aperture: 5.6 }
	)
	film.without(comes, stands + 0.2, await growing(at(HERS.x + 5, HERS.z), 7))
	sound(film, comes + 1, 'heartbeat', undefined, 0.45)
	seen(film, stands + 0.2, stands + 2.4, sylie, ashka, { aside: 20, keep: burnt })
	ashka.face(from + 8, THEIRS, 0.5)

	const [who, did, day, know, ask, kind, enough, no, take] = talk(film, stands + 1.4, [
		says(sylie, 'wood.smoke.sylie.who', { to: ashka, gesture: false }),
		says(ashka, 'wood.smoke.ashka.did', { to: sylie, gesture: 'ownBreast', after: 0.7 }),
		says(sylie, 'wood.smoke.sylie.day', { to: ashka, gesture: false, after: 0.9 }),
		says(ashka, 'wood.smoke.ashka.know', { to: sylie, gesture: 'lookDown', after: 1.2 }),
		says(sylie, 'wood.smoke.sylie.ask', { to: ashka, gesture: 'point', after: 0.5 }),
		says(ashka, 'wood.smoke.ashka.kind', { to: sylie, gesture: 'shakeHead', after: 0.4 }),
		says(malcor, 'wood.smoke.malcor.enough', { to: sylie, gesture: 'stop', after: 0.5 }),
		says(sylie, 'wood.smoke.sylie.no', { to: malcor, gesture: 'shakeHead', after: 0.5 }),
		says(sylie, 'wood.smoke.sylie.take', { to: ashka, gesture: false, after: 0.8 })
	])
	seen(film, stands + 2.4, did[0] + 2.7, ashka, sylie, { near: 'breast', aside: -22, keep: guards })
	// (they have heard who it was)
	const arms = at(THEIRS.x + 1.5, THEIRS.z + 1.9)
	film.shot(
		did[0] + 2.7,
		did[1] + 0.4,
		{ ...arms, h: 1.4, distance: 4.2, yaw: 116, pitch: 3, lens: 28 },
		{ of: [bears], keep: [lost, ...burnt], to: { distance: 4 }, ease: 'steady', aperture: 2.4 }
	)
	seen(film, did[1] + 0.4, day[1] + 0.5, sylie, ashka, { aside: 20, turns: false, keep: burnt })
	seen(film, day[1] + 0.5, know[1] + 0.2, ashka, sylie, { near: 'eyes', aside: -20, keep: guards, push: 0.88 })
	// all of them, and not one says a word; an old one's knees give
	const a = ask[0]
	const old = burnt.filter(({ type }) => type === 'wood_elder')[1] ?? burnt[4]
	old.stand(a - 0.4, at(THEIRS.x + 2.8, THEIRS.z + 2.2), -1.3).play(a - 0.3, ['Collapse', 'Kneel_Down'], { rate: 1.2, then: 'Collapsed' })
	sound(film, a + 1, 'knee', THEIRS, 0.6)
	film.shot(
		know[1] + 0.2,
		a + 2.9,
		{ x: THEIRS.x + 3.7, z: THEIRS.z + 0.7, h: 1.15, distance: 5.6, yaw: 138, pitch: 4, lens: 36 },
		{ of: [old], keep: burnt, to: { distance: 4.8 }, ease: 'steady', aperture: 4 }
	)
	seen(film, a + 2.9, ask[1] + 0.2, sylie, ashka, { near: 'breast', aside: 24, turns: false, keep: burnt, pitch: -3 })
	guards[1].acting.gesture(ask[1], ask[1] + 3, 'lookDown', 1)
	seen(film, ask[1] + 0.2, kind[1] + 0.2, ashka, sylie, { near: 'breast', aside: -24, keep: guards })
	malcor.walk(kind[0] + 0.4, [at(THEIRS.x + 1.5, THEIRS.z - 1.5)], { speed: 0.9, clip: 'Tired_Walk' })
	seen(film, kind[1] + 0.2, enough[1] + 0.2, malcor, sylie, { near: 'breast', aside: 20, keep: burnt })
	const nn = no[0]
	seen(film, enough[1] + 0.2, nn + 2.7, sylie, malcor, { aside: -26, turns: false, keep: burnt })
	seen(film, nn + 2.7, no[1] + 0.4, ashka, sylie, { near: 'face', aside: -30, keep: guards, turns: false })
	// (she has not wiped it off, and she does not)
	seen(film, no[1] + 0.4, take[1] - 0.6, sylie, ashka, { near: 'eyes', aside: 18, keep: burnt, push: 0.84 })
	seen(film, take[1] - 0.6, take[1] + 1, ashka, sylie, { near: 'eyes', aside: -18, keep: guards, turns: false })
	void who

	// the wagons go
	const goes = take[1] + 1
	music(film, goes - 1, 'loss', { crossfade: 1, volume: 0.8 })
	for (const one of [ashka, fusewick, ...guards] as Actor[]) {
		one.walk(goes + 0.4 + one.seed, [at(HERS.x - 26, one.place(0).z)], { speed: 1.5, clip: 'Walking_A' })
		steps(film, one, goes + 0.4, goes + 4, { every: 0.75, volume: 0.25 })
	}
	film.shot(
		goes,
		goes + 4.6,
		{ x: HERS.x - 1, z: HERS.z, h: 1.7, distance: 11, yaw: 268, pitch: 3, lens: 36 },
		{ to: { distance: 12 }, of: [], keep: burnt, ease: 'steady' }
	)
	film.fade(goes + 3.8, goes + 4.6, 0, 1)
	// (the night's own lamps: a warm one from the wagons, and behind everybody what burns)
	dress(film, { from, until: goes + 4.6, key: '#d8c4bc', rim: '#ff6a2c', much: 0.95, rimMuch: 1.1, air: 'ash' })
	return goes + 4.6
}

/** How one of those who come goes, how fast, and how they stand there then: a mother bent over what she has saved, an old one who drags a foot */
function goesAs(type: string | undefined, i: number): readonly [walk: string, speed: number, stay: string] {
	if (type === 'wood_mother') return i % 3 ? ['Refugee_Walk_1', 1.05, 'Shiver'] : ['Refugee_Walk_3', 0.75, 'Free_Idle']
	if (type === 'wood_elder') return ['Refugee_Walk_3', 0.7, 'Free_Idle']
	if (type?.startsWith('wood_child')) return ['Walking_A', 1.1, i % 2 ? 'Shiver' : 'Cry']
	return i % 3 ? ['Walking_A', 1.35, 'Idle_A'] : ['Wounded_Stagger', 0.8, 'Wounded_Stand']
}

/** In the ashes of the hall, alone. He does not find it */
async function digs(film: Film, from: number): Promise<number> {
	const place = at(HALL.x + 0.4, HALL.z - 3)
	const [malcor, left, right] = await Promise.all([
		somebody(film, 'duskregent', place, 200, { owner: ENEMY, bare: true, state: 'scarred' }),
		// (what still burns about him: the edge of him, close, so that the floor stays dark)
		lampBeside(film, at(place.x - 1.5, place.z), 2.2, 2.4, 2.6, EMBER),
		lampBeside(film, at(place.x + 1.5, place.z + 0.3), 2.2, 2.4, 2.6, EMBER),
		thing(film, 'ash_stump', at(HALL.x + 4, HALL.z + 1)),
		thing(film, 'great_old_2', at(HALL.x - 7, HALL.z + 7), { tint: [0.13, 0.115, 0.11] })
	])
	for (const lamp of [left, right]) lamp?.lift(0, -60, 0).lift(from, 2.2, 0)
	fires(film, [
		[at(HALL.x - 2.6, HALL.z + 4), 1.3, from],
		[at(HALL.x + 1.4, HALL.z + 5.4), 1.1, from]
	])
	malcor
		.fade(0, 0, 0)
		.fade(from - 0.1, 1, 0)
		.play(0, ['Dig_Hands', 'Kneel_Idle', 'Interact'], { loop: true })
	film.set(from, () =>
		film.cut.env.apply(
			{ ...environments.woodBurning, fog: { color: [0.34, 0.3, 0.3], start: 12, end: 90 }, weather: { kind: 'snow', amount: 0.9, size: 0.2 } },
			0
		)
	)
	film.grade(from, { exposure: 0.98, contrast: 1.12, saturation: 0.7, vignette: 0.46 }, 0)
	film.fade(from, from + 0.8, 1, 0)
	dress(film, { from, key: '#c9ccda', rim: '#ff7434', much: 0.6, rimMuch: 1.3, air: 'ash' })
	// his hands; the ash that comes up with them; nothing under it
	const before = at(place.x + Math.sin(towards(200)) * 0.95, place.z + Math.cos(towards(200)) * 0.95)
	for (let time = from + 0.2; time < from + 7.2; time += 0.9) {
		film.at(time, () => film.fx('dust', { at: before, offset: [0, 0.35, 0], params: { size: 0.34, amount: 7, color: '#5e5855' } }))
		sound(film, time, 'duel-step', before, 0.4)
	}
	lit(film, from, from + 2.5, at(before.x - 1.4, before.z - 0.8), { high: 1.7, color: '#c9ccda', much: 0.2 })
	film.shot(
		from,
		from + 2.5,
		{ ...before, h: 0.5, distance: 3.3, yaw: 14, pitch: 15, lens: 32 },
		{ of: [], to: { distance: 2.7 }, ease: 'steady', aperture: 2.2 }
	)
	seen(film, from + 2.5, from + 5, malcor, before, { near: 'breast', aside: 30, pitch: 0, rise: -1, turns: false })
	// and then he stops
	malcor.play(from + 7.2, ['Kneel_Idle', 'Dig_Hands'], { loop: true, blend: 0.7 })
	film.shot(
		from + 5,
		from + 9.5,
		{ ...place, h: 1.2, distance: 8.6, yaw: 350, pitch: 12, lens: 38 },
		{ of: [malcor], to: { distance: 13.5, pitch: 19 }, ease: 'steady' }
	)
	film.fade(from + 7.9, from + 9.5, 0, 1)
	return from + 9.5
}
