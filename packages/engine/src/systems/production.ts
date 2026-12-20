import { morphStarted, researchFinished, unitTrained } from '#engine/engineEvents'
import { gathering } from '#engine/orders/harvest'
import type { Entity } from '#engine/entity'
import { heroesOf, heroState, reviveCost, reviveHero } from '#engine/hero'
import { closestPointOnRect, type Vec2 } from '#engine/math'
import { createOrder, giveOrder } from '#engine/orders/queue'
import { morph, techOf, unlocked } from '#engine/tech'
import { type PlayerFacts, trainRefusal } from '#engine/shared'
import { type Cost, supplyPoolsOf, upgradesOf } from '#engine/defs'
import type { ProductionKind } from '#engine/hooks'
import { shortOf, spend } from '#engine/player'
import type { System } from '#engine/registry'
import type { World } from '#engine/world'
import { engineMessage } from '#engine/messages'
import { atan2 } from '#engine/exactMath'
import { giveBack, productionOf, productionQueue } from './productionQueue'
import { deposit } from '../entity'
import { replicateEvent } from '../replication'

function hasRoom(world: World, building: Entity): boolean {
	if (productionOf(building)!.queue.length < world.settings.production.queue) return true
	world.message(building.owner, engineMessage('queueFull'))
	return false
}

/**
 * Lets the `beforeProduce` hook have its say about something about to be made, then has the player pay for it.
 * What it ends up costing and how long it takes, or undefined when it is not made (and the player was told why).
 * `producer` is the building it is made in, or the worker putting down a structure
 */
export function startProducing(
	world: World,
	producer: Entity,
	kind: ProductionKind,
	id: string,
	cost: Cost | undefined,
	time: number
): { cost: Cost; time: number } | undefined {
	const player = world.player(producer.owner)
	const event = world.hooks.run('beforeProduce', { player: player.id, producer, kind, id, cost: { ...cost }, time, cancelled: false })
	if (event.cancelled) {
		if (event.reason) world.message(player.id, event.reason)
		return undefined
	}
	const short = shortOf(player.resources, event.cost)
	if (short) {
		world.message(player.id, engineMessage('notEnough', { resource: short }))
		return undefined
	}
	spend(world, player.id, event.cost, kind, id)
	return event
}

/** Queues a unit for training. Returns false (and tells the player why) when that is not possible. */
export function enqueueProduction(world: World, building: Entity, unitType: string): boolean {
	const production = productionOf(building)
	if (!production || !building.operational || !building.def.trains?.includes(unitType)) return false
	const def = world.registry.unit(unitType)
	const player = world.player(building.owner)
	if (!hasRoom(world, building)) return false
	if (!unlocked(world, player.id, 'unit', unitType, def.requires)) return false
	// the same rule the player's screen goes by (what it requires was asked above, the game's hook with it)
	const refusal = trainRefusal(world.registry, def, playerFacts(world, player.id), { cost: false, tech: false })
	if (refusal) {
		world.message(player.id, refusal)
		return false
	}
	// what it will take, as the game's rule says of a unit not made yet
	const supply = world.settings.supply.of(world, { def, owner: player.id, queued: true })
	const made = startProducing(world, building, 'unit', unitType, def.cost, def.buildTime ?? 1)
	if (!made) return false
	// reserve it right away, so several commands in the same tick cannot overshoot the cap
	player.supplyUsed += supply
	const pools = supplyPoolsOf(def)
	for (const name in pools) if (player.supplies[name]) player.supplies[name].used += pools[name]
	production.queue.push({ kind: 'unit', id: unitType, paid: made.cost, progress: 0, duration: made.time })
	return true
}

/**
 * What there is to know about a player for whether they can make something, see `trainRefusal`
 *
 * @beta
 */
export function playerFacts(world: World, playerId: number): PlayerFacts {
	const player = world.player(playerId)
	// every hero counts: alive, fallen, or in a queue
	const heroes = heroesOf(world, playerId).map((hero) => hero.def.id)
	for (const other of world.index.ownedBy(playerId)) {
		const production = productionOf(other)
		if (!production) continue
		for (const item of production.queue) if (item.kind === 'unit' && world.registry.unit(item.id).hero) heroes.push(item.id)
	}
	return {
		resources: player.resources,
		supplyUsed: player.supplyUsed,
		supplyCap: player.supplyCap,
		...(Object.keys(player.supplies).length > 0 && { supplies: player.supplies }),
		tech: techOf(world, playerId),
		heroes,
		...(player.race !== undefined && { race: player.race })
	}
}

/**
 * Levels of an upgrade a player has, counting the one being researched
 *
 * @beta
 */
export function upgradeLevel(world: World, playerId: number, upgrade: string): { level: number; researching: boolean } {
	const player = world.player(playerId)
	return { level: player.upgrades.get(upgrade) ?? 0, researching: player.researching.has(upgrade) }
}

/** Queues an upgrade. One level at a time, and only in one building at once. */
export function enqueueResearch(world: World, building: Entity, upgrade: string): boolean {
	const production = productionOf(building)
	if (!production || !building.operational || !building.def.researches?.includes(upgrade)) return false
	const def = world.registry.upgrade(upgrade)
	const player = world.player(building.owner)
	const { level, researching } = upgradeLevel(world, player.id, upgrade)
	if (researching) {
		world.message(player.id, engineMessage('alreadyResearching'))
		return false
	}
	if (level >= (def.maxLevel ?? 1)) return false
	if (!unlocked(world, player.id, 'upgrade', upgrade, def.requires?.[level], level + 1)) return false
	if (!hasRoom(world, building)) return false
	const made = startProducing(world, building, 'upgrade', upgrade, def.cost, def.researchTime)
	if (!made) return false
	player.researching.add(upgrade)
	production.queue.push({ kind: 'upgrade', id: upgrade, paid: made.cost, progress: 0, duration: made.time })
	return true
}

/** Queues bringing a fallen hero back */
export function enqueueRevive(world: World, building: Entity, heroId: number): boolean {
	const production = productionOf(building)
	const hero = world.entities.get(heroId)
	if (!production || !building.operational || !building.def.revives) return false
	if (!hero?.has(heroState) || hero.alive || hero.owner !== building.owner || hero.reviving) return false
	const { cost, time } = reviveCost(world, hero)
	if (!hasRoom(world, building)) return false
	const made = startProducing(world, building, 'revive', String(heroId), cost, time)
	if (!made) return false
	hero.reviving = true
	production.queue.push({ kind: 'revive', id: String(heroId), paid: made.cost, progress: 0, duration: made.time })
	return true
}

/**
 * Queues upgrading a building into a type it can become (`UnitTypeDef.upgradesTo`): `into`, one of them, or the first
 * where none is named. One at a time
 */
export function enqueueMorph(world: World, building: Entity, into = upgradesOf(building.def)[0]): boolean {
	const production = productionOf(building)
	if (!production || !building.operational || into === undefined || !upgradesOf(building.def).includes(into)) return false
	if (production.queue.some((item) => item.kind === 'morph')) return false
	const def = world.registry.unit(into)
	if (!unlocked(world, building.owner, 'unit', into, def.requires) || !hasRoom(world, building)) return false
	const made = startProducing(world, building, 'morph', into, def.cost, def.buildTime ?? 1)
	if (!made) return false
	production.queue.push({ kind: 'morph', id: into, paid: made.cost, progress: 0, duration: made.time })
	world.events.emit(morphStarted, { entity: building, into, time: made.time })
	return true
}

export function cancelProduction(world: World, building: Entity, index: number): boolean {
	const production = productionOf(building)
	const item = production?.queue[index]
	if (!production || !item) return false
	production.queue.splice(index, 1)
	giveBack(world, building, item)
	return true
}

/** Where what a building produced comes out: on the side of its rally point */
function exitOf(world: World, building: Entity, radius: number): { exit: Vec2; towards: Vec2 } {
	const rally = productionOf(building)!.rally
	const towards = world.get(rally?.target)?.pos ?? rally?.point ?? { x: building.pos.x, z: building.pos.z - 100 }
	return { exit: closestPointOnRect(towards, building.rect, radius + 0.3), towards }
}

function finishUnit(world: World, building: Entity, unitType: string): void {
	const def = world.registry.unit(unitType)
	const rally = productionOf(building)!.rally
	const rallyTarget = world.get(rally?.target)
	const { exit, towards } = exitOf(world, building, def.radius)
	const unit = world.spawn(unitType, building.owner, exit, { facing: atan2(towards.x - exit.x, towards.z - exit.z) })
	world.events.emit(unitTrained, { building, unit })
	world.hooks.run('produced', { producer: building, kind: 'unit', id: unitType, unit })
	if (!rally) return

	if (rallyTarget?.get(deposit) && unit.has(gathering)) giveOrder(world, unit, createOrder(world, { type: 'harvest', target: rallyTarget.id }))
	else if (rallyTarget && rallyTarget.isUnit) giveOrder(world, unit, createOrder(world, { type: 'move', target: rallyTarget.id }))
	else giveOrder(world, unit, createOrder(world, { type: 'move', point: rally.point }))
}

function finishUpgrade(world: World, building: Entity, upgrade: string): void {
	const player = world.player(building.owner)
	const level = (player.upgrades.get(upgrade) ?? 0) + 1
	player.setUpgrade(upgrade, level)
	player.researching.delete(upgrade)
	// what it does besides stats, to every unit the player has
	const { apply } = world.registry.upgrade(upgrade)
	if (apply) for (const entity of [...world.index.ownedBy(player.id)]) if (entity.alive) apply(world, entity, level)
	world.events.emit(researchFinished, { building, upgrade, level })
	world.hooks.run('produced', { producer: building, kind: 'upgrade', id: upgrade, level })
	world.message(player.id, engineMessage('researchDone', { upgrade }), 'info')
}

export const productionSystem: System = {
	name: 'production',
	phase: 'resolve',
	// only what trains, researches or turns into something: not every unit and tree of the map (OB5)
	over: productionQueue,
	each(world, entity, dt) {
		const production = productionOf(entity)
		if (!production || !entity.operational || entity.scenery) return
		const item = production.queue[0]
		if (!item) return
		item.progress += dt
		if (item.progress < item.duration) return
		production.queue.shift()
		if (item.kind === 'unit') finishUnit(world, entity, item.id)
		else if (item.kind === 'upgrade') finishUpgrade(world, entity, item.id)
		else if (item.kind === 'morph') {
			morph(world, entity, item.id)
			world.hooks.run('produced', { producer: entity, kind: 'morph', id: item.id, unit: entity })
		} else {
			const hero = world.entities.get(Number(item.id))
			if (hero) {
				reviveHero(world, hero, exitOf(world, entity, hero.def.radius).exit)
				world.hooks.run('produced', { producer: entity, kind: 'revive', id: item.id, unit: hero })
			}
		}
	}
}

/** A unit made, to those who see it */
export const toldTrained = replicateEvent(unitTrained, 'trained', ({ building, unit }, view) =>
	view.knows(unit) ? { type: 'trained', id: unit.id, building: view.knows(building) ? building.id : undefined } : undefined
)

/** Research done: to its side */
export const toldResearched = replicateEvent(researchFinished, 'researched', ({ building, upgrade, level }, view) =>
	view.isAlly(building.owner) ? { type: 'researched', upgrade, level, building: building.id } : undefined
)

/** A building starting to become another, to those who see it */
export const toldUpgradeStarted = replicateEvent(morphStarted, 'upgradeStarted', ({ entity, into, time }, view) =>
	view.knows(entity) ? { type: 'upgradeStarted', id: entity.id, to: into, time } : undefined
)
