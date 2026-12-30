/**
 * The credits' place (`src/menu/places/credits.ts`): what the fire left of the moth wood. A glade of it, ash on the ground
 * and ash still falling; the trees stand black and bare, the old arch is cracked. Four banners of white silk hang in a row
 * along its north side with the names worked in them, hung up after the fire, the only clean things here; the Mothveil's
 * lamps burn between them, pale violet, and the moths have come back to them. The camera goes slowly along and back
 */
import type { GameMap } from '@v12-engine/engine'
import { skies } from '../../src/menu/skies'
import { lands, nobodyStarts } from './menu-lands'
import {
	alive,
	both,
	box,
	doodad,
	effect,
	type Field,
	finish,
	flatten,
	fresh,
	keep,
	light,
	middleOf,
	not,
	paint,
	point,
	raise,
	rough,
	scatter,
	wood
} from './lib'

/** Where the things of the place stand, from the glade's middle: the banners from west to east */
export const CREDITS = {
	camera: { x: 0, z: -8.5 },
	banner1: { x: -8.5, z: 0 },
	banner2: { x: -3.6, z: 0.5 },
	banner3: { x: 3.6, z: 0.5 },
	banner4: { x: 8.5, z: 0 },
	// (between the two middle banners, which hang apart for her)
	hero: { x: 0, z: 1.5 },
	back: { x: -10.4, z: -1.6 }
}

export default function menuCredits(): GameMap {
	const map = fresh({
		id: 'menu-credits',
		name: 'What is left of the wood',
		description: 'After the fire, ash still falling',
		played: { width: 44, depth: 40 },
		margin: 36,
		tile: 'ash',
		height: 7,
		environment: skies.credits,
		seats: lands
	})
	const glade = middleOf(map)
	const at = (place: { x: number; z: number }) => ({ x: glade.x + place.x, z: glade.z + place.z })

	const hills = rough(6, 18, 3)
	const clear: Field = box(glade.x - 13, glade.z - 13, glade.x + 13, glade.z + 4.5, 4)
	raise(map, not(clear), (x, z) => (hills(x, z) - 0.3) * 5)
	flatten(map, { x: glade.x, z: glade.z - 3 }, 11, { edge: 6, height: 7 })
	keep(map, clear, 'bare')

	paint(map, () => 1, 'ash', ['cinder', 0.4, 5], ['nightSoil', 0.3, 6], ['warmBasalt', 0.12, 3])
	paint(map, clear, 'ash', ['cinder', 0.3, 3], ['nightSoil', 0.25, 2.5])

	// the wood as the fire left it: black trunks close together, here and there one that did not fall
	wood(map, not(clear), 'burnt', { density: 2.6 })
	scatter(map, both(clear, not(box(glade.x - 9, glade.z - 12, glade.x + 9, glade.z + 1, 1))), 'cinders', { density: 0.3 })
	scatter(map, not(clear), 'cinders', { density: 0.12 })
	for (const [dx, dz, scale, yaw] of [
		[-15, 6, 1.1, 0.4],
		[15.5, 7.5, 1.2, 2.2],
		[-4.5, 12, 1, 1.3],
		[7.5, 13.5, 1.15, 4]
	])
		doodad(
			map,
			`moth/bare_tree_${1 + ((Math.abs(dx * 3) % 4) | 0)}`,
			{ x: glade.x + dx, z: glade.z + dz },
			{ scale: scale * 2, yaw, blocks: 0.5, tint: [0.42, 0.4, 0.46] }
		)
	for (const [dx, dz] of [
		[-11.5, 5.5],
		[10.5, 6.5],
		[-2, 9.5]
	])
		doodad(map, 'harrowfell/ash_stump', { x: glade.x + dx, z: glade.z + dz }, { yaw: dx })

	// right behind where she stands: three of the old trees, black, close together, so that she is seen against them
	for (const [dx, dz, scale, yaw] of [
		[-1.7, 4.6, 2.5, 0.9],
		[0.4, 5.6, 2.9, 2.6],
		[2.2, 4.4, 2.4, 4.4]
	])
		doodad(
			map,
			`moth/bare_tree_${1 + ((Math.abs(dx * 3) % 4) | 0)}`,
			{ x: glade.x + dx, z: glade.z + dz },
			{ scale, yaw, blocks: 0.5, tint: [0.2, 0.19, 0.22] }
		)

	// the Mothveil's lamps between the banners and off into the wood: pale violet, a few moths at each
	const lamp = { color: [0.74, 0.64, 1] as [number, number, number], range: 6, intensity: 1.3, when: 'always' as const, height: 3 }
	for (const [dx, dz, yaw] of [
		[-6.1, 3.4, 0.2],
		[6.1, 3.4, -0.2],
		[-12.3, 1.4, 0.8],
		[12.3, 1.4, -0.8],
		[3, 14, 0]
	]) {
		const here = { x: glade.x + dx, z: glade.z + dz }
		doodad(map, 'harrowfell/lamp_post', here, { yaw, animation: 'swing', tint: [0.7, 0.68, 0.8] })
		light(map, here, lamp)
		effect(map, 'moths', here, { params: { height: 3.1, radius: 1.5 } })
		effect(map, 'glow', here, { params: { size: 0.7, height: 3.3, color: '#c4b0ff', light: 0 } })
	}
	doodad(map, 'harrowfell/seat_moth', at({ x: 9.6, z: -3.5 }), { yaw: -1.9 })
	doodad(map, 'harrowfell/stone_moth', at({ x: -9.8, z: -1.5 }), { yaw: 1.2 })
	doodad(map, 'harrowfell/ruin_arch', at({ x: 0, z: 8.5 }), { yaw: 0 })
	doodad(map, 'harrowfell/ruin_column_broken', at({ x: -9, z: 5 }), { yaw: 0.4 })
	doodad(map, 'harrowfell/ruin_column_fallen', at({ x: 8.6, z: 5.4 }), { yaw: 2.2 })
	// where it still smokes, far in
	for (const [dx, dz] of [
		[-17, 14],
		[14, 17]
	])
		effect(map, 'smoke', { x: glade.x + dx, z: glade.z + dz }, { height: 0.6, params: { size: 2.6, darkness: 0.55, rate: 3 } })
	alive(map, () => 1, 'ground-mist', { every: 8, most: 20, params: { color: '#cfc8e6' } })
	alive(map, clear, 'ash-fall', { every: 7, most: 8, params: { rate: 5 } })

	for (const [name, place] of Object.entries(CREDITS)) point(map, name, at(place))
	return finish(nobodyStarts(map), { names: Object.keys(CREDITS) })
}
