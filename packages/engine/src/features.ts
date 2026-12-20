import { bounty as bountyEvent } from '#engine/engineEvents'
import { attackLanded, breakBuffs, carrierDied, castTriggers, damageTriggers, killTriggers } from './abilities/triggers'
import { garrisonHooks } from './transport'
import { summonHooks, worthless } from './summons'
import { leaveForm } from './forms'
import { form } from './formState'
import { defineHook, type HookDef } from './hooks'
import { dropLoot } from './items'
import { engineMessage } from './messages'
import { Path } from './paths'
import { earn } from './player'
import { replicateEvent } from './replication'

/**
 * The rules the engine brings along, written as hook handlers like any game module's. A module can leave any
 * of them out by id (`Rules.withoutHooks`), or put its own in place of one by giving a handler the same id.
 *
 * @beta
 */
export const coreHooks: HookDef[] = [
	defineHook({
		hook: 'canPlace',
		id: 'mapPathsClear',
		run(world, event) {
			// nothing is built on a path of the map that says so (`MapPath.keepClear`): a road that has to stay open
			if (event.cancelled) return
			const { site } = event
			for (const def of world.map.paths) {
				if (!def.keepClear) continue
				const path = new Path(def.points, def.width)
				for (let cz = Math.floor(site.z - site.hd); cz < Math.ceil(site.z + site.hd); cz++) {
					for (let cx = Math.floor(site.x - site.hw); cx < Math.ceil(site.x + site.hw); cx++) {
						if (!path.containsCell(cx, cz)) continue
						event.cancelled = true
						event.reason = engineMessage('cannotBuildThere')
						return
					}
				}
			}
		}
	}),
	defineHook({
		hook: 'beforeDeath',
		id: 'undying',
		run(_world, event) {
			// what cannot die of damage is left standing with next to nothing
			if (!event.fromDamage || !event.entity.def.undying) return
			event.cancelled = true
			event.entity.health = Math.max(event.entity.health, 1)
		}
	}),
	defineHook({
		hook: 'death',
		id: 'formEnds',
		run(world, { entity }) {
			// a hero in a form that ends with its death falls as itself, and is brought back as itself
			if (entity.get(form)?.back.includes('death')) leaveForm(world, entity, 'death')
		}
	}),
	defineHook({
		hook: 'death',
		id: 'loot',
		run(world, { entity, killer }) {
			if (killer && world.areEnemies(killer.owner, entity.owner) && !worthless(entity)) dropLoot(world, entity, killer)
		}
	}),
	defineHook({
		hook: 'death',
		id: 'bounty',
		run(world, { entity, killer }) {
			const { bounty } = entity.def
			const { currency } = world.registry
			if (!bounty || !currency || !killer || !world.areEnemies(killer.owner, entity.owner) || worthless(entity)) return
			const amount = world.rng.int(bounty[0], bounty[1])
			earn(world.player(killer.owner).resources, currency, amount)
			world.events.emit(bountyEvent, { entity, player: killer.owner, amount })
		}
	}),
	defineHook({
		hook: 'afterDamage',
		id: 'onHit',
		run(world, { target, source, attack, dealt }) {
			// effects of an attack that hit and did not kill: a slow, a second strike... (counted and used up on a kill too)
			if (attack && source?.alive) attackLanded(world, source, target, dealt)
		}
	}),
	defineHook({
		hook: 'afterDamage',
		id: 'triggers',
		run(world, event) {
			// what the hurt one's passives do (thorns, a shield at low health), its source's on an ability's hit, the buffs it breaks
			damageTriggers(world, event)
		}
	}),
	defineHook({
		hook: 'afterCast',
		id: 'onCast',
		run(world, { caster, ability, item, charged }) {
			// the caster's passives that react to its casts. What spends a charge does not count to the next one
			if (!item && !charged) castTriggers(world, caster, ability)
			// what breaks on a cast, but what the cast itself put on
			if (caster.alive && caster.buffs.length) breakBuffs(world, caster, 'cast', ability.id)
		}
	}),
	defineHook({
		hook: 'death',
		id: 'onCarrierDeath',
		run(world, { entity }) {
			// what the buffs on the one who dies leave where it falls (Doom's demon), while it still stands there
			if (entity.buffs.length) carrierDied(world, entity)
		}
	}),
	defineHook({
		hook: 'afterDeath',
		id: 'onKill',
		run(world, { entity, killer, attack, carried }) {
			if (killer?.alive && world.areEnemies(killer.owner, entity.owner)) killTriggers(world, killer, entity, attack, carried)
		}
	}),
	...summonHooks,
	...garrisonHooks
]

/** A bounty, to whoever got it */
export const toldBounty = replicateEvent(bountyEvent, 'bounty', ({ entity, player, amount }, view) =>
	player === view.player ? { type: 'bounty', x: entity.pos.x, z: entity.pos.z, amount } : undefined
)
