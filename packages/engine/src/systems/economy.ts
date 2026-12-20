import { chopped as choppedEvent, resourceChanged } from '#engine/engineEvents'
import { MAIN_SUPPLY, supplyGivenOf, type UnitTypeDef } from '#engine/defs'
import type { SupplyCap } from '#engine/hooks'
import type { Player } from '#engine/player'
import { productionOf, productionQueue } from './productionQueue'
import type { QueuedUnit } from '#engine/rules'
import type { System } from '#engine/registry'
import { heroState } from '#engine/hero'
import { replicateEvent } from '../replication'
import type { SessionView } from '../replication'
import type { MineInfo } from '../session/protocol'

/**
 * Keeps every player's supply in sync with what they own and have queued: what their units take (`RuleSettings.supply.of`,
 * those in a queue too) against what their finished buildings provide, changed by the game's `supplyCap` hook and held
 * under the game's most. The same for each of the game's other pools (`RuleSettings.supply.pools`), from the types' `supply`
 * and `supplyGiven`
 */
/** Adds what a type says by pool (`UnitTypeDef.supply`, `supplyGiven`) to the player's pools of that name, the one pool apart */
function poolsTaken(player: Player, said: UnitTypeDef['supply'], of: 'used' | 'cap'): void {
	if (!said || typeof said === 'number') return
	for (const name in said) if (name !== MAIN_SUPPLY && player.supplies[name]) player.supplies[name][of] += said[name]
}

export const supplySystem: System = {
	name: 'supply',
	phase: 'resolve',
	update(world) {
		const pools = world.settings.supply.pools ?? {}
		const names = Object.keys(pools)
		for (const player of world.players.values()) {
			player.supplyUsed = 0
			player.supplyCap = 0
			const supplies: Record<string, { used: number; cap: number }> = {}
			for (const name of names) supplies[name] = { used: 0, cap: 0 }
			player.supplies = supplies
		}
		for (const entity of world.units.values()) {
			// fallen heroes keep their place at the table
			if (!entity.alive && !entity.has(heroState)) continue
			const player = world.player(entity.owner)
			const { def } = entity
			if (entity.isUnit) {
				player.supplyUsed += world.settings.supply.of(world, entity)
				poolsTaken(player, def.supply, 'used')
			} else if (entity.alive && entity.operational) {
				player.supplyCap += supplyGivenOf(def)
				poolsTaken(player, def.supplyGiven, 'cap')
			}
		}
		// what is queued: only what trains, not every actor asked for a queue (OB5)
		for (const entity of world.index.ordered(productionQueue)) {
			if (entity.scenery || (!entity.alive && !entity.has(heroState))) continue
			const player = world.player(entity.owner)
			for (const item of productionOf(entity)!.queue) {
				if (item.kind !== 'unit') continue
				const queued: QueuedUnit = { def: world.registry.unit(item.id), owner: entity.owner, queued: true }
				player.supplyUsed += world.settings.supply.of(world, queued)
				poolsTaken(player, queued.def.supply, 'used')
			}
		}
		const asking = world.hooks.has('supplyCap')
		for (const player of world.players.values()) {
			if (asking) {
				const main: SupplyCap = { player: player.id, pool: 'supply', cap: player.supplyCap }
				world.hooks.run('supplyCap', main)
				player.supplyCap = main.cap
				for (const name of names) {
					const pool: SupplyCap = { player: player.id, pool: name, cap: player.supplies[name].cap }
					world.hooks.run('supplyCap', pool)
					player.supplies[name].cap = pool.cap
				}
			}
			player.supplyCap = Math.max(0, Math.min(player.supplyCap, world.settings.supply.max))
			for (const name of names) player.supplies[name].cap = Math.max(0, Math.min(player.supplies[name].cap, pools[name].max))
		}
	}
}

/** A tree chopped, to those who see the worker and the tree */
export const toldChop = replicateEvent(choppedEvent, 'chop', ({ worker, source }, view) =>
	view.knows(worker) && view.knows(source) ? { type: 'chop', id: worker.id, target: source.id } : undefined
)

/** What an entity carries or holds of a resource changed: its side's alone */
export const toldResource = replicateEvent(resourceChanged, 'resource', ({ entity, kind, amount, reason }, view) =>
	view.isAlly(entity.owner) ? { type: 'resource', id: entity.id, kind, amount, reason } : undefined
)

/** What a seat says of the mines, once a tick (`minesFor`) */
const MINES = {}

/**
 * Where the game's money is mined, as the map shows it, seen or not (`GameSession.mines`). Worked out once a tick: a
 * walk of every entity, which twelve computers would each take a think. The same list every time within a tick, to read
 *
 * @beta
 */
export function minesFor(view: SessionView): readonly MineInfo[] {
	const kept = view.keep(MINES, () => ({ at: -1, infos: [] as readonly MineInfo[] }))
	const { world } = view
	if (kept.at === world.tick) return kept.infos
	kept.at = world.tick
	const money = world.registry.currency
	const found: MineInfo[] = []
	for (const entity of world.entities.values()) {
		if (entity.alive && money && entity.def.resource?.id === money) found.push({ id: entity.id, x: entity.pos.x, z: entity.pos.z })
	}
	kept.infos = found
	return found
}
