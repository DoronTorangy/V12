/**
 * Every model of `public/models/harrowfell` in rows, a theme after the other, under the play camera's light and wind: where one
 * is looked at beside people and the wilds' trees before it is put on a map. What a theme does not name stands in the last rows
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GameMap } from '@v12-engine/engine'
import { PLAYER } from '../../src/ids'
import { environments } from '../../src/look/environments'
import { doodad, finish, fresh, place } from './lib'

const FOLDER = join(import.meta.dirname, '../../public/models/harrowfell')
const WIDTH = 400
const MARGIN = 30
const GAP = 1.4

/** The beginnings of a theme's names, in the order they stand */
const THEMES: Record<string, string[]> = {
	war: [
		'ring_stone',
		'seat_',
		'banner_',
		'standard_',
		'tent_',
		'campfire',
		'cook_pot',
		'fallen_arms',
		'arrows_',
		'palisade',
		'spikes',
		'siege_ladder',
		'cart.',
		'burnt_cart',
		'grave_',
		'bones_',
		'signpost',
		'bridge_',
		'ruin_'
	],
	coast: [
		'old_king',
		'causeway_',
		'harbor_',
		'lighthouse',
		'lamp_post',
		'fisher_house',
		'net_loft',
		'wreck_',
		'rowboat',
		'powder_raft',
		'dock_',
		'mooring_',
		'net_rack',
		'fish_rack',
		'crab_pots',
		'barrel',
		'crate',
		'rope_coil',
		'buoy',
		'sea_',
		'wind_pine',
		'shell_',
		'coral_',
		'kelp_',
		'driftwood_',
		'whale_'
	],
	grass: [
		'dead_giant',
		'standing_stone',
		'yurt_',
		'kite_',
		'prayer_flags',
		'fence',
		'flat_tree',
		'hay_',
		'hide_frame',
		'cairn_',
		'nest_pole',
		'wind_chimes',
		'cart_wheel',
		'antlers',
		'milestone',
		'flowers_',
		'thorn_bush'
	],
	menu: [
		'menu_',
		'war_table',
		'lever',
		'ship_wheel',
		'slider_',
		'bell_post',
		'iron_gate',
		'board_',
		'hanging_board',
		'book_stand',
		'chest',
		'lantern',
		'stone_tablet',
		'plaque_',
		'candles',
		'scrolls'
	],
	dead: [
		'gallows_',
		'breaking_wheel',
		'gibbet_',
		'stakes_',
		'banner_fallen_',
		'grave_row_',
		'grave_open',
		'mass_grave',
		'burial_mound_',
		'old_armour_',
		'old_bones_',
		'dead_ox',
		'dead_cow',
		'dead_horse',
		'crows_'
	],
	farms: [
		'farmhouse_',
		'barn_',
		'mill_',
		'siege_wreck_',
		'altar_wayside_',
		'stray_cart_',
		'refugee_camp_',
		'old_well_',
		'rotten_fence_',
		'dead_hedge_',
		'dead_bush_',
		'dead_grass_',
		'dead_reeds_',
		'dead_weeds_',
		'scarecrow',
		'haystack_',
		'trench_',
		'war_palisade_',
		'war_stakes_',
		'wheel_tracks_',
		'puddle_',
		'mud_',
		'ash_',
		'blood_'
	],
	street: ['silk_house_', 'silk_walk', 'silk_stairs', 'white_hall'],
	gallowmere: ['gallow_wall', 'gallow_tower_', 'gallow_gate', 'gallow_hall', 'gallow_chapel', 'nursery_bed_', 'nursery_beds', 'bone_stand'],
	harborfall: ['harbor_house_', 'harbor_palace', 'fish_market', 'town_bridge', 'lamp_tower', 'quay_', 'terrace_', 'lantern_ship'],
	door: ['last_door', 'door_dark', 'door_thread', 'door_man', 'door_open', 'door_pillar', 'oathbone_', 'ring_table'],
	halls: [
		'cold_wall',
		'cold_window',
		'cold_column',
		'great_furnace',
		'mould_table',
		'mould_rack',
		'nursery_table',
		'clay_organ',
		'kiln_throne',
		'water_stairs',
		'cold_gate',
		'hide_tent_',
		'bone_post',
		'bone_fence'
	],
	kinfall: ['kin_cliff_', 'kin_poles_', 'kin_lift', 'kin_tomb', 'kin_steps', 'kin_bundles_', 'long_bridge'],
	fortress: [
		'rib_tower',
		'bone_wall',
		'sea_door',
		'bone_pen',
		'promise_wall',
		'throne_of_doors',
		'bone_stair',
		'bone_arch',
		'street_sign',
		'sewer_mouth'
	],
	life: ['gull', 'crow', 'moths', 'butterfly', 'fish.', 'crab.', 'hare', 'deer', 'sheep', 'lizard', 'frog'],
	far: ['far_']
}

/** The rows: what no theme names before what is seen from far off, which takes the most room */
const ORDER = [...Object.keys(THEMES).filter((theme) => theme !== 'far'), 'rest', 'far']

/** How wide and deep a model is, and how far it hangs under its origin, from what its file says of its points */
function sizeOf(file: string): { wide: number; deep: number; under: number } {
	const bytes = readFileSync(join(FOLDER, file))
	const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString()) as {
		nodes: { mesh?: number; translation?: number[]; scale?: number[]; children?: number[] }[]
		meshes: { primitives: { attributes: { POSITION: number } }[] }[]
		accessors: { min: number[]; max: number[] }[]
	}
	const low = [0, 0, 0]
	const high = [0, 0, 0]
	const walk = (index: number, at: number[]): void => {
		const node = gltf.nodes[index]
		const here = at.map((value, k) => value + (node.translation?.[k] ?? 0))
		for (const { attributes } of node.mesh === undefined ? [] : gltf.meshes[node.mesh].primitives) {
			const { min, max } = gltf.accessors[attributes.POSITION]
			for (let k = 0; k < 3; k++) {
				const size = node.scale?.[k] ?? 1
				low[k] = Math.min(low[k], here[k] + min[k] * size)
				high[k] = Math.max(high[k], here[k] + max[k] * size)
			}
		}
		for (const child of node.children ?? []) walk(child, here)
	}
	const children = new Set(gltf.nodes.flatMap((node) => node.children ?? []))
	gltf.nodes.forEach((_, index) => children.has(index) || walk(index, [0, 0, 0]))
	return { wide: 2 * Math.max(high[0], -low[0]), deep: 2 * Math.max(high[2], -low[2]), under: -low[1] }
}

export default function scenery(): GameMap {
	// (not the lighter levels, nor the great wave, which is for films)
	const files = readdirSync(FOLDER).filter((file) => file.endsWith('.glb') && !file.includes('.lod') && !file.startsWith('breaker_'))
	// (the longest beginning that fits: `harbor_house_1` is not of the coast, `crows_1` not of what lives)
	const fits = (file: string) => (theme: string) => Math.max(0, ...THEMES[theme].map((start) => (file.startsWith(start) ? start.length : 0)))
	const themeOf = (file: string) => {
		const long = fits(file)
		const best = Object.keys(THEMES).reduce((one, other) => (long(other) > long(one) ? other : one))
		return long(best) ? best : 'rest'
	}
	const rankOf = (file: string) => THEMES[themeOf(file)]?.findIndex((start) => file.startsWith(start)) ?? 0
	// (each row as deep as its deepest, the near rows first: the camera looks up the map)
	const rows: { theme: string; deep: number; things: { file: string; x: number; under: number }[] }[] = []
	for (const theme of ORDER) {
		let x = Infinity
		for (const file of files.filter((each) => themeOf(each) === theme).sort((a, b) => rankOf(a) - rankOf(b) || a.localeCompare(b))) {
			const { wide, deep, under } = sizeOf(file)
			if (x + wide > WIDTH) {
				rows.push({ theme, deep: 0, things: [] })
				x = 0
			}
			const row = rows[rows.length - 1]
			row.things.push({ file, x: x + wide / 2, under })
			row.deep = Math.max(row.deep, deep)
			x += wide + GAP
		}
	}
	const deep = 14 + rows.reduce((sum, row) => sum + row.deep + GAP * 2, 0)
	const map = fresh({
		id: 'scenery',
		name: 'The scenery in rows',
		// (a map is 512 cells a side at most: wider rows where this grows past it)
		played: { width: WIDTH, depth: Math.ceil(deep) },
		margin: MARGIN,
		tile: 'meadow',
		environment: environments.harbor
	})
	// people and the wilds' trees, to measure by
	const folk = ['tidesworn', 'cinderhart', 'stormshepherd', 'palewing', 'clawtide', 'ashraker', 'barbcaster', 'duskneedle']
	folk.forEach((type, i) => place(map, type, PLAYER, { x: MARGIN + 42 + i * 3, z: MARGIN + 5 }))
	const trees = ['pine_1', 'oak_1', 'fir_1', 'bare_tree_1', 'bush_1', 'oak_autumn_1']
	trees.forEach((tree, i) => doodad(map, `wilds/${tree}`, { x: MARGIN + 6 + i * 5, z: MARGIN + 5 }))
	let z = MARGIN + 12
	for (const row of rows) {
		console.log(
			`  ${row.theme} at z ${Math.round(z + row.deep / 2)}: ${row.things.map(({ file, x }) => `${file.slice(0, -4)} ${Math.round(MARGIN + x)}`).join(', ')}`
		)
		// (a model's front looks up the map as made: turned to the play camera)
		for (const { file, x, under } of row.things)
			doodad(map, `harrowfell/${file.slice(0, -4)}`, { x: MARGIN + x, z: z + row.deep / 2 }, { yaw: Math.PI, y: under > 1 ? under + 0.2 : 0 })
		z += row.deep + GAP * 2
	}
	return finish(map)
}
