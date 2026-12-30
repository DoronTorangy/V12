/** What people have left on the mountain, and what they live in: the village, the yards, the tunnels, the kiln, the kings under the snow */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { around, beside, disc, doodad, type DoodadOptions, effect, free, heightAt, keep, light, placesAlong, ring, slopeAt } from '../lib'
import { AT, lake, WAYS } from './land'
import { HEARTHS, LAMPS, NURSERIES } from './names'
import type { Ways } from './ways'

const degrees = (turn: number) => (turn * Math.PI) / 180
const FIRE: [number, number, number] = [1, 0.56, 0.24]
const EMBER: [number, number, number] = [1, 0.47, 0.12]

/** Things round a middle: model (Oathbone's where no folder is said), east and north of it, its turn in degrees, how far round it nothing walks, its size */
type Piece = readonly [model: string, dx: number, dz: number, turn: number, blocks?: number, scale?: number]
function lay(map: GameMap, middle: Vec2, pieces: readonly Piece[], more: DoodadOptions = {}): void {
	for (const [model, dx, dz, turn, blocks, scale] of pieces) {
		const at = { x: middle.x + dx, z: middle.z + dz }
		const foot = blocks && blocks >= 1 ? blocks * (scale ?? 1) * 1.7 : 0
		doodad(map, model.includes('/') ? model : `harrowfell/${model}`, at, {
			yaw: degrees(turn),
			y: -hangs(map, at, foot),
			...(blocks && { blocks }),
			...(scale && { scale }),
			...more
		})
	}
}

/** How far a wide flat foot would hang over the ground on a slope: what is built stands that much deeper in it */
function hangs(map: GameMap, { x, z }: Vec2, foot: number): number {
	const middle = heightAt(map, x, z)
	const sides = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4)
	return Math.max(0, ...sides.map((turn) => middle - heightAt(map, x + Math.sin(turn) * foot, z + Math.cos(turn) * foot)))
}

const smoke = (map: GameMap, at: Vec2, height: number, params: Record<string, unknown> = {}) =>
	effect(map, 'chimney', at, { height, params: { size: 0.9, ...params } })

/** A fire people sit round: seen, smoking, lit */
function fire(map: GameMap, at: Vec2, name?: string): void {
	doodad(map, 'harrowfell/campfire', at, { blocks: 0.6 })
	effect(map, 'campfire', at, { ...(name && { name, on: false }) })
	light(map, at, { color: FIRE, range: 11, intensity: 1.6, height: 1.2, flicker: 0.3, when: 'always', ...(name && { name, on: false }) })
}

/** Ashfoot: huts leant on dead kilns, for the brick keeps a little of the warmth */
function village(map: GameMap): void {
	lay(map, AT.ashfoot, [
		['dead_kiln', -15, 6, 120, 2.4],
		['dead_kiln', 15, -4, -80, 2.4],
		['dead_kiln', 5, 15, 170, 2.4],
		['tent_1', -17, -1, 100, 1.8],
		['tent_2', -13, 12, 140, 1.8],
		['tent_1', 16, 4, -100, 1.8],
		['tent_2', 13, -12, -40, 1.8],
		['tent_1', 0, 17, 180, 1.8],
		['tent_2', -9, -15, 30, 1.8],
		['kiln_chimney_2', -19, 10, 0, 1],
		['cart', -8, 7, 30, 1.2],
		['burnt_cart', 7, -14, 75, 1.2],
		['cook_pot', -11.4, -3.2, 0, 0.5],
		['cook_pot', 9.4, 5, 0, 0.5],
		['old_bellows', 18, 9, -60, 1],
		['pot_1', -14, 3, 0, 0.5],
		['pot_2', -13, 2, 40, 0.5],
		['pot_3', 13, 1.4, 0, 0.5],
		['pot_broken', 11, -7, 70],
		['minecart', 19, -9, 20, 0.9],
		['grave_1', -20, -7, 90],
		['grave_2', -21.4, -8, 85],
		['grave_3', -20.4, -9.6, 95],
		['grave_1', -22, -10.4, 80, 0, 0.6],
		['grave_2', -21, -12, 90, 0, 0.55]
	])
	for (const [dx, dz] of [
		[-15, 6],
		[5, 15]
	] as const)
		smoke(map, { x: AT.ashfoot.x + dx, z: AT.ashfoot.z + dz }, 4.6, { rate: 2 })
	for (const [i, at] of HEARTHS.entries()) fire(map, at, `hearthfire${i + 1}`)
	around(map, HEARTHS, ['harrowfell/pot_1', 'harrowfell/pot_2', 'harrowfell/crate_1'], {
		count: 4,
		from: 2.4,
		to: 4,
		share: 0.7,
		blocks: 0.4,
		seed: 21
	})
	// who sits there: seen, never anybody's target
	const sits: Piece[] = [
		['folk/kiln_mother', -1.7, 0.6, 110],
		['folk/kiln_child_1', 1.5, 0.9, -120],
		['folk/kiln_child_2', 0.4, -1.7, 10],
		['folk/kiln_child_3', 1.6, -0.7, -65]
	]
	for (const [i, at] of HEARTHS.entries()) lay(map, at, sits.slice(i, i + 3 - (i % 2)), { animation: 'Cower' })
}

/** What shuts the road: a wall of brick to both sides of each gate, up to where the slope is too steep to climb */
function walls(map: GameMap): void {
	for (const [gate, wide, from] of [
		[AT.lowerGate, 4.6, 6],
		[AT.greatGate, 5.6, 6.4]
	] as const)
		for (const side of [-1, 1])
			for (let i = 0; i < 5; i++) {
				const at = { x: gate.x + side * (from + i * wide * 0.82), z: gate.z }
				if (slopeAt(map, at.x, at.z) > 1.1 && i > 1) break
				doodad(map, i > 1 && i % 2 === 0 ? 'harrowfell/brick_wall_broken' : 'harrowfell/brick_wall', at, {
					scale: wide / 4,
					blocks: 1.9 * (wide / 4),
					y: -0.3
				})
			}
	const { greatGate, lowerGate } = AT
	lay(map, greatGate, [
		['brazier', -5, -4, 0, 0.5, 1.4],
		['brazier', 5, -4, 0, 0.5, 1.4],
		['banner_kiln', -6.5, -2.6, 180, 0.3, 1.2],
		['banner_kiln', 6.5, -2.6, 180, 0.3, 1.2]
	])
	lay(map, greatGate, [
		['siege_debris', -9, -8, 20, 1],
		['siege_debris', 10, -11, 130, 1],
		['fallen_arms_1', 3, -10, 40],
		['arrows_1', -4, -12, 0],
		['fallen_arms_2', -2, -7, 190],
		['spikes', -7, -14, 0, 1],
		['spikes', 7, -14, 0, 1]
	])
	// somebody has tried this gate before
	lay(map, greatGate, [
		['siege_ladder', -8.6, -1.9, 184, 0],
		['siege_ladder', 8.8, -5, 96, 0.6],
		['standard_torn_1', -3.4, -9, 170, 0.2],
		['standard_torn_2', 6.6, -8.4, 200, 0.2],
		['arrows_2', 1, -5, 40]
	])
	lay(map, lowerGate, [
		['banner_kiln', -5, -2, 180, 0.3],
		['banner_kiln', 5, -2, 180, 0.3],
		['spikes', -6, -6, 0, 1],
		['spikes', 6, -6, 0, 1],
		['burnt_cart', 7, -10, 60, 1.1]
	])
	for (const [x, z] of [
		[-5, -4],
		[5, -4]
	]) {
		effect(map, 'torch', { x: greatGate.x + x, z: greatGate.z + z }, { height: 1.8, scale: 1.4 })
		light(map, { x: greatGate.x + x, z: greatGate.z + z }, { color: EMBER, range: 9, intensity: 1.15, height: 2.6, flicker: 0.25, when: 'always' })
	}
}

/** The court of dead kilns, on the moths' road to the kilns' yards: seven that burned for their own towns, one after another gone out */
function court(map: GameMap): void {
	ring(map, AT.court, 11.5, 8, 'harrowfell/dead_kiln', { blocks: 2.4, uneven: 0.12, from: 0.35 })
	lay(map, AT.court, [
		['pot_broken', 2, 3, 20],
		['shards_1', -3, 1, 0],
		['shards_2', 4, -4, 60],
		['old_bellows', -5, 6, 200, 1],
		['slag_heap_1', -6, -6, 0, 1.8],
		['anvil', 6, 5, 40, 0.5]
	])
}

/** Chimneys, slag and rails round the kilns' camp */
function yards(map: GameMap): void {
	lay(map, AT.cinderyard, [
		['kiln_chimney_1', 14, 13, 0, 1.3],
		['kiln_chimney_1', 18, 5, 70, 1.3],
		['kiln_chimney_2', 17, -9, 0, 1.1],
		['kiln_chimney_2', -5, 19, 40, 1.1],
		['slag_heap_1', 10, 18, 0, 2],
		['slag_heap_2', 21, -2, 60, 2],
		['slag_heap_2', -14, 14, 120, 2],
		['minecart', 19, -13, 30, 0.9],
		['anvil', -12, -12, 20, 0.5]
	])
	for (const [dx, dz, height] of [
		[14, 13, 8],
		[18, 5, 8],
		[17, -9, 6],
		[-5, 19, 6]
	] as const)
		smoke(map, { x: AT.cinderyard.x + dx, z: AT.cinderyard.z + dz }, height, { size: 1.5, darkness: 0.6, rate: 5, color: '#8a7c7c' })
}

/** The moths' camp grows over what was there: the first silk on dead brick */
function moths(map: GameMap): void {
	lay(map, AT.mothcamp, [
		['moth_sapling_1', 16, 11, 0, 0.7],
		['moth_sapling_2', -13, -12, 90, 0.7],
		['moth_sapling_1', 6, -16, 40, 0.7],
		['web', 14, -13, 30],
		['cocoon_1', 15, -11, 0, 0.6],
		['cocoon_2', -6, 17, 70, 0.6],
		['glow_mushroom_3', 13, 14, 0, 0.6],
		['glow_mushroom_2', -14, -8, 0, 0.5],
		['stone_moth', 18, 3, 90, 1],
		['thorn_wall_1', 10, -16, 20, 1.6],
		['thorn_wall_2', 1, -18, 0, 1.6]
	])
	for (const [dx, dz] of [
		[16, 11],
		[-13, -12],
		[13, 14],
		[6, -16]
	])
		light(map, { x: AT.mothcamp.x + dx, z: AT.mothcamp.z + dz }, { color: [0.62, 0.46, 1], range: 9, intensity: 1.1, height: 1.6, when: 'always' })
}

/** The old tunnels: arches of brick across the rifts, rails nobody has used since the kilns up here went out */
function tunnels(map: GameMap, lines: Vec2[][]): void {
	for (const line of lines) {
		for (const [i, at] of placesAlong(line, 4, 0).entries()) {
			doodad(map, i % 5 === 3 ? 'harrowfell/rail_curve' : 'harrowfell/rail_straight', at, { yaw: at.facing + Math.PI / 2, tint: [0.8, 0.76, 0.76] })
			if (i % 4 === 1) doodad(map, 'harrowfell/tunnel_arch', at, { yaw: at.facing })
		}
		for (const at of placesAlong(line, 13, 2.6))
			light(map, at, { color: EMBER, range: 9, intensity: 1.5, height: 1.4, flicker: 0.2, when: 'always', halo: 0.25 })
		beside(map, line, ['harrowfell/lava_rock_1', 'harrowfell/lava_rock_2', 'harrowfell/lava_rock_3', 'harrowfell/basalt_1', 'harrowfell/shards_1'], {
			every: 3,
			aside: 3.4,
			sides: 2,
			share: 0.6,
			uneven: 1.4,
			scale: [0.6, 1.2],
			seed: 31
		})
	}
	lay(map, AT.tunnelMouth, [
		['brick_wall_broken', -6, 0, 10, 1.6],
		['brick_wall_broken', 6, 1, -14, 1.6],
		['minecart', -4, -5, 60, 0.9],
		['signpost', 4, -6, 200, 0.3]
	])
	lay(map, AT.sleepers, [
		['bones_1', 2, 3, 0],
		['bones_2', -3, -2, 70],
		['minecart', -4, 3, 100, 0.9],
		['pot_broken', 3, -3, 0]
	])
	effect(map, 'embers', AT.tunnelVent, { params: { radius: 3, rate: 14 } })
}

/** The Black Furnace: a mouth in the mountain as wide as a street, chimneys above it, braziers before it */
function kiln(map: GameMap): void {
	const { kiln: at, kilnMouth: mouth } = AT
	doodad(map, 'harrowfell/blackfurnace_mouth', mouth, { yaw: Math.PI, name: 'mouth' })
	lay(map, mouth, [
		['kiln_chimney_1', -15, -1.5, 0, 1.3, 1.9],
		['kiln_chimney_1', 15.5, -1.5, 80, 1.3, 2.1],
		['kiln_chimney_2', -20, 3, 30, 1.1, 1.6],
		['kiln_chimney_2', 21, 2, 200, 1.1, 1.5]
	])
	for (const [dx, dz, high] of [
		[-15, -1.5, 14],
		[15.5, -1.5, 16],
		[-20, 3, 9],
		[21, 2, 9]
	] as const)
		smoke(map, { x: mouth.x + dx, z: mouth.z + dz }, high, { size: 2.2, darkness: 0.7, rate: 6, color: '#7c6a6a' })
	light(
		map,
		{ x: mouth.x, z: mouth.z - 9 },
		{ name: 'kilnglow', color: EMBER, range: 30, intensity: 0.7, height: 7, flicker: 0.18, when: 'always', priority: 5 }
	)
	effect(map, 'embers', { x: mouth.x, z: mouth.z - 3 }, { name: 'kilnsparks', height: 1, params: { radius: 4, rate: 30, size: 1.6 } })
	effect(
		map,
		'smoke',
		{ x: mouth.x, z: mouth.z + 6 },
		{ name: 'kilnsmoke', height: 16, params: { size: 5, darkness: 0.75, rate: 5, color: '#8c6c66' } }
	)
	for (const [i, spot] of LAMPS.entries()) {
		doodad(map, 'harrowfell/brazier', spot, { scale: 1.6, blocks: 0.7 })
		effect(map, 'campfire', spot, { name: `lampfire${i + 1}`, height: 1.9, on: false })
		light(map, spot, { name: `lampfire${i + 1}`, color: FIRE, range: 16, intensity: 0.65, height: 5, flicker: 0.2, when: 'always', on: false })
	}
	// the children were put where it is warm
	for (const [i, spot] of NURSERIES.entries()) {
		lay(map, spot, [
			['tent_1', i ? 3 : -3, 2, i ? -120 : 120, 1.8],
			['pot_1', i ? 3 : -3, -1.6, 0, 0.5],
			['crate_1', i ? 1.4 : -1.4, 2.4, 20, 0.5]
		])
		lay(
			map,
			spot,
			[
				['folk/kiln_mother', 0, 1.2, 180],
				['folk/kiln_child_1', -1.1, 0.2, 150],
				['folk/kiln_child_2', 1, 0, 200],
				['folk/kiln_child_3', 0.1, -0.7, 185]
			],
			{ animation: 'Idle_A' }
		)
		keep(map, disc(spot.x, spot.z, 4, 1), 'open')
	}
	lay(map, at, [
		['banner_kiln', -7, -13, 180, 0.3, 1.3],
		['banner_kiln', 7, -13, 180, 0.3, 1.3],
		['pot_2', -14, 6, 0, 0.6, 1.4],
		['pot_3', 14, 5, 0, 0.6, 1.4],
		['slag_heap_1', -19, 5, 40, 1.9],
		['slag_heap_2', 20, 4, 0, 1.9]
	])
}

/** Kings from before the peoples: whoever walks past sees a hand, a crown, half a face */
function kings(map: GameMap): void {
	for (const [x, z, turn, scale] of [
		[88, 74, 190, 1.3],
		[134, 77, 200, 1.2],
		[82, 128, 185, 1.5],
		[141, 124, 215, 1.4],
		[36, 78, 195, 1.4],
		[92, 165, 190, 1.1],
		[190, 66, 220, 1.6]
	] as const) {
		doodad(map, 'harrowfell/buried_king', { x, z }, { yaw: degrees(turn), scale, blocks: 2 * scale })
		doodad(map, 'harrowfell/snow_drift_1', { x: x + 2.4, z: z - 1.6 }, { yaw: degrees(turn + 40), scale })
	}
}

/** Trees the spray of the lake has frozen into, round its shore: one sees from far off where the ice begins */
function frozen(map: GameMap): void {
	for (let i = 0; i < 26; i++) {
		const turn = (i / 26) * Math.PI * 2 + (i % 3) * 0.05
		const at = { x: AT.lake.x + Math.sin(turn) * (31 + (i % 4)), z: AT.lake.z + Math.cos(turn) * (19.5 + (i % 3) * 1.2) }
		if (lake(at.x, at.z) > 0 || !free(map, at)) continue
		doodad(map, `harrowfell/frozen_tree_${(i % 3) + 1}`, at, { yaw: i * 2.4, scale: 0.9 + (i % 4) * 0.12, blocks: 0.7 })
	}
}

/** The camp of the four: each people's own tents, the coast's walls round them */
function camp(map: GameMap): void {
	lay(map, AT.camp, [
		['banner_salt', -5, 18.5, 180, 0.3],
		['banner_salt', 5, 18.5, 180, 0.3],
		['banner_wind', 9.5, 19.5, 180, 0.3],
		['banner_moth', 14, 17, 180, 0.3],
		['palisade', -12, 16.4, 12, 1.7],
		['palisade', -16.4, 14.6, 30, 1.7],
		['palisade', 19, 14.6, -30, 1.7],
		['yurt_1', 21, 7, -100, 2.4],
		['mushroom_house', 22, 0, -90, 2.2],
		['cart', -20, 6, 80, 1.2],
		['crates', -19, 2, 10, 0.9],
		['barrels', -20, -3, 60, 0.9],
		['hay_1', 18, 11, 0, 0.9],
		['tent_1', -20.4, -8, 100, 1.8],
		['war_table', 3.5, 14, 0, 0.9]
	])
	fire(map, { x: AT.camp.x - 5, z: AT.camp.z + 13 })
	fire(map, { x: AT.camp.x + 17, z: AT.camp.z + 4 })
}

export function standing(map: GameMap, laid: Ways, cut: { lines: Vec2[][] }): void {
	camp(map)
	village(map)
	walls(map)
	court(map)
	yards(map)
	moths(map)
	tunnels(map, cut.lines)
	kiln(map)
	kings(map)
	frozen(map)
	beside(map, laid.road, 'harrowfell/lamp_post', {
		every: 13,
		aside: 4.6,
		sides: 2,
		share: 0.55,
		uneven: 0.4,
		lamp: { height: 2.8, when: 'always', range: 9, halo: 0.2 },
		blocks: 0.3,
		seed: 41
	})
	beside(map, laid.crown, 'harrowfell/brazier', {
		every: 9,
		aside: 5,
		sides: 2,
		uneven: 0.3,
		lamp: { height: 1.8, when: 'always', color: EMBER, range: 9 },
		blocks: 0.5,
		seed: 42
	})
	beside(map, laid.oldrail, ['harrowfell/rail_straight'], { every: 4, aside: 0.01, share: 0.75, turn: Math.PI / 2, uneven: 0.15, seed: 43 })
	beside(map, laid.lakeside, ['harrowfell/cairn_1', 'harrowfell/cairn_2', 'harrowfell/milestone'], {
		every: 11,
		aside: 3.4,
		share: 0.8,
		uneven: 0.6,
		blocks: 0.5,
		seed: 44
	})
	beside(map, laid.silkway, ['harrowfell/glow_mushroom_1', 'harrowfell/glow_mushroom_2', 'harrowfell/lantern_string'], {
		every: 8,
		aside: 3.4,
		sides: 2,
		share: 0.6,
		uneven: 0.8,
		seed: 45
	})
	// boats that were on the lake when it froze
	for (const [x, z, turn] of [
		[44, 101, 40],
		[69, 108, 130],
		[70, 89, 200]
	] as const)
		doodad(map, 'harrowfell/rowboat', { x, z }, { yaw: degrees(turn), roll: 0.25, y: -0.25, tint: [0.8, 0.88, 0.96] })
	// drifts where the wind drops them
	for (const [i, at] of [...placesAlong(WAYS.road, 9, 7), ...placesAlong(WAYS.lakeside, 9, -6), ...placesAlong(WAYS.oldrail, 8, 6)].entries())
		if (free(map, at, 1.5)) doodad(map, `harrowfell/snow_drift_${1 + (i % 2)}`, at, { yaw: at.facing + i, scale: 0.8 + (i % 3) * 0.3 })
}
