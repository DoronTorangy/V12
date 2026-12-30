/**
 * The title's place (`src/menu/places/title.ts`): the one field of the Red Centuries, in the rain. The camera stands at its
 * south edge and looks north to the hill that was taken again and again, one dead tree on it. Between here and there lies
 * what four hundred years left: graves in rows and graves anyhow, stakes, a burnt cart, the standards of three peoples
 * rotting where their bearers fell. The signpost stands on the left, room for who has come to a grave on the right. Past
 * the hill the land goes off into the fog, burnt copses on it
 */
import type { GameMap } from '@v12-engine/engine'
import { skies } from '../../src/menu/skies'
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

/** Where the things of the place stand, from the field's middle: what `places/title.ts` reads by name */
export const TITLE = {
	hill: { x: 1.5, z: 12 },
	post: { x: -2.8, z: -9.3 },
	hero: { x: 3.45, z: -10.3 },
	grave: { x: 1.65, z: -12.3 },
	camera: { x: 0, z: -17.5 }
}

/** The colours of wood left out in four hundred years of rain */
const ROTTED: [number, number, number] = [0.62, 0.6, 0.58]
const WET: [number, number, number] = [0.74, 0.7, 0.76]

export default function menuTitle(): GameMap {
	const map = fresh({
		id: 'menu-title',
		name: 'The field',
		description: 'Year 412 of the war, in the rain',
		played: { width: 44, depth: 44 },
		margin: 34,
		tile: 'tidalMud',
		height: 8,
		environment: skies.title,
		seats: lands
	})
	const field = middleOf(map)
	const at = (place: { x: number; z: number }) => ({ x: field.x + place.x, z: field.z + place.z })
	const from = (x: number, z: number) => Math.hypot(x - field.x, z - field.z)
	const hill = at(TITLE.hill)
	// what the camera looks over: from where it stands to the hill's foot, kept low and clear
	const stage = box(field.x - 8, field.z - 22, field.x + 8, field.z - 4, 2)

	// ---- the land's shape: a field that rolls a little, the hill in its middle distance, low ridges far off

	const rolls = rough(7, 16, 3)
	const ridges = rough(9, 34, 4)
	raise(
		map,
		() => 1,
		(x, z) => (rolls(x, z) - 0.5) * 1.2
	)
	raise(
		map,
		(x, z) => ease(24, 52, from(x, z)),
		(x, z) => ridges(x, z) * 7
	)
	raise(map, disc(hill.x, hill.z, 17, 16), 5.2)
	flatten(map, { x: field.x, z: field.z - 12 }, 7, { edge: 6, height: 8.2 })
	keep(map, stage, 'bare')
	keep(map, disc(hill.x, hill.z, 9, 2), 'open')

	// ---- what it is painted with: mud, and what the dead feed

	paint(map, () => 1, 'tidalMud', ['forestFloor', 0.45, 6], ['cinder', 0.25, 4], ['scree', 0.15, 3])
	paint(map, patches(8, 7, 0.5), 'ash', ['cinder', 0.4, 3])
	paint(map, disc(hill.x, hill.z, 11, 6), 'forestFloor', ['scree', 0.25, 3], ['tidalMud', 0.3, 2.5])
	// the way the armies came, every year the same way
	paint(map, box(field.x - 2.4, field.z - 22, field.x + 2.6, field.z + 2, 3), 'tidalMud', ['forestFloor', 0.4, 2.5], ['path', 0.25, 2])

	// ---- what still grows: thin and grey, thickest on the graves

	const open = both(not(stage), not(disc(hill.x, hill.z, 4, 2)))
	sow(map, both(open, patches(5, 9, 0.55)), STYLE.dryGrass)
	sow(map, both(open, patches(3, 6, 0.4, 0.4)), STYLE.snowGrass)
	mow(map, stage)
	sow(map, both(stage, not(box(field.x - 6, field.z - 22, field.x + 7, field.z - 6, 1)), patches(3, 4, 0.5)), STYLE.dryGrass)
	// the copses that burnt, far enough to be shapes in the fog; the hill's own tree stands alone
	wood(
		map,
		both((x, z) => ease(27, 38, from(x, z)), not(disc(hill.x, hill.z, 17, 5)), patches(12, 14, 0.5, 0.35)),
		'burnt',
		{ density: 1.3 }
	)
	scatter(
		map,
		both(open, (x, z) => ease(8, 14, from(x, z))),
		'cinders',
		{ density: 0.08 }
	)
	scatter(map, open, 'darkBoulders', { density: 0.012 })
	doodad(map, 'forest/dead_tree_3', { x: hill.x - 0.4, z: hill.z + 0.6 }, { scale: 1.9, yaw: 0.7, tint: [0.5, 0.48, 0.5], blocks: 0.8 })

	// ---- the dead of four hundred years

	// rows, where somebody still had the time; each leans its own way
	const lean = rough(3, 2, 2)
	for (let row = 0; row < 4; row++)
		for (let i = 0; i < 9; i++) {
			const place = { x: field.x - 12.5 + i * 2.6 + (row % 2) * 1.2, z: field.z - 1.5 + row * 3.1 + lean(i * 3, row * 5) }
			// (none on the way, none where the hill's foot is)
			if (Math.abs(place.x - field.x) < 2.6 || Math.hypot(place.x - hill.x, place.z - hill.z) < 4) continue
			if ((i * 7 + row * 3) % 5 === 0) continue
			doodad(map, `harrowfell/grave_${1 + ((i + row * 2) % 3)}`, place, {
				yaw: (lean(i * 9, row * 7) - 0.5) * 0.9,
				roll: (lean(i * 5, row * 11) - 0.5) * 0.32,
				tint: WET
			})
		}
	// the grave somebody has come to, and the ones beside it
	doodad(map, 'harrowfell/grave_2', at(TITLE.grave), { yaw: 3.9, roll: 0.06, tint: [0.7, 0.64, 0.7] })
	doodad(map, 'harrowfell/grave_1', at({ x: 6.9, z: -7.6 }), { yaw: 3.2, roll: -0.14, tint: WET })
	doodad(map, 'harrowfell/grave_3', at({ x: 8.4, z: -9.6 }), { yaw: 2.9, roll: 0.2, tint: WET })
	// what nobody buried
	doodad(map, 'harrowfell/fallen_arms_1', at({ x: 0.9, z: -6.2 }), { yaw: 0.7, pitch: 1.42, y: 0.02, tint: ROTTED })
	doodad(map, 'harrowfell/fallen_arms_2', at({ x: -5.6, z: -5.2 }), { yaw: 2.6, pitch: -1.45, y: 0.04, tint: ROTTED })
	doodad(map, 'harrowfell/fallen_arms_3', at({ x: 6.2, z: -3.6 }), { yaw: 1.3, tint: ROTTED })
	doodad(map, 'harrowfell/bones_1', at({ x: -1.6, z: -4.4 }), { yaw: 1.1 })
	doodad(map, 'harrowfell/bones_2', at({ x: 2.4, z: -1.2 }), { yaw: 4.2 })
	doodad(map, 'harrowfell/bones_1', at({ x: -7.4, z: 2.6 }), { yaw: 2.9 })
	doodad(map, 'harrowfell/arrows_1', at({ x: -0.6, z: -8.6 }), { yaw: 0.4 })
	doodad(map, 'harrowfell/arrows_2', at({ x: -4.4, z: -1.4 }), { yaw: 2.2 })
	doodad(map, 'harrowfell/burnt_cart', at({ x: -8.2, z: -3.4 }), { yaw: 0.9, roll: 0.14, blocks: 1.2 })
	doodad(map, 'harrowfell/cart_wheel', at({ x: -6.3, z: -2.2 }), { yaw: 0.3, pitch: 1.2, y: 0.1, tint: ROTTED })
	// the stakes of the last army to hold the hill, and of the one before
	for (const [dx, dz, yaw, model] of [
		[-4.6, 4.2, 0.35, 'spikes'],
		[-1.2, 3.2, 0.1, 'palisade_broken'],
		[5.4, 3.8, -0.3, 'spikes'],
		[8.6, 5.6, -0.6, 'palisade_broken'],
		[-8.8, 6.4, 0.7, 'spikes']
	] as const)
		doodad(map, `harrowfell/${model}`, at({ x: dx, z: dz }), { yaw, tint: ROTTED })
	// three peoples' standards, each where its bearer fell: the colours are what is left of them
	doodad(map, 'harrowfell/standard_torn_1', at({ x: -6.6, z: -6.4 }), { yaw: 0.3, roll: 0.24 })
	doodad(map, 'harrowfell/standard_torn_2', at({ x: 7.6, z: 0.6 }), { yaw: -0.5, roll: -0.18 })
	doodad(map, 'harrowfell/banner_salt', at({ x: -10.4, z: 1.2 }), { yaw: 0.9, roll: 0.2, tint: [0.66, 0.74, 0.72] })
	doodad(map, 'harrowfell/banner_wind', at({ x: 10.8, z: 3.6 }), { yaw: -0.8, roll: -0.16, tint: [0.76, 0.72, 0.6] })
	doodad(map, 'harrowfell/banner_kiln', { x: hill.x + 2.6, z: hill.z - 1.2 }, { yaw: 0.2, roll: 0.1, tint: [0.8, 0.7, 0.66] })
	doodad(map, 'harrowfell/siege_ladder', at({ x: 3.6, z: 5.2 }), { yaw: 1.9, pitch: 1.3, y: 0.2, tint: ROTTED })
	// crows, on what gives them a seat
	for (const [dx, dz, yaw, y] of [
		[-8.2, -3.4, 2.2, 1.25],
		[7.6, 0.6, 0.8, 0],
		[-1.2, 3.2, 3.6, 0],
		[2.9, -1.4, 5.1, 0]
	])
		doodad(map, 'harrowfell/crow', at({ x: dx, z: dz }), { yaw, y, animation: 'idle' })

	// ---- what moves: a farm still burning past the hill, mist in the low places

	for (const [dx, dz, size] of [
		[-17, 30, 2.4],
		[21, 38, 3]
	]) {
		const farm = at({ x: dx, z: dz })
		effect(map, 'smoke', farm, { height: 1.2, params: { size: size * 1.7, darkness: 0.6, rate: 4 } })
		light(map, farm, { color: [1, 0.42, 0.14], range: 8 * size, intensity: 1.8, flicker: 0.35, height: 1.4, when: 'always' })
	}
	alive(map, both(open, disc(field.x, field.z + 6, 26, 8)), 'ground-mist', { every: 8, most: 18 })

	for (const [name, place] of Object.entries(TITLE)) point(map, name, at(place))
	return finish(nobodyStarts(map), { names: Object.keys(TITLE) })
}
