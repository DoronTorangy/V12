/**
 * The opening's ground (`cinematics/opening.ts`): a bowl of high ground round the Meetstone, where four countries meet.
 * On the play camera's screen: up and right the kiln mountains, up and left the moth wood, down and left the salt coast,
 * down and right the high grass. Each has a road in to the ring, along which its people come
 */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { environments } from '../../src/look/environments'
import {
	alive,
	along,
	beside,
	blob,
	both,
	camera,
	circle,
	disc,
	doodad,
	ease,
	effect,
	either,
	type Field,
	finish,
	flatten,
	fresh,
	heightAt,
	keep,
	light,
	middleOf,
	neutral,
	not,
	paint,
	paintSteep,
	patches,
	point,
	pond,
	raise,
	region,
	ridges,
	road,
	rough,
	scatter,
	sea,
	sow,
	STYLE,
	times,
	wearDown,
	wood
} from './lib'

/** Where each country lies from the ring: degrees from the top of the screen, clockwise */
const LIES = { mountains: 45, grass: 135, coast: 225, mothwood: 315 }
const SEA = 1
const BOWL = 9

export default function meeting(): GameMap {
	const map = fresh({
		id: 'meeting',
		name: 'The Meetstone',
		description: 'Where the four countries meet',
		played: { width: 140, depth: 140 },
		tile: 'meadow',
		height: BOWL,
		environment: environments.meeting
	})
	const ring = middleOf(map)

	// ---- the four countries: how much of each is at a place, each frayed into the next

	const strays = rough(21, 34, 3)
	const country = (lies: number, half = 45, soft = 9): Field => {
		return (x, z) => {
			const [dx, dz] = [x - ring.x, z - ring.z]
			const away = Math.hypot(dx, dz)
			const turned = (Math.atan2(dx, dz) * 180) / Math.PI + (strays(x, z) - 0.5) * 50
			const apart = Math.abs(((((turned - lies) % 360) + 540) % 360) - 180)
			return ease(half + soft, half - soft, apart) * ease(9, 26, away)
		}
	}
	const mountains = country(LIES.mountains)
	const grassland = country(LIES.grass)
	const coast = country(LIES.coast)
	const mothwood = country(LIES.mothwood)
	const from = (x: number, z: number) => Math.hypot(x - ring.x, z - ring.z)

	// what is seen of each from the ring: a way left open through its trees, as wide as said in degrees to each side
	const view = (lies: number, half: number): Field => {
		return (x, z) => {
			const turned = (Math.atan2(x - ring.x, z - ring.z) * 180) / Math.PI
			return ease(half + 7, half - 3, Math.abs(((((turned - lies) % 360) + 540) % 360) - 180))
		}
	}
	const seaView = view(226, 15)
	const kilnView = view(43, 13)
	const goldView = view(133, 26)

	// ---- the land's shape

	const hills = rough(5, 38, 4)
	const crests = ridges(9, 70, 6)
	raise(
		map,
		(x, z) => ease(14, 40, from(x, z)),
		(x, z) => (hills(x, z) - 0.5) * 7
	)
	// the mountains' feet climb out of the bowl, their shoulders past the bounds
	raise(map, country(LIES.mountains, 38, 30), (x, z) => {
		const up = ease(20, 105, from(x, z))
		return up * (10 + crests(x, z) * 34)
	})
	raise(map, mothwood, (x, z) => -3.5 * ease(18, 45, from(x, z)) + (hills(x * 1.7, z * 1.7) - 0.5) * 4)
	raise(map, grassland, (x, z) => (hills(x * 0.8 + 90, z * 0.8) - 0.4) * 9 * ease(20, 60, from(x, z)))

	// the coast: the bowl's lip, then down to a bay
	const shoreline = rough(31, 26, 4)
	const bay: Field = (x, z) => {
		const lies = (LIES.coast * Math.PI) / 180
		const out = (x - ring.x) * Math.sin(lies) + (z - ring.z) * Math.cos(lies)
		const aside = Math.abs((x - ring.x) * Math.cos(lies) - (z - ring.z) * Math.sin(lies))
		return ease(34, 58, out + (shoreline(x, z) - 0.5) * 22 - aside * 0.16)
	}
	// nothing stands between the ring and the water: the ground only falls
	raise(map, both(coast, seaView), (x, z) => Math.min(0, BOWL + 0.4 - ease(15, 48, from(x, z)) * (BOWL - SEA - 0.9) - heightAt(map, x, z)))
	sea(map, bay, SEA, { deepFrom: 0.82 })

	// ---- where the opening plays

	flatten(map, ring, 10, { edge: 9, height: BOWL + 0.6 })
	const ledge = { x: ring.x + 34, z: ring.z + 40 }
	flatten(map, ledge, 4, { edge: 6 })
	keep(map, disc(ring.x, ring.z, 13, 1), 'open')
	neutral(map, 'meetstone', ring, 'meetstone')

	const out = (lies: number, away: number): Vec2 => ({
		x: ring.x + Math.sin((lies * Math.PI) / 180) * away,
		z: ring.z + Math.cos((lies * Math.PI) / 180) * away
	})
	const roads = {
		saltroad: road(map, [out(225, 9), out(236, 24), out(222, 38), out(228, 52)], { name: 'saltroad', width: 4, others: [['seaSand', 0.3]], seed: 3 }),
		kilnroad: road(map, [out(45, 9), out(34, 26), out(52, 42), out(40, 62), out(47, 90)], {
			name: 'kilnroad',
			width: 4,
			tile: 'cinder',
			others: [['scree', 0.35]],
			seed: 4
		}),
		grassroad: road(map, [out(135, 9), out(126, 30), out(140, 55), out(134, 95)], { name: 'grassroad', width: 4, seed: 5 }),
		mothroad: road(map, [out(315, 9), out(326, 28), out(308, 48), out(316, 92)], {
			name: 'mothroad',
			width: 3.5,
			others: [['forestFloor', 0.4]],
			seed: 6
		})
	}
	const worn = either(...Object.values(roads).map((line) => along(line, 3, 2)))

	// ponds in the moth wood's hollows
	const ponds = [blob(ring.x - 40, ring.z + 24, 8), blob(ring.x - 26, ring.z + 52, 7, { seed: 9 }), blob(ring.x - 66, ring.z + 48, 11, { seed: 5 })]
	for (const water of ponds) pond(map, both(water, not(worn)))
	wearDown(map, coast, 1)

	// ---- what it is painted with

	const beach: Field = (x, z) => ease(SEA + 2.6, SEA + 1.1, heightAt(map, x, z)) * ease(0, 0.1, bay(x, z))
	const high =
		(least: number, most: number): Field =>
		(x, z) =>
			ease(least, most, heightAt(map, x, z))
	paint(map, not(either(mountains, grassland, coast, mothwood)), 'meadow', ['lushGrass', 0.4])
	paint(map, coast, 'meadow', ['lushGrass', 0.3], ['seaSand', 0.25])
	paint(map, grassland, 'goldGrass', ['meadow', 0.25, 11])
	paint(map, mothwood, 'moss', ['forestFloor', 0.45], ['nightSoil', 0.25, 9])
	paint(
		map,
		times(mothwood, (x, z) => ease(35, 60, from(x, z))),
		'nightSoil',
		['moss', 0.35],
		['forestFloor', 0.3]
	)
	paint(map, mountains, 'scree', ['cinder', 0.4, 9], ['ash', 0.25])
	paint(map, both(mountains, high(20, 25)), 'snowPatches', ['scree', 0.2])
	paint(map, both(mountains, high(25, 31)), 'snow', ['snowPatches', 0.2])
	paintSteep(map, coast, 0.8, 'shingle')
	paint(map, beach, 'seaSand', ['shingle', 0.2])
	paint(map, (x, z) => ease(SEA + 0.75, SEA + 0.35, heightAt(map, x, z)) * bay(x, z), 'wetSand', ['tidalMud', 0.2])
	paint(map, worn, 'path', ['meadow', 0.12])
	paint(map, both(worn, mountains), 'cinder', ['scree', 0.35])
	paint(map, disc(ring.x, ring.z, 9.5, 1.5), 'saltFlags', ['moss', 0.1, 2.5])

	// ---- what grows

	const open = both(not(worn), not(disc(ring.x, ring.z, 9, 3)))
	sow(map, both(open, not(either(mountains, grassland, coast, mothwood))), STYLE.flowers)
	sow(map, both(open, coast, not(beach)), STYLE.saltGrass)
	sow(map, both(open, grassland), STYLE.highGrass)
	sow(map, both(open, mothwood), STYLE.ferns)
	sow(
		map,
		times(both(open, mothwood), (x, z) => ease(34, 55, from(x, z))),
		STYLE.glowPlants
	)
	sow(map, both(open, mountains, not(high(14, 20)), patches(3, 8, 0.4)), STYLE.dryGrass)
	sow(map, both(open, mountains, high(18, 24), patches(4, 7, 0.35)), STYLE.snowGrass)

	const clearing: Field = (x, z) => ease(17, 30, from(x, z))
	wood(map, both(mothwood, clearing), 'moth', { density: 1.15 })
	wood(
		map,
		both(mountains, (x, z) => ease(24, 36, from(x, z)), not(high(17, 24)), patches(12, 20, 0.7, 0.3), not(kilnView)),
		'fir'
	)
	wood(map, both(mountains, high(16, 21), not(high(34, 40)), patches(13, 18, 0.65, 0.3)), 'snow')
	wood(map, both(grassland, clearing, patches(14, 24, 0.22, 0.3), not(goldView)), 'gold')
	wood(map, both(coast, clearing, not(beach), patches(15, 18, 0.45, 0.3), not(seaView)), 'shore')
	// the bowl's own few trees, where the countries run into each other
	wood(map, both(not(either(mountains, grassland, coast, mothwood)), clearing, patches(16, 14, 0.4, 0.3)), 'green')
	scatter(map, both(open, not(either(mountains, grassland, coast, mothwood))), 'meadow', { density: 0.12 })
	scatter(map, both(grassland, open), 'highGrass', { density: 0.1 })
	scatter(map, both(grassland, open), 'paleBoulders', { density: 0.006 })
	scatter(map, beach, 'beach', { density: 0.16 })
	scatter(map, both(coast, open), 'paleBoulders', { density: 0.02 })
	scatter(map, both(mothwood, open), 'petals', { density: 0.14 })
	scatter(map, both(mountains, open), 'stones', { density: 0.22 })
	scatter(map, both(mountains, open), 'darkBoulders', { density: 0.035 })
	for (const water of ponds) scatter(map, (x, z) => ease(0.02, 0.3, water(x, z)) * ease(0.75, 0.5, water(x, z)), 'bank', { density: 0.6 })

	// ---- what tells each land from afar

	// two stones of each people where its road comes to the ring, their signs to the middle
	for (const [i, lies] of [LIES.coast, LIES.mountains, LIES.grass, LIES.mothwood].entries())
		for (const side of [-21, 21]) {
			const at = lies + side
			doodad(map, `harrowfell/ring_stone_${i + 1}`, out(at, 11.8), { yaw: ((at + 180) * Math.PI) / 180, scale: 0.78, blocks: 1 })
		}
	// the salt coast: a lighthouse on its point, an old wreck in the surf
	doodad(map, 'harrowfell/lighthouse', out(241, 56), { yaw: 0.6, blocks: 4 })
	doodad(map, 'harrowfell/wreck_ribs', out(219, 47), { yaw: 0.9, roll: 0.12 })
	doodad(map, 'harrowfell/wreck_bow', out(214, 52), { yaw: 2.3, roll: -0.15 })
	for (const at of [out(222, 53), out(233, 50)]) effect(map, 'sea-spray', at, { params: { size: 1.4 } })
	// the kilns: fires on the slope and their smoke over the firs
	for (const [lies, away, size] of [
		[38, 50, 1.3],
		[47, 63, 2],
		[52, 47, 1.1],
		[41, 78, 2.6]
	]) {
		const kiln = out(lies, away)
		effect(map, 'smoke', kiln, { height: 1.5, params: { size: size * 1.8, darkness: 0.45, rate: 6 } })
		effect(map, 'embers', kiln, { params: { size: size, rate: 5, radius: size } })
		light(map, kiln, { color: [1, 0.45, 0.16], range: 9 * size, intensity: 2.2, flicker: 0.3, height: 1.6, when: 'always' })
	}
	alive(map, both(mountains, high(18, 24)), 'snow-drift', { every: 16, most: 14 })
	// the high grass: a few leaves on the wind
	alive(map, both(grassland, clearing), 'falling-leaves', { every: 17, most: 14, params: { radius: 7, rate: 2.5 } })
	// the moth wood: lamps along its road and among its trees, mist about their feet
	const lamp = { color: [1, 0.78, 0.45] as [number, number, number], range: 9, intensity: 1.7, when: 'always' as const, height: 3 }
	beside(map, roads.mothroad, 'harrowfell/lamp_post', { every: 9, aside: 2.8, sides: 2, share: 0.6, lamp })
	for (const [lies, away] of [
		[304, 25],
		[311, 31],
		[322, 27],
		[329, 33],
		[298, 36],
		[318, 41],
		[335, 28],
		[307, 45]
	]) {
		const at = out(lies, away)
		effect(map, 'glow', at, { params: { size: 0.7, height: 3.4, color: '#ffc873', light: 1.5 } })
		effect(map, 'moths', at, { params: { height: 3.2, radius: 1.6 } })
	}
	alive(map, both(mothwood, not(worn)), 'ground-mist', { every: 11, most: 26 })
	alive(map, mothwood, 'petals', { every: 13, most: 18 })
	for (const water of ponds) alive(map, water, 'dragonflies', { every: 8, most: 1 })

	// ---- the names the opening reads

	point(map, 'ring', ring)
	point(map, 'ledge', ledge, Math.PI + 0.7)
	for (const [name, lies] of Object.entries({ salt: 226, kiln: 43, grass: 133, moth: 317 })) point(map, name, out(lies, name === 'salt' ? 38 : 46))
	region(map, 'ringGround', circle(ring.x, ring.z, 13))
	camera(map, 'above', { x: ring.x, z: ring.z, distance: 60, yaw: 0, pitch: 0.95 })
	return finish(map, { names: ['ring', 'ledge', 'salt', 'kiln', 'grass', 'moth', 'saltroad', 'kilnroad', 'grassroad', 'mothroad'], apart: ['ledge'] })
}
