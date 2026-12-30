/**
 * The one hill and the one field of "The Red Centuries" (`src/cinematics/prologue.ts`), as they were before anybody wanted them: a
 * morning in spring, grass to the knee and in flower, one old oak on the hill, a stream that comes down from the mountains and goes
 * round the hill's foot to the coast. Three low ridges close the field in, one toward each people's country, and past them the land
 * rolls off into haze on every side. An old stone stands at the field's edge and has seen none of it yet.
 *
 * Nothing of the war is here: the film brings its stakes, graves and banners itself, year by year, and lets this land die under them
 * (`prologue/land.ts`). The title's place (`menu-title.ts`) is the same field four hundred years on
 */
import type { GameMap } from '@v12-engine/engine'
import { EARTH, FIELD, HILL, HILL_HIGH, HILL_REACH, RIDGES, ROUND, STONE, STREAM, TREE } from '../../src/cinematics/prologue/places'
import { PROLOGUE_LOOK } from '../../src/cinematics/prologue/seasons'
import { lands, nobodyStarts } from './menu-lands'
import {
	alive,
	along,
	both,
	disc,
	doodad,
	ease,
	either,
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
	rim,
	river,
	rough,
	scatter,
	sow,
	STYLE,
	wearDown,
	wood
} from './lib'

/** The field's height, and how far out the land the camera never reaches begins to rise */
const GROUND = 8
const FAR = 62

export default function prologue(): GameMap {
	const map = fresh({
		id: 'prologue',
		name: 'The field',
		description: 'Harrowfell, before the war',
		played: { width: 110, depth: 110 },
		margin: 40,
		tile: 'lushGrass',
		height: GROUND,
		environment: PROLOGUE_LOOK,
		seats: lands
	})
	const middle = middleOf(map)
	const from = (x: number, z: number) => Math.hypot(x - middle.x, z - middle.z)
	const fromHill = (x: number, z: number) => Math.hypot(x - HILL.x, z - HILL.z)
	const hill = disc(HILL.x, HILL.z, HILL_REACH, HILL_REACH - 3)
	const field = disc(FIELD.x, FIELD.z, 17, 6)
	// where the camera goes round: nothing tall stands in its way but the stone
	const ring = (x: number, z: number) => ease(ROUND - 7, ROUND - 4, fromHill(x, z)) * ease(ROUND + 7, ROUND + 4, fromHill(x, z))

	// ---- the land's shape: a field that rolls a little, the hill over it, three ridges, and higher land far off on every side

	const rolls = rough(11, 18, 3)
	const hills = rough(13, 38, 4)
	raise(
		map,
		() => 1,
		(x, z) => (rolls(x, z) - 0.5) * 1.3
	)
	raise(
		map,
		(x, z) => ease(FAR - 12, FAR + 26, from(x, z)),
		(x, z) => 1.5 + hills(x, z) * 9
	)
	for (const { crest, lies } of Object.values(RIDGES)) {
		// (a ridge lies across the way its people come)
		const across = ((lies + 90) * Math.PI) / 180
		const end = (far: number) => ({ x: crest.x + Math.sin(across) * far, z: crest.z + Math.cos(across) * far })
		raise(map, along([end(-22), end(-8), crest, end(8), end(22)], 15, 12), 3.4)
	}
	raise(map, hill, HILL_HIGH)
	// (its top is no point: room for a tree, a banner and the last of whoever holds it)
	flatten(map, HILL, 4.5, { edge: 5, height: GROUND + HILL_HIGH - 0.3 })
	flatten(map, FIELD, 9, { edge: 9, height: GROUND + 0.1 })
	// (level ground for the film's cut through the earth, far behind everything)
	flatten(map, EARTH, 7, { edge: 5, height: GROUND + 0.6 })
	const stream = river(map, STREAM, { width: 4.6, banks: 6, sunk: 0.9 })
	wearDown(map, ring, 2)
	keep(map, either(field, hill, ring), 'open')

	// ---- what it is painted with: grass, darker and wetter by the water, a little bare earth where the hill is steep

	paint(map, () => 1, 'lushGrass', ['meadow', 0.36, 9], ['goldGrass', 0.14, 15])
	paint(map, stream, 'wetSand', ['shingle', 0.4, 2.5], ['moss', 0.3, 3])
	paint(map, both(rim(hill), patches(21, 4, 0.4)), 'forestFloor', ['meadow', 0.5, 2])
	paint(map, (x, z) => ease(FAR + 6, FAR + 30, from(x, z)), 'meadow', ['lushGrass', 0.4, 12], ['goldGrass', 0.2, 9])

	// ---- what grows: grass to the knee everywhere, flowers in drifts, high grass toward the east where the herds will come from

	const dry = not(stream)
	sow(map, dry, STYLE.meadow)
	// (of more than one green: paler where it is thin, a little dry on the rises; flowers in a few drifts, not everywhere)
	sow(map, both(dry, patches(35, 14, 0.24)), STYLE.saltGrass)
	sow(map, both(dry, patches(37, 9, 0.13)), STYLE.dryGrass)
	sow(map, both(dry, patches(31, 11, 0.14)), STYLE.flowers)
	// (not where they will meet: there the grass is to the knee, and a child is seen in it)
	sow(
		map,
		both(dry, (x) => ease(112, 130, x), not(disc(FIELD.x, FIELD.z, 30, 8)), not(disc(HILL.x, HILL.z, ROUND + 9, 5)), patches(33, 15, 0.55)),
		STYLE.highGrass
	)
	// (the hill's top is short turf: what stands on it is seen to its feet)
	mow(map, disc(HILL.x, HILL.z, 3.2, 1.5))
	sow(map, disc(HILL.x, HILL.z, 3.2, 1.5), STYLE.meadow)
	scatter(map, both(dry, not(ring)), 'meadow', { density: 0.11 })
	scatter(map, both(stream, not(ring)), 'bank', { density: 0.3 })
	// woods far off, in the folds of the higher land: green, and thickest toward the mountains
	wood(
		map,
		both((x, z) => ease(FAR - 6, FAR + 8, from(x, z)), not(stream), patches(41, 17, 0.46, 0.3)),
		'green',
		{ density: 1.1 }
	)
	wood(
		map,
		both(
			(x, z) => ease(FAR + 6, FAR + 16, from(x, z)),
			(x, z) => ease(-10, 40, x + z - 190),
			patches(43, 13, 0.6, 0.3)
		),
		'fir',
		{ density: 1 }
	)
	// the oak, alone, older than anyone who will fight under it
	doodad(map, 'wilds/oak_2', TREE, { scale: 3.1, yaw: 0.7, blocks: 0.9, name: 'the oak' })
	// the old stone at the field's edge, leaning a little toward the water
	doodad(map, 'harrowfell/standing_stone_3', STONE, { scale: 2.3, yaw: 2.2, roll: 0.05, blocks: 1.6, name: 'the stone' })

	// ---- what moves: dragonflies over the water (the petals of the first spring are the film's own: they do not outlast it)

	alive(map, both(stream, disc(FIELD.x, FIELD.z, 40, 10)), 'dragonflies', { every: 7, most: 6 })

	for (const [name, place] of Object.entries({ hill: HILL, field: FIELD, stone: STONE, earth: EARTH })) point(map, name, place)
	return finish(nobodyStarts(map), { names: ['hill', 'field', 'stone', 'earth'] })
}
