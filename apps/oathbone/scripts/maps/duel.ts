/**
 * The hill of the duel (`design/duel.md`, `src/cinematics/duel`): its top flat and bare for eighteen metres, then falling away on all sides, and all
 * of it covered with the dead of five peoples. Near the middle they lie half drowned in the mud, low enough to be fought over; further out they are
 * heaped; and on both ways, his from the east and theirs from the west, nothing stands. At the fog's edge are black trees and what is left of the engines
 */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { C, CLEAR, fromC, GROUND, LAND, LOW, onWay, PUDDLES, round, SLOPE, TOP } from '../../src/cinematics/duel/places'
import { environments } from '../../src/look/environments'
import { lands, nobodyStarts } from './menu-lands'
import {
	both,
	disc,
	doodad,
	ease,
	either,
	type Field,
	finish,
	fresh,
	hashOf,
	heightAt,
	keep,
	not,
	paint,
	patches,
	point,
	rough,
	sculpt,
	sow,
	STYLE,
	wearDown,
	wood
} from './lib'
import { heightOf } from './lib/bounds'

/** As large as those who fight there are drawn (`K` times as made), but for those who lie nearest: a little smaller, and lower for it */
const LARGE = 1.62
const SMALL = 1.4

/** Who lies flat, and who does not */
const FLAT = ['salt_1', 'moth_1', 'wind_4', 'salt_2', 'kiln_3', 'moth_3', 'wind_1', 'kiln_2', 'kiln_4', 'wind_2', 'salt_5', 'dread_4'].map(
	(who) => `duel/dead_${who}`
)
const ALL = [
	...FLAT,
	...['salt_3', 'salt_4', 'kiln_1', 'wind_3', 'moth_2', 'moth_4', 'dread_1', 'dread_2', 'dread_3'].map((who) => `duel/dead_${who}`)
]
const GREAT = ['duel/dead_dread_5', 'duel/dead_dread_6']
const STREWN = ['duel/strew_1', 'duel/strew_2', 'duel/strew_3']
const DROPPED = ['shell', 'targe', 'door', 'blade', 'cleaver', 'maul', 'hook', 'bow'].map((what) => `duel/flat_${what}`)
const POLES = ['pike', 'lance', 'javelin', 'pike', 'blade', 'rake'].map((what) => `duel/pole_${what}`)
const BANNERS = ['banner_salt', 'standard_torn_1', 'banner_kiln', 'standard_torn_2', 'banner_wind', 'banner_moth'].map((what) => `harrowfell/${what}`)

/** What rain and a night do to wood that was painted for a day in the sun */
const WET: [number, number, number] = [0.34, 0.33, 0.37]
const CHARRED: [number, number, number] = [0.3, 0.3, 0.34]

/** Engines that did not get up the hill: where round C, how far, turned, how large */
const WRECKS: [model: string, degrees: number, away: number, yaw: number, scale: number][] = [
	['siege_wreck_1', 18, 27, 0.6, 1.5],
	['siege_wreck_2', 336, 30, 2.4, 1.6],
	['siege_wreck_3', 47, 31, 3.6, 1.5],
	['siege_debris', 5, 22.5, 1.1, 1.4],
	['burnt_cart', 311, 23, 0.9, 1.5],
	['siege_ladder', 356, 33, 2.9, 1.6],
	['spikes', 28, 20.5, 0.5, 1.5],
	['spikes', 345, 20, 3.3, 1.5],
	['stakes_1', 322, 26, 0.3, 1.5],
	['stakes_2', 58, 24, 5.4, 1.5],
	['siege_wreck_2', 158, 29, 0.4, 1.5],
	['siege_wreck_1', 205, 31, 4.1, 1.5],
	['burnt_cart', 141, 24, 2.2, 1.5],
	['spikes', 190, 21, 3.1, 1.5],
	['siege_debris', 222, 25, 0.2, 1.4],
	['dead_giant', 13, 38, 2.1, 1.3]
]
/** The trees one sees singly, each a shape of its own against the sky: a wood of them stands behind in the fog */
const TREES: [model: string, degrees: number, away: number, scale: number][] = [
	['forest/dead_tree_3', 31, 33, 1.9],
	['forest/dead_tree_1', 352, 36, 1.7],
	['wilds/bare_tree_2', 324, 34, 2.2],
	['forest/dead_tree_5', 60, 35, 1.6],
	['forest/dead_tree_2', 9, 41, 1.9],
	['wilds/bare_tree_4', 298, 38, 2.1],
	['forest/dead_tree_4', 148, 37, 1.8],
	['forest/dead_tree_1', 212, 36, 1.7],
	['wilds/bare_tree_1', 181, 38, 2.2],
	['forest/dead_tree_3', 236, 39, 1.8],
	['forest/dead_tree_5', 122, 40, 1.7]
]

/** Whether a place is in a puddle, and how deep in it: 0 at its edge, 1 in its middle, below 0 outside */
const inPuddle = (at: Vec2): number =>
	Math.max(
		...PUDDLES.map(({ x, z, long, wide, turned }) => {
			const [dx, dz] = [at.x - C.x - x, at.z - C.z - z]
			const [along, across] = [dx * Math.cos(turned) - dz * Math.sin(turned), dx * Math.sin(turned) + dz * Math.cos(turned)]
			return 1 - Math.hypot(along / long, across / wide)
		})
	)

/** Places thrown over a ring round C, no two nearer than `apart`, each asked whether it will do */
function places(seed: number, count: number, from: number, to: number, apart: number, fits: (at: Vec2) => boolean = () => true): Vec2[] {
	const found: Vec2[] = []
	for (let tried = 0; found.length < count && tried < count * 40; tried++) {
		const at = round(hashOf(tried, 5, seed) * 360, Math.sqrt(from * from + (to * to - from * from) * hashOf(tried, 6, seed)))
		if (fits(at) && found.every((other) => Math.hypot(other.x - at.x, other.z - at.z) >= apart)) found.push(at)
	}
	return found
}
const pick = <T>(of: readonly T[], i: number, seed: number): T => of[Math.floor(hashOf(i, 9, seed) * of.length)]
const turn = (i: number, seed: number) => hashOf(i, 13, seed) * Math.PI * 2
const size = (i: number, seed: number, of = LARGE) => of * (0.94 + hashOf(i, 17, seed) * 0.12)

interface Lying {
	yaw: number
	scale: number
	/** So far in the ground */
	sunk?: number
	/** Tipped over to one side */
	lean?: number
}

/** Lays a thing on the ground as the ground lies there, turned any way */
function lay(map: GameMap, model: string, at: Vec2, { yaw, scale, sunk = 0, lean = 0 }: Lying): void {
	const reach = 0.8
	const riseX = (heightAt(map, at.x + reach, at.z) - heightAt(map, at.x - reach, at.z)) / 2 / reach
	const riseZ = (heightAt(map, at.x, at.z + reach) - heightAt(map, at.x, at.z - reach)) / 2 / reach
	// (the ground's own up, seen from the way the thing is turned)
	const [ux, uz] = [-riseX + lean * Math.cos(yaw), -riseZ + lean * Math.sin(yaw)]
	const long = Math.hypot(ux, 1, uz)
	const aside = (ux * Math.cos(yaw) - uz * Math.sin(yaw)) / long
	const ahead = (ux * Math.sin(yaw) + uz * Math.cos(yaw)) / long
	doodad(map, model, at, { yaw, scale, pitch: Math.atan2(ahead, 1 / long), roll: -Math.asin(aside), y: -sunk })
}

/** The same where they fight: as deep in the mud as it takes for nearly all of it to be under `LOW` */
function drown(map: GameMap, model: string, at: Vec2, yaw: number, scale: number): void {
	const { top, most } = heightOf(model)
	lay(map, model, at, { yaw, scale, sunk: Math.max(0.05, most * scale - LOW * 0.9, top * scale - LOW * 1.45) })
}

/** The hill's shape. Gives back the mounds on it, for the heaps that lie there */
function shape(map: GameMap): { at: Vec2; wide: number; high: number }[] {
	const far: Field = (x, z) => fromC({ x, z })
	const [rolls, coast, trodden] = [rough(5, 26, 4), rough(11, 17, 3), rough(23, 3.4, 3)]
	const everywhere: Field = () => 1
	sculpt(map, everywhere, (x, z) => LAND + (rolls(x, z) - 0.5) * 3.4)
	// spurs and gullies in its sides, none where the ways are
	const out: Field = (x, z) => far(x, z) + (coast(x, z) - 0.5) * 15 * ease(9, 20, Math.abs(z - C.z)) * ease(TOP, TOP + 9, far(x, z))
	sculpt(map, everywhere, (x, z, was) => was + (GROUND - was) * ease(TOP + SLOPE, TOP - 1, out(x, z)))
	// the top is trodden: a hand high here, a hand low there; and where water stands it is hollow, and level
	sculpt(map, disc(C.x, C.z, TOP + 2, 3), (x, z) => GROUND + (trodden(x, z) - 0.5) * 0.22)
	const mounds: { at: Vec2; wide: number; high: number }[] = []
	for (let tried = 0; mounds.length < 46 && tried < 900; tried++) {
		const [a, b, c] = [1, 2, 3].map((n) => hashOf(tried, n, 71))
		const at = round(a * 360, 11.2 + 25 * b * b)
		if (onWay(at, 2.6) || inPuddle(at) > -0.6 || mounds.some((other) => Math.hypot(other.at.x - at.x, other.at.z - at.z) < 5.6)) continue
		mounds.push({ at, wide: 2 + c * 1.6, high: 0.35 + c * 0.55 })
	}
	for (const { at, wide, high } of mounds) sculpt(map, disc(at.x, at.z, wide + 0.8, wide), (_x, _z, was) => was + high)
	wearDown(map, not(disc(C.x, C.z, CLEAR + 1, 2)), 1)
	sculpt(map, (x, z) => ease(-0.35, 0.2, inPuddle({ x, z })), GROUND - 0.1)
	return mounds
}

/** Mud, and what of the grass nobody trod into it */
function cover(map: GameMap): void {
	const top = disc(C.x, C.z, TOP + 4, 8)
	paint(map, () => 1, 'mudWay', ['fenMud', 0.45, 5], ['plough', 0.2, 6])
	paint(map, both(not(top), patches(8, 9, 0.4)), 'poorGrass', ['mudWay', 0.5, 4])
	paint(map, both(top, patches(12, 6, 0.4)), 'fenMud', ['mudWay', 0.3, 3])
	const ways: Field = (x, z) => (onWay({ x, z }, 1) ? 1 : 0)
	keep(map, either(ways, disc(C.x, C.z, TOP, 1)), 'bare')
	sow(map, both(not(disc(C.x, C.z, TOP + 3, 2)), not(ways), patches(3, 5, 0.42)), STYLE.stormGrass)
	sow(
		map,
		both(ways, (x, z) => ease(24, 34, fromC({ x, z })), patches(4, 4, 0.3)),
		STYLE.stormGrass
	)
}

/** Where they fight, and on the two ways: half drowned, between them bones that nobody looks at any more */
function drowned(map: GameMap): void {
	const dry = (at: Vec2) => inPuddle(at) < 0.25
	places(101, 62, 1.2, CLEAR + 0.8, 1.28, dry).forEach((at, i) => drown(map, FLAT[(i * 5) % FLAT.length], at, turn(i, 101), size(i, 101, SMALL)))
	places(102, 48, 0, CLEAR + 1, 1.2, dry).forEach((at, i) => drown(map, pick(STREWN, i, 102), at, turn(i, 102), 0.95 + hashOf(i, 3, 102) * 0.4))
	places(103, 22, 1, CLEAR + 1, 1.5).forEach((at, i) => drown(map, pick(DROPPED, i, 103), at, turn(i, 103), size(i, 103, 1.5)))
	places(104, 7, 3, CLEAR, 2.6, dry).forEach((at, i) => drown(map, 'duel/ribs_1', at, turn(i, 104), 1.2))
	const walked = (at: Vec2) => onWay(at, 1.2)
	places(111, 84, CLEAR, 46, 2.1, walked).forEach((at, i) => drown(map, pick(FLAT, i, 111), at, turn(i, 111), size(i, 111, 1.5)))
	places(112, 46, CLEAR, 40, 2, walked).forEach((at, i) => drown(map, pick(STREWN, i, 112), at, turn(i, 112), 1.1))
	places(113, 30, CLEAR, 40, 2, walked).forEach((at, i) => drown(map, pick(DROPPED, i, 113), at, turn(i, 113), size(i, 113)))
}

/** Everywhere else: as they fell, thinner toward the hill's foot */
function fallen(map: GameMap): void {
	const beside = (at: Vec2) => !onWay(at, 1.4) && inPuddle(at) < 0
	const down = (
		seed: number,
		count: number,
		from: number,
		to: number,
		apart: number,
		models: readonly string[],
		how: (i: number) => Omit<Lying, 'yaw'>
	) => places(seed, count, from, to, apart, beside).forEach((at, i) => lay(map, pick(models, i, seed), at, { yaw: turn(i, seed), ...how(i) }))
	down(121, 120, CLEAR + 0.4, 21, 1.75, ALL, (i) => ({ scale: size(i, 121), sunk: 0.1 + hashOf(i, 4, 121) * 0.16 }))
	down(122, 150, 19, 46, 2.5, ALL, (i) => ({ scale: size(i, 122), sunk: 0.12 }))
	down(123, 90, CLEAR, 24, 1.7, STREWN, () => ({ scale: 1.2, sunk: 0.03 }))
	down(124, 60, 20, 44, 2.6, STREWN, () => ({ scale: 1.35, sunk: 0.04 }))
	down(125, 80, CLEAR + 1, 34, 1.6, DROPPED, (i) => ({ scale: size(i, 125), sunk: 0.02, lean: (hashOf(i, 8, 125) - 0.5) * 0.7 }))
	down(126, 9, 16, 34, 9, GREAT, (i) => ({ scale: 1.25 + hashOf(i, 2, 126) * 0.3, sunk: 0.5 }))
	down(127, 16, CLEAR + 1, 26, 3.4, ['duel/ribs_1'], (i) => ({ scale: 1.5 + hashOf(i, 2, 127) * 1.4, sunk: 0.05 }))
}

/** The heaps: some lie about the mound, some across those, one or two on top */
function heaps(map: GameMap, mounds: readonly { at: Vec2; wide: number; high: number }[]): void {
	mounds.forEach(({ at, wide, high }, n) => {
		const count = 4 + Math.round(wide * 1.7)
		for (let i = 0; i < count; i++) {
			const over = i - (count - 3)
			const [lies, away] = [i * 2.4 + turn(n, 131), over >= 0 ? 0.5 * hashOf(n, i, 132) : wide * (0.45 + 0.4 * hashOf(n, i, 133))]
			const number = n * 17 + i
			lay(
				map,
				pick(ALL, number, 134),
				{ x: at.x + Math.sin(lies) * away, z: at.z + Math.cos(lies) * away },
				{
					yaw: turn(number, 135),
					scale: size(number, 136),
					sunk: over >= 0 ? -0.12 - over * 0.24 * (0.5 + high) : 0.14,
					lean: (hashOf(n, i, 137) - 0.5) * 0.8
				}
			)
		}
	})
}

/** What stands: spears where they were thrust in, the colours of who is not there any more, the engines, the trees */
function standing(map: GameMap): void {
	const free = (at: Vec2) => fromC(at) > CLEAR + 0.8 && !onWay(at, 0.8)
	const tipped = (i: number, n: number, seed: number, most: number) => (hashOf(i, n, seed) - 0.5) * most
	places(141, 84, CLEAR + 0.9, 32, 1.3, free).forEach((at, i) =>
		doodad(map, POLES[i % POLES.length], at, {
			yaw: turn(i, 141),
			pitch: tipped(i, 2, 141, 0.9),
			roll: tipped(i, 3, 141, 0.7),
			scale: size(i, 141),
			y: -0.2 - hashOf(i, 4, 141) * 0.3
		})
	)
	places(142, 15, 11, 30, 4.4, free).forEach((at, i) =>
		doodad(map, BANNERS[i % BANNERS.length], at, {
			yaw: Math.PI + tipped(i, 2, 142, 1.6),
			roll: tipped(i, 3, 142, 0.5),
			pitch: tipped(i, 4, 142, 0.3),
			scale: 1.25 + hashOf(i, 5, 142) * 0.35,
			tint: WET
		})
	)
	for (const [model, degrees, away, yaw, scale] of WRECKS)
		doodad(map, `harrowfell/${model}`, round(degrees, away), { yaw, scale, tint: CHARRED, y: -0.15 })
	TREES.forEach(([model, degrees, away, scale], i) => doodad(map, model, round(degrees, away), { yaw: i * 1.9, scale, tint: CHARRED, y: -0.2 }))
	const behind: Field = (x, z) => ease(40, 50, fromC({ x, z })) * (Math.abs(z - C.z) > 12 ? 1 : 0)
	wood(map, both(behind, patches(12, 10, 0.55, 0.35)), 'burnt', { density: 0.5 })
}

export default function duel(): GameMap {
	const map = fresh({
		id: 'duel',
		name: 'The hill',
		description: 'In the rain, at night, after one battle and before the next',
		played: { width: 120, depth: 120 },
		margin: 40,
		tile: 'mudWay',
		height: LAND,
		environment: environments.duel,
		seats: lands
	})
	const mounds = shape(map)
	cover(map)
	drowned(map)
	fallen(map)
	heaps(map, mounds)
	standing(map)
	point(map, 'middle', C)
	return finish(nobodyStarts(map), { names: ['middle'] })
}
