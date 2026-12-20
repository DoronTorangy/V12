import { gameOver, objectiveChanged as objectiveChangedEvent } from '#engine/engineEvents'
import { defineComponent } from './components'
import type { PlayerId } from './entity'
import { type Message, type MessageRef, toMessage } from './messages'
import type { System } from './registry'
import { defeat } from './systems/victory'
import type { World } from './world'
import { replicateEvent } from './replication'

/**
 * What a player is set to do, in a mission: survive ten waves, keep the hero alive, build a frost tower
 *
 * @beta
 */
export interface ObjectiveDef {
	/** Shared by every game, like other ids: give it a prefix of the game's (`'td.hold'`) */
	id: string
	/** What it says, in the words of the game: a message key, with params where it shows numbers */
	text: MessageRef
	/** Whether the mission needs it: all of them done is a victory, one failed a defeat. True when left out */
	required?: boolean
	/** More about it, in the words of the game: shown under it when the player opens it in the quest panel (campaign plan CP5) */
	detail?: MessageRef
}

/**
 * Typed help for writing one
 *
 * @public
 */
export const defineObjective = (def: ObjectiveDef): ObjectiveDef => def

/**
 * Where an objective stands: `open` while it can still be met, `done` once met, `failed` once it can no longer be
 *
 * @beta
 */
export type ObjectiveStatus = 'open' | 'done' | 'failed'

/**
 * An objective of a player, as it stands. Plain data: it is kept in the player's state, and sent to their screen
 *
 * @beta
 */
export interface ObjectiveState {
	/** The objective's id (`ObjectiveDef.id`), unique among one player's objectives */
	id: string
	/** What it says, as a message with its params resolved (`ObjectiveDef.text` plus params given to `Objectives.add`) */
	text: Message
	/** Whether the mission needs it (`ObjectiveDef.required`, true when left out): all required done is a victory, one required failed a defeat */
	required: boolean
	/** Where it stands now: open, done or failed */
	status: ObjectiveStatus
	/** How far along it is, for the ones that count: 3 of 10 waves */
	progress?: { value: number; max: number }
	/** Why it failed, for a failed one that says */
	reason?: Message
	/** More about it (`ObjectiveDef.detail`) */
	detail?: Message
}

/** A player's objectives, in the order they were given */
export const objectives = defineComponent<ObjectiveState[]>({ id: 'core.objectives', default: () => [] })

/**
 * The objectives of the players of a world. What changes in them is the engine's `objectiveChanged` event, which
 * the player is shown, and which a game's listeners and sequences can wait for
 *
 * @beta
 */
export class Objectives {
	constructor(private readonly world: World) {}

	/** Gives a player an objective, open. Its words' params and its progress can be given with it */
	add(player: PlayerId, def: ObjectiveDef, options: { params?: Message['params']; progress?: { value: number; max: number } } = {}): ObjectiveState {
		const list = this.of(player) as ObjectiveState[]
		if (list.some((objective) => objective.id === def.id)) throw new Error(`Player ${player} has the objective "${def.id}" already`)
		const text = toMessage(def.text)
		const objective: ObjectiveState = {
			id: def.id,
			text: options.params ? { key: text.key, params: { ...text.params, ...options.params } } : text,
			required: def.required ?? true,
			status: 'open',
			progress: options.progress && { ...options.progress },
			...(def.detail !== undefined && { detail: toMessage(def.detail) })
		}
		list.push(objective)
		this.changed(player, objective, undefined)
		return objective
	}

	/** Done. Only an open one can be */
	complete(player: PlayerId, id: string): void {
		this.settle(player, id, 'done')
	}

	/** Failed, and why when that is worth saying. Only an open one can be */
	fail(player: PlayerId, id: string, reason?: MessageRef): void {
		this.settle(player, id, 'failed', reason === undefined ? undefined : toMessage(reason))
	}

	/** How far along an open one is. Its words' params can change with it: "wave 3 of 10" */
	progress(player: PlayerId, id: string, value: number, options: { max?: number; params?: Message['params'] } = {}): void {
		const objective = this.get(player, id)
		if (objective.status !== 'open') return
		const max = options.max ?? objective.progress?.max ?? 1
		if (objective.progress?.value === value && objective.progress.max === max && !options.params) return
		objective.progress = { value, max }
		if (options.params) objective.text = { key: objective.text.key, params: { ...objective.text.params, ...options.params } }
		this.changed(player, objective, 'open')
	}

	/** A player's objectives, in the order they were given */
	of(player: PlayerId): readonly ObjectiveState[] {
		return this.world.player(player).state(objectives)
	}

	/** The player's objective of this id; throws when the player has none */
	get(player: PlayerId, id: string): ObjectiveState {
		const objective = this.of(player).find((candidate) => candidate.id === id)
		if (!objective) throw new Error(`Player ${player} has no objective "${id}"`)
		return objective
	}

	/** Whether a player has the objective, open or not */
	has(player: PlayerId, id: string): boolean {
		return this.of(player).some((objective) => objective.id === id)
	}

	private settle(player: PlayerId, id: string, status: 'done' | 'failed', reason?: Message): void {
		const objective = this.get(player, id)
		if (objective.status !== 'open') return
		objective.status = status
		if (reason) objective.reason = reason
		this.changed(player, objective, 'open')
	}

	private changed(player: PlayerId, objective: ObjectiveState, was: ObjectiveStatus | undefined): void {
		this.world.events.emit(objectiveChangedEvent, { player, objective, was })
	}
}

/**
 * The rule of a mission: a player who failed an objective the mission needs is out, and a player who did all of
 * them wins, for their team. Like a melee game, a team whose players are all out loses, and the last team standing
 * wins. A game uses it as its `victory`
 *
 * @public
 */
export const objectiveVictory: System = {
	name: 'victory',
	phase: 'cleanup',
	update(world) {
		if (world.winner !== null) return
		for (const player of world.players.values()) {
			if (player.neutral || player.defeated) continue
			const required = world.objectives.of(player.id).filter((objective) => objective.required)
			if (required.some((objective) => objective.status === 'failed')) defeat(world, player.id)
			else if (required.length && required.every((objective) => objective.status === 'done')) return win(world, player.team)
		}
		// the last team with anyone still in it
		const standing = new Set<number>()
		for (const player of world.players.values()) if (!player.neutral && !player.defeated) standing.add(player.team)
		if (standing.size === 1) win(world, [...standing][0])
	}
}

function win(world: World, team: number): void {
	world.winner = team
	world.events.emit(gameOver, { winner: team })
}

/** An objective changed, to whose it is */
export const toldObjective = replicateEvent(objectiveChangedEvent, 'objective', ({ player, objective, was }, view) =>
	player === view.player ? { type: 'objective', objective: structuredClone(objective), was } : undefined
)
