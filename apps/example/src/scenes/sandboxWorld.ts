/**
 * The world of the dev sandbox, built with the engine alone: two bases with a bit of everything, camps in between,
 * forests around. Kept apart from the scene so that tests and benchmarks can play it without a browser.
 */
import {
	createWorld,
	type Entity,
	exactMath,
	footprintOf,
	type Rules,
	type MapDoodad,
	generateTerrain,
	grantXp,
	type PlayerId,
	spawnCamp,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { melee } from '#example/games/melee/index'
import type { MapLightSource } from '@v12-engine/client'
import { grassAt, plantGrass } from './sandboxGrass'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2
const CREEPS = 3

const PLAYER_BASE: Vec2 = { x: 30, z: 30 }
const ENEMY_BASE: Vec2 = { x: 98, z: 98 }
const MIDDLE: Vec2 = { x: 64, z: 64 }

/** Torches along the road out of the player's base towards the middle: the dungeon pack's torch, made tall, lit at night */
export const SANDBOX_LAMPS: MapDoodad[] = [0, 1, 2, 3].map((i) => ({
	id: 9000 + i,
	model: 'dungeon/torch.glb',
	x: PLAYER_BASE.x + 12 + i * 6 + (i % 2 ? 1.6 : -1.6),
	z: PLAYER_BASE.z + 12 + i * 6 + (i % 2 ? -1.6 : 1.6),
	yaw: Math.PI / 4,
	scale: [2.5, 2.5, 2.5]
}))

export function spawnGroup(world: World, type: string, owner: PlayerId, center: Vec2, count: number): Entity[] {
	const columns = Math.ceil(Math.sqrt(count))
	return Array.from({ length: count }, (_, i) =>
		world.spawn(type, owner, {
			x: center.x + ((i % columns) - (columns - 1) / 2) * 1.3,
			z: center.z + (Math.floor(i / columns) - (columns - 1) / 2) * 1.3
		})
	)
}

/** Plants trees in a rough circle, wherever there is room for one */
function plantForest(world: World, center: Vec2, radius: number): void {
	for (let z = Math.floor(center.z - radius); z <= center.z + radius; z++) {
		for (let x = Math.floor(center.x - radius); x <= center.x + radius; x++) {
			const distance = exactMath.hypot(x + 0.5 - center.x, z + 0.5 - center.z)
			// ragged at the edge, solid inside
			if (distance > radius || world.rng.next() < (distance / radius) * (distance / radius) * (distance / radius) * 0.8) continue
			if (world.grid.canPlace(x, z, 1, 1) && !grassAt(world, x, z)) world.spawn('tree', NEUTRAL, { x: x + 0.5, z: z + 0.5 })
		}
	}
}

export function attackMove(world: World, units: Entity[], point: Vec2): void {
	if (units.length === 0) return
	world.issue({ type: 'order', player: units[0].owner, entities: units.map((unit) => unit.id), order: { type: 'attackMove', point } })
}

/** What the sandbox is set up on: a world, who sits where in it, and what there is to say about it */
export interface Ground {
	world: World
	neutral: PlayerId
	creeps: PlayerId
	/** The player, and where their town hall stands */
	human: PlayerId
	base: Vec2
	/** The computer's seat, where there is someone to play against */
	enemy?: PlayerId
	enemyBase?: Vec2
	/** The shop by the heroes to try out (`tryOut`), where there was room for it */
	shop?: Entity
	/** The map it is, when it is not the one the sandbox comes with */
	mapId?: string
	/** Something about the map the player should know */
	warning?: string
	/** Whether it is the sandbox's own map file (`devMap`), with its districts' cameras */
	devMap?: boolean
}

/** A spot to stand on at, or as near as it gets to, a point */
export const standing = (world: World, point: Vec2): Vec2 => world.nav.closestPoint(point, 8) ?? point

/** Melee's heroes: the Kingdom's four, then the Restless' four (`games/melee/heroes.ts`) */
export const SANDBOX_HEROES = {
	kingdom: ['oathbreaker', 'dawnPriest', 'stormcaller', 'galeHunter'],
	restless: ['gravelord', 'rimeWitch', 'duskblade', 'boneReaver']
} as const

/** A hero put down at level 6, with a point in each of its abilities and two to spend */
function trainedHero(world: World, type: string, player: PlayerId, at: Vec2): Entity {
	const hero = world.spawn(type, player, standing(world, at))
	grantXp(world, hero, world.settings.heroes.xpForLevel(6))
	for (const ability of hero.def.hero!.learns) world.issue({ type: 'learn', player, entity: hero.id, ability })
	return hero
}

/**
 * What there is to try things out with, next to the base of the player: every hero of melee at level 6, with a point
 * in everything and two to spend (the Kingdom's in a row, the Restless' in a row behind them), and dummies that stand
 * still, cannot die and are whole again a moment after they were hit; and a shop behind them, within reach of them all,
 * that sells the engine's items (melee's alchemist): the shop, where there was room for it
 */
export function tryOut(world: World, player: PlayerId, creeps: PlayerId, base: Vec2): Entity | undefined {
	SANDBOX_HEROES.kingdom.forEach((type, i) => trainedHero(world, type, player, { x: base.x - 3.75 + i * 2.5, z: base.z + 8 }))
	SANDBOX_HEROES.restless.forEach((type, i) => trainedHero(world, type, player, { x: base.x - 3.75 + i * 2.5, z: base.z + 10.5 }))
	const shop = put(world, 'alchemist', player, { x: base.x - 0.5, z: base.z + 13.5 })
	for (let i = 0; i < 3; i++) world.spawn('dummy', creeps, standing(world, { x: base.x - 4 + i * 3, z: base.z + 17.5 }))
	return shop
}

/**
 * How the sandbox is set up (`sandboxWorld`): as it comes, or `full`, a map as heavy as a big RTS map (the dev
 * sandbox and the intro, 2026-10-14): the bases built up, the armies out and scattered over the map, more camps, the
 * forest everywhere there is room (thousands of trees), rain, mist on the ground and in the hollows, clouds the camera
 * looks into, the picture finished, fifty lights, and no fog of war for the player
 */
export interface SandboxOptions {
	full?: boolean
}

/** The hollows the mist lies in and the forests gather round, on the sandbox's map */
const HOLLOWS: Vec2[] = [
	{ x: 20, z: 100 },
	{ x: 108, z: 26 },
	{ x: 46, z: 92 },
	{ x: 84, z: 36 }
]

/** The ways through the map that the forest leaves open: between the bases over the middle, and up to the lookouts */
const WAYS: Vec2[][] = [
	[PLAYER_BASE, { x: 50, z: 50 }, MIDDLE, { x: 78, z: 78 }, ENEMY_BASE],
	[PLAYER_BASE, { x: 28, z: 60 }, { x: 28, z: 84 }, { x: 44, z: 76 }, MIDDLE],
	[ENEMY_BASE, { x: 100, z: 68 }, { x: 100, z: 44 }, { x: 84, z: 52 }, MIDDLE],
	[PLAYER_BASE, { x: 46, z: 24 }, { x: 64, z: 40 }, MIDDLE],
	[ENEMY_BASE, { x: 82, z: 104 }, { x: 64, z: 90 }, MIDDLE]
]

/** Spawns a building where its footprint has room, as the base builds up: nothing where there is none */
function put(world: World, type: string, owner: PlayerId, at: Vec2): Entity | undefined {
	const { w, d } = footprintOf(world.registry.unit(type))
	const x = Math.round(at.x - w / 2)
	const z = Math.round(at.z - d / 2)
	if (!world.grid.canPlace(x, z, w, d)) return undefined
	return world.spawn(type, owner, { x: x + w / 2, z: z + d / 2 })
}

/** How far a point is from a way through the map (its nearest stretch) */
function offWays(point: Vec2): number {
	let least = Infinity
	for (const way of WAYS)
		for (let i = 1; i < way.length; i++) {
			const a = way[i - 1]
			const b = way[i]
			const dx = b.x - a.x
			const dz = b.z - a.z
			const t = Math.min(Math.max(((point.x - a.x) * dx + (point.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0), 1)
			least = Math.min(least, exactMath.hypot(point.x - (a.x + dx * t), point.z - (a.z + dz * t)))
		}
	return least
}

/**
 * The sandbox as a full map: the bases built up with every building twice over and towers at their edges, the
 * armies (a hundred and more units) in squads at spots over each side of the map and at the middle, heroes among
 * them, more camps, and the look of a stormy evening (`SandboxOptions.full`). Before the forest goes in
 */
function fillSandbox(world: World): void {
	// the bases: farms in rings, towers at the edges, the rest of what the race builds
	for (const [owner, base, sign] of [
		[PLAYER, PLAYER_BASE, 1],
		[ENEMY, ENEMY_BASE, -1]
	] as const) {
		for (let i = 0; i < 8; i++) {
			const angle = (i / 8) * Math.PI * 2 + 0.3
			put(world, 'farm', owner, { x: base.x + exactMath.cos(angle) * 13, z: base.z + exactMath.sin(angle) * 13 })
		}
		for (let i = 0; i < 4; i++) {
			const angle = (i / 4) * Math.PI * 2 + Math.PI / 4
			put(world, 'tower', owner, { x: base.x + exactMath.cos(angle) * 16, z: base.z + exactMath.sin(angle) * 16 })
		}
		put(world, 'lumbermill', owner, { x: base.x - 6 * sign, z: base.z - 12 * sign })
		put(world, 'barracks', owner, { x: base.x - 12 * sign, z: base.z + 2 * sign })
		put(world, 'blacksmith', owner, { x: base.x + 4 * sign, z: base.z - 16 * sign })
		put(world, 'armory', owner, { x: base.x + 16 * sign, z: base.z - 4 * sign })
		put(world, 'aviary', owner, { x: base.x - 16 * sign, z: base.z + 8 * sign })
		put(world, 'alchemist', owner, { x: base.x + 9 * sign, z: base.z - 13 * sign })
		put(world, 'altar', owner, { x: base.x - 14 * sign, z: base.z - 8 * sign })
		spawnGroup(world, 'peasant', owner, { x: base.x - 8 * sign, z: base.z - 4 * sign }, 4)
	}
	// outposts along the ways: a tower and a few guards each, the player's on their side of the middle
	for (const [owner, spots] of [
		[
			PLAYER,
			[
				{ x: 46, z: 46 },
				{ x: 28, z: 62 },
				{ x: 48, z: 26 }
			]
		],
		[
			ENEMY,
			[
				{ x: 82, z: 82 },
				{ x: 100, z: 66 },
				{ x: 80, z: 102 }
			]
		]
	] as const) {
		for (const spot of spots) {
			put(world, 'tower', owner, spot)
			spawnGroup(world, 'footman', owner, { x: spot.x + 3, z: spot.z - 3 }, 3)
			world.spawn('rifleman', owner, standing(world, { x: spot.x - 3, z: spot.z + 3 }))
		}
	}
	// the armies, in squads at spots over each side of the map
	const squads: [string, number][][] = [
		[
			['footman', 4],
			['rifleman', 2]
		],
		[
			['priest', 1],
			['sorceress', 1],
			['footman', 3]
		],
		[['gryphon', 3]],
		[
			['catapult', 2],
			['footman', 2]
		],
		[
			['footman', 3],
			['rifleman', 3]
		],
		[
			['rifleman', 4],
			['priest', 1]
		]
	]
	const spotsOf = (base: Vec2, towards: Vec2): Vec2[] => {
		const dx = towards.x - base.x
		const dz = towards.z - base.z
		const out: Vec2[] = []
		for (let i = 0; i < 6; i++) {
			const along = 0.22 + (i % 3) * 0.1
			const side = (i < 3 ? 1 : -1) * 10
			out.push({ x: base.x + dx * along - (dz / 96) * side, z: base.z + dz * along + (dx / 96) * side })
		}
		return out
	}
	for (const [owner, base, towards] of [
		[PLAYER, PLAYER_BASE, ENEMY_BASE],
		[ENEMY, ENEMY_BASE, PLAYER_BASE]
	] as const) {
		spotsOf(base, towards).forEach((spot, i) => {
			let at = standing(world, spot)
			for (const [type, count] of squads[i]) {
				spawnGroup(world, type, owner, at, count)
				at = { x: at.x + 1.5, z: at.z + 2.5 }
			}
		})
		// heroes with the army, with their abilities learned
		;(owner === PLAYER ? SANDBOX_HEROES.kingdom : SANDBOX_HEROES.restless).slice(0, 3).forEach((type, i) =>
			trainedHero(world, type, owner, { x: base.x + (towards.x - base.x) * 0.2 + i * 2, z: base.z + (towards.z - base.z) * 0.2 - i * 2 })
		)
	}
	// more camps, where the hollows are and along the sides
	for (const [spot, units] of [
		[{ x: 20, z: 100 }, ['ogre', 'troll', 'gnoll', 'gnoll']],
		[{ x: 108, z: 26 }, ['ogre', 'troll', 'gnoll', 'gnoll']],
		[{ x: 46, z: 92 }, ['troll', 'troll', 'gnoll']],
		[{ x: 84, z: 36 }, ['troll', 'troll', 'gnoll']],
		[{ x: 14, z: 62 }, ['gnoll', 'gnoll', 'gnoll']],
		[{ x: 114, z: 66 }, ['gnoll', 'gnoll', 'gnoll']],
		[{ x: 64, z: 22 }, ['ogre', 'gnoll', 'gnoll']],
		[{ x: 64, z: 106 }, ['ogre', 'gnoll', 'gnoll']]
	] as const) {
		spawnCamp(world, CREEPS, spot, [...units])
	}

	// the look: a stormy evening. Rain all over, slanting with the wind; mist on the low ground and in the hollows;
	// clouds the camera looks into, their shadows on the ground; the picture finished. The lights go in with the forest
	world.setEnvironment({
		wind: { around: 120, strength: 0.6, gusts: 0.5 },
		weather: { kind: 'rain', amount: 1, splashes: 1 },
		mist: {
			// (the bases stand at 1.5, the middle at 4.5: a haze over the lowest ground, the bases just out of it)
			ground: { base: 0.2, top: 1.4, density: 0.25 },
			areas: HOLLOWS.map((at, i) => ({
				id: i + 1,
				shape: { kind: 'circle', x: at.x, z: at.z, radius: 12 },
				base: 0,
				top: 3,
				density: 0.4,
				softness: 3,
				drift: { x: 0.3, z: 0.15 }
			}))
		},
		// (under the camera at every zoom, the camera being 10 to 50 over the ground: clouds it looks down through, in patches)
		cloudLayer: { volumetric: true, cover: 0.3, thickness: 3, height: 8, scale: 30, opacity: 0.6, shadows: 0.45 },
		clouds: { cover: 0.85, speed: 1.5, color: [0.78, 0.8, 0.86] },
		picture: {
			tone: 'aces',
			bloom: 0.35,
			bloomThreshold: 0.8,
			vignette: 0.35,
			sharpen: 0.2,
			saturation: 1.05,
			contrast: 1.05,
			night: { tint: [0.55, 0.65, 1], tintAmount: 0.3 }
		},
		glow: { strength: 1.2 },
		lamps: { brightness: 1.1 }
	})
	// the player sees the whole map
	world.fog.setRevealed(world.player(PLAYER).team, true)
}

/**
 * Lamps and runes all over the map (`SandboxOptions.full`): braziers round the bases, a torch by every squad, outpost
 * and camp, and lanterns between the trees, all on whatever the hour and bright, so that they are seen by day. After
 * the forest, so the lanterns stand among trees
 */
function lightSandbox(world: World): void {
	const lights: MapLightSource[] = []
	const light = (at: Vec2, color: [number, number, number], intensity: number, range: number, flicker?: number) =>
		lights.push({ id: 100 + lights.length, x: at.x, z: at.z, height: 1.8, color, intensity, range, when: 'always', ...(flicker && { flicker }) })
	for (const base of [PLAYER_BASE, ENEMY_BASE])
		for (let i = 0; i < 16; i++) {
			const angle = (i / 16) * Math.PI * 2
			light({ x: base.x + exactMath.cos(angle) * 11, z: base.z + exactMath.sin(angle) * 11 }, [1, 0.62, 0.28], 2.4, 10, 0.3)
		}
	for (const way of WAYS[0]) if (way !== PLAYER_BASE && way !== ENEMY_BASE) light(way, [0.5, 0.65, 1], 2.6, 12)
	// a torch by every squad, outpost and camp: where the units stand
	const seen: Vec2[] = []
	for (const entity of world.entities.values()) {
		if (!entity.isUnit || entity.owner === NEUTRAL) continue
		if (seen.some((at) => exactMath.hypot(at.x - entity.pos.x, at.z - entity.pos.z) < 7)) continue
		seen.push(entity.pos)
		light({ x: entity.pos.x + 2.5, z: entity.pos.z - 1.5 }, entity.owner === CREEPS ? [1, 0.45, 0.12] : [1, 0.7, 0.35], 2.4, 10, 0.4)
	}
	// lanterns among the trees, one in every so many of the forest's cells, by the trees that stand there
	const trees = [...world.entities.values()].filter((entity) => entity.def.id === 'tree')
	for (let i = 0; i < trees.length; i += Math.max(1, Math.floor(trees.length / 60))) {
		const { x, z } = trees[i].pos
		light({ x: x + 1.2, z: z + 0.8 }, [0.45, 0.95, 0.6], 2, 9, 0.2)
	}
	world.setEnvironment({ lights: [...(world.map.environment?.lights ?? []), ...lights] })
}

/**
 * The forest everywhere there is room (`SandboxOptions.full`): in patches, as on a classic RTS map, off the bases,
 * the camps and the mines, and off the ways between them. Thousands of trees
 */
function plantEverywhere(world: World): void {
	const { width, depth } = world.terrain
	const keepOff = [...world.entities.values()]
		.filter((entity) => entity.isStructure || entity.def.bounty !== undefined)
		.map((entity) => ({ x: entity.pos.x, z: entity.pos.z, radius: entity.isStructure ? 4 : 7 }))
	const noise = (x: number, z: number) =>
		(exactMath.sin(x * 0.29 + z * 0.19) + exactMath.sin(x * 0.09 - z * 0.21) + exactMath.sin((x + z) * 0.13 + 1)) / 3
	for (let z = 1; z < depth - 1; z++)
		for (let x = 1; x < width - 1; x++) {
			const point = { x: x + 0.5, z: z + 0.5 }
			if (exactMath.hypot(point.x - PLAYER_BASE.x, point.z - PLAYER_BASE.z) < 19) continue
			if (exactMath.hypot(point.x - ENEMY_BASE.x, point.z - ENEMY_BASE.z) < 19) continue
			if (offWays(point) < 3.5) continue
			if (keepOff.some((at) => exactMath.hypot(at.x - point.x, at.z - point.z) < at.radius)) continue
			// in patches: solid where the noise is high, ragged at the edges, clearings where it is low
			const chance = Math.min(1, Math.max(0, 0.7 + noise(x, z) * 1.1))
			if (world.rng.next() > chance) continue
			if (world.grid.canPlace(x, z, 1, 1) && !grassAt(world, x, z)) world.spawn('tree', NEUTRAL, point)
		}
}

/** The map the sandbox comes with: two bases with a bit of everything, camps in between, forests around */
export async function sandboxWorld(game: Rules = melee, options: SandboxOptions = {}): Promise<Ground> {
	const terrain = generateTerrain({
		width: 128,
		depth: 128,
		seed: 42,
		hillHeight: 3,
		flats: [
			{ ...PLAYER_BASE, radius: 17 },
			{ ...ENEMY_BASE, radius: 17 },
			{ ...MIDDLE, radius: 9 }
		],
		plateaus: [
			// the middle of the map is high ground, with a ramp down towards each base
			{ ...MIDDLE, radius: 13, ramps: [{ towards: PLAYER_BASE }, { towards: ENEMY_BASE }] },
			// a lookout on each side, held by a camp, with the only way up facing the middle
			{ x: 28, z: 84, radius: 9, ramps: [{ towards: MIDDLE }] },
			{ x: 100, z: 44, radius: 9, ramps: [{ towards: MIDDLE }] }
		],
		rocks: [
			{ x: 52, z: 30, radius: 5, height: 7 },
			{ x: 56, z: 38, radius: 4, height: 6 },
			{ x: 30, z: 58, radius: 6, height: 8 },
			{ x: 76, z: 92, radius: 5, height: 7 },
			{ x: 96, z: 70, radius: 6, height: 8 },
			{ x: 60, z: 84, radius: 4, height: 6 },
			{ x: 82, z: 50, radius: 5, height: 7 }
		]
	})

	const world = await createWorld({
		terrain,
		rules: game,
		seed: 1,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [0.8, 0.75, 0.4], neutral: true },
			{ id: PLAYER, name: 'You', team: 1, color: [0.16, 0.38, 0.95] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [0.85, 0.14, 0.12] },
			{ id: CREEPS, name: 'Creeps', team: 3, color: [0.42, 0.36, 0.3], creeps: true }
		]
	})

	// a rune glowing on the high ground in the middle at night, a light of the map's own (`MapEnvironment.lights`)
	world.setEnvironment({
		lights: [
			{
				id: 1,
				name: 'middle rune',
				x: MIDDLE.x,
				z: MIDDLE.z,
				height: 0.6,
				color: [0.45, 0.6, 1],
				intensity: 1.6,
				range: 10,
				flicker: { amount: 0.15, speed: 0.5 }
			}
		]
	})

	// a keep and a blacksmith to start with, so that everything can be tried without building up first
	world.spawn('keep', PLAYER, PLAYER_BASE)
	world.spawn('barracks', PLAYER, { x: PLAYER_BASE.x + 14, z: PLAYER_BASE.z + 12 })
	world.spawn('blacksmith', PLAYER, { x: PLAYER_BASE.x + 3, z: PLAYER_BASE.z + 16 })
	world.spawn('goldmine', NEUTRAL, { x: PLAYER_BASE.x - 11, z: PLAYER_BASE.z - 2 })
	world.spawn('farm', PLAYER, { x: PLAYER_BASE.x + 2, z: PLAYER_BASE.z - 9 })
	spawnGroup(world, 'peasant', PLAYER, { x: PLAYER_BASE.x - 4, z: PLAYER_BASE.z + 5 }, 5)
	spawnGroup(world, 'footman', PLAYER, { x: PLAYER_BASE.x + 7, z: PLAYER_BASE.z + 5 }, 4)
	spawnGroup(world, 'rifleman', PLAYER, { x: PLAYER_BASE.x + 7, z: PLAYER_BASE.z + 9 }, 2)
	spawnGroup(world, 'catapult', PLAYER, { x: PLAYER_BASE.x + 4, z: PLAYER_BASE.z + 11 }, 2)
	world.spawn('farm', PLAYER, { x: PLAYER_BASE.x + 8, z: PLAYER_BASE.z - 9 })
	world.spawn('farm', PLAYER, { x: PLAYER_BASE.x + 11, z: PLAYER_BASE.z - 9 })
	world.spawn('alchemist', PLAYER, { x: PLAYER_BASE.x + 12, z: PLAYER_BASE.z + 2 })
	world.spawn('armory', PLAYER, { x: PLAYER_BASE.x + 18, z: PLAYER_BASE.z + 6 })
	world.spawn('aviary', PLAYER, { x: PLAYER_BASE.x + 18, z: PLAYER_BASE.z + 11 })
	spawnGroup(world, 'gryphon', PLAYER, { x: PLAYER_BASE.x + 8, z: PLAYER_BASE.z + 14 }, 2)
	world.spawn('altar', PLAYER, { x: PLAYER_BASE.x - 8, z: PLAYER_BASE.z + 12 })
	const shop = tryOut(world, PLAYER, CREEPS, PLAYER_BASE)
	world.spawn('priest', PLAYER, { x: PLAYER_BASE.x + 10, z: PLAYER_BASE.z + 8 })
	world.spawn('sorceress', PLAYER, { x: PLAYER_BASE.x + 10, z: PLAYER_BASE.z + 10 })
	world.spawn('farm', PLAYER, { x: PLAYER_BASE.x + 5, z: PLAYER_BASE.z - 9 })

	world.spawn('townhall', ENEMY, ENEMY_BASE)
	world.spawn('goldmine', NEUTRAL, { x: ENEMY_BASE.x + 11, z: ENEMY_BASE.z + 2 })
	world.spawn('barracks', ENEMY, { x: ENEMY_BASE.x - 8, z: ENEMY_BASE.z + 3 })
	world.spawn('farm', ENEMY, { x: ENEMY_BASE.x + 2, z: ENEMY_BASE.z + 8 })
	world.spawn('tower', ENEMY, { x: ENEMY_BASE.x - 7, z: ENEMY_BASE.z - 7 })
	spawnGroup(world, 'peasant', ENEMY, { x: ENEMY_BASE.x + 4, z: ENEMY_BASE.z - 5 }, 5)
	spawnGroup(world, 'footman', ENEMY, { x: ENEMY_BASE.x - 5, z: ENEMY_BASE.z - 3 }, 4)
	spawnGroup(world, 'rifleman', ENEMY, { x: ENEMY_BASE.x - 2, z: ENEMY_BASE.z - 6 }, 2)
	// camps: an easy one close to each base, the mine on the high ground in the middle is guarded well
	spawnCamp(world, CREEPS, { x: 64, z: 66 }, ['ogre', 'troll', 'troll', 'gnoll', 'gnoll'])
	spawnCamp(world, CREEPS, { x: 50, z: 50 }, ['gnoll', 'gnoll'])
	spawnCamp(world, CREEPS, { x: 78, z: 78 }, ['gnoll', 'gnoll'])
	spawnCamp(world, CREEPS, { x: 28, z: 80 }, ['troll', 'troll', 'gnoll'])
	spawnCamp(world, CREEPS, { x: 100, z: 48 }, ['troll', 'troll', 'gnoll'])
	world.spawn('goldmine', NEUTRAL, { x: 64, z: 58 })
	if (options.full) fillSandbox(world)

	// the grass (where the game has the sandbox's layer, `sandboxTools`): before the forest, which leaves it alone
	plantGrass(world)

	// forests go in last, around what is already there
	for (const forest of [
		{ x: 14, z: 44, radius: 7 },
		{ x: 46, z: 14, radius: 7 },
		{ x: 114, z: 84, radius: 7 },
		{ x: 82, z: 114, radius: 7 },
		{ x: 40, z: 64, radius: 6 },
		{ x: 88, z: 64, radius: 6 },
		{ x: 64, z: 40, radius: 5 },
		{ x: 64, z: 90, radius: 5 },
		{ x: 20, z: 104, radius: 9 },
		{ x: 108, z: 22, radius: 9 }
	]) {
		plantForest(world, forest, forest.radius)
	}
	if (options.full) {
		plantEverywhere(world)
		lightSandbox(world)
	}

	return { world, neutral: NEUTRAL, creeps: CREEPS, human: PLAYER, base: PLAYER_BASE, enemy: ENEMY, enemyBase: ENEMY_BASE, shop }
}
