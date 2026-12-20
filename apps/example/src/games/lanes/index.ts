/**
 * Lanes, a MOBA's mode (the example's Lanes scene, the lanes brain's tests and bench): another game's units and heroes
 * (melee's, put together in `scenes/lanesGame.ts`) on the engine's lanes (`lanesPack`), last hits and denies
 * (`lastHitsPack`), heroes that come back by themselves (`respawnPack`) and recall home. Its map is made here in code:
 * two bases in opposite corners, a core each, three lanes between them with two towers a side on each, a shop in each
 * base, two camps of creeps in the woods between the lanes; and four players, two a side, each a hero, the first of each
 * side the spawner of the top and bottom lanes' waves, the second of the middle's. As in a MOBA, a core is its side's
 * fountain too: it heals its side's heroes resting by it, out of a fight
 */
import {
	createMap,
	exactMath,
	type GameMap,
	type Rules,
	LANE_SPAWNERS,
	lastHitsOf,
	type MapObject,
	type MapThing,
	recallAbility,
	type System,
	type UnitTypeDef,
	type Vec2,
	lanesPack,
	lastHitsPack,
	respawnPack
} from '@v12-engine/engine'
import { type BrainDef, lanesBrain } from '@v12-engine/engine/ai'

/** Lengths as every engine gives them: the lanes are laid out in the simulation */
const { hypot } = exactMath

/** The size of the map: 96 cells a side */
export const SIZE = 96
/** The players: blue's two (team 1), red's two (team 2) */
export const BLUE = [1, 2] as const
export const RED = [3, 4] as const
/** The heroes of each side's two players, in their order */
const HEROES = ['stormcaller', 'oathbreaker'] as const

/** What each side defends: the game is lost when it falls */
export const core: UnitTypeDef = {
	id: 'core',
	name: 'Core',
	kind: 'building',
	radius: 2,
	footprint: { w: 4, d: 4 },
	stats: { health: 3000, armor: 30, magicResist: 30, healthRegen: 2 },
	sight: 14
}

/** How near its core a hero is healed, how much of its health a second, and how long after it was last hurt */
const FOUNTAIN = { reach: 10, share: 0.04, calm: 4 }

/** The fountain: a side's heroes by its core heal fast out of a fight, the rule of a lanes game that brings a hero home to rest */
const fountain: System = {
	name: 'lanes.fountain',
	every: 15,
	update(world, dt) {
		const cores = [...world.entities.values()].filter((entity) => entity.alive && entity.def.id === 'core')
		for (const core of cores)
			for (const unit of world.spatial.query(core.pos.x, core.pos.z, FOUNTAIN.reach))
				// out of a fight: one hurt in the last few seconds is defending, and heals no faster than anywhere
				if (unit.alive && unit.def.hero && world.areAllies(unit.owner, core.owner) && world.time - unit.hurtAt > FOUNTAIN.calm)
					world.heal(unit, unit.maxHealth * FOUNTAIN.share * dt)
	}
}

/**
 * The lanes game on the units, heroes and items of another (melee's), with the brains it may seat. Built from an
 * allow-list of the other game's fields, so that what is melee's alone (its generator, races, upkeep, saves and the
 * the Restless' blight) stays out of a lanes game
 */
export function lanesOn(melee: Rules, brains: BrainDef[] = [lanesBrain]): Rules {
	return {
		id: 'lanes',
		name: 'Lanes',
		version: '1.0.0',
		// what a lanes game takes of melee: how its units move and see, what they are and do, the economy's names, the ground's
		paths: melee.paths,
		// the units without their races: a lanes game has none to choose, each side plays the hero put down for it
		units: [
			...melee.units.map((def) => ({ ...def, race: undefined, ...(def.hero ? { abilities: [...(def.abilities ?? []), 'recall'] } : {}) })),
			core
		],
		upgrades: melee.upgrades?.map((upgrade) => ({ ...upgrade, race: undefined })),
		abilities: [...(melee.abilities ?? []), recallAbility()],
		buffs: melee.buffs,
		effects: melee.effects,
		items: melee.items,
		// the items' and the heroes' tags (the shop's filters and its search), and what the heroes' innates do in code
		tags: melee.tags,
		// the default sets melee took (what is there to choose from, for the rules check and the Data panel), but its units
		// of before its shops were cut to them: a lanes game's are its own
		defaults: melee.defaults && { sets: melee.defaults.sets, chosen: melee.defaults.chosen, added: melee.defaults.added },
		hooks: melee.hooks,
		// what the heroes keep (Bone Reaver's harvest), not the Restless' blight
		components: melee.components?.filter((component) => component.id !== 'melee.blight'),
		resources: melee.resources,
		currency: melee.currency,
		tiles: melee.tiles,
		// the bushes, not the Restless' blight
		cellLayers: melee.cellLayers?.filter((layer) => layer.id !== 'blight'),
		editable: melee.editable,
		// the files melee's rules read (its rules' ping kinds read pings.json): what is not listed is not the game's
		files: melee.files,
		ai: melee.ai,
		// the day melee's camps sleep and wake by: the lanes brain's games end only with it (no winner in 20 minutes without)
		day: melee.day,
		maps: [],
		maxPlayers: 4,
		settings: melee.settings,
		brains,
		systems: [fountain],
		report: (world, player) => ({ ...melee.report?.(world, player), ...lastHitsOf(world, player) }),
		// what is on the map is all there is: each player's hero is put down on it, by their core; no start of the game's
		startingBase: undefined,
		// melee's editor checks for town halls: a lanes map has cores and its lanes, which the rules check
		editor: { playersNote: 'Two sides of two, a core each: the first player is you. Each plays the hero put down for them.' },
		packs: [
			...(melee.packs ?? []),
			// a wave a lane every 20 seconds, the first 15 seconds in: a game of ten minutes or so
			lanesPack({ firstWave: 15, every: 20, minions: { melee: 'footman', ranged: 'rifleman', siege: 'catapult' }, cores: 'core' }),
			lastHitsPack({ deny: { below: 0.5 }, experience: 0.5 }),
			respawnPack()
		]
	}
}

/** The point so far along a line of points */
function along(points: Vec2[], t: number): Vec2 {
	const legs = points.slice(1).map((point, k) => hypot(point.x - points[k].x, point.z - points[k].z))
	let left = t * legs.reduce((sum, leg) => sum + leg, 0)
	for (let k = 0; k < legs.length; k++) {
		if (left <= legs[k]) {
			const f = left / legs[k]
			return { x: points[k].x + (points[k + 1].x - points[k].x) * f, z: points[k].z + (points[k + 1].z - points[k].z) * f }
		}
		left -= legs[k]
	}
	return points[points.length - 1]
}

/** The map: the file's comment, painted with the tiles of the game it is on (`tileset`, their ids) */
export function lanesMap(tileset: string[]): GameMap {
	const map = createMap({ name: 'Three lanes', width: SIZE, depth: SIZE, players: 4, tileset, game: 'lanes' })
	const blue: Vec2 = { x: 10, z: SIZE - 10 }
	const red: Vec2 = { x: SIZE - 10, z: 10 }
	const colors: [number, number, number][] = [
		[0.2, 0.45, 0.95],
		[0.3, 0.8, 0.95],
		[0.9, 0.2, 0.18],
		[0.95, 0.55, 0.2]
	]
	for (let i = 0; i < 4; i++) {
		const side = i < 2 ? blue : red
		const out = i < 2 ? 1 : -1
		map.players[i] = {
			...map.players[i],
			name: `${i < 2 ? 'Blue' : 'Red'} ${(i % 2) + 1}`,
			team: i < 2 ? 1 : 2,
			color: colors[i],
			start: { x: side.x + out * (5 + (i % 2) * 2), z: side.z - out * (5 + ((i + 1) % 2) * 2) },
			resources: { gold: 150, lumber: 0 }
		}
	}
	let id = 1
	const put = (type: string, owner: number, at: Vec2) => {
		const object: MapObject = { id: id++, type, owner, x: at.x, z: at.z, facing: 0, scale: 1 }
		map.objects.push(object)
	}
	// the cores first: a computer's first building is its home
	put('core', BLUE[0], blue)
	put('core', RED[0], red)
	for (let i = 0; i < 2; i++) {
		put(HEROES[i], BLUE[i], { x: blue.x + 5 + i * 2, z: blue.z - 5 - (1 - i) * 2 })
		put(HEROES[i], RED[i], { x: red.x - 5 - i * 2, z: red.z + 5 + (1 - i) * 2 })
	}
	// a shop in each base, the first player's of the side
	put('alchemist', BLUE[0], { x: blue.x - 4.5, z: blue.z - 6.5 })
	put('alchemist', RED[0], { x: red.x + 4.5, z: red.z + 6.5 })
	map.points.push(
		{ id: 300, name: 'home.1', x: blue.x + 4, z: blue.z - 4, facing: 0 },
		{ id: 301, name: 'home.2', x: red.x - 4, z: red.z + 4, facing: 0 }
	)
	const from: Vec2 = { x: blue.x + 6, z: blue.z - 6 }
	const to: Vec2 = { x: red.x - 6, z: red.z + 6 }
	const lanes: { name: string; points: Vec2[]; blue: number; red: number }[] = [
		{ name: 'top', points: [from, { x: 12, z: 14 }, { x: 16, z: 12 }, to], blue: BLUE[0], red: RED[0] },
		{ name: 'mid', points: [from, { x: SIZE / 2, z: SIZE / 2 }, to], blue: BLUE[1], red: RED[1] },
		{ name: 'bottom', points: [from, { x: SIZE - 16, z: SIZE - 12 }, { x: SIZE - 12, z: SIZE - 14 }, to], blue: BLUE[0], red: RED[0] }
	]
	// each lane starts at its own place by the base: the ends of three lanes at one point would be one spawner's
	const spread = (end: Vec2, toward: Vec2) => {
		const d = hypot(toward.x - end.x, toward.z - end.z)
		return { x: end.x + ((toward.x - end.x) / d) * 3, z: end.z + ((toward.z - end.z) / d) * 3 }
	}
	const spawners: MapThing[] = []
	lanes.forEach((lane, i) => {
		const points = [...lane.points]
		points[0] = spread(points[0], points[1])
		points[points.length - 1] = spread(points[points.length - 1], points[points.length - 2])
		const path = 100 + i
		map.paths.push({ id: path, name: lane.name, points, width: 3, paint: 'road' })
		spawners.push({ id: 200 + i * 2, x: points[0].x, z: points[0].z, data: { player: lane.blue, lane: path } })
		spawners.push({ id: 201 + i * 2, x: points[points.length - 1].x, z: points[points.length - 1].z, data: { player: lane.red, lane: path } })
		// beside the lane, not on it: what walks it goes past
		const beside = (at: Vec2, ahead: Vec2): Vec2 => {
			const d = hypot(ahead.x - at.x, ahead.z - at.z) || 1
			return { x: Math.round(at.x - ((ahead.z - at.z) / d) * 3.5) + 0.5, z: Math.round(at.z + ((ahead.x - at.x) / d) * 3.5) + 0.5 }
		}
		// two towers a side, a third and an eighth of the way along from each end
		for (const t of [0.12, 0.3]) {
			put('tower', lane.blue, beside(along(points, t), along(points, t + 0.02)))
			put('tower', lane.red, beside(along(points, 1 - t), along(points, 1 - t + 0.02)))
		}
	})
	map.data[LANE_SPAWNERS] = spawners
	// two camps in the woods between the lanes, one nearer each side
	map.camps.push({ id: 400, x: 30, z: 40, units: ['gnoll', 'gnoll'] }, { id: 401, x: 66, z: 56, units: ['gnoll', 'gnoll'] })
	return map
}
