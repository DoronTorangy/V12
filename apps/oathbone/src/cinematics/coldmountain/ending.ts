/**
 * The end, two minutes and twelve seconds. A mask falls in the snow. Ashka takes the heart back out of the fire, cracked. It goes home, and
 * the borders hold, though not where they were. The kilns walk down to a warm bay: this year. Vaela answers him. The mask is gone
 */
import type { Cinematic } from '@v12-engine/client'
import type { MapEnvironment, Vec2 } from '@v12-engine/engine'
import { ENEMY } from '../../ids'
import { type Actor, blow, chance, type Film, scattered, sound, title } from '../kit'
import { along, carried, close, filmed, kilnlight, model, MOUTH, says, SHELF, someone, thing } from './stage'

const NORTH = 0
const SOUTH = Math.PI
/** Where his mask lies */
const LIES: Vec2 = { x: 112.6, z: 180.4 }
/** The Meetstone, home again: on the white of the lake, for want of the whole Oathbone */
const STONE: Vec2 = { x: 58, z: 99 }
/** The road the kilns come down, through Ashfoot */
const ROAD: Vec2[] = [
	{ x: 111, z: 119 },
	{ x: 107, z: 111 },
	{ x: 111, z: 100 },
	{ x: 112.4, z: 86 }
]
/** South of the lamp (`scripts/maps/coldmountain/bay.ts`) */
const BAY: Vec2 = { x: 203, z: 15 }
/** Where the two of them sit it out */
const LEDGE: Vec2 = { x: SHELF.x - 3, z: SHELF.z - 9 }

const S = { falls: 0, heart: 15, stone: 38, road: 68, bay: 82, two: 95, last: 114, over: 132 }

const DAWN = {
	sky: [0.95, 0.78, 0.68] as [number, number, number],
	light: {
		ambient: 1.05,
		ambientColor: [0.8, 0.78, 0.94] as [number, number, number],
		ground: [0.62, 0.5, 0.46] as [number, number, number],
		sun: 1.35,
		sunColor: [1, 0.8, 0.58] as [number, number, number],
		sunAround: 120,
		sunUp: 22
	},
	fog: { color: [0.96, 0.82, 0.74] as [number, number, number], start: 40, end: 640 },
	weather: { kind: 'snow' as const, amount: 0.1, size: 0.5 }
}
/** What stands behind the mountain, as the map has it, with the smoke gone out of it */
const MORNING: MapEnvironment['horizon'] = {
	sky: { high: [0.36, 0.42, 0.66], low: [0.98, 0.78, 0.66], glow: [1, 0.7, 0.42] },
	clouds: { cover: 0.5, lit: [1, 0.84, 0.72], shade: [0.5, 0.48, 0.64] },
	land: 'mountains'
}
/** The bay's own light: the first noon of the film, and the campaign's last */
const BRIGHT: Partial<MapEnvironment> = {
	sky: [0.6, 0.78, 0.92],
	light: { ambient: 1.1, ambientColor: [0.78, 0.86, 1], ground: [0.72, 0.62, 0.46], sun: 1.7, sunColor: [1, 0.93, 0.76], sunAround: 130, sunUp: 44 },
	fog: { color: [0.78, 0.88, 0.94], start: 60, end: 900 },
	weather: { kind: 'snow', amount: 0 },
	horizon: {
		sky: { high: [0.2, 0.46, 0.82], low: [0.78, 0.88, 0.92], glow: [1, 0.86, 0.6] },
		clouds: { cover: 0.36, lit: [1, 0.98, 0.94], shade: [0.6, 0.68, 0.84] },
		sea: 1,
		land: 'coast'
	}
}

/** He goes down on his knees as he did everything: for whoever is looking. Then there is a mask, and moths */
function falls(film: Film, malcor: Actor, lying: Actor | undefined): void {
	const { cut } = film
	malcor.play(0.6, 'Death_A', { rate: 0.62 }).fade(7.6, 0, 1.6)
	film.shot(0, 4.6, { on: malcor, h: 2.75, distance: 9, yaw: 24, pitch: 2, lens: 32 }, { to: { distance: 7.5, h: 1.62 }, aperture: 2.4 })
	for (const at of [4.8, 5.6, 6.4, 7.2])
		film.at(at, () => cut.fx('moths', { at: LIES, offset: [0, 0.6, 0], params: { radius: 1.4, rate: 9, height: 0.9 } }))
	film.at(6.4, () => cut.fx('veil-dust', { at: LIES, offset: [0, 0.5, 0], scale: 2 }))
	lying?.fade(6.2, 1, 0.4)
	sound(film, 6.2, 'snowflake')
	film.shot(4.6, 15, { ...LIES, h: 0.25, distance: 4.6, yaw: 338, pitch: 14, lens: 26 }, { to: { distance: 3.2 }, aperture: 1.8, ease: 'out' })
}

/** The heart out of the fire, with a crack in it; and the fire without it */
function givesBack(film: Film, ashka: Actor, orsen: Actor, aside: Actor[], heart: Actor | undefined): void {
	for (const [i, each] of aside.entries()) each.stand(S.heart - 1, { x: 107 - (i % 2) * 2.6, z: 183 + i * 2.1 }, 0.6)
	ashka.stand(S.heart - 1, { x: 112, z: 193.5 }, NORTH)
	orsen.stand(S.heart - 1, { x: 115.5, z: 180.5 }, -0.55)
	film.shot(
		S.heart,
		S.heart + 9.4,
		{ x: 112, z: 195, h: 1.3, distance: 13.5, yaw: 338, pitch: 4, lens: 36 },
		{ to: { distance: 10.5 }, ease: 'steady' }
	)
	const out = S.heart + 3
	ashka.play(out - 0.8, 'Melee_2H_Attack_Slice', { rate: 0.5, then: 'Idle_A' })
	heart
		?.stand(0, { x: MOUTH.x, z: MOUTH.z + 1 })
		.lift(0, 5, 0)
		.fade(out - 0.2, 1, 0.1)
		.shift(out + 1.2, { x: 112, z: 194.1 }, 1.4, 'soft')
		.lift(out + 1.2, 1.9, 1.4)
	film.at(out + 1.2, () => {
		blow(film, { x: 112, z: 194.1, h: 1.6 }, { effects: ['spark-burst', 'essence'], sound: 'heart-comes-out', shake: 0.3 })
	})
	kilnlight(film, out + 1.4, 1, 0.25, 5)
	film.grade(out + 6, { saturation: 0.86, exposure: 0.95 }, 4)
	const back = ashka.walk(S.heart + 9, [{ x: 112.6, z: 185.2 }], { speed: 1.25 })
	carried(heart, ashka, out + 1.3, back + 6)
	close(film, S.heart + 9.4, S.heart + 14.5, ashka, { aside: 16, distance: 5.6, to: 4.8 }, { handheld: 0.06 })
	says(film, S.heart + 11.4, 'cinderhart', 'ending.ashka', 2.8)
	// the children look at him too
	film.shot(S.heart + 14.5, S.heart + 18.5, { x: 95.5, z: 190.4, h: 1.3, distance: 6.6, yaw: 336, pitch: 4, lens: 28 }, { aperture: 1.9 })
	close(film, S.heart + 18.5, S.stone, orsen, { aside: -26, distance: 4.8, to: 4.4 })
	says(film, S.heart + 18.9, 'tidesworn', 'ending.orsen', 3)
}

/** Home. The four of them, one each side; the borders come up out of it, and settle where nobody had them */
function home(film: Film, stone: Actor | undefined, ring: Actor[], heart: Actor | undefined, four: Actor[]): void {
	const { cut } = film
	const [orsen, ashka] = four
	stone?.fade(S.stone - 0.5, 1, 0)
	for (const each of ring) each.fade(S.stone - 0.5, 1, 0)
	const SIDES = [225, 45, 135, 315].map((degrees) => (degrees * Math.PI) / 180)
	const out = (angle: number, far: number): Vec2 => ({ x: STONE.x + Math.sin(angle) * far, z: STONE.z + Math.cos(angle) * far })
	for (const [i, each] of four.entries()) {
		each.stand(S.stone - 0.5, out(SIDES[i], 6.4), SIDES[i] + Math.PI)
		each.walk(S.stone + 0.6, [out(SIDES[i], 4)], { speed: 1 })
	}
	const lays = S.stone + 8
	carried(heart, ashka, S.stone - 0.4, lays - 1)
	heart?.shift(lays, { x: STONE.x + 0.2, z: STONE.z + 0.2 }, 1, 'soft').lift(lays, 2.2, 1)
	film.set(S.stone, () => cut.env.apply({ ...DAWN, horizon: MORNING }, 0))
	film.set(S.stone, () => cut.audio.music('last-dawn', { crossfade: 2.5 }))
	film.fade(S.stone - 0.8, S.stone, 0, 1)
	film.fade(S.stone + 0.2, S.stone + 1.6, 1, 0)
	film.grade(S.stone, { saturation: 1.05, exposure: 1.04, bloom: 0.5, vignette: 0.24, tintAmount: 0.05 }, 0.1)
	film.shot(S.stone, S.stone + 6, { ...STONE, h: 2.6, distance: 17, yaw: 43, pitch: 9, lens: 36 }, { to: { distance: 13, yaw: 47 }, ease: 'steady' })
	film.shot(
		S.stone + 6,
		S.stone + 11,
		{ ...STONE, h: 2.7, distance: 11.5, yaw: 92, pitch: 5, lens: 32 },
		{ to: { distance: 9.8, yaw: 86 }, aperture: 3 }
	)
	film.at(lays, () =>
		blow(film, { ...STONE, h: 2.2 }, { effects: ['shockwave', 'sunburst'], scale: 1.4, sound: 'time-returns', shake: 0.4, flash: 0.35 })
	)

	// each border in its people's colour; the light runs out along the old line, stops, and swings over to a new one
	const COLORS = ['#58d0e0', '#ff7a3a', '#ffd36a', '#b48cff']
	const BETWEEN = [0, 90, 180, 270].map((degrees) => (degrees * Math.PI) / 180)
	for (const [i, angle] of BETWEEN.entries()) {
		const params = { color: COLORS[i], size: 1.1 }
		along(film, lays + 0.6, 2.2, out(angle, 3), out(angle, 26), 12, 'glow', { h: 0.3, scale: 1.1, params })
		along(film, lays + 5.4, 2.6, out(angle + 0.42, 3), out(angle + 0.3, 30), 22, 'glow', { h: 0.3, scale: 1.7, params })
		along(film, lays + 5.4, 2.6, out(angle + 0.42, 3), out(angle + 0.3, 30), 10, 'sparkle', { h: 0.5, scale: 1.5, params: { color: COLORS[i] } })
	}
	film.at(lays + 3.6, () => cut.shake(0.4))
	sound(film, lays + 5.4, 'markstone-held')
	film.shot(
		S.stone + 11,
		S.stone + 21,
		{ ...STONE, h: 1, distance: 34, yaw: 20, pitch: 40, lens: 38 },
		{ to: { distance: 44, yaw: 34, pitch: 48 }, ease: 'steady' }
	)
	close(film, S.stone + 21, S.stone + 25.4, ashka, { aside: -52, distance: 5, to: 4.5 })
	close(film, S.stone + 25.4, S.road, orsen, { aside: -24, distance: 3.7, to: 3.4 })
	says(film, S.stone + 22, 'cinderhart', 'ending.ashka2', 2.2)
	says(film, S.stone + 26, 'tidesworn', 'ending.orsen2', 2.2)
}

/** The mothers and the children, in the order they walk; and where each stands by the sea, from the bay's middle, with where the small ones run to */
const KIN = ['kiln_mother', 'kiln_child_1', 'kiln_child_2', 'kiln_mother', 'kiln_child_3', 'kiln_child_1'] as const
const SHORE: readonly (readonly [from: readonly [number, number], to?: readonly [number, number]])[] = [
	[[6.2, 1.8]],
	[
		[-6.6, 5],
		[-3.8, -0.8]
	],
	[
		[-7.6, 4],
		[-5.2, -0.2]
	],
	[[-7.4, 3.4]],
	[
		[7.4, 5],
		[4.6, -1]
	],
	[[5.2, 2.6]]
]

/** So many cells of a way, and no farther */
function asFar(from: Vec2, way: readonly Vec2[], cells: number): Vec2[] {
	const out: Vec2[] = []
	let [at, left] = [from, cells]
	for (const to of way) {
		const far = Math.hypot(to.x - at.x, to.z - at.z)
		const share = far > left ? left / far : 1
		out.push({ x: at.x + (to.x - at.x) * share, z: at.z + (to.z - at.z) * share })
		if (share < 1) break
		left -= far
		at = to
	}
	return out
}

/** Everybody who lived on the mountain, down through the village that froze for it, with what they could carry */
function down(film: Film, walkers: Actor[], kin: Actor[], carts: (Actor | undefined)[], orsen: Actor, oma: Actor): void {
	const begins = S.road - 5
	// (all have come to a stand before the film is at the sea, where they stand elsewhere)
	const walking = S.bay - begins - 1
	for (const [i, each] of [oma, ...walkers].entries()) {
		const aside = (chance(i * 7) - 0.5) * 3.4
		const late = i * 0.62
		const from = { x: ROAD[0].x + aside, z: ROAD[0].z + late * 1.6 }
		const speed = 1.35 + chance(i * 11) * 0.2
		const way = ROAD.map(({ x, z }) => ({ x: x + aside, z: z + chance(i * 3) }))
		each.stand(begins - 1, from, SOUTH).walk(begins, asFar(from, way, speed * walking), { speed })
	}
	for (const [i, each] of kin.entries()) {
		const from = { x: ROAD[1].x + (i % 2 ? 1.1 : -0.9) + chance(i * 13) * 0.6, z: ROAD[1].z + i * 1.9 - 3 }
		each
			.stand(begins - 1, from, SOUTH)
			.fade(begins - 1, 1, 0)
			.walk(begins, [{ x: from.x + 1.4, z: from.z - 1.15 * walking }], { speed: 1.15 })
	}
	for (const [i, each] of carts.entries()) {
		if (!each) continue
		const from = { x: ROAD[1].x + (i % 2 ? 2.4 : -2.4), z: ROAD[1].z + i * 9 + 3 }
		each
			.stand(begins - 1, from, SOUTH)
			.fade(begins - 1, 1, 0)
			.shift(begins + 24, { x: from.x + 3, z: from.z - 28 }, 24, 'steady')
	}
	orsen.stand(S.road - 1, { x: 117, z: 99 }, -Math.PI / 2 - 0.3)
	film.shot(
		S.road,
		S.road + 7.5,
		{ x: 109, z: 104, h: 2.4, distance: 18, yaw: 344, pitch: 9, lens: 38 },
		{ to: { distance: 15, z: 100 }, ease: 'steady' }
	)
	film.shot(
		S.road + 7.5,
		S.bay,
		{ x: 112.6, z: 99.6, h: 1.9, distance: 9.6, yaw: 74, pitch: 3, lens: 32 },
		{ to: { z: 98 }, aperture: 2.4, ease: 'steady' }
	)
}

/** And there: sand, a sea with nothing in it, sun. It is lent and not given, and it is warm */
function warm(film: Film, walkers: Actor[], kin: Actor[], camp: (Actor | undefined)[], orsen: Actor, ashka: Actor): void {
	const { cut } = film
	const at = (dx: number, dz: number): Vec2 => ({ x: BAY.x + dx, z: BAY.z + dz })
	film.set(S.bay, () => cut.env.apply(BRIGHT, 0))
	film.grade(S.bay, { saturation: 1.12, exposure: 1.08, bloom: 0.5, vignette: 0.16 }, 0.1)
	film.fade(S.bay - 0.7, S.bay, 0, 1)
	film.fade(S.bay + 0.1, S.bay + 1.2, 1, 0)
	for (const each of camp) each?.fade(S.bay - 0.1, 1, 0).fade(S.two - 0.1, 0, 0)
	for (const [i, each] of walkers.entries()) {
		// (to both sides: between them the camera looks out to sea)
		const seat = at(i % 2 ? 4 + chance(i * 5) * 7 : -9 - chance(i * 5) * 4, 3 + chance(i * 9) * 8)
		each.stand(S.bay - 0.1, { x: seat.x, z: seat.z + 5 }, SOUTH).walk(S.bay, [seat], { speed: 1.2 })
	}
	// the small ones run to look at the water; whoever carries one stays where the sand is dry
	for (const [i, each] of kin.entries()) {
		const [from, to] = SHORE[i]
		each.stand(S.bay - 0.1, at(...from), SOUTH)
		if (to) each.walk(S.bay + 0.4 + i * 0.3, [at(...to)], { clip: 'Running_A', speed: 2.1 })
		each.fade(S.two - 0.1, 0, 0)
	}
	ashka.stand(S.bay - 0.1, at(-1.2, 1.6), SOUTH)
	orsen.stand(S.bay - 0.1, at(2.2, 2.2), SOUTH)
	ashka.face(S.bay + 8.4, orsen.place(film.world(S.bay + 1)), 1.4)
	sound(film, S.bay + 0.4, 'sea-spray', { volume: 0.5 })
	film.shot(
		S.bay,
		S.bay + 6.4,
		{ ...at(0, 1), h: 2.4, distance: 17, yaw: 160, pitch: 13, lens: 50 },
		{ to: { distance: 14.5, yaw: 167, pitch: 9 }, ease: 'steady' }
	)
	film.shot(
		S.bay + 6.4,
		S.two,
		{ ...at(0.4, 2), h: 1.9, distance: 9.4, yaw: 26, pitch: 5, lens: 32 },
		{ to: { distance: 8.2, yaw: 20 }, aperture: 2.4 }
	)
}

/** The two of them, on the ledge, with nobody else to hear it */
function answers(film: Film, orsen: Actor, vaela: Actor): void {
	film.set(S.two, () => film.cut.env.apply({ ...DAWN, horizon: MORNING }, 0))
	orsen.stand(S.two - 0.1, LEDGE, SOUTH)
	vaela.stand(S.two - 0.1, { x: LEDGE.x + 4.6, z: LEDGE.z + 1.4 }, SOUTH)
	film.shot(
		S.two,
		S.two + 6.4,
		{ x: LEDGE.x + 2, z: LEDGE.z, h: 3.56, distance: 13.5, yaw: 184, pitch: 1, lens: 34 },
		{ to: { distance: 12 }, aperture: 3, ease: 'steady' }
	)
	says(film, S.two + 2.4, 'tidesworn', 'ending.orsen3', 3.4)
	// she lets it stand a while
	film.shot(
		S.two + 6.4,
		S.two + 12.4,
		{ on: vaela, h: vaela.eyes - 0.1, distance: 4.4, yaw: 24, pitch: 0, lens: 26 },
		{ to: { distance: 3.9 }, aperture: 1.8 }
	)
	vaela.face(S.two + 8.4, LEDGE, 1.2)
	says(film, S.two + 9.2, 'krakenbride', 'ending.vaela', 2.8)
	const by = vaela.walk(S.two + 12, [{ x: LEDGE.x + 1.15, z: LEDGE.z + 0.1 }], { speed: 1 })
	vaela.face(by + 0.7, SOUTH, 0.8)
	film.shot(
		S.two + 12.4,
		S.last,
		{ x: LEDGE.x + 0.6, z: LEDGE.z, h: 3.56, distance: 10.5, yaw: 176, pitch: -1, lens: 36 },
		{ to: { distance: 18, h: 5.51 }, ease: 'steady' }
	)
}

/** Snow comes down on a mask. Then on nothing */
function gone(film: Film, lying: Actor | undefined): void {
	const { cut } = film
	film.set(S.last, () => cut.env.apply({ ...DAWN, weather: { kind: 'snow', amount: 0.8, size: 0.5 } }, 0))
	// (snow, and no longer the furnace's red on it)
	film.grade(S.last, { exposure: 1.35, saturation: 0.8, contrast: 1.1 }, 0.1)
	film.shot(S.last, S.last + 5, { ...LIES, h: 0.2, distance: 3.6, yaw: 338, pitch: 16, lens: 26 }, { aperture: 1.8 })
	film.shot(S.last + 5, S.last + 8.6, { x: 112, z: 160, h: 14, distance: 80, yaw: 6, pitch: 9, lens: 38 }, { to: { distance: 88 }, ease: 'steady' })
	lying?.fade(S.last + 6, 0, 0)
	film.shot(S.last + 8.6, S.last + 13, { ...LIES, h: 0.2, distance: 3.6, yaw: 338, pitch: 16, lens: 26 }, { aperture: 1.8 })
	sound(film, S.last + 11.4, 'clap', { volume: 0.5 })
	film.fade(S.last + 12, S.last + 13, 0, 1)
	title(film, S.last + 13.2, S.over - 0.2, { title: 'Oathbone', under: 'This year' }, 1.2)
	// (what comes after the film is seen again: the mountain, under the word of victory)
	film.fade(S.over, S.over + 0.6, 1, 0)
}

export const ending: Cinematic = filmed(
	S.over + 0.6,
	[
		{ ...SHELF, radius: 28 },
		{ ...ROAD[2], radius: 24 },
		{ ...STONE, radius: 26 }
	],
	async (film) => {
		const { cut } = film
		const ringed = [20, 65, 110, 155, 200, 245, 290, 335].map((degrees, i) => ({
			src: `harrowfell/ring_stone_${1 + (i % 4)}.glb`,
			angle: (degrees * Math.PI) / 180
		}))
		const [orsen, vaela, torrun, sylie, ashka, oma, malcor, heart, lying, stone, ring, walkers, kin, carts, camp] = await Promise.all([
			someone(film, 'orsen', { x: LIES.x - 3, z: LIES.z + 4 }, SOUTH),
			someone(film, 'vaela', { x: LIES.x - 7, z: LIES.z + 3 }, SOUTH),
			someone(film, 'torrun', { x: LIES.x + 4, z: LIES.z + 5 }, SOUTH),
			someone(film, 'sylie', { x: LIES.x + 1.6, z: LIES.z + 6 }, SOUTH),
			someone(film, 'ashka', { x: LIES.x - 0.6, z: LIES.z + 4.8 }, SOUTH),
			someone(film, 'oma', { x: 116, z: 190 }, SOUTH),
			someone(film, 'malcor', LIES, NORTH),
			thing(film, 'folk/heartstone_cracked.glb', MOUTH, { scale: 1.9 }),
			thing(film, 'folk/fx_mask.glb', LIES, { scale: 0.5, facing: 2.7, lying: true }),
			thing(film, 'folk/meetstone_broken.glb', STONE),
			Promise.all(
				ringed.map(({ src, angle }) =>
					thing(film, src, { x: STONE.x + Math.sin(angle) * 11, z: STONE.z + Math.cos(angle) * 11 }, { facing: angle + Math.PI })
				)
			),
			Promise.all(
				scattered(ROAD[0], 22, 1, 6, 5).map((at, i) =>
					film.actor(model((['ashraker', 'ashraker', 'shardrunner', 'glazewarden', 'emberwright'] as const)[i % 5]), {
						at,
						facing: SOUTH,
						owner: ENEMY
					})
				)
			),
			Promise.all(KIN.map((name) => film.actor({ src: `folk/${name}.glb`, scale: 1 }, { at: ROAD[0], facing: SOUTH, owner: ENEMY }))),
			Promise.all(['cart', 'burnt_cart'].map((name) => thing(film, `harrowfell/${name}.glb`, ROAD[0], { facing: SOUTH }))),
			Promise.all(
				(
					[
						['tent_1', -9.5, 6, 215],
						['tent_2', 9.5, 6.4, 150],
						['tent_1', -14, 3, 235],
						['campfire', 1, 8.6, 0],
						['cook_pot', 3.4, 9, 40],
						['cart', -6, 7, 70]
					] as const
				).map(([name, dx, dz, turn]) => thing(film, `harrowfell/${name}.glb`, { x: BAY.x + dx, z: BAY.z + dz }, { facing: (turn * Math.PI) / 180 }))
			)
		])
		for (const hidden of [heart, lying, stone, ...ring, ...kin, ...carts, ...camp]) hidden?.fade(-1e6, 0)
		film.grade(0, { saturation: 0.9, contrast: 1.05, vignette: 0.35, grain: 0.06, bloom: 0.4 })
		film.set(0, () => cut.audio.volume('music', 0.5, 2))
		film.set(S.stone, () => cut.audio.volume('music', 1, 2))

		falls(film, malcor, lying)
		givesBack(film, ashka, orsen, [sylie, torrun, vaela, oma], heart)
		home(
			film,
			stone,
			ring.filter((one) => !!one),
			heart,
			[orsen, ashka, torrun, sylie]
		)
		for (const each of [stone, ...ring, heart]) each?.fade(S.road - 0.1, 0, 0)
		down(film, walkers, kin, carts, orsen, oma)
		warm(film, walkers, kin, camp, orsen, ashka)
		answers(film, orsen, vaela)
		gone(film, lying)
	}
)
