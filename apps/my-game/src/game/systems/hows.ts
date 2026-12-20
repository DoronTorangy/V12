import { defineComponent, defineHook, directing, type Entity, type World } from '@v12-engine/engine'
import hows from '../hows.json'

/*
 * How a thing died, for the screen (`docs/fx/destruction.md`, `book-two.md` §5 "Building deaths"): a building burnt
 * crumbles with fire and embers, one crushed comes down in rubble, one drowned sinks. A mission that kills by its own
 * hand says how (`killAs`); a cinematic's `kill` (the engine's director, as the cinematic plays on the player's screen)
 * takes the kind its beats give that unit (`src/game/hows.json`, written by `scripts/cinematics.mjs`)
 */

/** How a unit is to die, set by the hand that kills it */
export const killedAs = defineComponent<string>({ id: 'warden.killedAs' })

/** The kinds of death the cinematics give their units: by cinematic, by the unit's name on the map */
const HOWS = hows as Record<string, Record<string, string>>

/** Kills a unit by the rules' own hand, with how it died (and why, a word of the game's): its death looks so on every screen */
export function killAs(world: World, entity: Entity, how: string, reason?: string): void {
	if (!entity.alive) return
	entity.set(killedAs, how)
	world.kill(entity, undefined, false, reason)
}

/** A death's kind: the hand's that killed it, or the cinematic's playing as it died */
export const howOfDeath = defineHook({
	hook: 'death',
	id: 'warden.howOfDeath',
	run(world, death) {
		const set = death.entity.get(killedAs)
		if (set) {
			death.how = set
			return
		}
		if (death.reason !== 'killed') return
		const name = world.nameOf(death.entity)
		if (!name) return
		for (const playing of Object.values(world.state(directing))) {
			const how = HOWS[playing]?.[name]
			if (how) death.how = how
		}
	}
})
