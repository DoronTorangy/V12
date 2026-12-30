/**
 * Chapter 3, "The Dead Get Up": the last good grass of Harrowfell. From above it is a wheel: five old stones, one at the hub inside a ring of
 * turf, four at the ends of the four ways that lead to it, and between the ways the quarters where the herds are to graze. Whoever laid it out
 * was not at war. All round it is what four centuries have left: old battle lines, ranks of graves, barrows, burnt farms, bare hills.
 *
 *	south   Windhollow's camp in a hollow, eight thin herds in their folds
 *	west    Brinehold's road, straight through the ranks of its own graves, a bank and stakes across it
 *	north   the river Thrum with the one ford that leads out; behind it Coldforge's road and wagons
 *	east    the river again, a wood of pale trees behind it, and nobody has seen who is in there
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { PEOPLES, PLAYER } from '../../src/ids'
import '../../src/game/missions/stones'
import {
	BANK,
	BRINE,
	CAMP,
	DEAD,
	FLIGHT,
	FOLDS,
	FORD,
	FORGE,
	FROM,
	GRASSLAND,
	GRAZING,
	HUB,
	KIN,
	MOTH,
	OVER,
	POSTS,
	RING,
	RIVER_FORD,
	STONES,
	STONE_NAMES
} from '../../src/game/missions/stones/places'
import { environments } from '../../src/look/environments'
import {
	alive,
	along,
	around,
	base,
	beside,
	blob,
	both,
	box,
	camera,
	circle,
	disc,
	doodad,
	type DoodadOptions,
	ease,
	effect,
	either,
	type Field,
	finish,
	ford,
	fresh,
	fromWater,
	grow,
	heightAt,
	keep,
	light,
	neutral,
	not,
	paint,
	paintSteep,
	patches,
	path,
	place,
	placesAlong,
	type Plant,
	point,
	raise,
	rect,
	region,
	river,
	road,
	rough,
	scatter,
	sculpt,
	sow,
	STYLE,
	times,
	wander,
	wearDown,
	wood
} from './lib'

const MARGIN = 30
const WIDTH = 240
const DEPTH = 216
const FLOOR = 5
const SOUTH = Math.PI
const at = (x: number, z: number): Vec2 => ({ x, z })
type Rgb = [number, number, number]

const models = join(import.meta.dirname, '../../public/models/harrowfell')
/** The first of these models that is there: what is still being made stands in for by what is */
const ready = (...names: string[]) => names.find((name) => existsSync(join(models, `${name}.glb`)))
type Thing = [name: string | undefined, x: number, z: number, yaw?: number, options?: DoodadOptions]
/** Things put down by hand: name, place, which way they look in degrees (0 is up the screen, 180 at the play camera) */
function put(map: GameMap, ...things: Thing[]): void {
	for (const [name, x, z, yaw = 0, options = {}] of things)
		if (name) doodad(map, `harrowfell/${name}`, { x, z }, { yaw: (yaw * Math.PI) / 180, ...(tintOf(name) && { tint: tintOf(name) }), ...options })
}
/** What was made for sunnier maps, without its brightness */
function tintOf(name: string): Rgb | undefined {
	if (/^(hay_|cart|fence|palisade|spikes|crates|barrel|hide_frame)/.test(name)) return [0.62, 0.62, 0.66]
	if (/^(yurt|tent_)/.test(name)) return [0.72, 0.68, 0.64]
	return undefined
}
const EMBERS = { height: 0.9, color: [1, 0.5, 0.2] as Rgb, range: 7.5, intensity: 1.6, flicker: 0.45, when: 'always' as const }

/** The river: in from the north-west, past the north ford, round the good grass and away south-east */
const THRUM = [
	at(-4, 196),
	at(30, 203),
	at(64, 214),
	at(100, 210),
	at(126, 206),
	at(150, 207),
	at(176, 205),
	at(200, 192),
	at(215, 168),
	at(221, 146),
	at(221, 128),
	at(219, 106),
	at(226, 84),
	at(240, 62),
	at(252, 34),
	at(262, -4)
]
/** The four ways of the wheel, from the hub out, and on to where each people comes from */
const SPOKES = {
	south: [at(150, 123), at(150, 70)],
	west: [at(145, 128), at(92, 128)],
	north: [at(150, 133), at(150, 186)],
	river: [at(155, 128), at(208, 128)]
} as const
const ROADS = {
	'south-road': { through: [CAMP, at(150, 60), at(150, 82), HUB], width: 6 },
	'brine-way': { through: [FROM[BRINE], POSTS[BRINE], STONES.west, HUB], width: 7 },
	'forge-way': { through: [FROM[FORGE], POSTS[FORGE], FORD, STONES.north, HUB], width: 7 },
	'moth-way': { through: [FROM[MOTH], POSTS[MOTH], RIVER_FORD, STONES.river, HUB], width: 4 }
} as const
const BURNT_FARM = at(70, 72)
const BARROWS = [at(196, 62), at(206, 72), at(212, 84), at(184, 54)]
const HANGING_HILL = at(92, 184)

const toHub = (x: number, z: number) => Math.hypot(x - HUB.x, z - HUB.z)

/** What still stands after four hundred winters of being camped under: old timber, torn, half of it dead on its feet, some burnt */
const TORN: Rgb = [0.8, 0.98, 0.86]
/** Bare ones with all their twigs: a pale wood's, made this land's */
const TWIGS: Rgb = [0.62, 0.68, 0.62]
const BURNT: Rgb = [0.3, 0.27, 0.27]
const OLD_TIMBER: Plant[] = [
	...[1, 2].map((n) => ({
		model: `harrowfell/tree_old_dead_${n}`,
		scale: [0.32, 0.52] as [number, number],
		room: 1.3,
		blocks: 0.5,
		leans: 0.12,
		tint: TORN
	})),
	{ model: 'harrowfell/tree_old_dead_1', scale: [0.3, 0.42], room: 1.3, blocks: 0.5, leans: 0.2, tint: BURNT },
	...[1, 2, 3].map((n) => ({
		model: `moth/bare_tree_${n}`,
		scale: [1.6, 2.4] as [number, number],
		room: 1,
		blocks: 0.4,
		tint: TWIGS
	})),
	{ model: 'harrowfell/log_old', scale: [0.4, 0.6], room: 1.4, blocks: 0.8, tint: TORN }
]
/** The wood across the river, where they have come from: pale, and nothing under it */
const PALE_TREES: Plant[] = [
	...[1, 2, 3, 4].map((n) => ({
		model: `moth/bare_tree_${n}`,
		scale: [1.5, 2.6] as [number, number],
		room: 0.7,
		blocks: 0.24,
		tint: [1.25, 1.22, 1.3] as Rgb
	})),
	...[1, 2, 3, 4].map((n) => ({
		model: `moth/bare_tree_${n}`,
		scale: [1.1, 1.9] as [number, number],
		room: 0.7,
		blocks: 0.24,
		tint: [1.05, 1.02, 1.1] as Rgb
	}))
]

export default function stones(): GameMap {
	const map = fresh({
		id: 'stones',
		name: 'The Dead Get Up',
		description: 'Five old stones, and the last good grass in Harrowfell',
		played: { width: WIDTH, depth: DEPTH },
		margin: MARGIN,
		tile: 'poorGrass',
		height: FLOOR,
		environment: environments.stones
	})
	const nobody = { controller: 'nobody' as const }
	map.players = [
		{ ...map.players[0], ...PEOPLES.windhollow, race: 'windhollow', start: CAMP, resources: { gold: 600, lumber: 200 } },
		{ id: KIN, name: 'The herds', team: 6, color: [0.72, 0.58, 0.3], ...nobody },
		{ id: BRINE, ...PEOPLES.brinehold, race: 'brinehold', team: 2, ...nobody },
		{ id: FORGE, ...PEOPLES.coldforge, race: 'coldforge', team: 3, ...nobody },
		{ id: MOTH, ...PEOPLES.mothveil, race: 'mothveil', team: 4, ...nobody },
		{ id: DEAD, ...PEOPLES.dreadmarrow, race: 'dreadmarrow', team: 5, ...nobody }
	]

	// ---- the land's shape: a wide shallow bowl, the wheel in it, bare hills round everything

	const swells = rough(7, 34, 3)
	const hills = rough(19, 40, 4)
	const inBowl: Field = (x, z) => ease(GRASSLAND + 16, GRASSLAND - 14, toHub(x, z))
	raise(map, not(inBowl), (x, z) => 0.6 + (swells(x, z) - 0.42) * 5)
	raise(map, inBowl, (x, z) => (swells(x, z) - 0.5) * 0.9 - 0.4)
	const past: Field = (x, z) => ease(13, -18, Math.min(x - MARGIN, z - MARGIN, MARGIN + WIDTH - x, MARGIN + DEPTH - z))
	const ways = either(...Object.values(ROADS).map(({ through, width }) => along(through, width + 3, 9)))
	raise(map, both(past, not(ways)), (x, z) => 2 + hills(x, z) * 12)
	raise(map, disc(HANGING_HILL.x, HANGING_HILL.z, 15, 13), 4)
	raise(map, blob(BARROWS[1].x - 4, BARROWS[1].z - 2, 24, { ragged: 0.2, edge: 15 }), 2.2)
	// the camp lies in a hollow, and one comes up out of it onto the grass
	sculpt(map, disc(CAMP.x, CAMP.z, 34, 15), FLOOR + 0.6)

	// the hub: a low flat mound inside a bank and its ditch, open where the four ways go through
	const crossing: Field = (x, z) => ease(7.5, 4, Math.min(Math.abs(x - HUB.x), Math.abs(z - HUB.z)))
	const bank: Field = (x, z) => ease(3.6, 0.4, Math.abs(toHub(x, z) - RING))
	const ditch: Field = (x, z) => ease(2.6, 0.3, Math.abs(toHub(x, z) - RING - 4.6))
	raise(map, disc(HUB.x, HUB.z, 13, 9), 1)
	raise(map, both(bank, not(crossing)), 1.5)
	raise(map, both(ditch, not(crossing)), -0.8)
	for (const name of STONE_NAMES) if (name !== 'hub') raise(map, disc(STONES[name].x, STONES[name].z, 9, 6), 0.7)

	const banks = river(map, wander(THRUM, 1.6, 31), { width: 10, banks: 7, deep: true, sunk: 1.5 })
	ford(map, box(FORD.x - 13, FORD.z - 12, FORD.x + 13, FORD.z + 12, 1))
	ford(map, box(RIVER_FORD.x - 12, RIVER_FORD.z - 6, RIVER_FORD.x + 12, RIVER_FORD.z + 6, 1))

	const lines = Object.fromEntries(
		Object.entries(ROADS).map(([name, { through, width }], i) => [
			name,
			// (inside the wheel they are straight: somebody drew them)
			road(map, through, { name, width, wander: 0.5, tile: 'poorGrass', grade: 0.3, seed: 50 + i })
		])
	)
	for (const [name, through] of Object.entries(FLIGHT)) path(map, `flight-${name}`, through, 8)
	// (the fords again: a road's cut has gone over the bed)
	for (const [spot, wide, deep] of [
		[FORD, 26, 12],
		[RIVER_FORD, 12, 12]
	] as const)
		wearDown(map, box(spot.x - wide / 2 - 6, spot.z - deep, spot.x + wide / 2 + 6, spot.z + deep, 4), 3)

	// ---- Brinehold's bank across its road, and the knoll Orsen looks on from
	const earthwork: Field = (x, z) => ease(3.2, 1, Math.abs(x - 78)) * ease(27, 22, Math.abs(z - 128)) * ease(4.5, 7.5, Math.abs(z - 128))
	raise(map, earthwork, 1.6)
	sculpt(map, disc(BANK.x, BANK.z, 6, 8), FLOOR + 4)

	base(map, { name: 'camp', at: CAMP, back: 270, radius: 13, gold: 9000 })
	keepPlaces(map)

	// ---- what it is painted with

	/** The part of the wheel where nobody has brought a wagon until today */
	const inside: Field = (x, z) => ease(56, 50, toHub(x, z))
	const worn = Object.values(SPOKES).map((line, i) =>
		wander([line[0], at((line[0].x + line[1].x) / 2, (line[0].z + line[1].z) / 2), line[1]], 2.2, 90 + i)
	)

	const water = fromWater(map)
	// (its edge is where the drained land has eaten into it: long fingers, no circle)
	const good: Field = (x, z) =>
		ease(GRASSLAND + 5, GRASSLAND - 5, toHub(x, z) + (swells(x * 1.7, z * 1.7) - 0.4) * 40 + (hills(x * 3, z * 3) - 0.5) * 14)
	paint(map, not(good), 'poorGrass', ['fenMud', 0.2, 17])
	paint(map, both(good, not(times(banks, 0.9))), 'stubble')
	// (from high it would be one pale floor: darker earth in it, in large soft pieces)
	paint(map, both(good, not(times(banks, 0.9)), patches(28, 24, 0.42, 0.3)), 'poorGrass', ['fenMud', 0.2, 9], ['stubble', 0.22, 6])
	battleLines(map)
	paint(map, both(ditch, not(crossing)), 'fenMud', ['poorGrass', 0.4, 4])
	paint(map, disc(CAMP.x, CAMP.z, 17, 5), 'mudWay', ['poorGrass', 0.3, 6])
	for (const spot of FOLDS) paint(map, disc(spot.x, spot.z, 5, 1.6), 'fenMud', ['stubble', 0.3, 4])
	paintSteep(map, past, 0.85, 'fenMud', ['poorGrass', 0.4])
	paint(map, (x, z) => ease(2.6, 0.6, water(x, z)), 'fenMud', ['shingle', 0.16, 4])
	for (const [name, line] of Object.entries(lines))
		paint(map, both(ragged(along(wander(line, 1.8, 140), ROADS[name as keyof typeof ROADS].width / 2 - 1.6, 5), 40), not(inside)), 'mudWay', [
			'poorGrass',
			0.24,
			4
		])
	// (on the good grass they are only what feet have worn, now broad, now two ruts with green between)
	for (const line of worn) paint(map, ragged(along(line, 1, 4.2), 41), 'mudWay', ['poorGrass', 0.36, 3])
	paint(map, disc(POSTS[FORGE].x, POSTS[FORGE].z + 4, 15, 6), 'mudWay', ['deadLand', 0.3, 6], ['fenMud', 0.3, 5])
	paint(map, disc(POSTS[BRINE].x, POSTS[BRINE].z, 14, 5), 'mudWay', ['fenMud', 0.4, 5])
	paint(map, disc(BURNT_FARM.x, BURNT_FARM.z, 13, 5), 'deadLand', ['deadAsh', 0.34, 5], ['fenMud', 0.3, 5])
	for (const name of STONE_NAMES) paint(map, ragged(disc(STONES[name].x, STONES[name].z, 4, 3.4), 43), 'mudWay', ['stubble', 0.4, 3])

	// ---- what grows: all that is green here is inside the wheel

	/** Wheat in four strips by the farm, sown by somebody who thought it would be a quiet year */
	const strips = [0, 1, 2, 3].map((k) => ragged(box(196 + k * 5.4 - 12, 146 - k * 1.5, 196 + k * 5.4 - 8.2, 166 + k, 0.8), 60 + k))
	for (const strip of strips) paint(map, strip, 'plough', ['stubble', 0.3, 3])
	/** What feet and wheels have worn from one camp to the next stone, year after year */
	const lanes = LANES.map((line, i) => ragged(along(wander(line, 2.4, 120 + i), 0.8, 2.6), 46 + i))
	for (const lane of lanes) paint(map, lane, 'mudWay', ['stubble', 0.3, 4])
	const feet = FEET.map((line, i) => ragged(along(wander(line, 0.9, 160 + i), i < 12 ? 0.9 : 1.3, 2), 70 + i))
	for (const way of feet) paint(map, way, 'mudWay', ['stubble', 0.22, 3])
	const lain = LAIN.map(([x, z, wide], i) => ragged(disc(x, z, wide * 0.7, wide * 0.8), 90 + i))
	for (const place of lain) paint(map, both(place, good), 'stubble', ['poorGrass', 0.4, 3])
	const camps = CAMPS_OF_OLD.map(({ x, z, wide }, i) => ragged(disc(x, z, wide - 1, 4), 44 + i))
	for (const camp of camps) paint(map, camp, 'mudWay', ['fenMud', 0.34, 5])
	/** Everybody who has ever held a stone has stood round it, and gone out by the same four gates */
	const stoodOn = either(
		...STONE_NAMES.map((name, i) => ragged(disc(STONES[name].x, STONES[name].z, name === 'hub' ? 9 : 7, 4), 36 + i)),
		...Object.values(SPOKES).map((line, i) => {
			const [, to] = line
			const gate = RING / toHub(to.x, to.z)
			return ragged(disc(HUB.x + (to.x - HUB.x) * gate, HUB.z + (to.z - HUB.z) * gate, 5, 4), 31 + i)
		})
	)
	paint(map, both(stoodOn, good), 'mudWay', ['stubble', 0.24, 4], ['fenMud', 0.24, 5])
	// (where nothing has come back at all)
	paint(map, both(good, not(stoodOn), patches(25, 11, 0.34)), 'poorGrass', ['fenMud', 0.3, 5])

	const trodden = either(
		both(
			either(...Object.entries(lines).map(([name, line]) => ragged(along(line, ROADS[name as keyof typeof ROADS].width - 1.4, 2), 40))),
			not(inside)
		),
		...worn.map((line) => ragged(along(line, 0.7, 3.8), 41)),
		...lanes,
		...feet,
		stoodOn
	)
	const bare = either(
		trodden,
		...camps,
		...lain,
		...strips.map((strip) => both(strip, patches(47, 5, 0.3))),
		...FOLDS.map(({ x, z }) => disc(x, z, 5, 1)),
		disc(CAMP.x, CAMP.z, 16, 3),
		disc(POSTS[FORGE].x, POSTS[FORGE].z + 3, 14, 4)
	)
	sow(map, both(not(good), not(bare), patches(5, 12, 0.5)), STYLE.stormGrass)
	// the good grass itself: long where a herd is to graze, and in patches about them; between those it is bitten short or gone
	const left = either(...Object.values(GRAZING).map(({ x, z }, i) => ragged(disc(x, z, 8, 7), 26 + i)), patches(21, 13, 0.27))
	const field = both(good, not(bare), not(either(...strips)))
	sow(map, both(field, either(patches(22, 9, 0.24), both(bank, not(crossing)))), STYLE.lastShort)
	sow(map, both(field, left), STYLE.lastGrass)
	for (const strip of strips) sow(map, both(strip, not(bare)), STYLE.dryGrass)
	const quarters = both(good, not(bare), not(either(...strips)), (x, z) => ease(RING + 9, RING + 14, toHub(x, z)))
	grow(map, both(quarters, patches(3, 15, 0.26)), OLD_TIMBER, { density: 0.014, clumps: 0.8, size: 8, seed: 3 })
	grow(
		map,
		both((x, z) => ease(7, 4, water(x, z)) * ease(2, 3, water(x, z)), good),
		OLD_TIMBER,
		{ density: 0.03, clumps: 0.7, size: 6, seed: 6 }
	)
	scatter(map, (x, z) => ease(3, 1, water(x, z)), 'bank', { density: 0.34 })

	const eastWood = both(
		(x) => ease(226, 236, x),
		(x, z) => ease(5, 9, water(x, z)),
		not(along(ROADS['moth-way'].through, 7, 5)),
		not(disc(POSTS[MOTH].x, POSTS[MOTH].z, 10, 4)),
		(_x, z) => ease(84, 96, z) * ease(208, 190, z)
	)
	paint(map, eastWood, 'forestFloor', ['poorGrass', 0.4, 7])
	grow(map, eastWood, PALE_TREES, { density: 0.3, clumps: 0.2, size: 9, seed: 8 })
	const open = either(
		good,
		bare,
		ways,
		eastWood,
		disc(CAMP.x, CAMP.z, 34, 6),
		disc(BURNT_FARM.x, BURNT_FARM.z, 14, 4),
		disc(BANK.x, BANK.z, 10, 3),
		along(
			GRAVES.map(({ from }) => from),
			40,
			4
		)
	)
	wood(map, both(not(open), past, patches(61, 17, 0.62, 0.3)), 'dead', { density: 0.9 })
	wood(
		map,
		both(not(open), not(past), patches(63, 19, 0.2, 0.2), (x, z) => ease(3, 6, water(x, z))),
		'dead',
		{ density: 0.6, glades: 0.5 }
	)

	theStones(map)
	foughtOver(map)
	windhollow(map)
	brinehold(map)
	coldforge(map)
	mothveil(map)
	fourCenturies(map)
	theFord(map)

	paler(map)
	alive(map, (x, z) => ease(4, 1, water(x, z)), 'ground-mist', { every: 22, most: 12, params: { opacity: 0.16 } })
	namePlaces(map)
	return finish(map, {
		names: [...STONE_NAMES, ...Object.keys(ROADS), 'camp', 'ford', 'over', 'orsen', 'on-this-side'],
		apart: ['orsen', 'ashka', 'sylie', 'skarneth']
	})
}

/** An edge that somebody's feet have made, and not a ruler */
function ragged(field: Field, seed: number): Field {
	const bites = rough(seed, 5, 2)
	return (x, z) => {
		const here = field(x, z)
		return here <= 0 || here >= 1 ? here : ease(0.35, 0.65, here + (bites(x, z) - 0.5) * 1.3)
	}
}

/** The first green of a cold year: what the plants came with was a summer's */
const PALE: [RegExp, Rgb][] = [
	[/fern|reed|kelp|lilies|grass_/, [0.62, 0.52, 0.56]],
	[/wilds\/(bush|grass)/, [0.66, 0.6, 0.66]]
]
function paler(map: GameMap): void {
	// (ferns come with every river bank, and stay the green of a wood in July whatever tint they are given; a flat piece of mud is a pale
	// disc that the ground cuts through: here the ground itself is painted)
	map.doodads = map.doodads.filter(({ model }) => !/fern|mud_1/.test(model))
	for (const one of map.doodads) {
		if (one.tint) continue
		const [, tint] = PALE.find(([models]) => models.test(one.model)) ?? []
		if (tint) one.tint = tint
	}
}

/** What needs to be free of all that blocks the way */
function keepPlaces(map: GameMap): void {
	for (const name of STONE_NAMES) keep(map, disc(STONES[name].x, STONES[name].z, 11, 1), 'open')
	keep(map, disc(CAMP.x, CAMP.z - 4, 28, 1), 'open')
	keep(map, box(FORD.x - 18, FORD.z - 22, FORD.x + 18, OVER.z + 8, 1), 'open')
	for (const line of Object.values(FLIGHT)) keep(map, along(line, 9, 1), 'open')
	for (const post of Object.values(POSTS)) keep(map, disc(post.x, post.z, 11, 1), 'open')
}

/** Trenches of the last wars and of those before them, half filled: long lines side by side, and nothing but mud in them */
const TRENCHES: Vec2[][] = [
	[at(88, 40), at(94, 60), at(90, 78), at(82, 94)],
	[at(78, 42), at(84, 60), at(80, 76), at(72, 90)],
	[at(96, 176), at(82, 166), at(70, 164), at(52, 168)],
	[at(192, 40), at(206, 48), at(222, 50), at(236, 46)],
	[at(100, 236), at(84, 230), at(62, 232), at(44, 226)]
]
function battleLines(map: GameMap): void {
	for (const [i, line] of TRENCHES.entries()) {
		const bends = wander(line, 2, 70 + i)
		raise(map, along(bends, 1.6, 1.8), -0.9)
		paint(map, along(bends, 3, 1.4), 'fenMud', ['poorGrass', 0.2, 4])
		beside(map, bends, 'harrowfell/spikes', {
			every: 7,
			aside: 3.4,
			share: 0.45,
			uneven: 0.5,
			turn: Math.PI / 2,
			tint: tintOf('spikes'),
			seed: 71 + i
		})
		around(
			map,
			placesAlong(bends, 9),
			['fallen_arms_1', 'fallen_arms_2', 'arrows_1', 'bones_1', 'cart_wheel'].map((name) => `harrowfell/${name}`),
			{
				count: 3,
				from: 1.4,
				to: 5,
				share: 0.5,
				seed: 72 + i
			}
		)
	}
}

/** The five: each as tall as three people, a few small ones at its foot that others have brought since */
function theStones(map: GameMap): void {
	for (const [i, name] of STONE_NAMES.entries()) {
		const { x, z } = STONES[name]
		const stone = neutral(map, 'markstone', { x, z }, name)
		stone.scale = name === 'hub' ? 1.8 : 1.4
		stone.look = 'old'
		const small = name === 'hub' ? 9 : 6
		for (let k = 0; k < small; k++) {
			const turn = ((k + 0.5) / small) * Math.PI * 2
			const out = name === 'hub' ? 7.4 : 5.2
			put(map, [
				`standing_stone_${1 + ((k + i) % 3)}`,
				x + Math.sin(turn) * out,
				z + Math.cos(turn) * out,
				k * 77,
				{ scale: 0.3 + ((k * 7) % 5) * 0.05, y: -0.1, roll: ((k % 3) - 1) * 0.16 }
			])
		}
	}
	// the ways between them are marked, stone for stone, as far as the grass goes
	for (const [i, line] of Object.values(SPOKES).entries())
		beside(
			map,
			line,
			['standing_stone_2', 'standing_stone_3'].map((name) => `harrowfell/${name}`),
			{
				every: 6.4,
				aside: 3.4,
				sides: 2,
				uneven: 0.25,
				scale: [0.26, 0.4],
				share: 0.9,
				seed: 11 + i
			}
		)
	put(
		map,
		['prayer_flags', STONES.south.x - 6, STONES.south.z + 5, 30],
		['wind_chimes', STONES.south.x + 6.4, STONES.south.z - 3, 200],
		['cairn_2', HUB.x - 8.6, HUB.z - 6, 40],
		['cairn_1', STONES.river.x + 7, STONES.river.z + 6, 80]
	)
}

/** Where each people has camped on the good grass, one spring after another: one in each quarter, and nobody of them has held it into the summer */
const CAMPS_OF_OLD = [
	{ x: 109, z: 103, wide: 10 },
	{ x: 184, z: 88, wide: 10 },
	{ x: 104, z: 162, wide: 10 },
	{ x: 190, z: 168, wide: 9 }
] as const
const [SALT, WIND, KILN, FARM] = CAMPS_OF_OLD
/** From each camp to the stones on either side of it, and to the one in the middle */
const LANES: Vec2[][] = [
	[SALT, STONES.south],
	[SALT, STONES.west],
	[SALT, at(130, 116), HUB],
	[WIND, STONES.south],
	[WIND, STONES.river],
	[WIND, at(168, 110), HUB],
	[KILN, STONES.west],
	[KILN, STONES.north],
	[KILN, at(128, 146), HUB],
	[FARM, STONES.north],
	[FARM, at(184, 146), STONES.river]
].map((line) => line.map(({ x, z }) => at(x, z)))
/** Where those who camp there go every hour: from each tent to the fire, and out to the road by the shortest way */
const FEET: Vec2[][] = [
	...[
		[SALT, -5, -1.6],
		[SALT, -1.6, -5.2],
		[SALT, 3.8, -4],
		[SALT, 6, 1.4],
		[WIND, -5.4, -2],
		[WIND, 0.6, -6],
		[WIND, 5.8, -1.4],
		[KILN, 4.4, -1.8],
		[KILN, 3.4, 3.6],
		[KILN, -2, 5],
		[FARM, 3, 1],
		[FARM, -7, 9]
	].map((each) => {
		const [{ x, z }, dx, dz] = each as [Vec2, number, number]
		// (on past the tent: who sleeps there goes behind it too)
		return [at(x, z), at(x + dx * 1.9, z + dz * 1.9)]
	}),
	[at(SALT.x, SALT.z), at(98, 113), at(88, 126)],
	[at(SALT.x + 3.8, SALT.z - 4), at(122, 92), at(136, 82), at(150, 74)],
	[at(WIND.x, WIND.z), at(172, 78), at(152, 68)],
	[at(KILN.x, KILN.z), at(94, 148), at(88, 130)]
]
/** Where the tall grass has been lain in, by horses or by whoever found no tent */
const LAIN: readonly [x: number, z: number, wide: number][] = [
	[118, 91, 2.6],
	[124, 97, 2],
	[116, 84, 3],
	[128, 88, 2.4],
	[133, 92, 1.8],
	[121, 82, 2],
	[96, 104, 2.4],
	[175, 80, 2.6],
	[193, 80, 2.2],
	[196, 93, 2.4],
	[94, 158, 2.2],
	[112, 170, 2.6]
]
/** The oldest trees there are, in twos and threes: where one meets, and by which one knows where one is when nothing else is left */
const OLD_TREES = [
	{ x: 131, z: 98, model: 'bare_tree_1', scale: 2.7 },
	{ x: 135.4, z: 95.6, model: 'tree_old_dead_1', scale: 0.56 },
	{ x: 133, z: 157, model: 'tree_old_dead_2', scale: 0.6 },
	{ x: 128.6, z: 160, model: 'bare_tree_3', scale: 2.8 },
	{ x: 179, z: 139, model: 'tree_old_dead_1', scale: 0.6, burnt: true },
	{ x: 162, z: 100, model: 'tree_old_dead_2', scale: 0.52, burnt: true },
	{ x: 166, z: 97.6, model: 'bare_tree_2', scale: 2.6 },
	{ x: 125, z: 187, model: 'tree_old_dead_2', scale: 0.56 }
]
/** What has come down from them */
const FELLED: [x: number, z: number, yaw: number, scale: number][] = [
	[137, 99, 40, 0.6],
	[175.4, 141, 110, 0.55],
	[158.6, 98.4, 200, 0.5],
	[130, 189, 80, 0.55]
]
/** What three armies leave on a field they have fought for every spring. In each quarter another people's, so that one knows by it where one is */
function foughtOver(map: GameMap): void {
	for (const [i, { x, z, model, scale, burnt }] of OLD_TREES.entries())
		doodad(
			map,
			`${model.startsWith('bare') ? 'moth' : 'harrowfell'}/${model}`,
			{ x, z },
			{ yaw: i * 1.3, scale, blocks: 0.8, tint: burnt ? BURNT : model.startsWith('bare') ? TWIGS : TORN }
		)
	for (const [x, z, yaw, scale] of FELLED) put(map, ['log_old', x, z, yaw, { scale, blocks: 0.8, tint: TORN }])

	// south-west, Brinehold's: tents close round one fire, a bank and stakes before them, their dead in rows behind
	const [salt, wind, kiln, farm] = CAMPS_OF_OLD
	const flat = { y: 0.02 }
	put(
		map,
		['campfire', salt.x, salt.z],
		['storm_tent_1', salt.x - 5, salt.z - 1.6, 80, { blocks: 1.6 }],
		['storm_tent_2', salt.x - 1.6, salt.z - 5.2, 10, { blocks: 1.6 }],
		['storm_tent_1', salt.x + 3.8, salt.z - 4, 325, { blocks: 1.6 }],
		// (one that nobody has put up again)
		['storm_tent_2', salt.x + 6, salt.z + 1.4, 290, { blocks: 1.6, roll: 0.26 }],
		['banner_salt', salt.x - 2.8, salt.z + 2.8, 160, { scale: 1.35 }],
		['banner_salt', salt.x + 4.6, salt.z + 4.8, 130, { scale: 1.1, roll: 0.2 }],
		['crates', salt.x - 3.2, salt.z - 2.6, 40, { blocks: 0.8 }],
		['crate_1', salt.x + 1.9, salt.z - 2.1, 20],
		['barrels', salt.x - 5, salt.z + 2.2, 0, { blocks: 0.8 }],
		['barrel_1', salt.x + 2.4, salt.z + 1.8, 50],
		['burnt_cart', salt.x + 0.8, salt.z + 5.2, 100, { blocks: 1.2 }],
		['old_armour_2', salt.x - 1.4, salt.z + 1.8, 200],
		['fallen_arms_2', salt.x + 3.4, salt.z + 0.4, 80],
		['palisade', salt.x - 8, salt.z - 1, 82, { blocks: 1.7 }],
		['palisade_broken', salt.x - 7.6, salt.z + 3.6, 100, { blocks: 1.5 }],
		['spikes', salt.x + 1, salt.z + 9, 0, { blocks: 1 }],
		['spikes', salt.x + 5.4, salt.z + 8.6, 12, { blocks: 1 }],
		['spikes', salt.x - 3.8, salt.z + 8.7, -10, { blocks: 1 }],
		['mud_1', salt.x + 1, salt.z + 1, 70, flat],
		['wheel_tracks_1', salt.x + 6, salt.z + 5, 60, flat],
		['grave_row_1', salt.x - 3, salt.z - 11, 180, { y: -0.05 }],
		['grave_row_3', salt.x + 5, salt.z - 11.4, 176, { y: -0.05 }],
		['grave_row_2', salt.x + 1, salt.z - 14.6, 184, { y: -0.05 }],
		['siege_wreck_1', 125, 88, 40, { blocks: 2.4 }]
	)
	// south-east, Windhollow's: hides on frames, kites that have lost their string, hay that nobody came back for
	put(
		map,
		['cook_pot', wind.x, wind.z],
		['yurt_2', wind.x - 5.4, wind.z - 2, 100, { blocks: 2.2 }],
		['yurt_1', wind.x + 0.6, wind.z - 6, 180, { blocks: 2.2 }],
		['yurt_2', wind.x + 5.8, wind.z - 1.4, 265, { blocks: 2.2 }],
		['banner_wind', wind.x + 2.6, wind.z + 2.6, 190, { scale: 1.35 }],
		['hide_frame', wind.x - 3.4, wind.z + 2.8, 160],
		['hide_frame', wind.x - 0.4, wind.z + 4.4, 190],
		['prayer_flags', wind.x + 5, wind.z + 4.8, 20],
		['pot_1', wind.x - 1.6, wind.z - 1.2, 0],
		['pot_broken', wind.x + 1.7, wind.z + 0.9, 40],
		['cart', wind.x - 5.6, wind.z + 5.4, 50, { blocks: 1.2 }],
		['hay_1', wind.x - 8, wind.z + 2.4, 30, { blocks: 1 }],
		['hay_2', wind.x - 8.6, wind.z - 1.6, 100, { blocks: 1 }],
		['kite_2', wind.x + 9.4, wind.z + 2, 220],
		['mud_1', wind.x, wind.z + 1.4, 10, flat],
		['dead_ox', wind.x + 9, wind.z + 7, 200],
		['crows_1', wind.x + 10.4, wind.z + 6, 40],
		['dead_horse', 170, 94, 120]
	)
	// north-west, Coldforge's: the guns that stuck, and what they felled for the fires
	put(
		map,
		['brazier', kiln.x, kiln.z],
		['siege_wreck_2', kiln.x - 5.4, kiln.z - 1.4, 120, { blocks: 2.2 }],
		['siege_wreck_3', kiln.x + 1.4, kiln.z - 6.2, 150, { blocks: 1.8 }],
		['tent_1', kiln.x + 4.4, kiln.z - 1.8, 280, { blocks: 1.5, tint: [0.6, 0.5, 0.48] }],
		['tent_2', kiln.x + 3.4, kiln.z + 3.6, 230, { blocks: 1.5, tint: [0.6, 0.5, 0.48] }],
		['tent_1', kiln.x - 2, kiln.z + 5, 170, { blocks: 1.5, tint: [0.52, 0.44, 0.42] }],
		['banner_kiln', kiln.x + 0.6, kiln.z + 2.8, 150, { scale: 1.35 }],
		['timber_wagon', kiln.x + 8, kiln.z + 1, 20, { blocks: 1.5 }],
		['crates', kiln.x - 2.8, kiln.z + 1.8, 70, { blocks: 0.8 }],
		['barrel_1', kiln.x + 1.8, kiln.z - 1.8, 0],
		['log_old', kiln.x - 7, kiln.z + 5, 30, { scale: 0.45, blocks: 0.8, tint: TORN }],
		['ash_1', kiln.x, kiln.z + 1, 30, flat],
		['ash_1', kiln.x - 5, kiln.z - 3, 130, flat]
	)
	around(map, [at(kiln.x + 6, kiln.z + 9), at(kiln.x - 9, kiln.z + 9)], ['wilds/stump_1', 'wilds/stump_2'], {
		count: 9,
		from: 1,
		to: 5,
		share: 0.9,
		tint: [0.6, 0.56, 0.56],
		seed: 16
	})
	// north-east, nobody's: the farm that stood here, its wheat trodden down, a scarecrow of arms
	put(
		map,
		[ready('farmhouse_3_ruin', 'farmhouse_1_ruin'), farm.x + 3, farm.z + 1, 200, { blocks: 3 }],
		[ready('barn_1_burning', 'farmhouse_2_ruin'), farm.x - 7, farm.z + 9, 150, { blocks: 3 }],
		['fence', farm.x - 5, farm.z - 4, 0, { scale: 1.05 }],
		['fence', farm.x - 1.6, farm.z - 4.4, 6, { scale: 1.05 }],
		['fence', farm.x + 5, farm.z - 4, -8, { scale: 1.05 }],
		[ready('dead_hedge_1'), farm.x - 9, farm.z - 1, 80],
		[ready('dead_hedge_1'), farm.x + 9, farm.z - 2, 95],
		['hay_1', farm.x + 6, farm.z + 7, 60, { blocks: 1 }],
		[ready('stray_cart_2', 'cart'), farm.x - 4, farm.z - 8, 300, { blocks: 1.3 }],
		[ready('dead_cow', 'bones_1'), farm.x + 3, farm.z - 9, 70],
		[ready('crows_2', 'crows_1'), farm.x + 4.6, farm.z - 7.6, 20],
		[ready('ash_1'), farm.x - 10, farm.z + 4, 0, { y: 0.02 }]
	)
	for (const spot of [salt, kiln]) light(map, at(spot.x, spot.z), EMBERS)
	effect(map, 'campfire', at(salt.x, salt.z))
	effect(map, 'smoke', at(farm.x - 7, farm.z + 9))
	effect(map, 'embers', at(kiln.x, kiln.z))
	olderDead(map)

	// and all along the ways, from one stone to the next, where they met: arrows, arms, a flag, somebody's horse
	const met = [
		at(136, 124),
		at(120, 133),
		at(164, 131),
		at(178, 123),
		at(146, 112),
		at(155, 97),
		at(145, 146),
		at(156, 163),
		at(141, 137),
		at(161, 117)
	]
	around(
		map,
		met,
		['fallen_arms_1', 'fallen_arms_2', 'fallen_arms_3', 'arrows_1', 'arrows_2', 'old_armour_1', 'cart_wheel'].map((name) => `harrowfell/${name}`),
		{
			count: 7,
			from: 0.5,
			to: 6,
			share: 0.75,
			seed: 81
		}
	)
	put(
		map,
		[ready('banner_fallen_moth', 'standard_torn_1'), 173, 134, 70],
		[ready('banner_fallen_kiln', 'standard_torn_2'), 143, 152, 200],
		[ready('dead_horse', 'bones_1'), 118, 122, 40],
		[ready('dead_horse', 'bones_1'), 157, 104, 210],
		[ready('crows_1'), 119.6, 123, 100],
		[ready('mud_1'), 137, 127, 30, { y: 0.02 }],
		[ready('mud_1'), 164, 128, 100, { y: 0.02 }],
		[ready('blood_1'), 146, 114, 0, { y: 0.02 }],
		[ready('blood_1'), 122, 131, 80, { y: 0.02 }],
		[ready('puddle_1'), 153, 92, 40, { y: 0.02 }],
		[ready('puddle_2'), 131, 126, 10, { y: 0.02 }],
		[ready('puddle_1'), 172, 129, 90, { y: 0.02 }],
		[ready('wheel_tracks_1'), 112, 128, 3, { y: 0.02 }],
		[ready('wheel_tracks_1'), 151, 160, 88, { y: 0.02 }]
	)
}

/** Those of the wars before, whom nobody has carried away: at every stone, so that it is told before anybody speaks */
function olderDead(map: GameMap): void {
	const bleached: Rgb = [0.78, 0.74, 0.66]
	const rusted: Rgb = [0.56, 0.48, 0.42]
	const round = STONE_NAMES.map((name) => STONES[name])
	around(
		map,
		round,
		['bones_1', 'bones_2', 'old_bones_1'].map((name) => `harrowfell/${name}`),
		{ count: 6, from: 6, to: 13, share: 0.85, tint: bleached, seed: 91 }
	)
	around(
		map,
		round,
		['arrows_1', 'arrows_2', 'arrows_1', 'stakes_1'].map((name) => `harrowfell/${name}`),
		{ count: 7, from: 4.6, to: 14, share: 0.85, tint: rusted, seed: 92 }
	)
	around(
		map,
		round,
		['fallen_arms_1', 'fallen_arms_3', 'old_armour_1', 'old_armour_3', 'cart_wheel'].map((name) => `harrowfell/${name}`),
		{
			count: 6,
			from: 5,
			to: 12,
			share: 0.8,
			tint: rusted,
			seed: 93
		}
	)
	// (one that was no man, and has lain there longest)
	put(map, ['old_bones_2', 126, 141, 40, { blocks: 1.4, tint: bleached }], ['standard_torn_1', 139, 119, 20], ['standard_torn_2', 193, 121, 200])
}

/** Hides, bones and yellow cloth in the hollow; round them the folds, half their hurdles broken up for the fires */
function windhollow(map: GameMap): void {
	const { x, z } = CAMP
	const building = (type: string, dx: number, dz: number, name?: string) => place(map, type, PLAYER, at(x + dx, z + dz), name ? { name } : {})
	building('stormhall', 0, 0, 'hall')
	building('bloodingring', 11, 3)
	building('skindrum', -9, 10)
	building('carrioncart', 8, -7)
	building('carrioncart', 13, -5)
	for (let k = 0; k < 4; k++) place(map, 'flockhand', PLAYER, at(x - 5, z - 4 + k * 2.4), { facing: -Math.PI / 2 })
	place(map, 'stormshepherd', PLAYER, at(x - 1.6, z + 13), { name: 'torrun' })
	place(map, 'skyquiver', PLAYER, at(x + 1.8, z + 12.4), { name: 'ilka' })
	put(
		map,
		['yurt_1', x + 19, z + 11, 230, { blocks: 2.2 }],
		['yurt_2', x - 20, z + 13, 140, { blocks: 2.2 }],
		['yurt_1', x + 28, z + 4, 260, { blocks: 2.2 }],
		['yurt_2', x - 29, z + 3, 100, { blocks: 2.2 }],
		['yurt_1', x - 30, z - 8, 80, { blocks: 2.2 }],
		['banner_wind', x - 4.6, z + 16.5, 180],
		['banner_wind', x + 4.6, z + 16.5, 180],
		['hide_frame', x + 13.6, z + 13, 200],
		['hide_frame', x - 14, z + 16, 160],
		['kite_1', x + 24, z + 15, 200],
		['kite_2', x - 25, z + 17, 170],
		['cook_pot', x + 6, z + 13.5],
		['cart', x + 21, z + 3, 70, { blocks: 1.2 }],
		['cart', x - 17, z + 6, 110, { blocks: 1.2 }],
		['antlers', x + 9.4, z + 17, 190],
		[ready('dead_cow', 'bones_1'), x + 24, z - 6, 60],
		[ready('dead_ox', 'bones_1'), x - 25, z + 9, 200],
		[ready('dead_cow', 'bones_2'), x + 13, z + 23, 120],
		[ready('crows_1'), x + 15, z + 23.6, 20],
		['grave_1', x + 34, z + 10, 200],
		['grave_2', x + 36, z + 11, 180],
		['grave_3', x + 38, z + 10.4, 170]
	)
	for (const [dx, dz] of [
		[6, 13.5],
		[-13, 12],
		[22, 8]
	] as const) {
		put(map, ['campfire', x + dx, z + dz])
		light(map, at(x + dx, z + dz), EMBERS)
		effect(map, 'campfire', at(x + dx, z + dz))
	}
	for (const [i, fold] of FOLDS.entries())
		for (let k = 0; k < 9; k++) {
			// (open towards the camp, and here and there where a hurdle has gone)
			const turn = (k / 9) * Math.PI * 2 + Math.atan2(CAMP.x - fold.x, CAMP.z - fold.z)
			if (k === 0 || (k * 5 + i) % 7 === 3) continue
			put(map, ['fence', fold.x + Math.sin(turn) * 4.7, fold.z + Math.cos(turn) * 4.7, (turn * 180) / Math.PI, { scale: 1.05 }])
		}
}

/** The ranks of Brinehold's dead of other years, along their road: as straight as they stood */
const GRAVES = [
	{ from: at(48, 112), rows: 4 },
	{ from: at(48, 146), rows: 3 },
	{ from: at(88, 146), rows: 2 }
]
function brinehold(map: GameMap): void {
	const { x, z } = POSTS[BRINE]
	for (const { from, rows } of GRAVES)
		for (let row = 0; row < rows; row++)
			for (let k = 0; k < 4; k++) {
				const spot = at(from.x + k * 8 - (row % 2), from.z + (from.z < z ? -1 : 1) * row * 5)
				if (Math.hypot(spot.x - BANK.x, spot.z - BANK.z) < 11) continue
				put(map, [ready(`grave_row_${1 + ((row + k) % 3)}`), spot.x, spot.z, 180, { y: -0.05 }])
			}
	for (const side of [-1, 1])
		for (let k = 0; k < 4; k++)
			put(
				map,
				[k === 2 ? 'palisade_broken' : 'palisade', 78, z + side * (9 + k * 4), 90, { blocks: 1.7 }],
				['spikes', 83, z + side * (9.6 + k * 5), 90, { blocks: 1 }]
			)
	put(
		map,
		['banner_salt', 77, z - 6.4, 90, { scale: 1.2 }],
		['banner_salt', 77, z + 6.4, 90, { scale: 1.2 }],
		[ready('storm_tent_1', 'tent_1'), x - 14, z - 9, 60, { blocks: 1.6 }],
		[ready('storm_tent_2', 'tent_2'), x - 20, z - 7, 80, { blocks: 1.6 }],
		[ready('storm_tent_1', 'tent_1'), x - 21, z + 8, 110, { blocks: 1.6 }],
		['cart', x - 4, z - 10, 30, { blocks: 1.2 }],
		['barrels', x - 9, z + 8, 0, { blocks: 0.8 }],
		['brazier', 75, z + 9],
		['brazier', 75, z - 9],
		['banner_salt', BANK.x + 3, BANK.z + 2.4, 130, { scale: 1.3 }]
	)
	for (const side of [-9, 9]) light(map, at(75, z + side), { ...EMBERS, height: 1.6 })
}

/** Wagons, cinders and stumps: a road that has eaten what stood beside it */
function coldforge(map: GameMap): void {
	const { x, z } = POSTS[FORGE]
	for (const [side, count] of [
		[-1, 4],
		[1, 4]
	] as const)
		for (let k = 0; k < count; k++)
			put(map, [
				ready(k % 2 ? 'timber_wagon' : 'cart', 'cart'),
				x + side * (17 + (k % 2) * 7),
				z + 4 + k * 4.6,
				90 + side * 20 + k * 9,
				{ blocks: 1.5 }
			])
	put(
		map,
		['banner_kiln', x - 10, z - 5, 180, { scale: 1.2 }],
		['banner_kiln', x + 10, z - 5, 180, { scale: 1.2 }],
		['tent_1', x - 28, z + 6, 160, { blocks: 1.5, tint: [0.6, 0.5, 0.48] }],
		['tent_2', x - 31, z + 13, 130, { blocks: 1.5, tint: [0.6, 0.5, 0.48] }],
		['tent_1', x + 30, z + 9, 210, { blocks: 1.5, tint: [0.6, 0.5, 0.48] }],
		['slag_heap_1', x - 21, z - 2, 20, { blocks: 1.4 }],
		['slag_heap_2', x + 22, z - 1, 60, { blocks: 1.2 }],
		['old_bellows', x + 25, z + 5, 200, { blocks: 1.2 }],
		['brazier', x - 12, z + 1],
		['brazier', x + 12, z + 1]
	)
	for (const side of [-12, 12]) {
		light(map, at(x + side, z + 1), { ...EMBERS, height: 1.6 })
		effect(map, 'embers', at(x + side, z + 1))
	}
	around(map, [at(x - 32, z + 2), at(x + 34, z + 2), at(x - 44, z + 10)], ['wilds/stump_1', 'wilds/stump_2'], {
		count: 22,
		from: 1,
		to: 9,
		share: 0.8,
		tint: [0.6, 0.56, 0.56],
		seed: 15
	})
}

/** Silk between the trunks, and lamps nobody lit yesterday */
function mothveil(map: GameMap): void {
	const { x, z } = POSTS[MOTH]
	put(
		map,
		['hanging_silk', x + 7, z + 8, 250],
		['hanging_silk', x + 9, z - 8, 290],
		['banner_moth', x - 5, z + 6, 270, { scale: 1.2 }],
		['banner_moth', x - 5, z - 6, 270, { scale: 1.2 }],
		['web', x + 14, z + 7, 270],
		['stone_moth', x + 12, z - 10, 260]
	)
	for (const side of [-8, 8])
		light(map, at(x + 6, z + side), { height: 3, color: [0.8, 0.76, 1], range: 9, intensity: 1.3, flicker: 0.05, when: 'always' })
}

/** What lies on dead ground after four hundred years of it: each heap of it one story */
function fourCenturies(map: GameMap): void {
	const { x, z } = BURNT_FARM
	put(
		map,
		[ready('farmhouse_1_ruin'), x, z, 160, { blocks: 3 }],
		[ready('farmhouse_2_ruin'), x - 13, z + 7, 110, { blocks: 3 }],
		['burnt_cart', x + 8, z - 6, 40, { blocks: 1.2 }],
		[ready('stray_cart_1', 'cart'), x + 14, z + 9, 300, { blocks: 1.4 }],
		[ready('grave_open'), x + 6, z + 11, 200],
		[ready('stakes_1'), 112, 62, 200],
		[ready('stakes_2'), 187, 70, 160],
		[ready('gibbet_1'), 128, 74, 190],
		[ready('gallows_tree'), HANGING_HILL.x, HANGING_HILL.z, 180, { blocks: 0.7 }],
		[ready('gallows_2'), HANGING_HILL.x - 9, HANGING_HILL.z - 4, 170, { blocks: 0.6 }],
		[ready('crows_2', 'crows_1'), HANGING_HILL.x + 5, HANGING_HILL.z - 5, 200],
		[ready('breaking_wheel'), HANGING_HILL.x + 9, HANGING_HILL.z + 1, 190],
		[ready('siege_wreck_1'), 104, 74, 50, { blocks: 2.4 }],
		[ready('siege_wreck_2', 'siege_debris'), 196, 186, 130, { blocks: 2 }],
		[ready('siege_wreck_3', 'siege_debris'), 58, 184, 70, { blocks: 1.8 }],
		[ready('mass_grave'), 208, 200, 160, { blocks: 3 }],
		[ready('mass_grave'), 100, 88, 200, { blocks: 3 }],
		['dead_giant', 238, 58, 250, { y: -2.5, scale: 1.2, blocks: 4 }]
	)
	// who has nowhere else to go has followed the herds, and what the wagons of three armies left behind them
	const ruts = (k: number) => ready(`wheel_tracks_${1 + (k % 2)}`, 'wheel_tracks_1')
	put(
		map,
		[ready('refugee_camp_1'), 106, 46, 70, { blocks: 3.4 }],
		[ready('refugee_camp_2', 'refugee_camp_1'), 192, 42, 200, { blocks: 2.6 }],
		[ready('refugee_camp_3', 'refugee_camp_1'), 116, 38, 130, { blocks: 2.2 }],
		...[0, 1, 2, 3, 4].map((k): Thing => [ruts(k), 40 + k * 9, 127 + ((k * 5) % 3), ((k * 7) % 11) - 5, { y: 0.02 }]),
		...[0, 1, 2].map((k): Thing => [ruts(k), 149 + ((k * 5) % 3), 220 + k * 8, 85 + ((k * 7) % 11), { y: 0.02 }]),
		[ready('blood_1'), 88, 114, 30, { y: 0.02 }],
		[ready('blood_1'), 104, 78, 160, { y: 0.02 }],
		[ready('mud_1'), 142, 62, 0, { y: 0.02 }],
		[ready('mud_1'), 158, 60, 80, { y: 0.02 }]
	)
	for (const [i, spot] of BARROWS.entries())
		put(map, [ready(`burial_mound_${1 + (i % 3)}`, 'burial_mound_1'), spot.x, spot.z, i * 70, { scale: 1.25, blocks: 3.4 }])
	const old = ['old_armour_1', 'old_armour_2', 'old_armour_3', 'old_bones_1'].map((name) => ready(name)).filter((name) => name !== undefined)
	// the good grass has them too, if one looks: it grows so well here for a reason
	for (const [i, [ox, oz]] of (
		[
			[118, 106],
			[182, 104],
			[122, 158],
			[178, 154],
			[136, 92],
			[196, 148],
			[110, 164],
			[88, 112],
			[134, 188],
			[176, 188],
			[64, 98],
			[200, 98]
		] as const
	).entries())
		put(map, [old[i % old.length], ox, oz, i * 67, { y: -0.12 }])
	put(
		map,
		[ready('banner_fallen_wind', 'standard_torn_1'), 128, 122, 40],
		[ready('banner_fallen_salt', 'standard_torn_1'), 92, 120, 250],
		[ready('banner_fallen_kiln', 'standard_torn_2'), 158, 192, 160],
		[ready('banner_fallen_salt', 'standard_torn_2'), 104, 58, 120],
		['old_king_2', 48, 96, 140, { y: -0.6, roll: 0.12, blocks: 1.6 }],
		['ruin_column', 42, 138, 0, { blocks: 0.6 }],
		['ruin_column_broken', 42, 119, 0, { blocks: 0.6 }]
	)
}

/** The way out: broad, shallow, posts in it for when the water is high */
function theFord(map: GameMap): void {
	for (const side of [-1, 1])
		for (let k = 0; k < 5; k++) put(map, [`mooring_post_${1 + (k % 2)}`, FORD.x + side * 12, FORD.z - 9 + k * 4.5, k * 50, { y: -0.3 }])
	put(
		map,
		['milestone', FORD.x + 9, FORD.z - 13, 180],
		['signpost', FORD.x - 9, FORD.z - 13, 200],
		['cairn_1', FORD.x + 14, FORD.z + 13, 20],
		['rowboat_broken', FORD.x - 19, FORD.z - 6, 130]
	)
}

/** What the mission's rules and films read by name */
function namePlaces(map: GameMap): void {
	point(map, 'ford', at(FORD.x, FORD.z - 11), 0)
	point(map, 'over', OVER, SOUTH)
	point(map, 'orsen', BANK, Math.PI / 2)
	point(map, 'ashka', at(POSTS[FORGE].x, POSTS[FORGE].z + 6), SOUTH)
	point(map, 'sylie', at(POSTS[MOTH].x + 4, POSTS[MOTH].z), -Math.PI / 2)
	point(map, 'skarneth', at(HUB.x, HUB.z - 9), SOUTH)
	point(map, 'before-camp', at(CAMP.x, CAMP.z + 18), 0)
	for (const name of STONE_NAMES) point(map, `graze-${name}`, GRAZING[name], 0)
	for (const [i, fold] of FOLDS.entries()) point(map, `fold-${i + 1}`, fold, 0)
	region(map, 'over-the-ford', rect(150, 230, 44, 24))
	region(map, 'on-this-side', rect(150, 193, 40, 22))
	region(map, 'camp-ground', circle(CAMP.x, CAMP.z, 22))
	region(map, 'field', circle(HUB.x, HUB.z, 78))
	camera(map, 'opening', { x: HUB.x, z: 104, distance: 90, yaw: 0, pitch: 0.42 })
	// (what the picture is taken of stands on the land, and the land is there by now)
	if (heightAt(map, HUB.x, HUB.z) < FLOOR - 1) throw new Error('the hub lies in a hole')
}
