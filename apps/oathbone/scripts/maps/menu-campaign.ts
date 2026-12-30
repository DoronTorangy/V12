/**
 * The campaign's place (`src/menu/places/campaign.ts`): the sea wall of Lantern Harbor, in a fog off the water. The war table
 * stands on the wall's walk; behind it the wall itself, one stretch of it broken, and through the gap the bay: the lamp on
 * its rock, lit, a wreck in the surf, the fishers' houses shut. The grass is thin and salt-burnt, the ground mud and shingle,
 * the trees behind have not had leaves in years. The camera looks north-west over the table into the fog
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
	type Field,
	finish,
	flatten,
	fresh,
	heightAt,
	keep,
	light,
	middleOf,
	not,
	paint,
	paintSteep,
	patches,
	point,
	raise,
	rough,
	scatter,
	sea,
	sow,
	STYLE,
	toward,
	wood
} from './lib'

const SEA = 1

/** Where the things of the place stand, from the headland's middle */
export const CAMPAIGN = {
	table: { x: 0, z: 0 },
	hero: { x: 2.95, z: 1.45 },
	wheel: { x: -2.3, z: 3.5 },
	camera: { x: 0.4, z: -5.6 },
	lamp: { x: -7, z: 34 }
}

/**
 * The place as it is while the harbor stands; with `lost`, as it is from the sixth chapter on: the wall breached in three
 * places, the lighthouse dark, the town under the wall burning (`menu-campaign-lost.ts`)
 */
export default function menuCampaign(lost = false): GameMap {
	const map = fresh({
		id: lost ? 'menu-campaign-lost' : 'menu-campaign',
		name: lost ? 'What is left of Lantern Harbor' : 'The sea wall of Lantern Harbor',
		description: lost ? 'Night, the town burning' : 'Night, a storm off the water',
		played: { width: 44, depth: 44 },
		margin: 38,
		tile: 'tidalMud',
		height: 9,
		environment: lost ? skies.campaignLost : skies.campaign,
		seats: lands
	})
	const head = middleOf(map)
	const from = (x: number, z: number) => Math.hypot(x - head.x, z - head.z)
	const swell = rough(9, 26, 3)

	// ---- the land: a headland, the bay north of it, the shore running off east and west behind

	const water: Field = (x, z) => toward({ x: head.x, z: head.z + 15 + (swell(x, z) - 0.5) * 10 }, 0, 16)(x, z)
	raise(
		map,
		() => 1,
		(x, z) => (swell(x, z) - 0.5) * 3
	)
	raise(map, toward({ x: head.x, z: head.z - 12 }, 180, 20), 5)
	sea(map, water, SEA, { deepFrom: 0.85 })
	flatten(map, { x: head.x, z: head.z + 3 }, 10, { edge: 5, height: 9 })
	keep(map, disc(head.x, head.z - 1, 7.5, 1), 'bare')
	// the lamp's rock in the bay
	const lamp = { x: head.x + CAMPAIGN.lamp.x, z: head.z + CAMPAIGN.lamp.z }
	raise(map, disc(lamp.x, lamp.z, 2.5, 5), 3.4)

	// ---- what it is painted with: mud and shingle, a little tired turf

	const low =
		(least: number, most: number): Field =>
		(x, z) =>
			ease(most, least, heightAt(map, x, z))
	paint(map, () => 1, 'tidalMud', ['shingle', 0.3, 5], ['forestFloor', 0.3, 7], ['cinder', 0.15, 6])
	paint(map, low(SEA + 0.6, SEA + 2.6), 'wetSand', ['shingle', 0.4], ['tidalMud', 0.3])
	paint(map, low(SEA + 0.2, SEA + 0.8), 'tidalMud', ['wetSand', 0.2])
	paintSteep(map, () => 1, 0.8, 'shingle')
	// the wall's walk: flagstones, worn, mud in their joints
	paint(map, disc(head.x, head.z + 2, 11, 3), 'saltFlags', ['tidalMud', 0.4, 2.5], ['cinder', 0.25, 1.8])

	// ---- what grows: salt grass that the wind has laid flat, and trees that gave up

	const turf = both(not(disc(head.x, head.z, 6.5, 2)), not(low(SEA + 0.4, SEA + 2.4)))
	// (nothing grows on the walk: dead grass only out where the cobbles end)
	sow(map, both(turf, patches(6, 5, 0.4), not(disc(head.x, head.z + 2, 13, 2))), STYLE.dryGrass)
	const inland = both(toward({ x: head.x, z: head.z - 9 }, 180, 10), (x, z) => ease(9, 16, from(x, z)))
	wood(map, inland, 'burnt', { density: 1.5 })
	wood(
		map,
		both((x, z) => ease(14, 22, from(x, z)), not(water), not(inland), patches(11, 14, 0.4, 0.3)),
		'burnt'
	)
	scatter(map, low(SEA + 0.5, SEA + 2.4), 'beach', { density: 0.2 })
	scatter(
		map,
		both(turf, (x, z) => ease(8, 12, from(x, z))),
		'darkBoulders',
		{ density: 0.03 }
	)

	// ---- the harbor under it

	doodad(map, 'harrowfell/lighthouse', lamp, { yaw: 0.6, blocks: 4 })
	if (!lost) {
		light(map, lamp, { color: [0.7, 1, 0.86], range: 30, intensity: 3, height: 15, when: 'always' })
		effect(map, 'glow', lamp, { params: { size: 3.4, height: 15, color: '#9df2d4', light: 0 } })
	}
	doodad(map, 'harrowfell/wreck_ribs', { x: head.x + 9, z: head.z + 24 }, { yaw: 0.9, roll: 0.12, y: -0.3 })
	doodad(map, 'harrowfell/wreck_bow', { x: head.x + 13, z: head.z + 27 }, { yaw: 2.3, roll: -0.15, y: -0.4 })
	doodad(map, 'harrowfell/wreck_mast', { x: head.x + 7, z: head.z + 28 }, { yaw: 0.2, roll: 0.5 })
	doodad(map, 'harrowfell/sea_stack_2', { x: head.x + 22, z: head.z + 40 }, { yaw: 1.2 })
	doodad(map, 'harrowfell/sea_arch', { x: head.x - 24, z: head.z + 46 }, { yaw: 0.4 })
	for (const [dx, dz, yaw, model] of [
		[-15, 12, 2.4, 'fisher_house_1'],
		[-20, 16, 2.9, 'fisher_house_2'],
		[-12, 17, 2.0, 'net_loft'],
		[16, 13, 3.9, 'fisher_house_3']
	] as const)
		doodad(map, `harrowfell/${model}`, { x: head.x + dx, z: head.z + dz }, { yaw, blocks: 2.2 })
	for (const [dx, dz, yaw] of [
		[-9, 17.5, 0.4],
		[-6, 18.5, 2.9],
		[4, 17, 1.2],
		[12, 18, 5.2]
	])
		doodad(map, 'harrowfell/rowboat', { x: head.x + dx, z: head.z + dz }, { yaw })
	for (const [dx, dz] of [
		[-3, 26],
		[6, 36],
		[-16, 30]
	])
		doodad(map, 'harrowfell/buoy', { x: head.x + dx, z: head.z + dz }, { animation: 'rock' })
	doodad(map, 'harrowfell/net_rack', { x: head.x - 10, z: head.z + 13.5 }, { yaw: 1.3 })
	doodad(map, 'harrowfell/fish_rack', { x: head.x + 10.5, z: head.z + 14 }, { yaw: 0.3 })
	// the wall behind the table: six stretches, one of them down, the bay seen through it
	for (const [dx, broken] of [
		[-15.5, lost],
		[-9.5, false],
		[-3.5, true],
		[2.5, lost],
		[8.5, lost],
		[14.5, false]
	] as const)
		doodad(map, `harrowfell/harbor_wall${broken ? '_broken' : ''}`, { x: head.x + dx, z: head.z + 11.6 }, { blocks: 2.4, tint: [0.42, 0.46, 0.48] })
	doodad(map, 'harrowfell/siege_debris', { x: head.x - 3.2, z: head.z + 10 }, { yaw: 0.4, tint: [0.42, 0.46, 0.48] })
	if (lost) {
		doodad(map, 'harrowfell/siege_debris', { x: head.x + 8.8, z: head.z + 9.8 }, { yaw: 2.2, tint: [0.42, 0.46, 0.48] })
		// the town under the wall: what burns of it is seen through the breaches and over the top
		for (const [dx, dz, yaw, model] of [
			[-4.5, 16.5, 2.8, 'farmhouse_1_burning'],
			[3.5, 17.5, 3.6, 'farmhouse_2_burning'],
			[9.5, 16, 2.2, 'farmhouse_1_ruin'],
			[-15, 16.5, 3.1, 'farmhouse_2_ruin']
		] as const)
			doodad(map, `harrowfell/${model}`, { x: head.x + dx, z: head.z + dz }, { yaw, blocks: 2.2, tint: [0.5, 0.46, 0.44] })
		for (const [dx, dz, size] of [
			[-14, 15, 2.6],
			[-4, 17, 3.4],
			[9, 15.5, 3],
			[17, 14, 2.4],
			[-21, 18, 2.2]
		]) {
			const fire = { x: head.x + dx, z: head.z + dz }
			effect(map, 'glow', fire, { params: { size: size * 1.8, height: 4.5, color: '#ff7a2a', light: 0 } })
			effect(map, 'embers', fire, { params: { size, rate: 7, radius: size } })
			effect(map, 'smoke', fire, { height: 2, params: { size: size * 1.8, darkness: 0.7, rate: 5 } })
			light(map, fire, { color: [1, 0.45, 0.14], range: 16, intensity: 2.6, height: 4, flicker: 0.3, when: 'always' })
		}
	}
	// on the walk itself: what a king's last council has
	doodad(map, 'harrowfell/banner_salt', { x: head.x + 5.4, z: head.z + 3.8 }, { yaw: 3.6, roll: 0.08, tint: [0.78, 0.84, 0.82] })
	doodad(map, 'harrowfell/standard_torn_1', { x: head.x - 6.2, z: head.z + 2.2 }, { yaw: 0.8, roll: -0.12 })
	doodad(map, 'harrowfell/crates', { x: head.x + 4.8, z: head.z - 1.2 }, { yaw: 0.5, tint: [0.7, 0.7, 0.72] })
	doodad(map, 'harrowfell/rope_coil', { x: head.x - 4.4, z: head.z + 3.2 }, {})
	doodad(map, 'harrowfell/barrels', { x: head.x - 5.4, z: head.z - 1.4 }, { yaw: 1.1, tint: [0.7, 0.7, 0.72] })
	doodad(map, 'harrowfell/fallen_arms_2', { x: head.x + 5.9, z: head.z + 1.4 }, { yaw: 1.2 })
	doodad(map, 'harrowfell/spikes', { x: head.x + 8.4, z: head.z - 2.6 }, { yaw: 1.2 })
	doodad(map, 'harrowfell/lamp_post', { x: head.x - 4.6, z: head.z + 4.6 }, { yaw: 0.4, animation: 'swing' })
	// (its glass is green, as every lamp of Brinehold's is)
	light(map, { x: head.x - 4.6, z: head.z + 4.6 }, { color: [0.62, 0.92, 0.84], range: 8, intensity: 1.5, height: 3, flicker: 0.12, when: 'always' })
	for (const [dx, dz] of [
		[6.4, 6.6],
		[-7.4, 6]
	]) {
		const here = { x: head.x + dx, z: head.z + dz }
		doodad(map, 'harrowfell/brazier', here, {})
		effect(map, 'embers', here, { params: { size: 0.5, rate: 3, radius: 0.3 } })
		light(map, here, { color: [1, 0.6, 0.28], range: 6, intensity: 1.2, height: 1.4, flicker: 0.25, when: 'always' })
	}
	doodad(map, 'harrowfell/crow', { x: head.x + 2.5, z: head.z + 11.6 }, { yaw: 2.6, y: 3.8, animation: 'idle' })
	doodad(map, 'harrowfell/crow', { x: head.x + 9.1, z: head.z + 11.6 }, { yaw: 3.4, y: 3.8, animation: 'idle' })
	for (const [dx, dz] of [
		[5, 30],
		[14, 26]
	])
		effect(map, 'sea-spray', { x: head.x + dx, z: head.z + dz }, { params: { size: 1.4 } })
	alive(map, low(SEA + 0.2, SEA + 3), 'ground-mist', { every: 9, most: 12 })

	for (const [name, at] of Object.entries(CAMPAIGN)) point(map, name, { x: head.x + at.x, z: head.z + at.z })
	return finish(nobodyStarts(map), { names: Object.keys(CAMPAIGN), apart: ['lamp'] })
}
