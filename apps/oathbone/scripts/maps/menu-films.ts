/**
 * The films' place (`src/menu/places/films.ts`): what is left of a chapel at night. Its north wall is hung with pictures of
 * the war, candles burn before them, and one who collects such things stands and looks. Broken columns lead up to it, ash falls
 * through where the roof was. Small: nothing of it lies further than the fog lets one see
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
	scatter,
	wood
} from './lib'

/** Where the things of the place stand, from its middle: the wall's middle, who looks at it, where the camera is, the way back */
export const FILMS_WALL = {
	wall: { x: 1.3, z: 0.6 },
	hero: { x: -4.1, z: -0.4 },
	camera: { x: 0, z: -8 },
	// (under the first column's pictures, where the wall is bare)
	back: { x: -1, z: -0.9 }
}

export default function menuFilms(): GameMap {
	const map = fresh({
		id: 'menu-films',
		name: 'The chapel of pictures',
		description: 'Somebody has kept a picture of everything',
		played: { width: 40, depth: 40 },
		margin: 30,
		tile: 'ash',
		height: 7,
		environment: skies.films,
		seats: lands
	})
	const middle = middleOf(map)
	const at = (x: number, z: number) => ({ x: middle.x + x, z: middle.z + z })
	const clear: Field = box(middle.x - 9, middle.z - 14, middle.x + 9, middle.z + 2, 1.5)
	flatten(map, at(0, -3), 15, { edge: 5, height: 7 })
	keep(map, clear, 'bare')
	paint(map, () => 1, 'ash', ['nightSoil', 0.45, 5], ['cinder', 0.25, 4])
	const seen = both(not(clear), disc(middle.x, middle.z + 4, 24, 6))
	wood(map, both(seen, not(disc(middle.x, middle.z, 11, 2))), 'dead', { density: 1 })
	scatter(map, seen, 'cinders', { density: 0.3 })

	const stone: [number, number, number] = [0.42, 0.4, 0.42]
	for (const [model, x, z, scale, yaw] of [
		['harrowfell/ruin_floor', 0, -2.4, 1.6, 0],
		['harrowfell/ruin_wall', -5.4, 2.6, 1.7, 0],
		['harrowfell/ruin_wall', 0.4, 2.9, 1.7, 0],
		['harrowfell/ruin_wall', 6.2, 2.6, 1.7, 0],
		['harrowfell/ruin_column', -6.9, -0.6, 1.4, 0.2],
		['harrowfell/ruin_column', 6.9, -0.6, 1.4, 1.1],
		['harrowfell/ruin_column_broken', -7.6, -4.4, 1.4, 2],
		['harrowfell/ruin_column_broken', 7.6, -4.4, 1.4, 0.7],
		['harrowfell/ruin_arch', 0, 8, 1.8, 0]
	] as const)
		doodad(map, model, at(x, z), { scale, yaw, blocks: 0.5, tint: stone })
	doodad(map, 'harrowfell/bones_2', at(5.7, -1.4), { yaw: 2.1, scale: 1 })
	doodad(map, 'harrowfell/old_king_1', at(-6.2, 1), { yaw: 3, scale: 1, tint: [0.6, 0.56, 0.54] })

	// candles along the wall's foot, and a fire at either end of it
	for (const [x, z, yaw] of [
		[-2, -0.5, 0.3],
		[0.2, -0.7, 1.7],
		[2.5, -0.6, 2.9],
		[4.7, -0.5, 4.2]
	]) {
		doodad(map, 'harrowfell/candles', at(x, z), { yaw, scale: 0.9 })
		light(map, at(x, z), { color: [1, 0.66, 0.36], range: 3.4, intensity: 0.9, flicker: 0.2, when: 'always', height: 0.8 })
	}
	for (const x of [-6, 6.1]) {
		doodad(map, 'harrowfell/brazier', at(x, -1.9), { scale: 1 })
		effect(map, 'embers', at(x, -1.9), { height: 0.9, params: { size: 0.5, rate: 4, radius: 0.3 } })
		light(map, at(x, -1.9), { color: [1, 0.44, 0.16], range: 7, intensity: 1.7, flicker: 0.25, when: 'always', height: 1.7 })
	}
	alive(map, clear, 'ash-fall', { every: 7, most: 6, params: { rate: 4 } })

	for (const [name, place] of Object.entries(FILMS_WALL)) point(map, name, at(place.x, place.z))
	return finish(nobodyStarts(map), { names: Object.keys(FILMS_WALL) })
}
