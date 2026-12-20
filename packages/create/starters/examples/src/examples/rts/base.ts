/**
 * What the RTS examples share on the rules' side: a base laid out (a hall, its gold mine, a wood behind it, workers),
 * a player's purse set, and commands the cards send to train, build and gather as a player's clicks would
 */
import { defineCommand, defineTimer, type Entity, string, type Vec2, type World, exactMath } from '@v12-engine/engine'
import { RTS } from './data'

/**
 * A player's live entities, of a type or all. Of every entity (`world.entities`): what is no player's and only
 * stands there (a mine, a tree, a shop) is scenery, kept out of `world.units`, the entities that act
 */
export const ownedOf = (world: World, player: number, type?: string): Entity[] =>
	[...world.entities.values()].filter((each) => each.alive && each.owner === player && (type === undefined || each.def.id === type))

/** Takes everything away but the trees: what an example laid out again starts from */
export function clear(world: World): void {
	for (const entity of [...world.entities.values()]) if (entity.alive && entity.def.id !== RTS.tree) world.kill(entity, undefined, false, 'removed')
}

/** Sets what a player has of each resource */
export function purse(world: World, player: number, gold: number, lumber: number): void {
	const resources = world.player(player).resources
	resources.gold = gold
	resources.lumber = lumber
}

/** Where a base's parts stand round its hall: the mine to the west, the wood to the north */
export interface Base {
	hall: Entity
	mine: Entity
	workers: Entity[]
}

/**
 * A base at `at`: a town hall (or a keep), a gold mine 9 cells west of it, a wood of trees north of the two, and
 * `workers` peasants by the hall, of `player`'s. The trees and the mine are the neutral player's: anyone may gather them
 */
export function base(world: World, player: number, at: Vec2, options: { workers?: number; hall?: string; wood?: boolean } = {}): Base {
	const { workers = 5, hall: hallType = RTS.townhall, wood = true } = options
	const hall = world.spawn(hallType, { at, owner: player })
	const mine = world.spawn(RTS.goldmine, { at: { x: at.x - 9, z: at.z }, owner: 0 })
	if (wood) forest(world, { x: at.x - 10, z: at.z + 6 }, 16, 3)
	const peasants = Array.from({ length: workers }, (_, i) =>
		world.spawn(RTS.peasant, { at: { x: at.x - 3 + (i % 3) * 1.2, z: at.z - 3 - Math.floor(i / 3) * 1.2 }, owner: player })
	)
	return { hall, mine, workers: peasants }
}

/** A wood: `width` by `depth` trees from `from`, a cell apart, some left out at random so its edge is ragged */
export function forest(world: World, from: Vec2, width: number, depth: number): void {
	for (let z = 0; z < depth; z++)
		for (let x = 0; x < width; x++) {
			const at = { x: Math.floor(from.x) + x + 0.5, z: Math.floor(from.z) + z + 0.5 }
			if (z === depth - 1 && world.rng.next() < 0.4) continue
			// a tree there already (a wood laid out again keeps its trees): left as it is
			if (
				world.spatial
					.queryStatic(at.x, at.z, 0.1)
					.some((each) => each.def.id === RTS.tree && Math.abs(each.pos.x - at.x) + Math.abs(each.pos.z - at.z) < 0.1)
			)
				continue
			world.spawn(RTS.tree, { at, owner: 0 })
		}
}

/** Sends workers to gather: the first `toGold` to the mine, the rest to the nearest tree each */
export function gather(world: World, workers: Entity[], mine: Entity, toGold: number): void {
	const trees = ownedOf(world, 0, RTS.tree)
	workers.forEach((worker, i) => {
		if (i < toGold) return worker.order('harvest', mine)
		const nearest = trees.reduce<Entity | undefined>(
			(best, tree) =>
				!best ||
				exactMath.hypot(tree.pos.x - worker.pos.x, tree.pos.z - worker.pos.z) < exactMath.hypot(best.pos.x - worker.pos.x, best.pos.z - worker.pos.z)
					? tree
					: best,
			undefined
		)
		if (nearest) worker.order('harvest', nearest)
	})
}

/**
 * Puts a player's idle peasants to work, `count` of them at most: `toGold` on the gold of the mine nearest them, the
 * rest in the wood
 */
export function putToWork(world: World, player: number, toGold: number, count = Infinity): void {
	const idle = ownedOf(world, player, RTS.peasant)
		.filter((each) => !each.orders.length)
		.slice(0, count)
	const [first] = idle
	if (!first) return
	const away = (each: Entity) => exactMath.hypot(each.pos.x - first.pos.x, each.pos.z - first.pos.z)
	const [mine] = ownedOf(world, 0, RTS.goldmine).sort((a, b) => away(a) - away(b))
	if (mine) gather(world, idle, mine, toGold)
}

/**
 * `putToWork` a moment after the world starts. Not at once: an order on a mine or a tree is refused while its side
 * has not seen it yet, and the world works out what each side sees as its first tick ends
 */
export const toWork = defineTimer<{ player: number; toGold: number; count: number }>({
	id: 'rts.toWork',
	run: (world, { player, toGold, count }) => putToWork(world, player, toGold, count)
})

/** Puts the player's peasants to work shortly: see `toWork` */
export const startWork = (world: World, player: number, toGold: number, count = 99): void =>
	void world.timers.after(0.2, toWork, { player, toGold, count })

/**
 * Queues a unit type at the player's least busy building that trains it, as the train button of its card does (the
 * engine's `train` command): paid for as it is queued, refused when the player is short of it or of supply
 */
export const train = defineCommand('rts.train', { unitType: string }, (world, player, { unitType }) => {
	const buildings = ownedOf(world, player).filter((each) => each.def.trains?.includes(unitType))
	if (buildings.length) world.issue({ type: 'train', player, buildings: buildings.map((each) => each.id), unitType })
})

/** Researches an upgrade at the player's building that researches it, as its card's button does */
export const research = defineCommand('rts.research', { upgrade: string }, (world, player, { upgrade }) => {
	const buildings = ownedOf(world, player).filter((each) => each.def.researches?.includes(upgrade))
	if (buildings.length) world.issue({ type: 'research', player, buildings: buildings.map((each) => each.id), upgrade })
})

/** Every idle worker of the player's back to work: half to the gold, half to the wood */
export const backToWork = defineCommand('rts.backToWork', {}, (world, player) => {
	putToWork(world, player, Math.ceil(ownedOf(world, player, RTS.peasant).filter((each) => !each.orders.length).length / 2))
})
