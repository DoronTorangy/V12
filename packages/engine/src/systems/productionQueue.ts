/**
 * What a building makes (`productionQueue`): its queue and its rally point, and what a player's screen is told of it.
 * The state alone, of nothing but components, so that what reads or sets it (a unit turning into another type, the
 * tech) loads nothing of the production system (`production.ts`)
 */
import { morphCancelled } from '#engine/engineEvents'
import { upgradesOf } from '#engine/defs'
import { defineComponent, snapshotOf } from '#engine/components'
import type { Entity, ProductionItem, ProductionState } from '#engine/entity'
import { giveBack as refundTo } from '#engine/player'
import type { World } from '#engine/world'
import type { EntityState, ProductionInfo, QueueItemState } from '#engine/session/protocol'
import { sameHundredth } from './construction'
import { replicateEvent } from '../replication'

const NOTHING: readonly QueueItemState[] = []

const sameItem = (a: QueueItemState, b: QueueItemState) => a.kind === b.kind && a.id === b.id && sameHundredth(a.progress, b.progress)

/**
 * What a building makes (`UnitTypeDef.trains`, `researches`, `upgradesTo`, `revives`): its queue, and where what comes
 * out goes. Set as it is spawned (and as its type changes), for a type that makes anything. Its owner and their allies
 * are told the queue and the rally point; everyone who sees it how far it is in turning into another type
 * (`ProductionInfo`)
 *
 * @beta
 */
export const productionQueue = defineComponent<ProductionState, ProductionInfo>({ id: 'core.production', refs: (saved) => {
		const { queue } = saved as ProductionState
		return {
			upgrades: queue.filter((queued) => queued.kind === 'upgrade').map((queued) => queued.id),
			units: queue.filter((queued) => queued.kind !== 'upgrade' && queued.kind !== 'revive').map((queued) => queued.id)
		}
	},
	// a queue, empty, for a structure that makes anything
	onSpawn: (entity) => {
		const { def } = entity
		if (def.kind !== 'unit' && (def.trains?.length || def.researches?.length || upgradesOf(def).length))
			entity.set(productionQueue, { queue: [], rally: null })
	},
	// what it was making given back to whose it was, as it falls or is given away
	onLeave: (entity, world) => cancelAllProduction(world, entity),
	replicate: 'everyone',
	snapshot(production, _entity, { world, ally }) {
		const info: ProductionInfo = {}
		// a building turning into another: how far, for everyone who sees it
		const first = production.queue[0]
		if (first?.kind === 'morph') {
			info.upgrade = first.progress / first.duration
			info.upgradeTo = first.id
		}
		if (ally) {
			if (production.queue.length)
				info.queue = production.queue.map((item) => ({ kind: item.kind, id: item.id, progress: item.progress / item.duration }))
			const rally = world.get(production.rally?.target)?.pos ?? production.rally?.point
			if (rally) info.rally = { x: rally.x, z: rally.z }
		}
		return info.upgradeTo !== undefined || info.queue || info.rally ? info : undefined
	},
	// a delta for every hundredth of what is under way, not every tick
	same: (a, b) =>
		a.upgradeTo === b.upgradeTo &&
		(a.upgrade === undefined ? b.upgrade === undefined : b.upgrade !== undefined && sameHundredth(a.upgrade, b.upgrade)) &&
		a.rally?.x === b.rally?.x &&
		a.rally?.z === b.rally?.z &&
		(a.queue?.length ?? 0) === (b.queue?.length ?? 0) &&
		(a.queue ?? []).every((item, i) => sameItem(item, b.queue![i])) })

/**
 * What a building makes, and where it goes: none for a type that makes nothing (`productionQueue`)
 *
 * @beta
 */
export const productionOf = (entity: Entity): ProductionState | undefined => entity.get(productionQueue)

/**
 * What a building in a snapshot makes, the first being made: empty for one that makes nothing, or another's (a
 * screen's, a computer player's view)
 *
 * @beta
 */
export const queueOf = (state: EntityState): readonly QueueItemState[] => snapshotOf(state, productionQueue)?.queue ?? NOTHING

/**
 * The type a building in a snapshot is turning into, and how far, 0..1: undefined for one that is not
 *
 * @beta
 */
export function upgradeOf(state: EntityState): { to: string; progress: number } | undefined {
	const info = snapshotOf(state, productionQueue)
	return info?.upgradeTo === undefined ? undefined : { to: info.upgradeTo, progress: info.upgrade ?? 0 }
}

/** What a building had queued, given back: the money paid, a hero no longer coming back, research no longer under way */
export function giveBack(world: World, building: Entity, item: ProductionItem): void {
	const player = world.player(building.owner)
	const { registry } = world
	if (item.kind === 'revive') {
		const hero = world.entities.get(Number(item.id))
		if (hero) hero.reviving = false
	} else if (item.kind === 'upgrade') {
		player.researching.delete(item.id)
	} else if (item.kind === 'morph') {
		world.events.emit(morphCancelled, { entity: building, into: item.id })
	}
	const paid = item.paid ?? (item.kind === 'upgrade' ? registry.upgrade(item.id).cost : registry.unit(item.id).cost)
	refundTo(world, player.id, paid, 1, item.kind, item.id)
}

/** Gives back everything a building had queued, for when it is destroyed */
export function cancelAllProduction(world: World, building: Entity): void {
	const production = productionOf(building)
	if (!production) return
	for (const item of production.queue) giveBack(world, building, item)
	production.queue.length = 0
}

/** A building's becoming another called off, to those who see it */
export const toldUpgradeCancelled = replicateEvent(morphCancelled, 'upgradeCancelled', ({ entity, into }, view) =>
	view.knows(entity) ? { type: 'upgradeCancelled', id: entity.id, to: into } : undefined
)
