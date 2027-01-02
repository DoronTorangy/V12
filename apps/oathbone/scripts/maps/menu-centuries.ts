/**
 * The places of The Red Centuries' client (`src/centuries/client/places`): the Tithefield before the Last Door;
 * the ring before the Last Door where the two sides meet; and bare stone in the dark, for one hero at a time. All small: each is there in a moment
 */
import type { GameMap } from '@v12-engine/engine'
import { clientSkies } from '../../src/centuries/client/skies'
import { lands, nobodyStarts } from './menu-lands'
import {
	alive,
	both,
	box,
	disc,
	doodad,
	ease,
	effect,
	finish,
	flatten,
	fresh,
	keep,
	light,
	middleOf,
	mow,
	not,
	paint,
	patches,
	point,
	raise,
	rough,
	scatter,
	sow,
	STYLE,
	wood
} from './lib'

type Tint = [number, number, number]
const WET: Tint = [0.6, 0.6, 0.66]
const ROTTED: Tint = [0.5, 0.48, 0.48]
const DARK: Tint = [0.4, 0.4, 0.45]

/** Where things are on the field, from its middle: the Door, who looks at it, the camera; and where a side stands after a match */
export const FIELD = { door: { x: 0.6, z: 7 }, hero: { x: 2.1, z: -11.6 }, camera: { x: 0, z: -17.5 }, row: { x: 0, z: -9.5 } }

function field(): GameMap {
	const map = fresh({
		id: 'menu-centuries-night',
		name: 'Before the Last Door',
		description: 'The Tithefield',
		played: { width: 44, depth: 44 },
		margin: 30,
		tile: 'tidalMud',
		height: 8,
		environment: clientSkies.night,
		seats: lands
	})
	const middle = middleOf(map)
	const at = (x: number, z: number) => ({ x: middle.x + x, z: middle.z + z })
	const from = (x: number, z: number) => Math.hypot(x - middle.x, z - middle.z)
	const door = at(FIELD.door.x, FIELD.door.z)
	const stage = box(middle.x - 7, middle.z - 22, middle.x + 7, middle.z + 3, 2)
	const [rolls, ridges] = [rough(7, 16, 3), rough(9, 34, 4)]
	raise(
		map,
		() => 1,
		(x, z) => (rolls(x, z) - 0.5) * 1.1
	)
	raise(
		map,
		(x, z) => ease(22, 46, from(x, z)),
		(x, z) => ridges(x, z) * 7
	)
	raise(map, disc(door.x, door.z, 11, 12), 1.6)
	flatten(map, at(0, -12), 8, { edge: 6, height: 8 })
	flatten(map, door, 4, { edge: 4 })
	keep(map, stage, 'bare')
	keep(map, disc(door.x, door.z, 8, 2), 'bare')

	paint(map, () => 1, 'tidalMud', ['forestFloor', 0.45, 6], ['cinder', 0.25, 4])
	paint(map, disc(door.x, door.z, 9, 5), 'cinder', ['nightSoil', 0.5, 3])
	paint(map, box(middle.x - 2, middle.z - 22, middle.x + 2.8, middle.z + 6, 3), 'tidalMud', ['path', 0.35, 2])
	const open = both(not(stage), not(disc(door.x, door.z, 8, 2)))
	sow(map, both(open, patches(5, 9, 0.55)), STYLE.dryGrass)
	mow(map, stage)
	sow(map, both(stage, not(box(middle.x - 3.4, middle.z - 22, middle.x + 4, middle.z + 3, 1)), patches(3, 4, 0.45)), STYLE.dryGrass)
	wood(
		map,
		both((x, z) => ease(22, 32, from(x, z)), patches(12, 14, 0.5, 0.35)),
		'burnt',
		{ density: 1.2 }
	)
	scatter(map, open, 'darkBoulders', { density: 0.014 })

	// the Door: a frame with nothing in it, taller than anything else on the field
	doodad(map, 'harrowfell/dusk_gate', door, { scale: 1.9, yaw: 0, tint: DARK, blocks: 2 })
	for (const [x, z, yaw, scale, model] of [
		[-6.2, 7.6, 0.2, 1.7, 'ruin_column'],
		[7.6, 7.9, 1.2, 1.7, 'ruin_column'],
		[-9.4, 5.4, 0.8, 1.5, 'ruin_column_broken'],
		[10.8, 5, 2.4, 1.5, 'ruin_column_broken'],
		[4.8, 2.6, 0.5, 1.3, 'ruin_column_fallen']
	] as const)
		doodad(map, `harrowfell/${model}`, at(x, z), { scale, yaw, tint: DARK, blocks: 0.6 })

	// who came before, in rows on both sides of the way
	const lean = rough(3, 2, 2)
	for (let row = 0; row < 5; row++)
		for (const side of [-1, 1])
			for (let i = 0; i < 3; i++) {
				const place = at(side * (4.3 + i * 2.5 + (row % 2) * 0.8), -6.5 + row * 2.7 + lean(i * 3, row * 5))
				if ((i * 7 + row * 3) % 5 === 0) continue
				doodad(map, `harrowfell/grave_${1 + ((i + row * 2) % 3)}`, place, {
					yaw: Math.PI + (lean(i * 9, row * 7) - 0.5) * 0.9,
					roll: (lean(i * 5, row * 11) - 0.5) * 0.34,
					tint: WET
				})
			}
	for (const [model, x, z, yaw, more] of [
		['standard_torn_1', -4.6, -8.2, 0.3, { roll: 0.2 }],
		['standard_torn_2', 7.4, -5.4, -0.5, { roll: -0.16 }],
		['banner_salt', -8.8, -1.4, 0.9, { roll: 0.16 }],
		['banner_kiln', 9.8, 1.6, -0.8, { roll: -0.14 }],
		['fallen_arms_1', -1.2, -4.2, 0.7, { pitch: 1.42, y: 0.02 }],
		['fallen_arms_3', 4, -2.6, 1.3, {}],
		['bones_1', -2.6, -2.8, 1.1, {}],
		['bones_2', 2.6, 0.4, 4.2, {}],
		['arrows_1', -1.8, -8.4, 0.4, {}],
		['arrows_2', 4.6, -9.2, 2.2, {}],
		['burnt_cart', -7.6, -6.4, 0.9, { roll: 0.14 }],
		['spikes', -5.6, 2.8, 0.35, {}],
		['spikes', 6.8, 3.4, -0.3, {}]
	] as const)
		doodad(map, `harrowfell/${model}`, at(x, z), { yaw, tint: ROTTED, ...more })
	for (const [x, z, yaw, y] of [
		[-7.6, -6.4, 2.2, 1.25],
		[2.9, 0.2, 5.1, 0]
	])
		doodad(map, 'harrowfell/crow', at(x, z), { yaw, y, animation: 'idle' })

	// what is behind the Door, and two fires on the way to it
	light(map, at(0.6, 9), { color: [1, 0.16, 0.08], range: 15, intensity: 3.4, flicker: 0.12, height: 3, when: 'always' })
	effect(map, 'embers', at(0.6, 7.6), { height: 0.6, params: { size: 1, rate: 6, radius: 2 } })
	for (const [x, z] of [
		[-3.2, 1],
		[4.6, 1.2]
	]) {
		doodad(map, 'harrowfell/brazier', at(x, z), { scale: 1 })
		effect(map, 'campfire', at(x, z), { height: 0.9 })
		light(map, at(x, z), { color: [1, 0.5, 0.2], range: 6, intensity: 1, flicker: 0.25, height: 1.7, when: 'always' })
	}
	alive(map, both(open, disc(middle.x, middle.z + 4, 24, 8)), 'ground-mist', { every: 8, most: 18 })
	for (const [name, place] of Object.entries(FIELD)) point(map, name, at(place.x, place.z))
	return finish(nobodyStarts(map), { names: Object.keys(FIELD) })
}
export const night = () => field()

/**
 * The ring where the two sides meet before a match: five pairs face each other across the way to the Last Door, each pair a little higher and a little closer
 * together than the one before it, so that from the near end all ten are seen. A pair's place, from the nearest to the furthest
 */
export const PAIRS = [
	{ aside: 5.1, along: -4.4 },
	{ aside: 4.6, along: -1 },
	{ aside: 4.1, along: 2.7 },
	{ aside: 3.65, along: 6.7 },
	{ aside: 3.25, along: 11 }
] as const
/** How far behind and before each of them their fire stands */
export const FIRES = { behind: 1.75, before: 0.5 }
const ARENA = { middle: { x: 0, z: 0 }, door: { x: 0, z: 19 } }
/** How much higher the ground is so far along the way, in cells: level where the first pair stands, and again before the Door */
const climbs = (z: number) => 4.6 * ease(-5, 13.5, z)

export function arena(): GameMap {
	const map = fresh({
		id: 'menu-centuries-arena',
		name: 'Where the sides meet',
		description: 'Five against five, before the Last Door',
		played: { width: 52, depth: 60 },
		margin: 26,
		tile: 'tidalMud',
		height: 7,
		environment: clientSkies.arena,
		seats: lands
	})
	const middle = middleOf(map)
	const at = (x: number, z: number) => ({ x: middle.x + x, z: middle.z + z })
	const from = (x: number, z: number) => Math.hypot(x - middle.x, z - middle.z)
	const ridges = rough(11, 30, 4)
	raise(
		map,
		() => 1,
		(_x, z) => climbs(z - middle.z)
	)
	raise(
		map,
		(x, z) => ease(20, 44, from(x, z)),
		(x, z) => ridges(x, z) * 8
	)
	const way = box(middle.x - 8, middle.z - 26, middle.x + 8, middle.z + 21, 1.5)
	paint(map, () => 1, 'tidalMud', ['forestFloor', 0.5, 6], ['cinder', 0.25, 4])
	paint(map, box(middle.x - 6.8, middle.z - 26, middle.x + 6.8, middle.z + 21, 2), 'path', ['tidalMud', 0.4, 3], ['cinder', 0.2, 2])
	keep(map, way, 'bare')
	mow(map, box(middle.x - 7, middle.z - 26, middle.x + 7, middle.z + 21, 2))
	sow(map, both(not(way), patches(5, 7, 0.6)), STYLE.dryGrass)
	wood(
		map,
		both((x, z) => ease(22, 30, from(x, z)), patches(12, 13, 0.5, 0.35)),
		'burnt',
		{ density: 1.1 }
	)
	scatter(map, both(not(way), not(disc(middle.x, middle.z + 21, 9, 2))), 'darkBoulders', { density: 0.012 })
	const stone: Tint = [0.72, 0.68, 0.68]
	for (const { along } of PAIRS) doodad(map, 'harrowfell/ruin_floor', at(0, along), { scale: 1.1, yaw: along, tint: stone })
	// the Door, and the old kings on both sides of it
	doodad(map, 'harrowfell/dusk_gate', at(ARENA.door.x, ARENA.door.z), { scale: 2.1, yaw: 0, tint: [0.55, 0.52, 0.55], blocks: 2 })
	for (const [model, x, z, yaw, scale] of [
		['old_king_1', -8.8, 17.8, Math.PI - 0.45, 1.5],
		['old_king_2', 8.8, 17.8, Math.PI + 0.45, 1.5]
	] as const)
		doodad(map, `harrowfell/${model}`, at(x, z), { scale, yaw, tint: stone, blocks: 1 })
	// what the ring was: columns on both sides, standing and not
	for (const side of [-1, 1])
		for (const [i, model] of ['ruin_column', 'ruin_column_broken', 'ruin_column', 'ruin_column', 'ruin_column_broken'].entries())
			doodad(map, `harrowfell/${model}`, at(side * (9.6 - i * 0.35), -7 + i * 5.6), { scale: 1.75, yaw: i * 1.3 + side, tint: stone, blocks: 0.5 })
	// whose side is which
	for (const [model, x, z, yaw] of [
		['banner_salt', -7.9, -2.4, 0.5],
		['banner_wind', -7.2, 4.6, 0.4],
		['banner_salt', -6.6, 11.6, 0.3],
		['banner_kiln', 7.9, -2.4, -0.5],
		['banner_moth', 7.2, 4.6, -0.4],
		['banner_kiln', 6.6, 11.6, -0.3]
	] as const)
		doodad(map, `harrowfell/${model}`, at(x, z), { yaw: yaw + Math.PI, scale: 1.15 })
	for (const [model, x, z, yaw] of [
		['fallen_arms_2', -8.3, -5.6, 0.7],
		['fallen_arms_3', 8.2, 0.8, 1.3],
		['arrows_1', 1.9, -7.6, 0.4],
		['arrows_2', -1.7, 11.8, 2.2],
		['bones_1', 8.3, -6.2, 1.1]
	] as const)
		doodad(map, `harrowfell/${model}`, at(x, z), { yaw, tint: ROTTED })
	for (const side of [-1, 1])
		for (const { aside, along } of PAIRS)
			doodad(map, 'harrowfell/brazier', at(side * (aside + FIRES.behind), along - FIRES.before), { scale: 0.95, yaw: along * 2 + side })
	light(map, at(0, 21.5), { color: [1, 0.24, 0.1], range: 17, intensity: 3.2, flicker: 0.1, height: 3.4, when: 'always' })
	effect(map, 'embers', at(0, 18.5), { height: 0.6, params: { size: 1, rate: 8, radius: 3 } })
	for (const [name, place] of Object.entries(ARENA)) point(map, name, at(place.x, place.z))
	return finish(nobodyStarts(map), { names: Object.keys(ARENA) })
}

/** Bare stone with nothing on it: who stands there brings the rest (`places/gallery.ts`) */
export function dark(): GameMap {
	const map = fresh({
		id: 'menu-centuries-dark',
		name: 'In the dark',
		description: 'One hero, one light',
		played: { width: 24, depth: 24 },
		margin: 14,
		tile: 'cinder',
		height: 4,
		environment: clientSkies.dark,
		seats: lands
	})
	point(map, 'hero', middleOf(map))
	return finish(nobodyStarts(map), { names: ['hero'] })
}
