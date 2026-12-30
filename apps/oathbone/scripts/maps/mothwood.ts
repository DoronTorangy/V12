/**
 * Mission IV, "The House of Moths": a wood of giant bent trees where the night does not end. Glades and paths lie sunk between banks of
 * root and earth that nobody climbs or sees over; what one steers by is water, and light.
 *
 * On the play camera's screen: Sylie comes in at the lower left, under the Old Root. Above it the Lantern Mere with its isle; to the
 * right the weavers' row, where people still live and work. All ways lead to the wings of the gate in the middle, and behind it, sunk in its
 * water, the pavilion. Top right the silk court, which she takes; top left the nursery. The road out goes east
 */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import '../../src/game/missions/mothwood'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../src/ids'
import { environments } from '../../src/look/environments'
import {
	along,
	around,
	base,
	beside,
	blob,
	both,
	camera,
	circle,
	disc,
	distanceToLine,
	doodad,
	type DoodadOptions,
	eachCell,
	ease,
	effect,
	either,
	everywhere,
	type Field,
	finish,
	flatten,
	fresh,
	fromWater,
	grow,
	keep,
	light,
	neutral,
	noise,
	not,
	paint,
	paintSteep,
	patches,
	path,
	place,
	point,
	pond,
	raise,
	rect,
	region,
	road,
	rough,
	scatter,
	type Plant,
	sculpt,
	sow,
	STYLE,
	wander,
	wearDown,
	wood
} from './lib'

const MARGIN = 34
/** A place by the played part's own corner */
const at = (x: number, z: number): Vec2 => ({ x: MARGIN + x, z: MARGIN + z })
const FLOOR = 4

type Rgb = [number, number, number]
/** The lamps' colours: rose is Malcor's watch, green is whoever stands with Sylie, the ponds' own light is teal */
const TEAL: Rgb = [0.35, 0.9, 0.95]
const VIOLET: Rgb = [0.66, 0.46, 1]

/** A piece of the moth wood by its name (`models/harrowfell/<name>`) */
const piece = (map: GameMap, name: string, where: Vec2, options: DoodadOptions = {}): void => doodad(map, `harrowfell/${name}`, where, options)

/** What grows no taller than a man */
const UNDERWOOD: Plant[] = [
	...[1, 2, 3].map((n) => ({ model: `moth/bush_${n}`, scale: [0.8, 1.5] as [number, number], room: 0.6, weight: 2 })),
	{ model: 'forest/plant_1_big', scale: [0.8, 1.5], steepest: 1.1 },
	...[1, 2].map((n) => ({ model: `harrowfell/fern_${n}`, scale: [0.8, 1.4] as [number, number], steepest: 1.1, weight: 1.5 })),
	{ model: 'forest/plant_7_big', scale: [0.9, 1.5], steepest: 1.1 },
	{ model: 'wilds/mushroom_giant', scale: [0.6, 1.3], room: 0.7, blocks: 0.3, weight: 1 },
	{ model: 'wilds/mushrooms_1', scale: [0.9, 1.7], steepest: 1.1 }
]

/** Trees of the wood that are not grown up yet: between a way and the tall ones south of it */
const YOUNG: Plant[] = [
	...['oak_dusk', 'oak_heather', 'oak_mallow', 'bare_tree'].flatMap((model, i) =>
		[1, 2, 3, 4].map((n) => ({
			model: `moth/${model}_${n}`,
			scale: [0.75, 1.15] as [number, number],
			blocks: 0.3,
			room: 0.7,
			weight: [3, 2, 1, 1][i]
		}))
	),
	...[1, 2].map((n) => ({ model: `harrowfell/moth_sapling_${n}`, scale: [0.6, 0.95] as [number, number], blocks: 0.3, room: 0.8, weight: 6 }))
]

/** Mushrooms and plants with a light of their own */
const GLOWING: Plant[] = ['glow_mushroom_1', 'glow_mushroom_2', 'glow_plant_1', 'glow_plant_2', 'glow_plant_3'].map((name) => ({
	model: `harrowfell/${name}`,
	scale: [0.8, 1.4]
}))

export default function mothwood(): GameMap {
	const start = at(15, 14)
	const court = at(124, 110)
	const map = fresh({
		id: 'mothwood',
		name: 'The House of Moths',
		description: 'The night that does not end',
		played: { width: 150, depth: 138 },
		margin: MARGIN,
		tile: 'moss',
		height: FLOOR,
		environment: environments.mothwood,
		seats: [
			{ id: PLAYER, name: 'Sylie', team: 1, color: [0.3, 0.95, 0.72], controller: 'person', start, resources: { gold: 0, lumber: 0 } },
			{ id: ENEMY, name: 'Malcor', team: 2, color: [0.95, 0.3, 0.55], controller: 'nobody', start: at(76, 117), resources: { gold: 0, lumber: 0 } },
			{ id: ALLY, name: 'Ashka', team: 1, color: [1, 0.45, 0.15], controller: 'nobody', start: at(76, 117) },
			{ id: RIVAL, name: 'Nobody', team: 3, color: [0.6, 0.6, 0.7], controller: 'nobody', start: at(76, 117) }
		]
	})

	// (nobody begins with a hall: a race and a start would bring one. Without her race Sylie could train nobody in the court she takes)
	map.players = map.players.map((seat) => ({ ...seat, start: undefined, ...(seat.team !== 3 && seat.id !== ALLY && { race: 'mothveil' }) }))

	// ---- the glades, and the ways between them

	const root = blob(start.x, start.z, 11, { ragged: 0.2 })
	const clearing = blob(at(50, 25).x, at(50, 25).z, 14, { ragged: 0.25 })
	const mereShore = blob(at(42, 69).x, at(42, 69).z, 28, { ragged: 0.14, edge: 6 })
	const row = either(blob(at(103, 31).x, at(103, 31).z, 15, { ragged: 0.2 }), blob(at(121, 29).x, at(121, 29).z, 16, { ragged: 0.2 }))
	const web = blob(at(137, 66).x, at(137, 66).z, 11, { ragged: 0.2 })
	const nursery = blob(at(17, 114).x, at(17, 114).z, 15, { ragged: 0.2 })
	const avenue = blob(at(76, 82).x, at(76, 82).z, 14, { ragged: 0.15 })
	const bowl = disc(at(76, 116).x, at(76, 116).z, 21, 5)
	const courtGround = disc(court.x, court.z, 21, 4)
	const glades = either(root, clearing, mereShore, row, web, nursery, avenue, bowl, courtGround)

	const ways: Record<string, { through: Vec2[]; width?: number; seed: number; wander?: number }> = {
		rootRoad: { through: [at(17, 15), at(28, 25), at(39, 21), at(50, 25)], seed: 3 },
		mereRoad: { through: [at(50, 27), at(54, 36), at(45, 44), at(42, 50)], seed: 4 },
		eastShore: { through: [at(58, 58), at(65, 68), at(70, 76), at(76, 82)], seed: 5 },
		rowRoad: { through: [at(56, 25), at(70, 18), at(86, 26), at(103, 31), at(121, 29)], seed: 6 },
		gateRoad: { through: [at(104, 36), at(100, 52), at(90, 66), at(78, 81)], seed: 7 },
		webRoad: { through: [at(122, 34), at(130, 46), at(136, 58), at(137, 66)], seed: 8 },
		webBack: { through: [at(135, 70), at(118, 74), at(100, 74), at(80, 81)], seed: 9 },
		nurseryRoad: { through: [at(28, 86), at(20, 96), at(17, 112)], seed: 10 },
		nurseryBack: { through: [at(20, 114), at(38, 108), at(52, 96), at(72, 84)], seed: 11 },
		wingRoad: { through: [at(76, 80), at(76, 94), at(76, 106)], seed: 12, wander: 0.4, width: 4 },
		stairs: { through: [at(86, 118), at(98, 122), at(110, 114), at(122, 110)], seed: 13, wander: 1 },
		southRoad: { through: [at(118, 74), at(123, 86), at(124, 104)], seed: 14, width: 4 },
		northRoad: { through: [at(100, 136), at(106, 128), at(118, 118), at(124, 110)], seed: 15, width: 4 },
		wayOut: { through: [at(124, 110), at(138, 112), at(149, 118)], seed: 16, width: 4 }
	}
	/** Under the roots and behind the houses: a thin trail, without lamps, and longer */
	const byways: Record<string, { through: Vec2[]; seed: number }> = {
		underRoots: { through: [at(14, 18), at(8, 32), at(10, 48), at(19, 58)], seed: 21 },
		rootTunnel: { through: [at(60, 28), at(68, 38), at(70, 50), at(64, 62)], seed: 22 },
		behindRow: { through: [at(82, 23), at(94, 14), at(110, 13), at(124, 17), at(131, 27)], seed: 23 }
	}
	const lines = [
		...Object.values(ways).map(({ through, width = 3.5 }) => along(through, width + 1.5, 4)),
		...Object.values(byways).map(({ through }) => along(through, 3.2, 3))
	]
	const low = either(glades, ...lines)
	/** How much of a way or a glade lies within so many cells to the north: the play camera looks there and down, about seven cells for every five a thing is tall */
	const southOf =
		(cells: number, of = low): Field =>
		(x, z) => {
			let most = 0
			for (let north = 0; north <= cells; north++) most = Math.max(most, of(x, z + north))
			return most
		}
	const [byBushes, byTrees] = [southOf(4), southOf(10)]
	// (their crowns hang where the camera looks through: well away from where one stays)
	const byGiants = either(southOf(12), southOf(24, glades))

	// ---- the land: the banks between, higher and rougher the further from any way

	const hills = rough(5, 26, 4)
	raise(map, everywhere, (x, z) => (hills(x, z) - 0.5) * 1.6)
	raise(map, not(low), (x, z) => 2.7 + hills(x + 60, z * 1.3) * 1.4 + (1 - ease(0, 0.6, byTrees(x, z))) * (0.6 + hills(x + 60, z * 1.3) * 3))
	const past: Field = (x, z) => ease(8, -14, Math.min(x - MARGIN, z - MARGIN, MARGIN + 150 - x, MARGIN + 138 - z))
	raise(map, past, (x, z) => 2 + hills(x * 0.8, z * 0.8 + 40) * 7)

	const mere = both(blob(at(42, 69).x, at(42, 69).z, 19.5, { ragged: 0.14, edge: 7 }), not(disc(at(42, 69).x, at(42, 69).z, 7, 2.5)))
	const causeway = along([at(42, 48), at(42, 69)], 3.4, 1.2)
	const eastFord = along([at(66, 66), at(42, 69)], 3.4, 1.2)
	flatten(map, at(42, 69), 6, { edge: 2, height: FLOOR + 0.3 })

	const roads = Object.fromEntries(
		Object.entries(ways).map(([name, { through, ...options }]) => [
			name,
			road(map, through, {
				name,
				wander: 1.8,
				...options
			})
		])
	)
	const tracks = Object.fromEntries(
		Object.entries(byways).map(([name, { through, seed }]) => [name, road(map, through, { name, width: 2.2, wander: 1, seed })])
	)
	const worn = either(...Object.values(roads).map((line) => along(line, 3, 2)))
	const narrow = either(...Object.values(tracks).map((line) => along(line, 2, 2)))

	pond(map, both(mere, not(causeway), not(eastFord)), { deep: true })
	const shallows = both(mere, eastFord)
	pond(map, shallows)
	for (const [x, z, size] of [
		[96, 60, 4.5],
		[30, 109, 5],
		[112, 42, 4],
		[66, 29, 4]
	] as const)
		pond(map, both(blob(at(x, z).x, at(x, z).z, size, { ragged: 0.25, edge: 3 }), not(worn)))

	// the pavilion's bowl: down to a floor of old flags with its water round it
	const pavilion = at(76, 117)
	sculpt(map, disc(pavilion.x, pavilion.z, 19, 7), FLOOR - 1.4)
	const moat = both(
		disc(pavilion.x, pavilion.z, 14.5, 3),
		not(disc(pavilion.x, pavilion.z, 8.5, 2)),
		not(along([at(76, 98), at(76, 117), at(92, 118)], 4.4, 1))
	)
	pond(map, moat)
	wearDown(map, both(low, not(mere)), 1)

	// ---- the silk court: what is taken, built up and held

	base(map, { name: 'court', at: court, back: 40, radius: 15, gold: 9000, wood: 'moth' })
	const buildings: [string, number, number][] = [
		['silkhollow', 0, 0],
		['needlehouse', -8, 5],
		['larderweb', -3, 9],
		['larderweb', 0, 11],
		['larderweb', 3, 9],
		['larderweb', -6, 11],
		['watchingtree', -9, -7],
		['watchingtree', 5, -10]
	]
	for (const [type, dx, dz] of buildings) place(map, type, ENEMY, { x: court.x + dx, z: court.z + dz })
	const moonlamp = { x: court.x - 3, z: court.z - 9 }
	place(map, 'moonlamp', ENEMY, moonlamp, { name: 'moonlamp' })
	region(map, 'moonlight', circle(moonlamp.x, moonlamp.z, 6.5))
	region(map, 'courtGround', circle(court.x, court.z, 17))

	// ---- who is held, and what bars a way: a cocoon each, and a web across the short ways

	const held: Record<string, Vec2> = { nettle: at(54, 29), fennel: at(42, 71), quill: at(126, 31), tansy: at(13, 118), sconce: at(140, 69) }
	for (const [name, where] of Object.entries(held)) {
		neutral(map, 'heldlamp', where, name)
		keep(map, disc(where.x, where.z, 3.5, 1), 'bare')
		light(map, where, { color: TEAL, range: 7, intensity: 1.1, height: 1.6, when: 'always' })
	}
	webAcross(map, 'webRoots', at(9.5, 40), { x: 1, z: 0 })
	webAcross(map, 'webTunnel', at(70, 46), { x: 1, z: 0 })
	// a stag that ran into one, and could not get out again
	const stag = at(131.5, 71)
	neutral(map, 'gloomstag', stag, 'stag')
	place(map, 'webwall', ENEMY, { x: stag.x - 2.6, z: stag.z - 2.2 }, { name: 'stagWeb' })
	webAcross(map, 'webRow', at(102, 13.5), { x: 0, z: 1 })

	// ---- the watch: posts to stand at and rounds to walk (`src/game/missions/mothwood/watch.ts` says who)

	const lamps: Vec2[] = [
		at(31, 24),
		at(47, 30),
		at(42, 53),
		at(38, 66),
		at(62, 72),
		at(24, 80),
		at(96, 29),
		at(113, 25),
		at(116, 36),
		at(128, 47),
		at(100, 56),
		at(21, 106),
		at(68, 86),
		at(84, 86),
		at(110, 75)
	]
	lamps.forEach((where, i) => {
		place(map, 'nightlamp', ENEMY, where, { name: `lamp${i + 1}` })
		keep(map, disc(where.x, where.z, 1.4, 0.5), 'bare')
	})
	const rounds: Record<string, Vec2[]> = {
		clearingRound: [at(41, 24), at(49, 20), at(58, 24), at(55, 33)],
		shoreWest: [at(40, 50), at(27, 55), at(19, 66), at(22, 80)],
		shoreEast: [at(46, 50), at(58, 56), at(64, 66), at(68, 76)],
		isleRound: [at(42, 55), at(42, 65)],
		rowWest: [at(90, 27), at(102, 31), at(112, 30)],
		rowEast: [at(112, 34), at(122, 36), at(130, 28), at(122, 22)],
		webRound: [at(126, 40), at(133, 52), at(136, 60)],
		nurseryRound: [at(20, 95), at(18, 106), at(26, 112), at(36, 108)],
		gateRound: [at(68, 80), at(76, 76), at(84, 80), at(92, 68)],
		eastRound: [at(88, 78), at(104, 75), at(118, 75)]
	}
	for (const [name, through] of Object.entries(rounds)) {
		path(map, name, through)
		keep(map, along(through, 2, 1), 'open')
	}
	// where Vesh goes from one to the next, when she has lost what she hunts
	path(map, 'hunt', [at(52, 24), at(54, 38), at(46, 50), at(60, 60), at(72, 68), at(88, 66), at(102, 48), at(106, 32), at(122, 30)])

	place(map, 'palewing', PLAYER, start, { name: 'sylie', facing: 0.7 })
	place(map, 'gloomstitch', PLAYER, at(12.5, 12.5), { name: 'friend1', facing: 0.7 })
	place(map, 'duskneedle', PLAYER, at(15, 11), { name: 'friend2', facing: 0.7 })
	const posts: Record<string, [Vec2, number]> = {
		firstGuard: [at(30, 27), 1.85],
		clearingGuard: [at(57, 30), 3.6],
		mereGuard: [at(45, 52), 3.1],
		isleGuard: [at(44.5, 67), 2.8],
		rowGuard: [at(122, 30), 4],
		weaver1: [at(100, 36), 0],
		weaver2: [at(111, 23), 2],
		weaver3: [at(118, 38), 1],
		webGuard: [at(134, 62), 3.4],
		nurseryGuard: [at(16, 114), 2.6],
		nurseryGuard2: [at(22, 118), 3.6],
		gateGuard1: [at(72.5, 90), Math.PI],
		gateGuard2: [at(79.5, 90), Math.PI],
		beforeGate: [at(76, 87), 0],
		pavilion: [pavilion, 0],
		afar: [at(76, 131), Math.PI],
		stairsTop: [at(98, 122), 1.6],
		gathering: [at(94, 120), 1.6],
		courtWest: [at(110, 113), 4.4],
		courtMiddle: [at(120, 102), 3.6],
		southEntry: [at(118, 75), 0.6],
		northEntry: [at(102, 134), 2.4],
		out: [at(146, 116), 1.3],
		veshCome: [at(50, 60), 0],
		veshAcross: [at(28, 78), 2]
	}
	for (const [name, [where, facing]] of Object.entries(posts)) point(map, name, where, facing)
	region(map, 'underRoot', circle(start.x, start.z, 9))
	region(map, 'clearing', circle(at(50, 25).x, at(50, 25).z, 13))
	region(map, 'mere', circle(at(42, 69).x, at(42, 69).z, 26))
	region(map, 'row', rect(at(112, 30).x, at(112, 30).z, 48, 30))
	region(map, 'gateGround', circle(at(76, 84).x, at(76, 84).z, 8))
	region(map, 'pavilionGround', circle(pavilion.x, pavilion.z, 8))
	region(map, 'wayOut', circle(at(145, 116).x, at(145, 116).z, 6))
	camera(map, 'above', { x: at(75, 70).x, z: at(75, 70).z, distance: 150, yaw: 0, pitch: 1.2 })

	// ---- what stands there: the gate of wings, the pavilion, the houses

	doodadGate(map, 'wings', at(76, 95))
	// (and one across the south road: nobody comes to the court or the pavilion from behind before the turn)
	doodadGate(
		map,
		'courtWings',
		roads.southRoad.find(({ z }) => z >= at(0, 88).z)!
	)
	keep(map, disc(pavilion.x, pavilion.z, 8, 1), 'bare')
	// (it stands at the back of its old floor: what the pond shows happens before its steps)
	piece(map, 'moth_pavilion', { x: pavilion.x, z: pavilion.z + 5 }, { yaw: Math.PI, blocks: 3 })
	for (const turn of [1.3, 1.95, 2.6, 3.68, 4.33, 4.98])
		piece(
			map,
			turn === 1.95 ? 'ruin_column_broken' : 'ruin_column',
			{ x: pavilion.x + Math.sin(turn) * 7.4, z: pavilion.z + Math.cos(turn) * 7.4 },
			{ yaw: turn, blocks: 0.5 }
		)
	light(map, { x: pavilion.x, z: pavilion.z + 3 }, { color: VIOLET, range: 16, intensity: 1, height: 5, when: 'always' })
	piece(map, 'moth_gate', at(147, 117), { yaw: Math.PI / 2 })
	for (const [x, z, yaw] of [
		[70, 91, 0.4],
		[82, 91, -0.4],
		[69, 104, 1.3],
		[83, 104, -1.3]
	] as const)
		piece(map, 'stone_moth', at(x, z), { yaw: Math.PI + yaw, blocks: 0.9 })
	const houses: Vec2[] = [at(97, 38), at(117, 41), at(132, 37), at(91, 35), at(104, 43)]
	houses.forEach((where, i) => {
		piece(map, 'mushroom_house', where, { yaw: Math.PI + ((i % 3) - 1) * 0.5, scale: 0.9 + (i % 3) * 0.12, blocks: 2 })
		keep(map, disc(where.x, where.z, 4, 1), 'open')
		light(
			map,
			{ x: where.x, z: where.z - 2.4 },
			{ color: i % 2 ? VIOLET : [1, 0.75, 0.5], range: 7, intensity: 1, height: 1.4, when: 'always', flicker: 0.1 }
		)
	})
	around(map, houses, ['harrowfell/cook_pot', 'harrowfell/barrel_1', 'harrowfell/crate_1', 'harrowfell/crates'], {
		count: 5,
		from: 2.8,
		to: 4,
		share: 0.7
	})
	for (const [x, z, yaw] of [
		[31, 118, 0],
		[12, 108, 1],
		[20, 121, 2],
		[25, 119, 3],
		[10, 114, 4],
		[27, 106, 5]
	] as const)
		piece(map, 'cocoon_1', at(x, z), { yaw, blocks: 0.8 })
	for (const [x, z] of [
		[137, 74],
		[141, 63],
		[127, 67],
		[144, 70]
	] as const)
		piece(map, 'web', at(x, z), { yaw: Math.PI + Math.sin(x) * 0.6 })
	for (const [x, z] of [
		[9, 113],
		[17, 122],
		[29, 121],
		[133, 75],
		[145, 67]
	] as const)
		piece(map, 'cocoon_2', at(x, z), { yaw: Math.PI + Math.sin(x) * 0.7, blocks: 0.5 })
	for (const [x, z] of [
		[7, 118],
		[32, 115],
		[147, 72],
		[99, 44],
		[124, 42],
		[127, 77]
	] as const)
		piece(map, 'hanging_silk', at(x, z), { yaw: Math.PI + Math.sin(z) * 0.5, blocks: 0.5 })

	// the great trees, that one walks round and under: each a landmark of its own
	const giants: [number, number, number][] = [
		[23, 9, 2],
		[40, 32, 3],
		[60, 17, 1],
		[62, 40, 2],
		[20, 46, 1],
		[13, 72, 2],
		[70, 60, 3],
		[55, 88, 1],
		[30, 92, 2],
		[6, 104, 3],
		[27, 124, 1],
		[48, 104, 2],
		[88, 40, 1],
		[96, 8, 2],
		[134, 18, 1],
		[140, 44, 3],
		[120, 56, 2],
		[108, 64, 1],
		[146, 78, 2],
		[88, 92, 1],
		[62, 96, 2],
		[58, 122, 1],
		[94, 130, 3],
		[104, 98, 2],
		[140, 98, 1],
		[144, 126, 2],
		[76, 48, 1],
		[82, 8, 3],
		[44, 8, 1]
	]
	for (const [x, z, kind] of giants) {
		const where = clearOf(byGiants, at(x, z))
		if (where) giant(map, kind, where, x * 1.3 + z, 0.8 + ((x + z) % 5) * 0.05)
	}
	// and those whose roots one walks under: the Old Root itself, and one over each way that keeps out of the light
	for (const [x, z, kind, yaw] of [
		[15.5, 19.5, 1, 0.3],
		[9, 49, 2, 1.9],
		[69, 36, 3, 0.4],
		[94, 14.5, 1, 1.2],
		[104.5, 74.5, 2, 1.6],
		[37, 108, 3, 1.4]
	] as const)
		giant(map, kind, at(x, z), yaw, 0.95)

	// what one stands behind for a moment, in the middle of a glade
	for (const [x, z] of [
		[36, 26.5],
		[46, 18.5],
		[60, 27],
		[47, 56],
		[35, 53],
		[60, 62],
		[27.5, 63.5],
		[106, 26.5],
		[97, 33.5],
		[117, 32],
		[127, 25],
		[132, 56],
		[139, 61],
		[13, 108],
		[24, 109],
		[72, 82],
		[82, 83],
		[92, 71],
		[107, 78]
	] as const)
		doodad(map, 'forest/rock_medium_2', at(x, z), { scale: 2.3 + (x % 3) * 0.2, yaw: x, blocks: 1.15, y: -0.35 })

	// what lives and moves there
	for (const where of [...lamps.slice(0, 14), ...Object.values(held)]) effect(map, 'moths', where)
	for (const [x, z] of [
		[20, 30],
		[48, 42],
		[30, 60],
		[55, 74],
		[36, 82],
		[64, 46],
		[72, 22],
		[90, 20],
		[108, 45],
		[96, 62],
		[130, 60],
		[120, 70],
		[30, 100],
		[44, 104],
		[18, 110],
		[70, 102],
		[84, 100],
		[66, 118],
		[104, 118],
		[132, 106]
	] as const)
		effect(map, 'fireflies', at(x, z))
	for (const [x, z] of [
		[14, 40],
		[42, 60],
		[42, 80],
		[70, 44],
		[96, 60],
		[30, 109],
		[76, 108],
		[70, 120],
		[84, 122],
		[112, 14],
		[138, 66]
	] as const)
		effect(map, 'ground-mist', at(x, z))

	// ---- what it is painted with

	const water = fromWater(map)
	// (the ways alone are ochre: whoever looks at the wood sees where to go)
	paint(map, everywhere, 'moss')
	paint(map, not(low), 'moss', ['nightSoil', 0.35, 9])
	paint(map, glades, 'nightSoil', ['moss', 0.25, 7])
	paintSteep(map, everywhere, 0.75, 'nightSoil', ['moss', 0.45])
	paint(map, (x, z) => ease(2.6, 0.8, water(x, z)), 'tidalMud', ['moss', 0.45], ['shingle', 0.15])
	// (where one way ends and the next begins, across a glade or along the mere, the band goes on)
	const joints = [
		[at(48, 25), at(53, 26), at(58, 24)],
		[at(42, 50), at(50, 52), at(58, 58)],
		[at(19, 58), at(17, 72), at(21, 82), at(28, 86)],
		[at(119, 29), at(122, 35)],
		[at(137, 65), at(135, 71)]
	].map((through, i) => ({ line: wander(through, 0.6, 30 + i), width: 3.2, seed: 30 + i }))
	const bands = [...Object.entries(roads).map(([name, line]) => ({ line, width: ways[name].width ?? 3.5, seed: ways[name].seed })), ...joints]
	for (const line of Object.values(tracks)) paint(map, along(line, 4.4, 1.2), 'moss')
	for (const { line, width, seed } of bands) paint(map, trodden(line, width + 2.8, seed), 'moss')
	for (const line of Object.values(tracks)) paint(map, along(line, 1.7, 0.7), 'path')
	for (const { line, width, seed } of bands) paint(map, trodden(line, width, seed), 'path')
	paint(map, disc(pavilion.x, pavilion.z, 9, 1.5), 'saltFlags', ['moss', 0.3, 4])
	paint(map, trodden(roads.wingRoad, 3.4, 12), 'saltFlags')
	paint(map, trodden([at(42, 50), at(42, 69)], 3, 4), 'saltFlags')

	// ---- what grows

	const open = both(low, not(worn), not(narrow))
	sow(map, both(open, not(disc(court.x, court.z, 13, 3)), patches(4, 7, 0.4)), STYLE.glowPlants)
	sow(map, both(not(low), patches(5, 10, 0.6)), STYLE.ferns)
	const behind = both(not(low), not(past))
	wood(map, both(behind, not(byTrees)), 'moth', { density: 1.15, glades: 0.15 })
	// (before the ways, where a tree would stand in the picture: what one looks over)
	grow(map, both(behind, byTrees), UNDERWOOD, { density: 0.34, clumps: 0.45, size: 5, seed: 41 })
	grow(map, both(behind, byTrees, not(byBushes)), YOUNG, { density: 0.2, clumps: 0.3, size: 6, seed: 42 })
	wood(map, past, 'moth', { density: 0.95, glades: 0.1, seed: 31 })
	grow(map, both(open, patches(9, 7, 0.55)), UNDERWOOD, { density: 0.1, onKept: true, seed: 43 })
	scatter(map, (x, z) => ease(3.2, 1, water(x, z)), 'bank', { density: 0.55 })
	grow(map, both(open, patches(11, 6, 0.4)), GLOWING, { density: 0.14, onKept: true, clumps: 0.8 })
	lilies(map, either(mere, moat))
	beside(map, roads.rowRoad, 'harrowfell/lantern_string', { every: 13, aside: 3.4, sides: 2, turn: Math.PI / 2 })
	ofThisWood(map)
	return finish(map, { names: [...Object.keys(rounds), ...Object.keys(posts), ...Object.keys(held), 'hunt', 'court', 'moonlight'], apart: ['afar'] })
}

/** A way as feet have worn it: one band that nothing breaks, narrower here and wider there */
function trodden(line: readonly Vec2[], width: number, seed: number): Field {
	const swell = noise(seed, 11)
	return (x, z) => {
		const half = (width / 2) * (0.82 + swell(x, z) * 0.4)
		return ease(half + 0.7, half, distanceToLine(line, { x, z }))
	}
}

/** How far the water's face stands over its bed, on which scenery is put: waded water, and deep */
const OVER_BED = [0, 0.27, 1.42]

/** Lilies on still water, in drifts, clear of the banks */
function lilies(map: GameMap, field: Field): void {
	const [drift, turn] = [patches(71, 6, 0.62), noise(72, 1.7)]
	const wet = (x: number, z: number) => map.water[Math.floor(z) * map.width + Math.floor(x)]
	eachCell(map, (_, x, z) => {
		const [across, down] = [Math.floor(x), Math.floor(z)]
		if (across % 3 || down % 3 || field(x, z) < 0.6 || drift(x, z) < 0.5) return
		const [dx, dz] = [turn(x, z) * 2 - 1, turn(z, x) * 2 - 1]
		const where = { x: x + dx, z: z + dz }
		// (as deep all round it: between two depths the bed slopes)
		const depth = wet(where.x, where.z)
		if (!depth || ![-1.3, 1.3].every((far) => wet(where.x + far, where.z) === depth && wet(where.x, where.z + far) === depth)) return
		piece(map, `lilies_${1 + ((across + down) % 2)}`, where, { yaw: dx * Math.PI, scale: 0.75 + turn(x + 40, z) * 0.45, y: OVER_BED[depth] })
	})
}

/** Where the great trees' roots come down, by the tree, at a scale of 1: its middle is free, and one walks through between them */
const FEET: Record<number, [x: number, z: number][]> = {
	1: [
		[-3.5, 0.9],
		[-3.3, -1.9],
		[-1.2, 3.4],
		[-0.3, -3.7],
		[2, 2.8],
		[3, -1.6]
	],
	2: [
		[-4.1, 0.8],
		[-2.4, -2.2],
		[-1.7, 3.1],
		[1.3, -2.6],
		[2, 0.9]
	],
	3: [
		[-2.3, -1.6],
		[-2.2, 1.4],
		[-1.2, -2.3],
		[-0.2, 2.9],
		[2.4, 2.3],
		[2.3, -2.4],
		[3.4, -0.8]
	]
}

/** A tree that stands on its roots: what blocks is a stone at each foot */
function giant(map: GameMap, kind: number, where: Vec2, yaw: number, scale: number): void {
	doodad(map, `harrowfell/moth_tree_${kind}`, where, { yaw, scale })
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)]
	for (const [x, z] of FEET[kind]) {
		const foot = { x: where.x + (x * cos + z * sin) * scale, z: where.z + (z * cos - x * sin) * scale }
		doodad(map, `forest/rock_medium_${1 + (kind % 3)}`, foot, { yaw: x, scale: 0.5, y: -0.1, blocks: 0.5 })
	}
	keep(map, disc(where.x, where.z, 5 * scale, 1), 'open')
}

/** The place nearest to one, no further than 16 cells, where a field is next to nothing */
function clearOf(field: Field, at: Vec2): Vec2 | undefined {
	for (let far = 0; far < 16; far += 0.8)
		for (let turn = 0; turn < Math.PI * 2; turn += 0.35) {
			const place = { x: at.x + Math.sin(turn) * far, z: at.z + Math.cos(turn) * far }
			if (field(place.x, place.z) < 0.05) return place
		}
	return undefined
}

/** A wall of thorns to either side of what bars a way, so that nobody goes round it: `half` is how wide the thing itself is, to one side */
function thorns(map: GameMap, where: Vec2, across: Vec2, half: number): void {
	for (const side of [-1, 1])
		for (const nth of [0, 1]) {
			const far = side * (half + 1.9 + nth * 3.8)
			piece(
				map,
				`thorn_wall_${1 + nth}`,
				{ x: where.x + across.x * far, z: where.z + across.z * far },
				{ yaw: Math.atan2(across.z, across.x) + (side > 0 ? Math.PI : 0), blocks: 1.9 }
			)
		}
}

/** A web that bars a narrow way whole */
function webAcross(map: GameMap, name: string, where: Vec2, across: Vec2): void {
	place(map, 'webwall', ENEMY, where, { name, facing: across.x ? Math.PI : Math.PI / 2 })
	thorns(map, where, across, 1.6)
}

/** A gate of wings, shut until the mission opens it (`setGate`): one until three lamps burn before it, one until the turn */
function doodadGate(map: GameMap, name: string, where: Vec2): void {
	piece(map, 'moth_gate', where, { name, yaw: Math.PI })
	Object.assign(map.doodads.at(-1)!, { gate: true, radius: 3 })
	thorns(map, where, { x: 1, z: 0 }, 2.9)
}

/** No red cap grows where the sun has not been for so long: the woods' own mushrooms become those of the moth wood, which glow */
function ofThisWood(map: GameMap): void {
	map.doodads.forEach((one, i) => {
		if (!one.model?.startsWith('wilds/mushroom')) return
		const giant = one.model.includes('giant')
		one.model = `harrowfell/glow_mushroom_${giant ? 2 + (i % 2) : 1}.glb`
		delete one.tint
	})
}
