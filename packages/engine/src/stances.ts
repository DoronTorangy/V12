import { defineCommand } from './commands'
import type { GamePack } from './packs/pack'
import { defineComponent } from './components'
import { edgeDistance, type Entity, type PlayerId, fighting } from './entity'
import { ids, string } from './fields'
import { defineHook } from './hooks'
import { disengage, STRUCTURE_REACH, SWING_SLACK } from './systems/combat'
import { rangeAgainst } from './attacks'
import type { World } from './world'

/*
 * Stances (master plan FI1): how a unit with nothing to do takes to the enemies around it. Aggressive attacks what
 * comes into sight and chases it; defensive fires at what comes within its reach and stays where it stands; hold fire
 * fires back and no more; no attack ignores everyone. A pack a game turns on (`stancesPack`): a component on the unit
 * (`stance`), a command the player sends (`stanceCommand`), and the engine's own acquisition read through the
 * `canAttack` and `idle` hooks, so that nothing of the engine names a stance. An attack order is the player's word:
 * it goes through whatever the stance
 */

/**
 * A stance: how a unit without orders takes to the enemies around it
 *
 * @beta
 */
export interface StanceDef {
	/** The stance's id, which the stance command and `UnitTypeDef.stance` name it by */
	id: string
	/** The stance's name shown on the HUD */
	name: string
	/** What the stance does, for its tooltip */
	description?: string
	/** The key on the command card, for the HUD's buttons (`stanceButtons` of the client) */
	hotkey?: string
	/** What it attacks of its own accord: anything in its acquisition range, only what its attack reaches, or nothing */
	acquire: 'any' | 'near' | 'none'
	/** Whether it chases what it fights past the reach of its attack */
	pursue: boolean
	/** Whether it fights back whoever hits it, for a stance that acquires nothing */
	fireBack: boolean
	/** Where it goes once a fight is over: back where it stood, or nowhere */
	returnTo: 'post' | 'none'
}

/**
 * The four stances every RTS has: aggressive (the engine's own way, when no stance is set), defensive, hold fire and no
 * attack. A game gives `stancesPack` its own list in their place, or adds to these
 *
 * @beta
 */
export const STANCES: readonly StanceDef[] = [
	{
		id: 'aggressive',
		name: 'Aggressive',
		description: 'Attacks what comes into sight, and chases it',
		hotkey: 'G',
		acquire: 'any',
		pursue: true,
		fireBack: true,
		returnTo: 'post'
	},
	{
		id: 'defensive',
		name: 'Defensive',
		description: 'Fires at what comes within reach, and stays where it stands',
		hotkey: 'V',
		acquire: 'near',
		pursue: false,
		fireBack: true,
		returnTo: 'post'
	},
	{
		id: 'holdFire',
		name: 'Hold fire',
		description: 'Fires back at whoever hits it, and no more',
		hotkey: 'X',
		acquire: 'none',
		pursue: false,
		fireBack: true,
		returnTo: 'post'
	},
	{
		id: 'noAttack',
		name: 'No attack',
		description: 'Ignores everyone until told otherwise',
		hotkey: 'Z',
		acquire: 'none',
		pursue: false,
		fireBack: false,
		returnTo: 'none'
	}
]

/**
 * The stance of a unit that was given none: the engine's own way
 *
 * @beta
 */
export const DEFAULT_STANCE = 'aggressive'

/**
 * The stance a unit is in, by its id; absent for one in the default stance. Told to its owner, so that the HUD shows it
 *
 * @beta
 */
export const stance = defineComponent<string>({ id: 'core.stance', replicate: 'owner' })

/**
 * The stance of a unit, as a definition: the one its component names, else the default (the first of `stances` with
 * the default's id, else the first of them)
 *
 * @beta
 */
export function stanceOf(entity: Entity, stances: readonly StanceDef[] = STANCES): StanceDef {
	const id = entity.get(stance) ?? DEFAULT_STANCE
	return stances.find((def) => def.id === id) ?? stances.find((def) => def.id === DEFAULT_STANCE) ?? stances[0]
}

/**
 * Puts units of the player's in a stance (`{ entities, stance }`). Units of another's, and ids of nothing, are left
 * out. A stance the game has not got is kept as a word and behaves as the default: the hooks know the game's list
 *
 * @beta
 */
export const stanceCommand = defineCommand('stance', { entities: ids, stance: string }, (world, player, command) => {
	const id = command.stance
	for (const entity of owned(world, player, command.entities)) {
		const was = entity.get(stance)
		if (id === DEFAULT_STANCE) entity.remove(stance)
		else entity.set(stance, id)
		// a unit told to stand down lets go of whatever it was chasing: the hooks say whether it may go for it again
		if (was !== id && entity.get(fighting)) {
			entity.get(fighting)!.autoTarget = 0
			entity.get(fighting)!.lastAttacker = 0
			disengage(world, entity)
		}
	}
})

/** The units of the player's among the ids, alive */
function owned(world: World, player: PlayerId, entities: readonly number[]): Entity[] {
	const out: Entity[] = []
	for (const id of entities) {
		const entity = world.get(id)
		if (entity?.alive && entity.owner === player) out.push(entity)
	}
	return out
}

/**
 * What a game turns stances on with (`stancesPack`)
 *
 * @beta
 */
export interface StancesOptions {
	/** The stances of this game, in the order the HUD shows them: the usual four (`STANCES`) when left out */
	stances?: readonly StanceDef[]
}

/**
 * A game whose units have stances: the component, the command, and the engine's acquisition read through hooks. In
 * the default stance nothing changes. Defensive units fire at what their attack reaches and let go of what steps out
 * of it, returning to where they stood (the engine's own way home); hold fire fires back at the last to hit it; no
 * attack leaves everyone alone. A unit given an attack order fights whatever its stance
 *
 * @beta
 */
export function stancesPack(options: StancesOptions = {}): GamePack {
	const stances = options.stances ?? STANCES
	if (!stances.length) throw new Error('stancesPack: a game needs a stance at least')

	/** Whether a unit of its own accord may go for a target, as its stance says */
	const canAttackHook = defineHook({
		hook: 'canAttack',
		id: 'core.stances.canAttack',
		run(world, event) {
			if (event.cancelled || event.ordered) return
			const { attacker, target } = event
			const def = stanceOf(attacker, stances)
			if (def.acquire === 'any' && def.pursue) return
			const combat = attacker.get(fighting)
			const engaged = !!combat && (combat.autoTarget === target.id || combat.lastAttacker === target.id)
			if (def.acquire === 'none') {
				event.cancelled = !(def.fireBack && engaged)
				return
			}
			// only what its attack reaches from where it stands: where the engine would chase, it lets go (the same reach
			// `engage` goes by: a structure's edge a little farther, a swing already begun a little more)
			if (def.acquire === 'near' || (!def.pursue && engaged)) {
				const swinging = !!combat && combat.swing > 0 && combat.swingTarget === target.id
				const reach = rangeAgainst(world, attacker, target) + (target.isStructure ? STRUCTURE_REACH : 0) + (swinging ? SWING_SLACK : 0)
				if (edgeDistance(attacker, target) > reach) event.cancelled = true
			}
		}
	})

	/** A unit that returns nowhere after a fight: it forgets where it stood as the fight ends */
	const idleHook = defineHook({
		hook: 'idle',
		id: 'core.stances.idle',
		run(_world, event) {
			const { entity } = event
			const combat = entity.get(fighting)
			if (!combat?.guard || combat.autoTarget) return
			if (stanceOf(entity, stances).returnTo === 'none') combat.guard = null
		}
	})

	return {
		id: 'stances',
		options,
		components: [stance],
		commands: [stanceCommand],
		hooks: [canAttackHook, idleHook]
	}
}
