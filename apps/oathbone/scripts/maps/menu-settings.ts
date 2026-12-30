/**
 * The settings' place (`src/menu/places/settings.ts`): a camp of the Windhollow in the war's last years, in a wind full of
 * dust. The camera stands in the middle of a trodden round and turns: three stands of mechanisms about it, west, north and
 * east, signposts behind them. Behind them the yurts, the flags and the kites still pulling at their ropes; the grass round
 * the camp died standing and nobody has grazed it, the herds' bones lie in it, and the cairns are new
 */
import type { GameMap } from '@v12-engine/engine'
import { skies } from '../../src/menu/skies'
import { lands, nobodyStarts } from './menu-lands'
import {
	alive,
	both,
	disc,
	doodad,
	ease,
	effect,
	finish,
	flatten,
	fresh,
	keep,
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

/** How far from the camera the stands are, and which way each lies, in degrees from north */
export const ROUND = { far: 7, sound: -66, picture: 0, play: 66 }
const out = (degrees: number, far: number) => ({ x: Math.sin((degrees * Math.PI) / 180) * far, z: Math.cos((degrees * Math.PI) / 180) * far })

/** Where the things of the place stand, from the round's middle */
export const SETTINGS = {
	camera: { x: 0, z: 0 },
	sound: out(ROUND.sound, ROUND.far),
	picture: out(ROUND.picture, ROUND.far),
	play: out(ROUND.play, ROUND.far),
	// a signpost or two behind each stand, seen over it
	postSound: out(ROUND.sound + 15, ROUND.far + 2.4),
	postPictureLeft: out(ROUND.picture - 15, ROUND.far + 2.4),
	postPictureRight: out(ROUND.picture + 15, ROUND.far + 2.4),
	postPlay: out(ROUND.play - 15, ROUND.far + 2.4),
	ram: out(8, ROUND.far + 4.6)
}

export default function menuSettings(): GameMap {
	const map = fresh({
		id: 'menu-settings',
		name: 'A camp on the dead grass',
		description: 'Late in the day, the wind full of dust',
		played: { width: 44, depth: 44 },
		margin: 38,
		tile: 'path',
		height: 8,
		environment: skies.settings,
		seats: lands
	})
	const camp = middleOf(map)
	const from = (x: number, z: number) => Math.hypot(x - camp.x, z - camp.z)
	const at = (place: { x: number; z: number }) => ({ x: camp.x + place.x, z: camp.z + place.z })

	// ---- the land: long low hills, the camp on a flat among them

	const hills = rough(5, 30, 3)
	raise(
		map,
		(x, z) => ease(13, 34, from(x, z)),
		(x, z) => (hills(x, z) - 0.35) * 9
	)
	flatten(map, camp, 12, { edge: 9, height: 8 })
	keep(map, disc(camp.x, camp.z, 10.5, 1), 'bare')

	paint(map, () => 1, 'path', ['goldGrass', 0.3, 9], ['tidalMud', 0.3, 6], ['scree', 0.15, 4])
	paint(map, disc(camp.x, camp.z, 9.5, 3), 'path', ['tidalMud', 0.4, 2.5], ['scree', 0.15])

	const round = disc(camp.x, camp.z, 9.5, 1.5)
	const open = not(round)
	// what is left of the high grass, in patches; between them the short dry kind, and bare earth
	sow(map, both(open, patches(5, 9, 0.45)), STYLE.highGrass)
	sow(map, both(open, patches(7, 6, 0.4)), STYLE.dryGrass)
	mow(map, disc(camp.x, camp.z, 8.5, 1))
	// (dry grass only behind the stands: before them it would stand in front of their signs)
	sow(map, both(round, patches(2, 3, 0.6), not(disc(camp.x, camp.z, 8, 0.5))), STYLE.dryGrass)
	wood(
		map,
		both((x, z) => ease(24, 34, from(x, z)), patches(13, 18, 0.35, 0.3)),
		'burnt'
	)
	scatter(
		map,
		both(open, (x, z) => ease(10, 13, from(x, z))),
		'stones',
		{ density: 0.1 }
	)
	scatter(
		map,
		both(open, (x, z) => ease(12, 16, from(x, z))),
		'darkBoulders',
		{ density: 0.012 }
	)

	// ---- the camp behind the stands

	// (cloth a year in the dust, hides patched and smoked)
	const FADED: [number, number, number] = [0.46, 0.43, 0.38]
	const HIDE: [number, number, number] = [0.5, 0.45, 0.38]
	const behind = (degrees: number, far: number) => at(out(degrees, far))
	const turned = (degrees: number) => ((degrees + 180) * Math.PI) / 180
	doodad(map, 'harrowfell/yurt_1', behind(-34, 17), { yaw: turned(-34), blocks: 3, tint: HIDE })
	// (the nearest yurt burnt: a patched tent stands where it stood, what is left of the hearth still smoking before it)
	doodad(map, 'harrowfell/storm_tent_2', behind(28, 17.5), { yaw: turned(28) + 0.3, blocks: 2, scale: 1.25 })
	doodad(map, 'harrowfell/campfire', behind(24, 13.6), {})
	effect(map, 'smoke', behind(24, 13.6), { height: 0.4, params: { size: 1.3, darkness: 0.6, rate: 4 } })
	doodad(map, 'harrowfell/burnt_cart', behind(40, 19), { yaw: 1.1 })
	doodad(map, 'harrowfell/yurt_1', behind(-78, 18), { yaw: turned(-78), blocks: 3, scale: 0.9, tint: HIDE })
	doodad(map, 'harrowfell/yurt_2', behind(82, 17), { yaw: turned(82), blocks: 3, scale: 0.95, tint: HIDE })
	doodad(map, 'harrowfell/prayer_flags', behind(-14, 14.5), { yaw: turned(-14), tint: FADED, roll: 0.07 })
	doodad(map, 'harrowfell/prayer_flags', behind(48, 14), { yaw: turned(48), tint: FADED, roll: -0.09 })
	doodad(map, 'harrowfell/prayer_flags', behind(-66, 13.5), { yaw: turned(-66), tint: FADED, roll: 0.07 })
	doodad(map, 'harrowfell/kite_1', behind(-46, 15), { yaw: turned(-46), animation: 'fly', tint: FADED })
	doodad(map, 'harrowfell/kite_1', behind(66, 20), { yaw: turned(66), animation: 'fly', scale: 1.2, tint: FADED })
	doodad(map, 'harrowfell/nest_pole', behind(-4, 20), {})
	doodad(map, 'harrowfell/nest_pole', behind(98, 14), {})
	doodad(map, 'harrowfell/wind_chimes', behind(-20, 10.4), { yaw: turned(-20), animation: 'sway' })
	doodad(map, 'harrowfell/wind_chimes', behind(38, 10.6), { yaw: turned(38), animation: 'sway' })
	doodad(map, 'harrowfell/hide_frame', behind(-92, 11.5), { yaw: turned(-92) })
	// what the herds left, and who was buried since the grass died
	doodad(map, 'harrowfell/bones_1', behind(14, 13.4), { yaw: 0.6 })
	doodad(map, 'harrowfell/antlers', behind(20, 12.6), { yaw: 2.1 })
	doodad(map, 'harrowfell/bones_2', behind(-58, 12.4), { yaw: 4 })
	doodad(map, 'harrowfell/dead_giant', behind(52, 27), { yaw: 2.4 })
	// graves where the flags' lines end: one name on a strip for each
	doodad(map, 'harrowfell/grave_row_1', behind(-6, 15.5), { yaw: turned(-6) })
	doodad(map, 'harrowfell/grave_1', behind(-22, 13.2), { yaw: turned(-22) + 0.2 })
	doodad(map, 'harrowfell/grave_3', behind(56, 13.4), { yaw: turned(56) - 0.3 })
	doodad(map, 'harrowfell/grave_open', behind(70, 15), { yaw: turned(70) })
	doodad(map, 'harrowfell/cairn_2', behind(-8, 13.2), {})
	doodad(map, 'harrowfell/cairn_1', behind(34, 13.6), {})
	doodad(map, 'harrowfell/cairn_2', behind(-44, 21), {})
	doodad(map, 'harrowfell/spikes', behind(-26, 24), { yaw: turned(-26) })
	doodad(map, 'harrowfell/spikes', behind(8, 25), { yaw: turned(8) })
	doodad(map, 'harrowfell/standard_torn_2', behind(60, 12.4), { yaw: turned(60), roll: 0.16 })
	doodad(map, 'harrowfell/crow', behind(-92, 11.5), { yaw: 1, y: 2, animation: 'idle' })
	doodad(map, 'harrowfell/banner_wind', behind(-28, 11.6), { yaw: turned(-28), tint: [0.7, 0.66, 0.56], roll: 0.06 })
	doodad(map, 'harrowfell/banner_wind', behind(84, 11.2), { yaw: turned(84), tint: [0.7, 0.66, 0.56] })
	doodad(map, 'harrowfell/seat_wind', behind(72, 10.6), { yaw: turned(72) })
	doodad(map, 'harrowfell/cairn_1', behind(-104, 15), {})
	doodad(map, 'folk/markstone', behind(2, 31), { blocks: 1 })
	// the dust the wind carries: over the whole camp, thickest behind the stands
	alive(map, (x, z) => ease(30, 8, from(x, z)), 'ash-fall', {
		every: 9,
		most: 14,
		params: { radius: 9, height: 7, rate: 12, color: '#b9a57c', tint: '#e6c145' }
	})

	for (const [name, place] of Object.entries(SETTINGS)) point(map, name, at(place))
	return finish(nobodyStarts(map), { names: Object.keys(SETTINGS) })
}
