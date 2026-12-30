/**
 * The trophies' places (`src/menu/places/trophies.ts`): for each people a small piece of its own land, with a bare round in its
 * middle where one of them stands on a stand to be looked at from all sides. A tide flat in rain for the Brinehold, a kiln
 * yard for the Coldforge, a windy ridge for the Windhollow, a lamp-lit grove for the Mothveil, dead ground for the
 * Dreadmourn. Each a map of its own, for each has its own weather; small, so that it is there in a moment
 */
import type { GameMap } from '@v12-engine/engine'
import { trophySkies } from '../../src/menu/skies'
import { lands, nobodyStarts } from './menu-lands'
import {
	alive,
	both,
	either,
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
	raise,
	rough,
	scatter,
	wood
} from './lib'

export type TrophyLand = keyof typeof trophySkies

/** Where the things of a place stand, from its middle: who is looked at, and where the camera starts from */
export const TROPHY = {
	stand: { x: 0, z: 0 },
	camera: { x: 0, z: -7 }
}

type Tint = [number, number, number]
/** What stands round the bare middle: a model, where from the middle, how large, turned how, tinted how */
type Dressing = readonly [model: string, dx: number, dz: number, scale: number, yaw: number, tint?: Tint]

const DARK: Tint = [0.5, 0.5, 0.52]

const DRESSING: Record<TrophyLand, readonly Dressing[]> = {
	brinehold: [
		['harrowfell/wreck_ribs', -6.5, 7.5, 1.5, 0.5, DARK],
		['harrowfell/wreck_mast', 7.5, 9, 1.4, 2.4, DARK],
		['harrowfell/sea_stack_2', -11, 14, 1.6, 1, DARK],
		['harrowfell/net_rack', 5.5, 4.5, 1.1, -0.5],
		['harrowfell/buoy', -4.5, 3.6, 1, 1.2],
		['harrowfell/rowboat', 9, 2, 1, 2.1, DARK],
		['harrowfell/rope_coil', 3.2, 2.6, 1, 0.3],
		['harrowfell/banner_salt', -7.5, 3, 1.1, 0.4]
	],
	coldforge: [
		// (the great kiln far off and aside, in the smoke: its fire is not what is looked at here)
		['harrowfell/great_furnace', 13, 23, 1.25, 3.5, DARK],
		['harrowfell/pot_1', -4.2, 3.4, 1.2, 0.4],
		['harrowfell/pot_3', -5.2, 4.6, 1.3, 1.4],
		['harrowfell/pot_broken', 4.4, 3, 1.2, 2],
		['harrowfell/shards_1', 3.2, 4.2, 1.2, 0.2],
		['harrowfell/brazier', -6.4, 1.2, 1.1, 0],
		['harrowfell/brazier', 6.4, 1.2, 1.1, 0],
		['harrowfell/banner_kiln', 7.6, 5, 1.2, -0.5],
		['harrowfell/cold_column', -8.5, 7, 1.2, 0.3, DARK],
		['harrowfell/brick_wall', -9.5, 3.4, 1.2, 1.2, DARK]
	],
	windhollow: [
		['harrowfell/prayer_flags', -5, 5, 1.3, 0.4],
		['harrowfell/prayer_flags', 6, 6.5, 1.3, -0.6],
		['harrowfell/cairn_1', 4.4, 3.2, 1.2, 1],
		['harrowfell/cairn_2', -6.6, 2.2, 1.1, 2],
		['harrowfell/standing_stone_1', -9, 8, 1.5, 0.6, DARK],
		['harrowfell/standing_stone_3', 9.5, 9, 1.6, 2.3, DARK],
		['harrowfell/wind_chimes', 7.4, 2.4, 1.2, 0.2],
		['harrowfell/kite_1', -3.2, 8.2, 1.2, 0.8],
		['harrowfell/banner_wind', -7.8, 5, 1.2, 0.5],
		['harrowfell/antlers', 3, 5.6, 1.1, 2.6]
	],
	mothveil: [
		['harrowfell/ruin_arch', 0, 8.5, 1.1, 0, DARK],
		['harrowfell/hanging_silk', -4.6, 5.4, 1.2, 0.3],
		['harrowfell/hanging_silk', 5, 6, 1.2, -0.4],
		['harrowfell/seat_moth', 6, 2.2, 1, -1.9],
		['harrowfell/stone_moth', -6.2, 2.4, 1.1, 1.2],
		['harrowfell/fern_1', -3.4, 4.2, 1.3, 0.3],
		['harrowfell/fern_1', 3.8, 5.2, 1.1, 1.9],
		['harrowfell/moth_sapling_1', -8.2, 6.4, 1.3, 0.7],
		['harrowfell/fern_1', 2.4, 3, 1.2, 1.1]
	],
	dreadmourn: [
		['harrowfell/dead_giant', 1, 10.5, 1.2, 2.8, DARK],
		['harrowfell/spikes', -5.4, 4.2, 1.2, 0.4],
		['harrowfell/spikes', 6, 5, 1.2, -0.6],
		['harrowfell/bones_1', -3.4, 2.8, 1.2, 1],
		['harrowfell/bones_2', 4, 2.6, 1.2, 2.2],
		['harrowfell/grave_open', -7, 1.6, 1.1, 0.5],
		['harrowfell/standard_torn_1', 7.4, 2.2, 1.2, -0.4],
		['harrowfell/tree_old_dead_2', -9.5, 8, 1.5, 0.9, [0.3, 0.28, 0.27]],
		['harrowfell/tree_old_dead_1', 10, 9, 1.6, 2.2, [0.3, 0.28, 0.27]],
		['harrowfell/fallen_arms_2', 2.6, 4.6, 1.1, 0.7],
		['harrowfell/burnt_cart', -8.5, 4.6, 1.1, 1.6, DARK]
	]
}

export function trophyLand(people: TrophyLand): GameMap {
	const map = fresh({
		id: `menu-trophy-${people}`,
		name: 'Where one of them stands',
		description: 'A piece of its own land',
		played: { width: 40, depth: 44 },
		margin: 30,
		tile: ({ brinehold: 'tidalMud', coldforge: 'cinder', windhollow: 'poorGrass', mothveil: 'moss', dreadmourn: 'ash' } as const)[people],
		height: 7,
		environment: trophySkies[people],
		seats: lands
	})
	const middle = middleOf(map)
	const at = (place: { x: number; z: number }) => ({ x: middle.x + place.x, z: middle.z + place.z })
	// bare: round where it stands, and from there to the camera, the wall of faces at its right and the sheet at its left
	const clear: Field = either(disc(middle.x, middle.z, 5.5, 3), box(middle.x - 9, middle.z - 16, middle.x + 13, middle.z + 3.4, 2))
	// (what is strewn and grows only as far as the fog lets one see: the map is there the sooner)
	const seen = both(not(clear), disc(middle.x, middle.z + 4, 26, 6))
	const hills = rough(6 + people.length, 16, 3)

	if (people === 'windhollow') {
		// a ridge: the land falls away on both sides of where it stands
		raise(map, not(box(middle.x - 40, middle.z - 19, middle.x + 40, middle.z + 9, 9)), (x, z) => -4 + hills(x, z) * 1.5)
		paint(map, () => 1, 'poorGrass', ['path', 0.3, 5], ['nightSoil', 0.16, 4])
		scatter(map, seen, 'highGrass', { density: 0.9 })
		scatter(map, seen, 'stones', { density: 0.25 })
	} else if (people === 'brinehold') {
		paint(map, () => 1, 'tidalMud', ['wetSand', 0.4, 6], ['seaSand', 0.14, 3])
		scatter(map, seen, 'beach', { density: 0.5 })
	} else if (people === 'coldforge') {
		raise(map, not(disc(middle.x, middle.z, 13, 8)), (x, z) => hills(x, z) * 3)
		paint(map, () => 1, 'cinder', ['warmBasalt', 0.4, 5], ['ash', 0.25, 4])
		scatter(map, seen, 'cinders', { density: 0.5 })
	} else if (people === 'mothveil') {
		raise(map, not(disc(middle.x, middle.z, 12, 8)), (x, z) => hills(x, z) * 2.5)
		paint(map, () => 1, 'moss', ['forestFloor', 0.4, 5], ['nightSoil', 0.2, 4])
		wood(map, both(not(disc(middle.x + 2, middle.z - 6, 14.5, 2)), disc(middle.x, middle.z + 4, 30, 6)), 'moth', { density: 1.5 })
		scatter(map, seen, 'petals', { density: 0.5 })
	} else {
		raise(map, not(disc(middle.x, middle.z, 13, 8)), (x, z) => hills(x, z) * 2.5)
		paint(map, () => 1, 'ash', ['nightSoil', 0.45, 5], ['cinder', 0.25, 4], ['warmBasalt', 0.1, 3])
		wood(map, both(not(disc(middle.x + 2, middle.z - 6, 15, 2)), disc(middle.x, middle.z + 4, 30, 6)), 'dead', { density: 1.1 })
		scatter(map, seen, 'cinders', { density: 0.3 })
	}
	flatten(map, { x: middle.x + 2, z: middle.z - 6 }, 14, { edge: 5, height: 7 })
	keep(map, clear, 'bare')

	// (what would stand where the wall or the sheet is, stands behind them)
	for (const [model, dx, dz, scale, yaw, tint] of DRESSING[people])
		doodad(map, model, at({ x: dx, z: dz < 3.6 && Math.abs(dx) > 2.4 ? dz + 4.4 : dz }), { scale, yaw, blocks: 0.5, ...(tint && { tint }) })

	if (people === 'brinehold') {
		effect(map, 'sea-spray', at({ x: -11, z: 13 }), {})
		alive(map, () => 1, 'ground-mist', { every: 8, most: 16, params: { color: '#9fb4b8' } })
	} else if (people === 'coldforge') {
		for (const dx of [-6.4, 6.4]) {
			const here = at({ x: dx, z: 5.6 })
			effect(map, 'campfire', here, { height: 0.9 })
			light(map, here, { color: [1, 0.5, 0.2], range: 7, intensity: 1.5, when: 'always', height: 1.6 })
		}
		effect(map, 'embers', at({ x: 0.5, z: 9 }), {})
		effect(map, 'smoke', at({ x: 0.5, z: 11 }), { height: 4, params: { size: 3, darkness: 0.6, rate: 3 } })
		light(map, at({ x: 0.5, z: 8.6 }), { color: [1, 0.42, 0.14], range: 11, intensity: 2.2, when: 'always', height: 2 })
	} else if (people === 'windhollow') {
		alive(map, () => 1, 'ground-mist', { every: 9, most: 12, params: { color: '#b8ad8c' } })
	} else if (people === 'mothveil') {
		for (const [dx, dz] of [
			[-5.6, 3.8],
			// (past the wall's far end wherever the largest of them has it stand)
			[11.5, 7],
			[-2, 9.5]
		]) {
			const here = at({ x: dx, z: dz })
			doodad(map, 'harrowfell/lamp_post', here, { yaw: dx, animation: 'swing' })
			light(map, here, { color: [1, 0.86, 0.6], range: 7, intensity: 1.5, when: 'always', height: 3 })
			effect(map, 'moths', here, { params: { height: 3.1, radius: 1.5 } })
			effect(map, 'glow', here, { params: { size: 0.7, height: 3.3, color: '#ffe0a0', light: 0 } })
		}
		alive(map, () => 1, 'fireflies', { every: 9, most: 10 })
		alive(map, () => 1, 'ground-mist', { every: 8, most: 14, params: { color: '#8f86b4' } })
	} else {
		for (const [dx, dz] of [
			[-5.4, 4.2],
			[6, 5]
		]) {
			effect(map, 'embers', at({ x: dx, z: dz }), {})
			light(map, at({ x: dx, z: dz }), { color: [1, 0.36, 0.12], range: 7, intensity: 1.4, when: 'always', height: 0.8 })
		}
		effect(map, 'smoke', at({ x: 1, z: 11 }), { height: 0.6, params: { size: 2.8, darkness: 0.7, rate: 3 } })
		alive(map, () => 1, 'ground-mist', { every: 7, most: 18, params: { color: '#6a4a3c' } })
		alive(map, clear, 'ash-fall', { every: 7, most: 8, params: { rate: 5 } })
	}

	for (const [name, place] of Object.entries(TROPHY)) point(map, name, at(place))
	return finish(nobodyStarts(map), { names: Object.keys(TROPHY) })
}
