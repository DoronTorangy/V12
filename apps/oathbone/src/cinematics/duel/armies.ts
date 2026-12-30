/**
 * What is behind the two of them at the end: behind him the dead, out of the fog up the eastern slope, eyes first; behind the three what is left of
 * four peoples, their banners, and Torrun before them all. They come, they stand, and break forward with the last of the film
 */
import type { ModelDef } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { acting, looks } from 'folk/view'
import { type Actor, chance, type Film } from '../kit'
import { C, SIDES } from './places'
import { BLACK } from './times'

type Folk = keyof typeof looks
type Side = keyof typeof SIDES

/** The fight's seconds: when each army sets out */
export const DEAD_COME = 72.8
export const LIVING_COME = 81.4

/** Who stands where: metres from C along the way their army came (0 its first line, further back above it), and across it (north above 0) */
interface Place {
	type: Folk
	side: Side
	back: number
	across: number
	/** With their people's banner beside them */
	banner?: string
}

const at = (side: Side, type: Folk, back: number, across: number, banner?: string): Place => ({ type, side, back, across, banner })

/** Lines of so many types behind the first, loosely, wider the further back: no two alike side by side */
function lines(from: number, count: number, wide: number, types: readonly (readonly [Side, Folk])[], seed: number): Place[] {
	const each = 9
	return Array.from({ length: count }, (_, i) => {
		const [row, place] = [Math.floor(i / each), i % each]
		const [side, type] = types[(i * 5 + row * 3 + Math.floor(chance(seed + i) * 3)) % types.length]
		const across = ((place + (row % 2) * 0.5) / (each - 0.5) - 0.5) * (wide + row * 2.4) + (chance(seed * 3 + i) - 0.5) * 0.9
		return at(side, type, from + row * 2.5 + (chance(seed * 7 + i) - 0.5) * 1.1, across)
	})
}

const DEAD: readonly Place[] = [
	at('dread', 'motherrend', 0.4, 4.4),
	at('dread', 'aldrec', 0.2, -4.6),
	at('dread', 'dreadhulk', 3.4, 9.2),
	at('dread', 'dreadhulk', 4.2, -9.6),
	at('dread', 'goreram', 1.6, -8.4),
	at('dread', 'promisebound', 1.4, 7.6),
	at('dread', 'painchoir', 6.4, 1.2),
	...lines(
		2.6,
		54,
		17,
		[
			['dread', 'marrowhand'],
			['dread', 'fleshhook'],
			['dread', 'spitejaw'],
			['dread', 'promisebound'],
			['dread', 'bonewright'],
			['dread', 'liarmouth'],
			['dread', 'fleshhook']
		],
		11
	)
]

const LIVING: readonly Place[] = [
	at('wind', 'stormshepherd', 0, -3.4),
	at('kiln', 'glazemother', 1.1, 4.6),
	at('salt', 'whalebane', 1.4, 7.2),
	at('moth', 'silkreaver', 1.2, -6.2),
	at('wind', 'skyquiver', 2.2, -9),
	at('salt', 'krakenbride', 2.6, 9.8),
	at('moth', 'duskregent', 2.8, 1.6),
	at('wind', 'herdfather', 3.2, -11.6),
	at('kiln', 'fusewick', 2.9, 12),
	at('kiln', 'emberwright', 3.4, 5.8, 'banner_kiln'),
	at('salt', 'shoalguard', 3.6, 9, 'banner_salt'),
	at('wind', 'gustcleaver', 3.2, -5, 'banner_wind'),
	at('moth', 'gloomstitch', 3.8, -0.8, 'banner_moth'),
	...lines(
		4.8,
		54,
		20,
		[
			['salt', 'shoalguard'],
			['kiln', 'shardrunner'],
			['wind', 'gustcleaver'],
			['moth', 'gloomstitch'],
			['salt', 'reefpiker'],
			['kiln', 'emberwright'],
			['salt', 'barbcaster'],
			['wind', 'gustcleaver']
		],
		29
	)
]

/** An army: which way it faces (1 east), where its first line stops from C, how far it comes, how fast it walks, when it is first there */
interface Host {
	east: 1 | -1
	front: number
	comes: number
	speed: number
	sets: number
}

export async function armies(film: Film): Promise<void> {
	await Promise.all([
		host(film, DEAD, { east: -1, front: 19.6, comes: 11, speed: 1.6, sets: DEAD_COME }),
		host(film, LIVING, { east: 1, front: 5.2, comes: 19, speed: 2.5, sets: LIVING_COME })
	])
	eyes(film)
	glows(film)
	heard(film)
}

const FILMED: ReadonlySet<string> = new Set(['shoalguard', 'gustcleaver', 'reefpiker', 'barbcaster', 'shardrunner', 'emberwright'])
const body = (type: Folk): ModelDef => (FILMED.has(type) ? acting(type) : (looks[type].model as ModelDef))

async function host(film: Film, places: readonly Place[], { east, front, comes, speed, sets }: Host): Promise<void> {
	const facing = (east * Math.PI) / 2
	await Promise.all(
		places.map(async ({ type, side, back, across, banner }, i) => {
			const stops: Vec2 = { x: C.x + (east > 0 ? front - back : front + back), z: C.z + across }
			const from = { x: stops.x - east * comes, z: stops.z * 0.9 + C.z * 0.1 }
			const who = await film.actor(body(type), { at: from, facing, owner: SIDES[side] })
			const starts = sets + back * 0.12 + chance(i * 3 + 5) * 0.7
			who.fade(-1e6, 0, 0).fade(sets - 2.5, 1, 0)
			const there = who.walk(starts, [stops], { speed: speed * (0.95 + chance(i) * 0.1) })
			who.face(there + 0.5, facing + (chance(i * 9) - 0.5) * 0.3, 0.5)
			if (banner) await carried(film, who, banner, starts, there)
		})
	)
}

/** A banner that goes with somebody, planted beside them as they stand */
async function carried(film: Film, who: Actor, banner: string, from: number, until: number): Promise<void> {
	const beside = (world: number) => ({ x: who.place(world).x - 0.2, z: who.place(world).z + 0.75 })
	const pole = await film.thing({ src: `harrowfell/${banner}.glb`, scale: 1.55 }, { at: beside(from), facing: Math.PI / 2 })
	if (!pole) return
	pole
		.stand(-1e6, beside(from), Math.PI / 2)
		.fade(-1e6, 0, 0)
		.fade(from - 2.5, 1, 0)
	pole.shift(until, beside(until), until - from, 'steady')
	for (let t = from; t < until; t += 0.55) pole.lift(t + 0.27, 0.34, 0.27).lift(t + 0.55, 0.16, 0.28)
	pole.lift(until + 0.3, 0, 0.2)
}

/** Before any of the dead can be seen, their eyes: two by two, further and further, then all of them */
function eyes(film: Film): void {
	const places = Array.from({ length: 46 }, (_, i) => ({
		x: C.x + 25 + chance(i * 3) * 13,
		z: C.z + (chance(i * 5 + 1) - 0.5) * (18 + chance(i) * 12),
		h: 1.6 + chance(i * 7) * 1.4,
		opens: 71.3 + (i / 46) ** 0.6 * 3 + chance(i * 11) * 0.3
	}))
	places.forEach(({ x, z, h, opens }) =>
		film.during(film.filmed(opens), film.filmed(DEAD_COME + 2 + chance(x) * 2), () => {
			const lit = film.fx('duel-eyes', { at: { x, z }, offset: [0, h, 0], rotation: -Math.PI / 2, params: { much: 1 } })
			return () => lit?.stop()
		})
	)
}

/** A light far behind each army, over the fog: what stands in it is black against it, with a bright edge. Cold behind the dead, a low fire behind the living */
function glows(film: Film): void {
	const behind = (from: number, east: number, color: string, much: number) =>
		[-14, 0, 14].forEach((across) =>
			film.during(film.filmed(from), BLACK, () => {
				const lit = film.fx('duel-key', { at: { x: C.x + east, z: C.z + across }, offset: [0, 11, 0], params: { much, color, range: 22 } })
				return () => lit?.stop()
			})
		)
	behind(DEAD_COME - 1, 38, '#a9c4ff', 1.6)
	behind(LIVING_COME - 1, -17, '#ffb879', 1.1)
}

/** What an army is to the ear before it is one to the eye */
function heard(film: Film): void {
	const { audio } = film.cut
	const loops = (name: string, from: number, until: number, east: number, volume: number, grows: number) =>
		film.during(film.filmed(from), until, () => {
			const sound = audio.sound(name, { at: { x: C.x + east, z: C.z }, loop: true, volume, in: grows })
			return () => void Promise.resolve(sound).then((each) => (each as { stop?: (fade?: number) => void } | undefined)?.stop?.(0.1))
		})
	loops('duel-army-dead', 71.5, BLACK, 24, 0.9, 9)
	loops('duel-army-living', LIVING_COME, BLACK, -8, 0.75, 5)
	film.when(LIVING_COME - 0.6, () => void audio.sound('duel-horns', { at: { x: C.x - 26, z: C.z }, volume: 1 }))
}
