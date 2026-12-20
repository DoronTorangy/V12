/**
 * The performance examples on the rules' side: big fields, and commands that lay out armies of any size on them, march
 * them and set them fighting (`ExampleCategory`). The armies are the category's own footmen and archers, so their looks
 * can be drawn as baked crowds (`./looks.ts`) without changing the shared units'. Each example starts small, so its world
 * is quick to make with no page; the card's slider asks for thousands
 */
import {
	defineCommand,
	defineIds,
	type Entity,
	type Game,
	number,
	oneOf,
	type PlayerId,
	type UnitTypeDef,
	type Vec2,
	type World
} from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../common/units'
import { type ExampleCategory, exampleField } from '../define'

/** The category's units: a footman and an archer of their own, and a post to shoot at */
export const PERF = defineIds('performanceFootman', 'performanceArcher', 'performanceTarget')

/** The most units a side an army command lays out */
export const MOST = 5000

const units: UnitTypeDef[] = [
	{
		id: PERF.performanceFootman,
		name: 'Footman',
		kind: 'unit',
		radius: 0.45,
		stats: { health: 420, attackDamage: 14, attackSpeed: 1.1, attackRange: 0.5, armor: 12, moveSpeed: 4 },
		sight: 9,
		attacks: [{ damagePoint: 0.45, acquisitionRange: 8 }]
	},
	{
		id: PERF.performanceArcher,
		name: 'Archer',
		kind: 'unit',
		radius: 0.42,
		stats: { health: 260, attackDamage: 6, attackSpeed: 1.4, attackRange: 14, moveSpeed: 4.2 },
		sight: 15,
		attacks: [{ damagePoint: 0.3, acquisitionRange: 15, projectileSpeed: 22 }]
	},
	{
		// stands and is shot at, healing as fast as it is hurt: a volley that never runs out of targets
		id: PERF.performanceTarget,
		name: 'Target',
		kind: 'unit',
		radius: 0.5,
		stats: { health: 100000, healthRegen: 5000, moveSpeed: 0 },
		sight: 2
	}
]

/** A square block of `count` of a type, 1.5 apart, its middle at `at`: as many across as deep */
export function block(world: World, type: string, owner: PlayerId, at: Vec2, count: number, gap = 1.5): void {
	const side = Math.ceil(Math.sqrt(count))
	const from = -((side - 1) * gap) / 2
	for (let i = 0; i < count; i++) {
		const row = Math.floor(i / side)
		const column = i % side
		world.spawn(type, { at: { x: at.x + from + column * gap, z: at.z + from + row * gap }, owner })
	}
}

/** A block `across` wide and as deep as it takes, its front row at `at.z`, going back by `back` (1 or -1) */
function ranks(world: World, type: string, owner: PlayerId, at: Vec2, count: number, across: number, back: number, gap = 1.4): void {
	for (let i = 0; i < count; i++) {
		const row = Math.floor(i / across)
		const column = i % across
		const width = Math.min(across, count - row * across)
		world.spawn(type, { at: { x: at.x + (column - (width - 1) / 2) * gap, z: at.z + back * row * gap }, owner })
	}
}

/** Takes every unit of the world away, as if it had never been */
function clear(world: World, keep: (unit: Entity) => boolean = () => false): void {
	for (const unit of [...world.units.values()]) if (unit.alive && !keep(unit)) world.kill(unit, undefined, false, 'removed')
}

/** The middle of the world's field */
const middle = (world: World): Vec2 => ({ x: world.terrain.width / 2, z: world.terrain.depth / 2 })

/** An army of `count` footmen in a square block in the middle of the field, what was there before taken away */
export const army = defineCommand('performance.army', { count: number }, (world, player, { count }) => {
	clear(world)
	block(world, PERF.performanceFootman, player, middle(world), Math.max(1, Math.min(MOST, Math.round(count))))
})

/** The player's units sent to a point together, in a formation: one order for them all, as a box drag and right-click is */
export const march = defineCommand(
	'performance.march',
	{ to: oneOf('north', 'south', 'east', 'west', 'middle'), formation: oneOf('square', 'circle', 'rows') },
	(world, player, { to, formation }) => {
		const { x, z } = middle(world)
		const far = world.terrain.width * 0.3
		const point = { north: { x, z: z + far }, south: { x, z: z - far }, east: { x: x + far, z }, west: { x: x - far, z }, middle: { x, z } }[to]
		const entities = [...world.units.values()]
			.filter((unit) => unit.alive && unit.owner === player && unit.def.stats.moveSpeed)
			.map((unit) => unit.id)
		if (entities.length) world.issue({ type: 'order', player, entities, order: { type: 'move', point, formation } })
	}
)

/** Two armies of `count` footmen each, facing each other across the field's middle, ranks of 50 */
export const battle = defineCommand('performance.battle', { count: number }, (world, _player, { count }) => {
	clear(world)
	const each = Math.max(1, Math.min(MOST / 2, Math.round(count)))
	const { x, z } = middle(world)
	const across = Math.min(50, Math.ceil(Math.sqrt(each * 4)))
	ranks(world, PERF.performanceFootman, PLAYER, { x, z: z - 8 }, each, across, -1)
	ranks(world, PERF.performanceFootman, ENEMY, { x, z: z + 8 }, each, across, 1)
})

/** Both armies sent at each other, fighting what they meet on the way (`attackMove`) */
export const charge = defineCommand('performance.charge', {}, (world) => {
	const { z } = middle(world)
	for (const side of [PLAYER, ENEMY]) {
		const entities = [...world.units.values()].filter((unit) => unit.alive && unit.owner === side).map((unit) => unit.id)
		// one order for each side, the way a player gives it: the side's units go together, each to its place
		if (entities.length)
			world.issue({
				type: 'order',
				player: side,
				entities,
				order: { type: 'attackMove', point: { x: middle(world).x, z: side === PLAYER ? z + 30 : z - 30 }, formation: 'none' }
			})
	}
})

/** `count` archers in ranks along the south, and rows of targets to the north that never fall: arrows always in the air */
export const volley = defineCommand('performance.volley', { count: number }, (world, player, { count }) => {
	clear(world)
	const { x, z } = middle(world)
	const each = Math.max(1, Math.min(2000, Math.round(count)))
	ranks(world, PERF.performanceArcher, player, { x, z: z - 6 }, each, Math.min(60, Math.ceil(Math.sqrt(each * 3))), -1, 1.2)
	ranks(world, PERF.performanceTarget, ENEMY, { x, z: z + 6 }, Math.ceil(each / 8), 40, 1, 2)
})

/** Two crowds of `count` footmen each, at the two ends of the field: the flow system sends them across */
export const flow = defineCommand('performance.flow', { count: number }, (world, _player, { count }) => {
	clear(world)
	crowds(world, Math.max(1, Math.min(MOST / 2, Math.round(count))))
})

/** The two crowds of the flow example, 30 cells either side of the middle */
function crowds(world: World, each: number): void {
	const { x, z } = middle(world)
	block(world, PERF.performanceFootman, PLAYER, { x: x - 30, z }, each, 1.3)
	block(world, PERF.performanceFootman, ENEMY, { x: x + 30, z }, each, 1.3)
}

/**
 * The flow example's crowds sent across again once each has got to its side: a system, twice a second, on that
 * example's field alone (a system is the whole game's: it looks at the map's name)
 */
const flowSystem = {
	name: 'performance.flow',
	every: 15,
	update: (world: World) => {
		if (world.map?.name !== 'Crowd flow') return
		const { x, z } = middle(world)
		for (const side of [PLAYER, ENEMY]) {
			// a side whose units have all stopped goes to the other end of the field, through the other crowd
			const own = [...world.units.values()].filter((unit) => unit.alive && unit.owner === side)
			if (!own.length || own.some((unit) => unit.orders.length)) continue
			const there = own[0]!.pos.x > x ? -1 : 1
			world.issue({
				type: 'order',
				player: side,
				entities: own.map((unit) => unit.id),
				order: { type: 'move', point: { x: x + there * 30, z }, formation: 'square' }
			})
		}
	}
}

export const category: ExampleCategory = {
	rules: (game: Game<any>) => {
		for (const unit of units) game.unit(unit)
		for (const command of [army, march, battle, charge, volley, flow]) game.command(command)
		game.system(flowSystem)
	},
	examples: [
		{
			id: 'performance-army',
			category: 'performance',
			title: 'Thousands of footmen',
			summary:
				'An army of up to 5,000 footmen, each a unit of the simulation, drawn as baked crowds: one mesh, their clips in a texture. Pick the size, march them about in formation, and watch the frame time.',
			tags: ['crowd', 'baked', 'instancing', 'army', 'fps', 'formation', 'large battles'],
			map: () => exampleField({ name: 'Thousands', size: 128 }),
			start: (world) => block(world, PERF.performanceFootman, PLAYER, middle(world), 400),
			source: ['examples/performance/index.ts', 'examples/performance/looks.ts', 'examples/performance/meter.ts']
		},
		{
			id: 'performance-battle',
			category: 'performance',
			title: 'A huge battle',
			summary:
				'Two armies of a thousand footmen and more crash into each other: every swing, every hit and every death simulated. Choose the size, lay them out, and charge.',
			tags: ['battle', 'combat', 'army', 'fps', 'crowd', 'large battles'],
			map: () => exampleField({ name: 'Huge battle', size: 128, players: 2 }),
			start: (world) => {
				const { x, z } = middle(world)
				ranks(world, PERF.performanceFootman, PLAYER, { x, z: z - 8 }, 150, 30, -1)
				ranks(world, PERF.performanceFootman, ENEMY, { x, z: z + 8 }, 150, 30, 1)
			},
			source: ['examples/performance/index.ts', 'examples/performance/looks.ts']
		},
		{
			id: 'performance-volley',
			category: 'performance',
			title: 'Arrows by the thousand',
			summary:
				'Hundreds of archers shooting at once: every arrow is a projectile of the simulation, flying, landing and drawn. Raise the count and watch the arrows in the air.',
			tags: ['projectiles', 'arrows', 'archers', 'missiles', 'fps'],
			map: () => exampleField({ name: 'Volley', size: 96, players: 2 }),
			start: (world) => {
				const { x, z } = middle(world)
				ranks(world, PERF.performanceArcher, PLAYER, { x, z: z - 6 }, 120, 30, -1, 1.2)
				ranks(world, PERF.performanceTarget, ENEMY, { x, z: z + 6 }, 15, 15, 1, 2)
			},
			source: ['examples/performance/index.ts', 'examples/performance/looks.ts']
		},
		{
			id: 'performance-flow',
			category: 'performance',
			title: 'Crowds crossing',
			summary:
				'Two crowds walk through each other to the far side and back, for ever: paths, steering and pushing for every unit, every tick. Make them bigger and watch them find their way.',
			tags: ['pathing', 'steering', 'crowd', 'movement', 'collision', 'fps'],
			map: () => exampleField({ name: 'Crowd flow', size: 112, players: 2 }),
			start: (world) => {
				crowds(world, 100)
			},
			source: ['examples/performance/index.ts', 'examples/performance/looks.ts']
		},
		{
			id: 'performance-forest',
			category: 'performance',
			title: 'A forest of thousands',
			summary:
				'Up to 40,000 trees, each a model of the shared art, drawn as copies by chunk of the map and lighter far off. Grow the forest and fly over it.',
			tags: ['trees', 'forest', 'doodads', 'scenery', 'instancing', 'batching', 'fps'],
			map: () => exampleField({ name: 'Forest', size: 192 }),
			source: ['examples/performance/looks.ts']
		},
		{
			id: 'performance-effects',
			category: 'performance',
			title: 'Effects everywhere',
			summary:
				'Up to three hundred fires, blasts and sparkles playing at once over a field: particles, lights and flashes, kept to the effects budget. Raise the count and pick the kind.',
			tags: ['fx', 'particles', 'fire', 'explosions', 'budget', 'fps'],
			map: () => exampleField({ name: 'Effects', size: 96 }),
			source: ['examples/performance/looks.ts']
		}
	]
}
