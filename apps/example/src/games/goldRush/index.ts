import { bounty as bountyEvent } from '@v12-engine/engine'
import { defineHook, defineListener, type ModDef, earn, HEROES, type HeroesPack, heroShutdown, hotMod, type System, heroesPack } from '@v12-engine/engine'

/**
 * Gold Rush: melee with more of everything. A mod, not a game: it knows melee only by the ids of what is in it,
 * and changes it through the builder. Put together with melee by whoever starts a game (`composeGame`).
 *
 * What it changes:
 * - rules: a bigger army, one more hero, and a hero's streak ended pays double
 * - unit types: cheaper workers, richer gold mines
 * - a hook in place of the engine's: kills pay double bounty
 * - a system of its own: every town hall brings in a little gold by itself
 */
export const goldRush: ModDef = {
	id: 'goldRush',
	name: 'Gold Rush',
	version: '1.0.0',
	requires: ['melee@^1'],
	apply(game) {
		game.settings({ supply: { max: 150 } })
		// one more hero: a rule of melee's heroes pack
		game.packs.override(HEROES, (pack) => heroesPack({ ...(pack as HeroesPack).options, maxHeroes: 4 }))
		// a hero's streak ended pays twice (`heroShutdown`: what the heroes pack paid, paid again)
		game.listeners.add(
			defineListener({
				id: 'goldRush.shutdown',
				event: heroShutdown,
				run(world, { player, gold }) {
					const { currency } = world.registry
					if (player !== undefined && currency && gold > 0) earn(world.player(player).resources, currency, gold)
				}
			})
		)
		game.units.override('peasant', (def) => ({ ...def, cost: { ...def.cost, gold: 50 } }))
		game.units.override('acolyte', (def) => ({ ...def, cost: { ...def.cost, gold: 50 } }))
		game.units.override('goldmine', (def) => ({ ...def, resource: { ...def.resource!, amount: def.resource!.amount * 2 } }))
		// in the place of the engine's bounty, which has the same id
		game.hooks.add(
			defineHook({
				hook: 'death',
				id: 'bounty',
				run(world, { entity, killer }) {
					const { bounty } = entity.def
					const { currency } = world.registry
					if (!bounty || !currency || !killer || !world.areEnemies(killer.owner, entity.owner)) return
					const amount = world.rng.int(bounty[0], bounty[1]) * 2
					earn(world.player(killer.owner).resources, currency, amount)
					world.events.emit(bountyEvent, { entity, player: killer.owner, amount })
				}
			})
		)
		game.addSystem(goldTrickle)
	}
}

/** Gold that comes in by itself: 5 for every town hall, keep or castle a player has, every ten seconds */
const goldTrickle: System = {
	name: 'goldRush.trickle',
	phase: 'resolve',
	every: 300,
	update(world) {
		for (const player of world.players.values()) {
			let halls = 0
			for (const entity of world.index.ownedBy(player.id)) if (entity.operational && HALLS.has(entity.def.id)) halls++
			if (halls) earn(player.resources, 'gold', 5 * halls)
		}
	}
}

const HALLS = new Set(['townhall', 'keep', 'castle', 'gravehold', 'hallOfBones', 'duskCitadel'])

// saved while it runs in the dev server: every game of the page played with it takes the new version (hot reload)
if (import.meta.hot) import.meta.hot.accept((module) => hotMod(import.meta.hot, goldRush, module?.goldRush))
