/**
 * Mission III, "What the Wind Owes": the high grass at noon. On the play camera's screen the herders' camp lies down and left in a hollow,
 * the Coldforge's works up and right where the grass ends and the mountains begin. The river Thrum runs between the two, from up left to
 * down right, with three fords. Five markstones: the cairn and the kites on the herders' side of it, the dead giant on its knoll in the
 * middle, the old fold and the ford on the other. Yesterday this was one pasture; the kilns' carts have been over it since
 */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../src/ids'
import { environments } from '../../src/look/environments'
import {
	alive,
	along,
	around,
	base,
	beside,
	blob,
	both,
	camera,
	cliff,
	disc,
	doodad,
	type DoodadOptions,
	ease,
	effect,
	either,
	everywhere,
	type Field,
	finish,
	flatten,
	ford,
	fresh,
	fromWater,
	grow,
	keep,
	neutral,
	nextId,
	not,
	paint,
	paintSteep,
	patches,
	path,
	place,
	placesAlong,
	point,
	raise,
	region,
	circle,
	ridges,
	ring,
	river,
	road,
	rough,
	scatter,
	sow,
	STYLE,
	toward,
	wander,
	wood
} from './lib'

const CAMP = { x: 58, z: 58 }
const KILN = { x: 146, z: 136 }
/** The five, by the names the mission knows them by */
export const STONES = {
	cairn: { x: 92, z: 58 },
	kites: { x: 52, z: 98 },
	giant: { x: 102, z: 100 },
	ford: { x: 146, z: 84 },
	fold: { x: 94, z: 142 }
}
/** Theirs since yesterday: all but the kites, where three strays from the moth wood sit */
const HELD_BY_KILN = ['cairn', 'giant', 'ford', 'fold']
/** From the camp down to the coast: the wain with the Howling Mast comes up it */
const COAST_ROAD: Vec2[] = [CAMP, { x: 44, z: 50 }, { x: 34, z: 36 }, { x: 14, z: 20 }, { x: 1, z: 10 }]
/** Up to the mountain, behind the kilns */
const MOUNTAIN_ROAD = [KILN, { x: 158, z: 146 }, { x: 166, z: 158 }, { x: 180, z: 174 }]
/** Where Bram and his herd are penned, their gate to the west */
const PENS = { x: 122, z: 126 }
/** Open grass on the way to the giant, with the whole land before it: where one meets somebody one does not ask in */
const PARLEY = { x: 78, z: 84 }
/** Off the way: an old barrow, the storm birds' crag, a vein somebody sits on */
const BARROW = { x: 42, z: 146 }
const ROOST = { x: 114, z: 38 }
const SPARE_VEIN = { x: 80, z: 38 }
/** Table rocks of brown stone, the landmarks of an open country: two one walks round, the others past the bounds */
const TABLES: (Vec2 & { radius: number; levels: number })[] = [
	{ x: 122, z: 53, radius: 8, levels: 2 },
	{ x: 70, z: 130, radius: 7, levels: 2 },
	{ x: 14, z: 74, radius: 10, levels: 3 },
	{ x: 8, z: 88, radius: 6, levels: 2 },
	{ x: 60, z: 180, radius: 11, levels: 3 },
	{ x: 76, z: 176, radius: 6, levels: 2 },
	{ x: 186, z: 66, radius: 10, levels: 3 },
	{ x: 104, z: 12, radius: 9, levels: 3 },
	{ x: 28, z: 14, radius: 8, levels: 2 }
]

const DUSTY: [number, number, number] = [0.9, 0.64, 0.56]

const degrees = (angle: number) => (angle * Math.PI) / 180

export default function windsteads(): GameMap {
	const map = fresh({
		id: 'windsteads',
		name: 'What the Wind Owes',
		description: 'Five markstones in the high grass',
		played: { width: 140, depth: 132 },
		tile: 'meadow',
		height: 7,
		environment: environments.windsteads,
		seats: [
			{
				id: PLAYER,
				name: 'Windhollow',
				team: 1,
				color: [0.16, 0.62, 0.78],
				controller: 'person',
				start: CAMP,
				resources: { gold: 700, lumber: 260 }
			},
			{ id: ALLY, name: 'Brinehold', team: 1, color: [0.93, 0.76, 0.36], controller: 'nobody', start: { x: 44, z: 50 } },
			{ id: ENEMY, name: 'Coldforge', team: 2, color: [0.86, 0.22, 0.12], controller: 'computer', start: KILN },
			{ id: RIVAL, name: 'Coldforge watch', team: 2, color: [0.86, 0.22, 0.12], controller: 'nobody', start: { x: 140, z: 122 } }
		]
	})
	for (const player of map.players) player.race = player.id === ALLY ? 'brinehold' : player.team === 1 ? 'windhollow' : 'coldforge'
	// (who has a start and nothing on the map is given a hall there: Brinehold only comes to talk, and the watch lives in the kilns' camp)
	map.players = map.players.map((seat) => (seat.id === ALLY || seat.id === RIVAL ? { ...seat, start: undefined } : seat))

	// ---- the land's shape: long swells, a hollow, a knoll, a ridge, and the mountains' first step

	const swells = rough(5, 40, 3)
	const rises = rough(23, 19, 2)
	raise(map, everywhere, (x, z) => (swells(x, z) - 0.5) * 8 + (rises(x, z) - 0.5) * 4.2)
	raise(map, disc(STONES.giant.x + 1, STONES.giant.z + 1, 19, 14), 4.6)
	raise(map, along([{ x: 36, z: 92 }, STONES.kites, { x: 66, z: 108 }], 8, 11), 3.2)
	const crests = ridges(9, 60, 5)
	const foothills = toward({ x: 158, z: 150 }, 48, 70)
	raise(map, foothills, (x, z) => 5 + crests(x, z) * 26 * ease(168, 215, x * 0.62 + z * 0.62))
	for (const { x, z, radius, levels } of TABLES) cliff(map, blob(x, z, radius, { ragged: 0.22, edge: 3 }), levels)

	const thrum = wander(
		[
			{ x: 1, z: 152 },
			{ x: 26, z: 134 },
			{ x: 58, z: 118 },
			{ x: 80, z: 106 },
			{ x: 96, z: 80 },
			{ x: 124, z: 70 },
			{ x: 152, z: 56 },
			{ x: 199, z: 40 }
		],
		3
	)
	const banks = river(map, thrum, { width: 7.5, banks: 6, deep: true })

	// ---- the two camps

	// (the wood behind the kilns leaves the mountain road free)
	keep(map, along(MOUNTAIN_ROAD, 4.5, 1), 'open')
	// (before the trees behind the camp, or they stand on it)
	keep(map, along(COAST_ROAD, 5, 0.5), 'open')
	base(map, { name: 'camp', at: CAMP, back: 225, wood: 'gold', radius: 16 })
	base(map, { name: 'kiln', at: KILN, back: 45, wood: 'burnt', radius: 16 })
	for (const [name, at] of Object.entries(STONES)) {
		flatten(map, at, 4.5, { edge: 5 })
		if (HELD_BY_KILN.includes(name)) place(map, 'markstone', ENEMY, at, { name })
		else neutral(map, 'markstone', at, name)
	}
	for (const at of [PENS, BARROW, ROOST, PARLEY]) flatten(map, at, 8, { edge: 6 })
	neutral(map, 'goldvein', SPARE_VEIN, 'spareVein').amount = 8000
	neutral(map, 'goldvein', { x: 160, z: 106 }, 'ashVein').amount = 9000

	/** Buildings and people by how far they stand from the middle of their camp */
	const stand = (owner: number, middle: Vec2) => (type: string, dx: number, dz: number, name?: string) =>
		place(map, type, owner, { x: middle.x + dx, z: middle.z + dz }, name ? { name } : {})
	const ours = stand(PLAYER, CAMP)
	ours('hidehall', 0, 0, 'hidehall')
	// (beside the cart road, not on it: whoever stands behind it would be walled in)
	ours('bloodingring', 10, -4.5)
	ours('skyburial', 1, 9)
	ours('carrioncart', -7, 6)
	ours('carrioncart', 6, -7)
	ours('carrioncart', -8, 1)
	ours('carrioncart', -9, 10)
	ours('impaler', 10, 10)
	for (const [dx, dz] of [
		[-4, -3],
		[-3, -4],
		[-5, -4],
		[-4, -5],
		[-3, -3],
		[-6, 2]
	])
		ours('flockhand', dx, dz)
	ours('stormshepherd', 5, 5, 'torrun').facing = degrees(60)
	ours('skyquiver', 7, 4.5, 'ilka').facing = degrees(60)
	for (const [dx, dz] of [
		[7, 7.5],
		[8.6, 6.6],
		[5.6, 8.6],
		[10, 7.8],
		[7.4, 9.8]
	])
		ours('gustcleaver', dx, dz).facing = degrees(50)
	for (const [dx, dz] of [
		[4, 7],
		[9.4, 4.6],
		[11, 6]
	])
		ours('kitelancer', dx, dz).facing = degrees(50)

	const theirs = stand(ENEMY, KILN)
	theirs('ashhall', 0, 0, 'ashhall')
	theirs('slagpit', -9, -3)
	theirs('pyreofnames', -3, -9)
	theirs('cinderstore', -8, 5)
	theirs('cinderstore', 6, -7)
	theirs('slagspout', -12, -11)
	theirs('slagspout', 0, -15)
	for (const [dx, dz] of [
		[4, 3],
		[3, 4],
		[5, 4],
		[4, 5],
		[3, 3],
		[5, 5]
	])
		theirs('ashraker', dx, dz)

	// ---- the ways between: a cart road, a drovers' way, a path to the giant, and two that come in from elsewhere

	const roads = {
		cartroad: road(
			map,
			[CAMP, { x: 76, z: 60 }, { x: 94, z: 54 }, { x: 112, z: 63 }, { x: 134, z: 66 }, { x: 143, z: 80 }, { x: 150, z: 104 }, KILN],
			{ name: 'cartroad', width: 4, seed: 3 }
		),
		drove: road(map, [CAMP, { x: 50, z: 78 }, { x: 56, z: 97 }, { x: 58, z: 118 }, { x: 74, z: 140 }, { x: 96, z: 138 }, { x: 118, z: 140 }, KILN], {
			name: 'drove',
			width: 4.5,
			others: [['meadow', 0.25]],
			seed: 4
		}),
		giantway: road(map, [CAMP, { x: 72, z: 80 }, { x: 88, z: 95 }, { x: 100, z: 96 }, { x: 118, z: 112 }, KILN], {
			name: 'giantway',
			width: 3.2,
			others: [['meadow', 0.3]],
			seed: 6
		}),
		coastroad: road(map, COAST_ROAD, { name: 'coastroad', width: 4, seed: 7 }),
		mountainroad: road(map, MOUNTAIN_ROAD, { name: 'mountainroad', width: 4, tile: 'ash', others: [['warmBasalt', 0.4, 2.5]], seed: 8 })
	}
	const worn = either(...Object.values(roads).map((line) => along(line, 3, 2)))
	const fords = { westford: { x: 57, z: 118 }, giantford: { x: 87, z: 95 }, eastford: { x: 134, z: 66 } }
	ford(map, either(...Object.values(fords).map(({ x, z }) => disc(x, z, 8, 1))))
	path(map, 'warmroad', [
		{ x: 168, z: 160 },
		{ x: 158, z: 146 },
		{ x: 140, z: 122 },
		{ x: 118, z: 112 },
		{ x: 104, z: 101 }
	])
	for (const name of Object.keys(STONES) as (keyof typeof STONES)[]) keep(map, disc(STONES[name].x, STONES[name].z, 6, 1), 'open')
	for (const at of [PENS, BARROW, ROOST]) keep(map, disc(at.x, at.z, 8.5, 1), 'open')
	// (before the pens' gate there is nothing to hide behind)
	keep(map, disc(PENS.x - 11, PENS.z, 8, 1), 'open')
	keep(map, disc(PARLEY.x, PARLEY.z, 12, 2), 'open')
	keep(map, disc(SPARE_VEIN.x + 5, SPARE_VEIN.z + 5, 7, 1), 'open')

	// ---- what it is painted with: pale grass that is nobody's, gold round the camp, ash as far as the kilns have come

	const water = fromWater(map)
	const tatters = rough(41, 16, 3)
	const burnt: Field = (x, z) => ease(56, 34, Math.hypot(x - KILN.x - 4, z - KILN.z - 4) + (tatters(x, z) - 0.5) * 26)
	const held = blob(CAMP.x + 2, CAMP.z + 3, 32, { ragged: 0.25, edge: 6 })
	paint(map, everywhere, 'lushGrass', ['meadow', 0.12, 8])
	paint(map, held, 'goldGrass', ['meadow', 0.1])
	paint(map, foothills, 'scree', ['meadow', 0.3, 9], ['ash', 0.3])
	paint(map, burnt, 'ash', ['warmBasalt', 0.16, 3], ['scree', 0.22])
	paint(map, (x, z) => ease(5, 2, water(x, z)), 'lushGrass', ['meadow', 0.3])
	paint(map, (x, z) => ease(2.6, 1, water(x, z)), 'tidalMud', ['shingle', 0.5])
	paintSteep(map, everywhere, 0.75, 'scree')
	paint(map, worn, 'path', ['meadow', 0.12])
	paint(map, both(worn, burnt), 'ash', ['warmBasalt', 0.42, 2.5], ['scree', 0.2])
	paint(map, disc(PENS.x, PENS.z, 8, 3), 'path', ['warmBasalt', 0.3])

	// ---- the grass, to one's waist

	const open = both(not(worn), not(banks))
	sow(map, both(open, not(burnt)), STYLE.paleGrass)
	sow(map, both(open, held), STYLE.highGrass)
	sow(
		map,
		both((x, z) => ease(6, 3, water(x, z)), not(worn), not(burnt)),
		STYLE.meadow
	)
	sow(map, both(open, not(burnt), patches(23, 10, 0.12)), STYLE.flowers)
	sow(map, both(burnt, not(disc(KILN.x, KILN.z, 24, 8)), patches(24, 5, 0.3)), STYLE.dryGrass)

	// ---- copses, thorn, stones

	const clear = both(open, not(either(...[...Object.values(STONES), PARLEY].map(({ x, z }) => disc(x, z, 13, 5)))))
	// turned trees where the Windhollow live and beyond the fight: over nobody's grass they would look like land that is held
	wood(map, both(clear, held, patches(14, 22, 0.17, 0.25)), 'gold')
	wood(map, both(clear, not(burnt), not(held), not(disc(STONES.giant.x, STONES.giant.z, 24, 4)), patches(14, 22, 0.09, 0.25)), 'green')
	wood(map, both(burnt, open, not(disc(KILN.x, KILN.z, 17, 3)), patches(15, 14, 0.4, 0.3)), 'burnt')
	grow(
		map,
		both(clear, not(burnt)),
		[1, 2, 3].map((n) => ({ model: `harrowfell/flat_tree_${n}`, scale: [0.9, 1.4], blocks: 0.4, room: 3.4 })),
		{ density: 0.011, clumps: 0.4, seed: 61 }
	)
	grow(
		map,
		both(clear, not(burnt)),
		[1, 2].map((n) => ({ model: `harrowfell/thorn_bush_${n}`, scale: [0.8, 1.4], room: 1 })),
		{ density: 0.012, clumps: 0.8, seed: 62 }
	)
	scatter(map, both(open, held), 'highGrass', { density: 0.05 })
	scatter(map, both(open, not(burnt), not(held)), 'meadow', { density: 0.035 })
	scatter(map, both(open, not(burnt)), 'paleBoulders', { density: 0.005 })
	scatter(map, burnt, 'cinders', { density: 0.12 })
	scatter(map, both(burnt, open), 'darkBoulders', { density: 0.02 })
	scatter(map, (x, z) => ease(3.4, 1, water(x, z)), 'bank', { density: 0.5 })
	for (const { x, z, radius } of TABLES) scatter(map, both(disc(x, z, radius + 4, 2), not(disc(x, z, radius, 1))), 'paleBoulders', { density: 0.09 })

	// what is green here has stood in the wind all summer
	for (const plant of map.doodads) if (/wilds\/(oak|bush|fern|grass)_(?!autumn|dry)/.test(plant.model ?? '') && !plant.tint) plant.tint = DUSTY

	dressStones(map)
	dressCamps(map)
	dressPens(map)
	dressWays(map, roads)
	dressFarLand(map)
	// (a few stones to sit on, heaped by those who had long to wait)
	around(map, [PARLEY], ['harrowfell/cairn_1', 'harrowfell/cairn_2'], { count: 4, from: 7, to: 10, share: 1, blocks: 0.6 })

	// ---- what moves with nobody there: seeds on the wind, dragonflies over the reeds, soot coming down on the kilns' side

	alive(map, both(open, not(burnt)), 'petals', { every: 17, most: 26, params: { radius: 9, rate: 3 } })
	alive(map, both(clear, held), 'falling-leaves', { every: 11, most: 8 })
	alive(map, (x, z) => ease(6, 3, water(x, z)), 'dragonflies', { every: 12, most: 12 })
	alive(map, burnt, 'ash-fall', { every: 15, most: 18 })
	alive(map, disc(BARROW.x, BARROW.z, 11, 3), 'ground-mist', { every: 7, most: 4 })

	// larks that stand in the wind and sing, hares below them, and the camp's sheep
	for (const [i, [x, z, y]] of [
		[70, 78, 8],
		[84, 92, 10],
		[60, 88, 9],
		[86, 48, 9],
		[104, 72, 11],
		[48, 112, 9],
		[72, 112, 10]
	].entries())
		doodad(map, 'harrowfell/crow', { x, z }, { y, yaw: 1.2 + i * 0.4, scale: 0.6, tint: [1, 0.8, 0.56], animation: 'move' })
	for (const [i, [x, z]] of [
		[72, 90],
		[66, 84],
		[86, 78],
		[106, 62],
		[40, 104],
		[78, 118],
		[112, 78]
	].entries())
		doodad(map, 'harrowfell/hare', { x, z }, { yaw: i * 1.7, scale: 1.3, animation: 'idle' })
	around(
		map,
		[
			{ x: 72, z: 49 },
			{ x: 48, z: 74 }
		],
		'harrowfell/sheep',
		{ count: 5, from: 1, to: 4, share: 1, animation: 'idle' }
	)

	// ---- the names the mission and its films read

	point(map, 'kitesView', { x: 46, z: 90 })
	point(map, 'pens', PENS)
	point(map, 'penGate', { x: PENS.x - 9, z: PENS.z }, degrees(270))
	point(map, 'bram', { x: PENS.x - 2, z: PENS.z }, degrees(270))
	point(map, 'roost', ROOST)
	point(map, 'barrow', BARROW)
	point(map, 'coastway', { x: 36, z: 38 }, degrees(45))
	point(map, 'cairnView', { x: STONES.cairn.x - 4, z: STONES.cairn.z - 1 })
	point(map, 'gift', { x: 46, z: 51 }, degrees(225))
	point(map, 'parley', PARLEY, degrees(225))
	region(map, 'penYard', circle(PENS.x, PENS.z, 11))
	region(map, 'campGround', circle(CAMP.x, CAMP.z, 20))
	const camps = {
		kites: { at: { x: STONES.kites.x + 3, z: STONES.kites.z + 3 }, units: ['duskneedle', 'gloomstitch', 'gloomstitch'] },
		barrow: { at: BARROW, units: ['gloomstag', 'gloomstitch', 'gloomstitch', 'duskneedle'] },
		roost: { at: ROOST, units: ['embermaw', 'slagbarrel', 'slagbarrel', 'shardrunner'] },
		vein: { at: { x: SPARE_VEIN.x + 5, z: SPARE_VEIN.z + 5 }, units: ['clawtide', 'reefpiker', 'barbcaster'] }
	}
	for (const [name, { at, units }] of Object.entries(camps)) map.camps.push({ id: nextId(map), name, ...at, units })
	camera(map, 'above', { x: 100, z: 96, distance: 70, yaw: 0, pitch: 0.95 })
	return finish(map, {
		names: [
			...Object.keys(STONES),
			...Object.keys(roads),
			'warmroad',
			'camp',
			'kiln',
			'torrun',
			'ilka',
			'hidehall',
			'ashhall',
			'pens',
			'penGate',
			'bram',
			'coastway',
			'cairnView',
			'gift',
			'parley'
		]
	})
}

/** Each markstone has a place of its own round it, to be known from far off */
function dressStones(map: GameMap): void {
	const { cairn, kites, giant, ford: fordstone, fold } = STONES
	const old = ['harrowfell/standing_stone_1', 'harrowfell/standing_stone_2', 'harrowfell/standing_stone_3']

	// the cairn: heaps the drovers add a stone to
	ring(map, cairn, 6.5, 5, old, { blocks: 0.7, uneven: 0.25, from: 0.4 })
	around(map, [cairn], ['harrowfell/cairn_1', 'harrowfell/cairn_2'], { count: 9, from: 4, to: 9, share: 0.8, blocks: 0.6 })
	doodad(map, 'harrowfell/milestone', { x: cairn.x - 5, z: cairn.z - 5.5 }, { yaw: 0.4, blocks: 0.4 })

	// the kites' ridge: a line of them all along it
	for (const at of placesAlong(
		[
			{ x: 38, z: 95 },
			{ x: 52, z: 103 },
			{ x: 68, z: 110 }
		],
		5.5
	))
		doodad(map, `harrowfell/kite_${Math.round(at.x) % 2 ? 1 : 2}`, at, { yaw: degrees(90), scale: 1.1, animation: 'fly' })
	ring(map, kites, 6, 4, old, { blocks: 0.7, uneven: 0.2 })
	for (const [dx, dz, turn] of [
		[-9, -5, 20],
		[9, -4, -30],
		[-8, 6, 65]
	])
		doodad(map, 'harrowfell/prayer_flags', { x: kites.x + dx, z: kites.z + dz }, { yaw: degrees(turn) })
	doodad(map, 'harrowfell/wind_chimes', { x: kites.x + 5, z: kites.z - 6 }, { yaw: 0.7 })

	// the dead giant on its knoll, with flags run out from it to the stones
	doodad(map, 'harrowfell/dead_giant', { x: giant.x + 5, z: giant.z + 9 }, { scale: 0.85, yaw: Math.PI, blocks: 2.4 })
	ring(map, giant, 8.5, 7, old, { blocks: 0.8, uneven: 0.12, from: 0.2 })
	for (const turn of [20, 140, 255]) {
		const way = degrees(turn)
		doodad(map, 'harrowfell/prayer_flags', { x: giant.x + 5 + Math.sin(way) * 7, z: giant.z + 9 + Math.cos(way) * 7 }, { yaw: way + Math.PI / 2 })
	}
	around(map, [giant], 'harrowfell/bones_1', { count: 3, from: 9, to: 12, share: 1 })

	// the ford: a bridge that was, a cart that did not make it
	ring(map, fordstone, 6, 5, old, { blocks: 0.7, uneven: 0.3, from: 0.9 })
	doodad(map, 'harrowfell/burnt_cart', { x: fordstone.x - 7, z: fordstone.z - 6 }, { yaw: 0.8, blocks: 1.2 })
	doodad(map, 'harrowfell/cart_wheel', { x: fordstone.x - 4.4, z: fordstone.z - 7.6 }, { yaw: 2 })
	doodad(map, 'harrowfell/bridge_wood', { x: 140.5, z: 60.6 }, { yaw: degrees(65), roll: 0.12, y: -0.5 })

	// the old fold: hurdles and hay, and nobody to eat it
	for (const [i, at] of ringPlaces(fold, 9, 12).entries())
		if (i % 4 !== 1) doodad(map, 'harrowfell/fence', at, { yaw: at.turn, roll: (i % 3) * 0.05, blocks: 0.7 })
	ring(map, fold, 5.6, 3, old, { blocks: 0.7, uneven: 0.2, from: 0.5 })
	around(
		map,
		[
			{ x: fold.x + 7, z: fold.z + 5 },
			{ x: fold.x - 7, z: fold.z + 6 }
		],
		['harrowfell/hay_1', 'harrowfell/hay_2'],
		{ count: 5, from: 1, to: 4.5, share: 0.9, blocks: 0.8 }
	)
}

/** The places of things set end to end round a middle, each turned along the ring */
const ringPlaces = (middle: Vec2, radius: number, count: number): (Vec2 & { turn: number })[] =>
	Array.from({ length: count }, (_, i) => {
		const turn = (i / count) * Math.PI * 2
		return { x: middle.x + Math.sin(turn) * radius, z: middle.z + Math.cos(turn) * radius, turn }
	})

/** The two camps: who lives there, and what they do all day */
function dressCamps(map: GameMap): void {
	const at =
		(middle: Vec2) =>
		(model: string, dx: number, dz: number, options: DoodadOptions = {}) =>
			doodad(map, `harrowfell/${model}`, { x: middle.x + dx, z: middle.z + dz }, options)

	const camp = at(CAMP)
	for (const [n, dx, dz, turn] of [
		[1, -15, 7, 100],
		[2, -12, 13, 140],
		[1, 14, -11, -40],
		[2, 18, -5, -70],
		[2, -4, 18, 170]
	])
		camp(`yurt_${n}`, dx, dz, { yaw: degrees(turn), blocks: 2.5 })
	for (const [model, dx, dz, turn, blocks] of [
		['hide_frame', -11, 5, 30, 0.8],
		['hide_frame', 13, -6.5, 80, 0.8],
		['cook_pot', -10, 9.5, 0, 0.5],
		['campfire', 14.5, -8, 0, 0.6],
		// (off the road, and people walk under the chimes: the wain has to come out this way, whatever is built by the hall)
		['cart', 17, 4.5, 25, 1.2],
		['hay_1', -14, 2, 10, 0.9],
		['hay_2', -15.4, 0.4, 60, 0.9],
		['wind_chimes', 4.4, 3.4, 45],
		['banner_wind', 14, 13, 45, 0.3],
		['banner_wind', 16, 9, 45, 0.3],
		['antlers', 3, -5, 20, 0.4]
	] as const)
		camp(model, dx, dz, { yaw: degrees(turn), blocks })
	for (const [dx, dz, turn] of [
		[-6, 14, 10],
		[12, -13, -45]
	])
		camp('prayer_flags', dx, dz, { yaw: degrees(turn) })
	for (const [dx, dz] of [
		[-17, 11],
		[18, 5],
		[8, -15]
	])
		camp('kite_1', dx, dz, { yaw: degrees(90), animation: 'fly' })
	effect(map, 'campfire', { x: CAMP.x + 14.5, z: CAMP.z - 8 })

	const kiln = at(KILN)
	for (const [model, dx, dz, turn, blocks] of [
		['kiln_chimney_1', -13, 10, 0, 1.2],
		['kiln_chimney_2', 13, -11, 40, 1],
		['dead_kiln', -4, 17, 160, 2.2],
		['slag_heap_1', -17, 3, 0, 1.8],
		['slag_heap_2', 16, -4, 70, 1.8],
		['slag_heap_1', 8, 17, 120, 1.8],
		['minecart', 10, 1, 30, 0.8],
		['old_bellows', -13, -6, 200, 0.9],
		['anvil', -5.6, -5, 45, 0.5],
		['brazier', -14.4, -13.4, 0, 0.4],
		['brazier', -10, -14, 0, 0.4],
		['banner_kiln', -15, -9.4, 45, 0.3],
		['banner_kiln', -3, -16.4, 45, 0.3]
	] as const)
		kiln(model, dx, dz, { yaw: degrees(turn), blocks })
	around(
		map,
		[
			{ x: KILN.x - 7, z: KILN.z - 6 },
			{ x: KILN.x + 9, z: KILN.z - 3 },
			{ x: KILN.x - 10, z: KILN.z + 8 }
		],
		['harrowfell/pot_1', 'harrowfell/pot_2', 'harrowfell/pot_3', 'harrowfell/pot_broken', 'harrowfell/shards_1'],
		{ count: 7, from: 1.5, to: 4.5, share: 0.8 }
	)
	for (const [dx, dz, turn] of [
		[-16, -7, 58],
		[-13.6, -10.6, 52],
		[-6, -17, 24],
		[3.6, -18, -4]
	])
		kiln('palisade', dx, dz, { yaw: degrees(turn), blocks: 1.5 })
}

/** The pens: iron hoops and hurdles round beasts that have never been shut in, open to the west */
function dressPens(map: GameMap): void {
	for (const [i, at] of ringPlaces(PENS, 8, 13).entries()) {
		const gate = Math.cos(at.turn + Math.PI / 2) > 0.86
		if (!gate) doodad(map, i % 3 ? 'harrowfell/fence' : 'harrowfell/spikes', at, { yaw: at.turn, blocks: 1.3, scale: 1.1 })
	}
	doodad(map, 'harrowfell/fence_gate', { x: PENS.x - 9.6, z: PENS.z + 4.4 }, { yaw: degrees(120), blocks: 0.8 })
	for (const [model, dx, dz, turn] of [
		['brazier', -9, -5, 0],
		['hay_2', 4, 4, 40],
		['cart', 9, -9, 20],
		['banner_kiln', -10, 6.6, 270],
		['bones_2', 5, -4, 90]
	] as const)
		doodad(map, `harrowfell/${model}`, { x: PENS.x + dx, z: PENS.z + dz }, { yaw: degrees(turn), blocks: 0.4 })
}

/** What lies along the ways, and tells who went there */
function dressWays(map: GameMap, roads: Record<'cartroad' | 'drove' | 'giantway' | 'coastroad' | 'mountainroad', Vec2[]>): void {
	beside(map, roads.drove, 'harrowfell/fence', { every: 9, aside: 4.2, sides: 2, share: 0.3, blocks: 1.2, turn: Math.PI / 2, uneven: 0.35 })
	beside(map, roads.cartroad, ['harrowfell/milestone', 'harrowfell/cairn_1', 'harrowfell/cart_wheel'], {
		every: 13,
		aside: 3.4,
		sides: 2,
		share: 0.45,
		uneven: 0.5
	})
	beside(map, roads.coastroad, ['harrowfell/milestone', 'harrowfell/cairn_2'], { every: 9, aside: 3.4, sides: 2, share: 0.7, uneven: 0.4 })
	beside(map, roads.giantway, 'harrowfell/prayer_flags', { every: 17, aside: 5, sides: 2, share: 0.45, turn: Math.PI / 2, uneven: 0.4 })
	beside(map, roads.mountainroad, ['harrowfell/brazier', 'harrowfell/pot_1', 'harrowfell/ash_stump'], {
		every: 5,
		aside: 3.2,
		sides: 2,
		share: 0.7,
		uneven: 0.4
	})
	doodad(map, 'harrowfell/signpost', { x: 66.5, z: 64.5 }, { yaw: degrees(45), blocks: 0.3 })

	// yesterday: a stead that would not move, half way to the cairn
	const stead = { x: 77, z: 68 }
	doodad(map, 'harrowfell/yurt_2', stead, { yaw: 2.2, blocks: 2.5, tint: [0.45, 0.4, 0.4] })
	for (const [model, dx, dz, turn] of [
		['burnt_cart', 5, -2, 70],
		['grave_1', -4, 3, 10],
		['grave_2', -5.6, 2.2, -8],
		['grave_1', -4.8, 4.8, 24],
		['fallen_arms_1', 3, 3.4, 0],
		['arrows_1', 1.4, -4.4, 0],
		['standard_torn_1', -2.6, -4, 40]
	] as const)
		doodad(map, `harrowfell/${model}`, { x: stead.x + dx, z: stead.z + dz }, { yaw: degrees(turn) })

	// the barrow, and the crag with the storm birds' nest
	ring(map, BARROW, 7.5, 9, ['harrowfell/standing_stone_1', 'harrowfell/standing_stone_3'], { blocks: 0.8, uneven: 0.2 })
	doodad(map, 'harrowfell/ruin_arch', { x: BARROW.x - 1, z: BARROW.z + 6 }, { yaw: Math.PI, blocks: 1 })
	doodad(map, 'harrowfell/chest', { x: BARROW.x - 1, z: BARROW.z + 4 }, { yaw: Math.PI, blocks: 0.5 })
	around(map, [BARROW], ['harrowfell/glow_mushroom_1', 'harrowfell/moth_sapling_1', 'harrowfell/grave_3'], {
		count: 9,
		from: 8.6,
		to: 11,
		share: 0.8
	})
	for (const [dx, dz] of [
		[-3, 5],
		[4.5, 4],
		[0.5, 7.4]
	])
		doodad(map, 'harrowfell/nest_pole', { x: ROOST.x + dx, z: ROOST.z + dz }, { yaw: dx, blocks: 0.5 })
	around(map, [ROOST], ['harrowfell/bones_1', 'harrowfell/crates', 'harrowfell/campfire'], { count: 6, from: 3, to: 8, share: 0.9 })
	doodad(map, 'harrowfell/tent_1', { x: ROOST.x - 6, z: ROOST.z - 3 }, { yaw: 1, blocks: 2 })
	doodad(map, 'harrowfell/tent_2', { x: SPARE_VEIN.x + 9, z: SPARE_VEIN.z + 1 }, { yaw: -1.2, blocks: 2 })
	doodad(map, 'harrowfell/banner_salt', { x: SPARE_VEIN.x + 6, z: SPARE_VEIN.z + 10 }, { yaw: 0.6, blocks: 0.3 })
}

/** Past the bounds the steppe is lived in too: other camps, other kites, the kilns' smoke under the mountains */
function dressFarLand(map: GameMap): void {
	for (const [x, z] of [
		[14, 48],
		[20, 112],
		[40, 176],
		[120, 178],
		[90, 18],
		[148, 20],
		[184, 92]
	]) {
		around(map, [{ x, z }], ['harrowfell/yurt_1', 'harrowfell/yurt_2'], { count: 4, from: 3, to: 8, share: 0.8 })
		doodad(map, 'harrowfell/kite_2', { x: x + 4, z: z + 2 }, { yaw: degrees(90), animation: 'fly' })
	}
	for (const [x, z, n] of [
		[176, 150, 1],
		[182, 140, 2],
		[164, 172, 1],
		[186, 160, 1],
		[150, 178, 2]
	])
		doodad(map, `harrowfell/kiln_chimney_${n}`, { x, z }, { scale: 1.3 })
}
