/**
 * The computer players of a world (`world.computers`): who is seated where, kept in the world so that a save has them
 * and a loaded game seats them again. The seats alone, no brain: a brain seats itself (`BrainDef.seat`, the AI kit's
 * `defineBrain` gives it one), so that the engine's core loads nothing of the computer player's kit
 * (`@v12-engine/engine/ai`) a game does not list
 */
import { defineComponent } from './components'
import type { PlayerId } from './entity'
import { plainParts } from './plain'
import type { World } from './world'
import type { AiOptions } from './ai/options'
import type { Brain, BrainDef } from './ai/brain'
import type { ComputerPlayer, ComputerSystem } from './ai/computer'

/**
 * How a brain is seated at a player (`BrainDef.seat`): the system the seat is, a computer thinking in it. What
 * `defineBrain` and `defineComputer` give a brain, so that the core seats it without knowing how
 *
 * @beta
 */
export type BrainSeat = (world: World, player: PlayerId, options: AiOptions) => ComputerSystem

/**
 * What a seat is asked for (`world.computers.seat(player, request)`): the brain (one of the game's, `defineBrain`, or
 * its id; the first the game lists when left out) and what it is seated with (`AiOptions`)
 *
 * @beta
 */
export interface SeatRequest extends AiOptions {
	/** The brain, or its id (one the game lists in `Rules.brains`): the first the game lists when left out */
	brain?: BrainDef | string
}

/**
 * A seat as a save keeps it (`core.computers`): the brain by id, and the data part of its options
 *
 * @beta
 */
export interface ComputerSeat {
	/** The brain's id. Left out for the first brain the game lists */
	brain?: string
	/** What it was seated with, the data of it (`AiOptions`) */
	options: Record<string, unknown>
}

/**
 * Who the computer plays, by player, with what they were seated with: in the world, so that a save keeps it and a
 * loaded game seats them again by itself (`world.computers`)
 */
export const computerSeats = defineComponent<Record<string, ComputerSeat>>({ id: 'core.computers', default: () => ({}) })

/**
 * What every seat of the world is given where its request says nothing (`world.computers.defaults`): data only, kept in
 * the world so a save has it, and a computer seated after a load gets it too
 */
export const computerDefaults = defineComponent<Record<string, unknown>>({ id: 'core.computerDefaults', default: () => ({}) })

/**
 * The computer players of a world: who is seated, kept in the world and in a save (`core.computers`), so that a game
 * loaded from a save has them back without the game's doing, and how the game reaches a seated brain while it plays
 * (`tell`, `pause`, `get`)
 *
 * @beta
 */
export class Computers {
	/** The seats, by player, in the order they were taken */
	private readonly seats = new Map<PlayerId, ComputerSystem>()

	constructor(private readonly world: World) {}

	/**
	 * Seats the computer at a player, and remembers it: a game loaded from a save of this one has it back, with its memory
	 * (`restore`). `request.brain` is one of the game's (`defineBrain`; one listed in `Rules.brains` is found again by
	 * its id for a load, one that is not is kept by id only, and a load without it warns and leaves the seat empty), or
	 * its id, or left out for the first brain the game lists. Of the rest of the request (`AiOptions`), the data is kept
	 * (numbers, lists, names); a function given in it is dropped from the save, said in the log, and a load has what the
	 * brain's definition gives: a game that wants its function back after a load puts it in the brain it lists in
	 * `Rules.brains`. A player seated already is unseated first. What thinks in it is a `Brain` unless the brain was
	 * made otherwise (`defineComputer`: say which)
	 */
	seat<C extends ComputerPlayer = Brain>(player: PlayerId, request: SeatRequest = {}): ComputerSystem<C> {
		const { brain: asked_, ...asked } = request
		// what the world gives every seat, under what the request says (and over what the map says: `mapAiOptions`)
		const options: AiOptions = { ...this.defaults, ...asked }
		// the seat's brain, else the map's for the player, else its race's (AR3); the game's first where none says
		const brain = asked_ ?? this.brainFor(player)
		const def = typeof brain === 'string' ? this.brain(brain) : brain
		if (typeof brain === 'string' && !def) throw new Error(`No brain is called "${brain}": list it in Rules.brains, or seat the brain itself`)
		if (this.seats.has(player)) this.unseat(player)
		const system = this.seated(player, def, options)
		this.world.addSystem(system)
		this.seats.set(player, system)
		this.world.setState(computerSeats, {
			...this.world.state(computerSeats),
			[player]: { ...(def && { brain: def.id }), options: dataOf(options, this.world, player) }
		})
		return system as ComputerSystem<C>
	}

	/**
	 * What every computer seated from now on is given where its request says nothing (`AiOptions`, data only: a
	 * difficulty, a personality), over what the map says of the player (`MapPlayer.data.ai`): a campaign's difficulty,
	 * set before a mission seats its computers. Kept in the world, so a save has it. Those seated already keep what they
	 * were seated with
	 */
	get defaults(): Readonly<Pick<AiOptions, 'difficulty' | 'personality'>> {
		return this.world.states.has(computerDefaults) ? (this.world.state(computerDefaults) as Pick<AiOptions, 'difficulty' | 'personality'>) : {}
	}

	set defaults(defaults: Pick<AiOptions, 'difficulty' | 'personality'>) {
		this.world.setState(computerDefaults, { ...defaults })
	}

	/** Takes the computer out of a player's seat, and out of what a save remembers. False where none was seated */
	unseat(player: PlayerId): boolean {
		const system = this.seats.get(player)
		if (this.world.states.has(computerSeats) && player in this.world.state(computerSeats)) {
			const { [player]: _gone, ...rest } = this.world.state(computerSeats)
			this.world.setState(computerSeats, rest)
		}
		if (!system) return false
		this.seats.delete(player)
		this.world.removeSystem(system.name)
		system.dispose()
		return true
	}

	/** The seat the computer plays a player from, while it does */
	get(player: PlayerId): ComputerSystem | undefined {
		return this.seats.get(player)
	}

	/** The players the computer plays, in the order they were seated */
	list(): PlayerId[] {
		return [...this.seats.keys()]
	}

	/**
	 * Tells a computer player a word, with data to go with it: what a mission's script says to its brain
	 * (`world.computers.tell(ENEMY, 'raid', { at })`), taken by a rule of the brain's (`when.told`). False where nobody is
	 * seated there, or what is seated takes no words
	 */
	tell(player: PlayerId, word: string, data?: unknown): boolean {
		const computer = this.get(player)?.computer
		if (!computer?.tell) return false
		computer.tell(word, data, this.world.tick)
		return true
	}

	/** Has a computer player sit still until `resume`: kept in a save. False where none is seated, or it cannot be paused */
	pause(player: PlayerId): boolean {
		return this.setPaused(player, true)
	}

	/** Has a paused computer player think again */
	resume(player: PlayerId): boolean {
		return this.setPaused(player, false)
	}

	private setPaused(player: PlayerId, paused: boolean): boolean {
		const computer = this.get(player)?.computer
		if (!computer || !('paused' in computer)) return false
		computer.paused = paused
		return true
	}

	/** The system a player's seat is: the brain's own seat (`BrainDef.seat`), the first brain the game lists where none is named. Throws for a game that lists none */
	private seated(player: PlayerId, def: BrainDef | undefined, options: AiOptions): ComputerSystem {
		const game = this.world.registry.module
		const brain = def ?? game?.brains?.[0]
		if (!brain)
			throw new Error(
				`The game "${game?.id}" gives no computer player to seat at player ${player}: list a brain in Rules.brains (meleeBrain of @v12-engine/engine/ai plays melee), or seat a brain`
			)
		if (!brain.seat) throw new Error(`The brain "${brain.id}" was not made with defineBrain or defineComputer (@v12-engine/engine/ai): it has no seat`)
		return brain.seat(this.world, player, options)
	}

	/**
	 * The brain a player is seated with where the seat names none, by id: the map's for the player (`MapAi.brain`, where
	 * the map gives the player to the computer), else its race's (`GameAi.races[race].brain`), else the game's defaults'
	 * (`GameAi.defaults.brain`). Nothing where none says: the game's first brain
	 */
	private brainFor(player: PlayerId): string | undefined {
		const mapped = this.world.map.player(player)
		const map = mapped?.controller === 'computer' ? (mapped.data?.ai as { brain?: unknown } | undefined) : undefined
		if (map && typeof map === 'object' && typeof map.brain === 'string') return map.brain
		const ai = this.world.registry.module?.ai
		const race = this.world.players.get(player)?.race
		return (race !== undefined ? ai?.races?.[race]?.brain : undefined) ?? ai?.defaults?.brain
	}

	/** A brain by id: one the game lists (`Rules.brains`) */
	brain(id: string): BrainDef | undefined {
		return this.world.registry.module?.brains?.find((brain) => brain.id === id)
	}

	/**
	 * Seats again the computers a save remembers, in a world loaded from it: what `loadWorld` does before the game's
	 * `afterLoad`. One the game seated already is left as it is; one whose brain is not to be found (seated by an object
	 * the game does not list) is left empty, and the log says so
	 */
	restore(): void {
		if (!this.world.states.has(computerSeats)) return
		for (const [id, seat] of Object.entries(this.world.state(computerSeats))) {
			const player = Number(id)
			if (this.seats.has(player)) continue
			const def = seat.brain === undefined ? undefined : this.brain(seat.brain)
			if (seat.brain !== undefined && !def) {
				this.world.log.warn(
					'ai',
					`the save seats the brain "${seat.brain}" at player ${player}, which the game does not list (Rules.brains): the seat is left empty`,
					{
						player,
						brain: seat.brain
					}
				)
				continue
			}
			const system = this.seated(player, def, seat.options as AiOptions)
			this.world.addSystem(system)
			this.seats.set(player, system)
		}
	}
}

/**
 * The data part of a seat's options, for a save: what is plain data is kept as it is, and what is not (a function, or a
 * list with a function in it: `goals`, a flag given as a function in `settings`) is dropped, said in the log
 */
function dataOf(options: AiOptions, world: World, player: PlayerId): Record<string, unknown> {
	const { kept, dropped } = plainParts(options)
	if (dropped.length)
		world.log.debug(
			'ai',
			`the options ${dropped.map((key) => `"${key}"`).join(', ')} of the computer at player ${player} are code, and not kept in a save`,
			{
				player,
				dropped
			}
		)
	return kept as Record<string, unknown>
}
