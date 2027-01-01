/**
 * The places of The Red Centuries' client (`src/centuries/client/places`): the Tithefield before the Last Door;
 * the chapel where a side swears in before a match; and bare stone in the dark, for one hero at a time. All small: each is there in a moment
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

/** Where the five braziers of a side are beside who swears at them, and how far apart the five stand */
export const BRAZIERS = { apart: 2.75, aside: 1.25, before: 1.1 }
export const CHAPEL = { side: { x: 0, z: 2 }, other: { x: 0, z: -17 }, camera: { x: 0, z: -8 } }

export function chapel(): GameMap {
	const map = fresh({
		id: 'menu-centuries-chapel',
		name: 'The chapel of the Vigil',
		description: 'Five swear in here before a match',
		played: { width: 44, depth: 56 },
		margin: 20,
		tile: 'cinder',
		height: 7,
		environment: clientSkies.chapel,
		seats: lands
	})
	const middle = middleOf(map)
	const at = (x: number, z: number) => ({ x: middle.x + x, z: middle.z + z })
	paint(map, () => 1, 'cinder', ['nightSoil', 0.45, 5], ['ash', 0.2, 3])
	keep(map, box(middle.x - 13, middle.z - 24, middle.x + 13, middle.z + 9, 1.5), 'bare')
	const stone: Tint = [0.36, 0.35, 0.39]
	for (const z of [1.2, -6, -16.2]) for (const x of [-6, 0, 6]) doodad(map, 'harrowfell/ruin_floor', at(x, z), { scale: 1.7, yaw: 0, tint: stone })
	for (const x of [-10.4, -5.2, 0, 5.2, 10.4]) doodad(map, 'harrowfell/ruin_wall', at(x, 6.6), { scale: 2, yaw: 0, tint: stone, blocks: 0.5 })
	for (const x of [-7.8, -2.6, 2.6, 7.8]) doodad(map, 'harrowfell/ruin_column', at(x, 5.2), { scale: 1.9, yaw: x, tint: stone, blocks: 0.5 })
	for (const [x, z] of [
		[-11.4, 0.6],
		[11.4, 0.6],
		[-11.8, -5],
		[11.8, -5]
	])
		doodad(map, 'harrowfell/ruin_column', at(x, z), { scale: 1.8, yaw: z, tint: stone, blocks: 0.5 })
	for (const x of [-10, -5, 0, 5, 10])
		doodad(map, x % 10 ? 'harrowfell/ruin_arch' : 'harrowfell/ruin_column_broken', at(x, -22.4), {
			scale: 1.8,
			yaw: Math.PI,
			tint: stone,
			blocks: 0.5
		})
	for (const [x, z, yaw] of [
		[-5.2, 4.8, 0.3],
		[0.2, 4.9, 1.7],
		[5, 4.8, 2.9]
	]) {
		doodad(map, 'harrowfell/candles', at(x, z), { yaw, scale: 1 })
		light(map, at(x, z), { color: [1, 0.6, 0.3], range: 4, intensity: 0.8, flicker: 0.2, when: 'always', height: 0.9 })
	}
	for (const each of [-2, -1, 0, 1, 2])
		doodad(map, 'harrowfell/brazier', at(CHAPEL.side.x + each * BRAZIERS.apart + BRAZIERS.aside, CHAPEL.side.z - BRAZIERS.before), {
			scale: 0.8,
			yaw: each
		})
	for (const [name, place] of Object.entries(CHAPEL)) point(map, name, at(place.x, place.z))
	return finish(nobodyStarts(map), { names: Object.keys(CHAPEL) })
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
