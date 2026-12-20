import type { AiOptions } from './ai/options'
import type { AiStats } from './ai/report'
import type { BrainDef } from './ai/brain'
import type { PlayerId } from './entity'
import { createWorldFromMap, type Rules } from './game'
import { type GameMap, MAP_CREEPS } from './map'
import type { World } from './world'

/*
 * Many games at once, for balance (S43): games of a game played at full speed by the computer, from seeds, each
 * ending in plain data (who won, how long it took, what the game asked to count). The same seed gives the same game.
 * In this thread (`simulate(simulation, …)`), or in worker threads, each of which imports the game itself from a file
 * (`simulate(url, { workers })`): a game's rules are functions, which cannot be sent to another thread.
 */

/**
 * What a value counted at the end of a game may be: plain data, which comes back from a worker as it went
 *
 * @beta
 */
export type Counted = number | string | boolean | null

/**
 * A game to play many times (`simulate`): the rules, the map, who the computer plays and how, and what to count
 *
 * @public
 */
export interface Simulation {
	/** The game module's rules each simulated game is played with */
	rules: Rules
	/** The map each simulated game is made from */
	map: GameMap
	/**
	 * The players the computer plays: every player of the map with a start, the creeps apart, when left out. One left
	 * out is the game's own (`start`) to move, or stands
	 */
	computers?: PlayerId[]
	/**
	 * The brain each player is played by, or its id (one the game lists in `Rules.brains`, or the engine's
	 * `core.melee`): two brains against each other, for a balance run. A player not named here is played by the first
	 * brain the game lists
	 */
	brains?: Record<number, BrainDef | string>
	/**
	 * How hard each player's computer plays, by name (`'hard'`): under what `ai` gives. The seat's own when left out
	 */
	difficulties?: Record<number, string>
	/** How the computer plays a player, over what it is given (`enemyBases`: where the others start) */
	ai?: (player: PlayerId, world: World) => Partial<AiOptions>
	/** What the game does once a world is made, before the first tick: units of its own, a rule turned on */
	onStart?: (world: World) => void
	/** Seconds of the game at most: twenty minutes when left out */
	seconds?: number
	/** Whether the game is over before that: once there is a winner, when left out */
	until?: (world: World) => boolean
	/** What to count at the end of each game, by name: units alive, gold gathered, the hour */
	measure?: (world: World) => Record<string, Counted>
}

/**
 * How a computer player played one game, beside who won (`SimulatedGame.computers`): the numbers that say whether a
 * brain plays well, not only whether it won (`AiStats`, the brain's own counts, by the minute where it says so)
 *
 * @beta
 */
export interface ComputerMeasures {
	/** The brain that played the seat, by id: none for the first the game lists, seated by none named */
	brain?: string
	/** The team the seat played for */
	team: number
	/** Whether its team won: false for a draw too */
	won: boolean
	/** Commands sent a minute of the game */
	commandsAMinute: number
	/** Seconds its fighters stood idle, summed over the fighters */
	idleArmySeconds: number
	/** Orders sent to a unit again for the same thing within a few seconds */
	churn: number
	/** Seconds its building waited on money */
	blockedOnMoney: number
	/** Commands the game refused */
	refused: number
	/** Commands held back past what a think may send */
	held: number
}

/**
 * How one game ended
 *
 * @beta
 */
export interface SimulatedGame {
	/** The seed the game was played with */
	seed: number
	/** The winning team, or null for none in the time given */
	winner: number | null
	/** Seconds of the game it lasted, and ticks */
	seconds: number
	/** How many ticks the game lasted */
	ticks: number
	/** Why it stopped on an error of its rules, where it did (`World.failure`) */
	failed?: string
	/** What `measure` counted */
	measured: Record<string, Counted>
	/** How each computer player played, by player: commands a minute, idle army seconds, churn, seconds blocked on money, commands refused */
	computers: Record<string, ComputerMeasures>
	/** Milliseconds it took to play here */
	took: number
}

/** A simulation, as a module that a worker imports gives it: as it is written, for its type *
 * @beta
 */

/** Plays one game of a simulation from a seed, in this thread *
 * @beta
 */
export async function playGame(simulation: Simulation, seed: number): Promise<SimulatedGame> {
	const began = performance.now()
	const { rules: game, map } = simulation
	const world = await createWorldFromMap({ map: structuredClone(map), rules: game, seed, onError: 'end' })
	try {
		const starts = map.players.filter((player) => player.start && player.id !== MAP_CREEPS)
		const computers = simulation.computers ?? starts.map((player) => player.id)
		simulation.onStart?.(world)
		for (const player of computers) {
			const enemyBases = starts.filter((other) => other.id !== player && world.areEnemies(player, other.id)).map((other) => other.start!)
			const named = simulation.brains?.[player]
			const brain = typeof named === 'string' ? world.computers.brain(named) : named
			if (typeof named === 'string' && !brain)
				throw new Error(`No brain is called "${named}": list it in Rules.brains, or give the brain itself`)
			const difficulty = simulation.difficulties?.[player]
			const options: AiOptions = { enemyBases, ...(difficulty !== undefined && { difficulty }), ...simulation.ai?.(player, world) }
			world.computers.seat(player, { ...options, brain })
		}
		const until = simulation.until ?? ((done: World) => done.winner !== null)
		const ticks = Math.ceil((simulation.seconds ?? 1200) * world.tickRate)
		let tick = 0
		while (tick < ticks && !world.failure && !until(world)) {
			world.step()
			tick++
		}
		const seconds = tick / world.tickRate
		const measures: Record<string, ComputerMeasures> = {}
		for (const player of computers) {
			const computer = world.computers.get(player)?.computer as { stats?: AiStats; def?: { id: string } } | undefined
			const stats = computer?.stats
			if (!stats) continue
			const team = world.players.get(player)?.team ?? player
			measures[player] = {
				...(computer?.def?.id !== undefined && { brain: computer.def.id }),
				team,
				won: world.winner !== null && world.winner === team,
				commandsAMinute: seconds > 0 ? (stats.commands / seconds) * 60 : 0,
				idleArmySeconds: stats.idleArmySeconds,
				churn: stats.churn,
				blockedOnMoney: stats.blockedOnMoney,
				refused: stats.refused,
				held: stats.held
			}
		}
		return {
			seed,
			winner: world.winner,
			seconds,
			ticks: tick,
			...(world.failure && { failed: world.failure.message }),
			measured: simulation.measure?.(world) ?? {},
			computers: measures,
			took: performance.now() - began
		}
	} finally {
		world.dispose()
	}
}

/**
 * How a brain did over some games (`winRates`): by seat, so a brain that played both sides of a game counts twice
 *
 * @beta
 */
export interface BrainResults {
	/** Seats it played */
	games: number
	/** Seats whose team won */
	wins: number
	/** Seats whose team another team beat */
	losses: number
	/** Seats of games with no winner in the time given */
	draws: number
	/** Wins over seats played */
	rate: number
	/** Wins over games decided either way: draws left out */
	decided: number
}

/**
 * The win rate of each brain over games of `simulate`, by brain id (`ComputerMeasures.brain`): what a balance run of two
 * brains reads. A seat that named no brain is left out
 *
 *     const games = await simulate({ ...duel, brains: { 1: meleeBrain, 2: myBrain } }, { seeds })
 *     winRates(games) // { 'core.melee': { rate: 0.4, … }, 'mygame.brain': { rate: 0.55, … } }
 *
 * @beta
 */
export function winRates(games: readonly SimulatedGame[]): Record<string, BrainResults> {
	const results: Record<string, BrainResults> = {}
	for (const game of games)
		for (const measures of Object.values(game.computers)) {
			if (measures.brain === undefined) continue
			const result = (results[measures.brain] ??= { games: 0, wins: 0, losses: 0, draws: 0, rate: 0, decided: 0 })
			result.games++
			if (measures.won) result.wins++
			else if (game.winner === null) result.draws++
			else result.losses++
		}
	for (const result of Object.values(results)) {
		result.rate = result.games ? result.wins / result.games : 0
		result.decided = result.wins + result.losses ? result.wins / (result.wins + result.losses) : 0
	}
	return results
}

/**
 * How `simulate` plays its games
 *
 * @beta
 */
export interface SimulateOptions {
	/** The seeds to play from, a game each */
	seeds: number[]
	/**
	 * Worker threads to play them in at once, where the simulation is given as a file: as many as the machine has
	 * cores less one, when left out. In this thread, one after the other, for a simulation given as it is
	 */
	workers?: number
	/** Told of each game as it ends, in the order they end */
	onGame?: (game: SimulatedGame) => void
}

/**
 * Plays games of a simulation, one from each seed, and gives what each ended in, in the order of the seeds. Given as
 * it is, they are played in this thread. Given as the address of a file (a module whose `default`, or `simulation`, is
 * one: a `Simulation`), each worker thread imports it and plays its share: in Node, from the built packages (a
 * worker loads JavaScript, not the TypeScript of this repository)
 *
 * @public
 */
export async function simulate(simulation: Simulation | string | URL, options: SimulateOptions): Promise<SimulatedGame[]> {
	if (typeof simulation !== 'string' && !(simulation instanceof URL)) {
		const games: SimulatedGame[] = []
		for (const seed of options.seeds) {
			const game = await playGame(simulation, seed)
			options.onGame?.(game)
			games.push(game)
		}
		return games
	}
	const { Worker } = await import('node:worker_threads')
	const { availableParallelism } = await import('node:os')
	const module = String(simulation)
	const count = Math.max(1, Math.min(options.workers ?? availableParallelism() - 1, options.seeds.length))
	// the worker's file sits next to this one in the build: named so, a bundler leaves the address alone
	const file = 'simulate-worker.js'
	const script = new URL(file, import.meta.url)
	const results = new Map<number, SimulatedGame>()
	const queue = [...options.seeds]
	await Promise.all(
		Array.from(
			{ length: count },
			() =>
				new Promise<void>((resolve, reject) => {
					const worker = new Worker(script)
					const next = () => {
						const seed = queue.shift()
						if (seed === undefined) {
							void worker.terminate()
							return resolve()
						}
						worker.postMessage({ module, seed })
					}
					worker.on('message', (message: { game?: SimulatedGame; error?: string }) => {
						if (message.error !== undefined) {
							void worker.terminate()
							return reject(new Error(message.error))
						}
						results.set(message.game!.seed, message.game!)
						options.onGame?.(message.game!)
						next()
					})
					worker.on('error', reject)
					next()
				})
		)
	)
	return options.seeds.map((seed) => results.get(seed)!)
}
