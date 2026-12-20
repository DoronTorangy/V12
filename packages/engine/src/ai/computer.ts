import { defineComponent } from '#engine/components'
import { listKitComponents } from '#engine/coreComponents'
import type { PlayerId } from '#engine/entity'
import type { System } from '#engine/registry'
import { LocalSession } from '#engine/session/local'
import { invalidateStats } from '#engine/stats'
import type { HookDef } from '#engine/hooks'
import type { World } from '#engine/world'
import { MISSION_RULES, type RulesWatcher } from '#engine/missionRules'
import { evaluate } from './rules'
import type { AiOptions } from './options'
import { Brain, type BrainContext, type BrainDef, createBrain } from './brain'
import type { ThinkBudgetOptions } from './budget'
import { emptyTeam, type TeamBoard } from './team'
import { type AiProfile, resolveProfile } from './profiles'
import { type AiSettings, resolveSettings } from './settings'

/*
 * The seat of a computer player (AI plan, A1): the one place the kit touches the world. A computer player is a player:
 * it gets a session of its own at the world (`LocalSession`: what that player sees, under their fog, and nothing else)
 * and plays by sending commands through it, as a mouse does. `createComputerSystem` makes the system that asks it to
 * think once in a while, each seat at another tick, so that twelve computers do not all think at once; it also times
 * the thinks, for the report. `world.computers` is who is seated: it keeps each seat in the world (`core.computers`,
 * kept in a save, so that a loaded game has its computers back by itself), and is how the game reaches a seated brain
 * (`tell`, `pause`, `get`). A seat with no brain named gets the first brain the game lists (`Rules.brains`). It names no brain of its own: the engine's (`meleeBrain`) are
 * `@v12-engine/engine/ai`'s, and a game that does not list one carries none of them. Nothing else in `ai/` imports the
 * world (a test asserts it): a brain that had the world could see through the fog
 */

/**
 * A computer player: whatever plays a seat of a world from what it sees, through commands as a player does. The
 * engine's own is a `Brain` of modules (`defineBrain`), the melee player among them; a game gives its own in code
 * (`defineComputer`, listed in `Rules.brains`). `think` is asked about once a second (`createComputerSystem`); `save` and `restore` keep what
 * it remembers through a save
 *
 * @beta
 */
export interface ComputerPlayer {
	/** Runs one think: looks at the world and sends commands as a player does */
	think(): void
	/** Gives what it remembers as plain data for a save; when left out it remembers nothing */
	save?(): unknown
	/** Takes back what `save` gave, from a saved game */
	restore?(memory: unknown): void
	/** What it is thinking, as plain data: what the debug tools show of the player it plays (its goal, its scores) */
	inspect?(): unknown
	/** Whether a think is under way across ticks (a brain's budget): it is asked to think on at the next tick */
	readonly busy?: boolean
	/** Whether it sits still (`world.computers.pause`). A player without the field cannot be paused */
	paused?: boolean
	/** Takes in a word from the game (`world.computers.tell`), with the tick it is told at */
	tell?(word: string, data: unknown, tick: number): void
	/** Lets go of what it holds outside its seat, once unseated */
	dispose?(): void
}

/**
 * Milliseconds a computer player's thinks took: for the report and the stats panel, never for a decision
 *
 * @beta
 */
export interface ComputerTiming {
	/** The last think, all its ticks where it was sliced */
	last: number
	/** Averaged over its thinks */
	average: number
	/** The longest think there was */
	longest: number
	/** Ticks the last think took: 1, unless the brain's budget sliced it over ticks */
	ticks?: number
	/** By module, averaged, while the world profiles (`Scheduler.profiling`): a brain's */
	modules?: Record<string, number>
	/** By module, the most one pass of it took, always: a brain's. What `ThinkBudgetOptions.warnAfterMs` is measured against */
	longestByModule?: Record<string, number>
	/** Of a think, what taking the picture of the game took (the seat's `snapshot()`), averaged, while the world profiles: a brain's */
	snapshot?: number
	/** Of a think, what reading the picture into the view took (`AiView`), averaged, while the world profiles: a brain's */
	view?: number
	/** Of a think, what bringing the brain's knowledge up to date took, averaged, while the world profiles: a brain's */
	knowledge?: number
}

/**
 * The system a computer player plays from: it is asked to think about once a second (`every`, in seconds), each seat
 * at another tick of it, to spread the work; it is named for its seat (`ai-<player>`), which a save keeps what it
 * remembers by
 *
 * @beta
 */
export interface ComputerSystem<C extends ComputerPlayer = ComputerPlayer> extends System {
	/** The computer player this system runs */
	readonly computer: C
	/** The player it plays */
	readonly player: PlayerId
	/** The seat it plays through */
	readonly session: LocalSession
	/** Milliseconds its thinks took: the last, an average, the longest, and by module while the world profiles */
	timing(): ComputerTiming
	/** Lets go of its seat: the session's listeners, what the computer player holds. The world stays */
	dispose(): void
}

/**
 * What a save keeps of a computer's seat (`ComputerSystem.save`): the number of the last command it sent, and what the
 * computer player remembers (`ComputerPlayer.save`), when it does
 *
 * @internal
 */
export interface ComputerSave {
	/** The number of the last command the seat sent */
	sent: number
	/** What the computer player remembers (`ComputerPlayer.save`), when it keeps anything */
	memory?: unknown
}

/**
 * How a seat asks its computer player to think (`createComputerSystem`)
 *
 * @beta
 */
export interface ComputerSeatOptions {
	/** Seconds between thinks: 1 when left out */
	every?: number
	/**
	 * How much of a think one tick may do (`ThinkBudgetOptions`: modules a tick, units looked at a tick as the modules say,
	 * the milliseconds a module is warned over), or the modules a tick as a number: a think with more goes on at the next
	 * tick, over the same picture. Everything in one tick when left out
	 */
	budget?: number | ThinkBudgetOptions
	/** The tick in each round the seat thinks at: seven times the player's id when left out, so that seats think at different moments */
	offset?: number
	/**
	 * What the seat's picture of the game carries: `lean`, what a computer reads (the entities, the players, the items, the
	 * deaths, damage, pings, chat and the game's own events) and none of what a screen needs (projectiles, missiles,
	 * corpses, reveals, the effects and the rest of the events), which is cheaper to take and to hear; `full`, everything a
	 * player's seat gets. `full` when left out here; a brain's seat is `lean` unless its definition says otherwise
	 * (`BrainDef.snapshot`)
	 */
	snapshot?: 'lean' | 'full'
	/**
	 * Whether the seat sees everything, as an observer does (`LocalSession`'s `observer`): the one way a computer sees
	 * through the fog, for a profile with `vision: 'all'` (insane). Its own seat's sight when left out
	 */
	observer?: boolean
	/**
	 * How well the seat plays (`AiProfile`): its `handicap` (what its workers bring in, the health of what it has, the
	 * damage it deals, how long what it makes takes, made more or less through hooks that go with the seat) and `vision: 'all'` (it sees everything, as `observer`). A brain's seat and a game's
	 * own computer (`defineComputer`) are both given the profile of their difficulty
	 */
	profile?: AiProfile
	/** Called as the seat is taken away (`dispose`): to undo what seating did outside the computer (a hook added) */
	onDispose?: () => void
}

/**
 * The hooks a profile's handicap (`AiProfile.handicap`) is given to the world by, for one player: what its workers bring
 * in (`beforeDeposit`), the health of what it has (`stats`), the damage it deals (`beforeDamage`), how long what it
 * makes takes (`beforeProduce`). None for a handicap of 1, or none given. Ids `core.ai.handicap.<player>` and
 * `core.ai.handicap.<what>.<player>`
 */
function handicapHooks(player: PlayerId, handicap: AiProfile['handicap']): HookDef[] {
	const hooks: HookDef[] = []
	const { income, health, damage, buildTime } = handicap ?? {}
	if (income !== undefined && income !== 1)
		hooks.push({
			id: `core.ai.handicap.${player}`,
			hook: 'beforeDeposit',
			run: (_world, event) => {
				if (event.player === player) event.amount = Math.round(event.amount * income)
			}
		})
	if (health !== undefined && health !== 1)
		hooks.push({
			id: `core.ai.handicap.health.${player}`,
			hook: 'stats',
			run: (_world, event) => {
				if (event.entity.owner === player) event.add({ percent: { health: health - 1 } })
			}
		})
	if (damage !== undefined && damage !== 1)
		hooks.push({
			id: `core.ai.handicap.damage.${player}`,
			hook: 'beforeDamage',
			run: (_world, event) => {
				if (event.source?.owner === player) event.amount *= damage
			}
		})
	if (buildTime !== undefined && buildTime !== 1)
		hooks.push({
			id: `core.ai.handicap.buildTime.${player}`,
			hook: 'beforeProduce',
			run: (_world, event) => {
				if (event.player === player) event.time *= buildTime
			}
		})
	return hooks
}

/** How much of each new think goes into the averaged time of a seat. Small: the panel shows a steady number */
const SMOOTHING = 0.1

/** What a computer player's own numbers start from: the world's seed and the player, mixed so that two seats of one game draw differently */
const seedOf = (seed: number, player: PlayerId) => (Math.imul((seed ^ 0x9e3779b9) >>> 0, 1664525) + player * 1013904223) >>> 0

/**
 * Seats a computer player at a world: made of a session of its own (it sees what that player sees, and plays through
 * commands, so it cannot cheat), asked to think about once a second. `make` is handed the session and what a brain
 * takes besides (`BrainContext`: a seed of its own, the budget, whether the world profiles). Add the result to the
 * world (`world.addSystem`), or seat through `world.computers.seat`, which remembers it for a save
 *
 * @beta
 */
export function createComputerSystem<C extends ComputerPlayer>(
	world: World,
	playerId: PlayerId,
	make: (session: LocalSession, context: BrainContext) => C,
	options: ComputerSeatOptions = {}
): ComputerSystem<C> {
	const session = new LocalSession(world, playerId, {
		observer: !!options.observer || options.profile?.vision === 'all',
		forComputer: options.snapshot === 'lean'
	})
	// its handicaps, asked of the game's rules through their hooks: the profile's, not the computer's doing
	const handicaps = handicapHooks(playerId, options.profile?.handicap)
	for (const hook of handicaps) world.hooks.add(hook)
	if (handicaps.some((hook) => hook.hook === 'stats')) invalidateStats(world)
	// the board of the player's team, shared by its computers: read anew each time, for a load replaces the world's states
	const team = () => {
		const boards = world.state(aiTeams)
		const id = String(world.players.get(playerId)?.team ?? playerId)
		return (boards[id] ??= emptyTeam())
	}
	const computer = make(session, {
		seed: seedOf(world.seed, playerId),
		budget: options.budget,
		profiling: () => world.scheduler.profiling,
		team,
		checks: world.checks.ai
	})
	const interval = Math.max(1, Math.round((options.every ?? 1) * world.tickRate))
	// players think at different moments, to spread the work
	const offset = options.offset ?? playerId * 7
	const timing: ComputerTiming = { last: 0, average: 0, longest: 0 }
	/** Milliseconds of the think under way, across its ticks */
	let spent = 0
	return {
		name: `ai-${playerId}`,
		computer,
		player: playerId,
		session,
		update() {
			if (computer.paused) return
			if ((world.tick + offset) % interval !== 0 && !computer.busy) return
			const start = performance.now()
			computer.think()
			spent += performance.now() - start
			if (computer.busy) return
			timing.last = spent
			timing.average = timing.average === 0 ? spent : timing.average + (spent - timing.average) * SMOOTHING
			if (spent > timing.longest) timing.longest = spent
			spent = 0
		},
		timing() {
			const brain = computer instanceof Brain ? computer : undefined
			if (!brain) return { ...timing }
			const modules = Object.keys(brain.moduleTiming).length ? { ...brain.moduleTiming } : undefined
			const longestByModule = Object.keys(brain.moduleLongest).length ? { ...brain.moduleLongest } : undefined
			const { snapshotTiming: snapshot, viewTiming: view, knowledgeTiming: knowledge } = brain
			return {
				...timing,
				...(brain.thinkTicks > 0 && { ticks: brain.thinkTicks }),
				...(modules && { modules }),
				...(longestByModule && { longestByModule }),
				...(snapshot !== undefined && { snapshot }),
				...(view !== undefined && { view }),
				...(knowledge !== undefined && { knowledge })
			}
		},
		dispose() {
			computer.dispose?.()
			session.dispose()
			for (const hook of handicaps) world.hooks.remove(hook.hook, hook.id)
			if (handicaps.some((hook) => hook.hook === 'stats')) invalidateStats(world)
			options.onDispose?.()
		},
		// what it remembers goes into a save, with the number of the last command its seat sent; a game loaded from it
		// adds the computer player again, and it carries on
		save: (): ComputerSave => {
			const memory = computer.save?.()
			return { sent: session.lastSeq, ...(memory !== undefined && { memory }) }
		},
		restore: (_world: World, data: unknown) => {
			const { sent, memory } = data as ComputerSave
			session.lastSeq = sent
			if (memory !== undefined) computer.restore?.(memory)
		}
	}
}

/**
 * The boards of the teams' computers (`TeamBoard`, AI plan C5), by team: in the world, so that a save keeps the
 * requests and the plan of an attack together, and never replicated, so that no player gets it in a snapshot
 *
 * @beta
 */
export const aiTeams = defineComponent<Record<string, TeamBoard>>({ id: 'core.ai.teams', default: () => ({}) })
// the engine's own, found in every world's registry where the kit is loaded
listKitComponents(aiTeams)

/**
 * Seats a brain at a world as one of its players, asked to think as its definition or the options say (`every`), with
 * the budget the options give. Add the result to the world, or go through `world.computers.seat`
 *
 * @beta
 */
export function createBrainSystem(world: World, playerId: PlayerId, brain: BrainDef, options: AiOptions = {}): ComputerSystem<Brain> {
	// its profile (D1): how often it thinks where the seat and the brain say nothing, whether it sees everything, its handicaps
	const { profile } = resolveProfile(options, world.registry, undefined, world.players.get(playerId)?.race)
	const every = options.every ?? (typeof brain.every === 'function' ? brain.every(options) : brain.every) ?? profile.every ?? 1
	return createComputerSystem(world, playerId, (session, context) => createBrain(brain, session, options, context), {
		every,
		// the budget (F2): the profile's, with the seat's own over it
		budget: profile.budget,
		profile,
		// the picture cut to what a brain reads, unless the brain says it reads everything
		snapshot: brain.snapshot ?? 'lean'
	})
}

/**
 * A computer player of the game's own that is not made of modules (a `ComputerPlayer`: anything that thinks), as a brain
 * the game lists (`Rules.brains`) and seats as it does any (`world.computers.seat(player, { brain })`): found again
 * by its id when a save is loaded. `make` is handed the seat's session, its context and what it was seated with, the
 * map's under the seat's; it thinks as often as those say (`every`, 1 second when left out)
 *
 * @beta
 */
export function defineComputer<C extends ComputerPlayer>(
	id: string,
	make: (session: LocalSession, context: BrainContext, options: AiOptions) => C
): BrainDef {
	return {
		id,
		modules: [],
		seat: (world, player, given) => {
			const options = mapAiOptions(world, player, given)
			return createComputerSystem(world, player, (session, context) => make(session, context, options), {
				every: options.every,
				budget: options.budget,
				// the difficulty's handicap and vision, as a brain's seat has them
				profile: resolveProfile(options, world.registry, undefined, world.players.get(player)?.race).profile
			})
		}
	}
}

/**
 * What a map says of how its computer player plays (`MapPlayer.data.ai`, decision 6 of the AI plan), for a player the map
 * gives the computer (`controller: 'computer'`): a difficulty and a personality by name, and settings (`AiSettings`:
 * its flags, its build order as `plans.order`, its waves as `waves.waves`, any area's numbers). Plain data, as the map's
 * file holds it
 *
 * @beta
 */
export interface MapAi {
	/** The brain the player is seated with, by id (`Rules.brains`): over its race's (`GameAi.races`), under the seat's */
	brain?: string
	/** The id of the difficulty the computer plays at, which a game's brain reads from its settings */
	difficulty?: string
	/** The id of the personality the computer plays with, which a game's brain reads from its settings */
	personality?: string
	/** Settings for the brain, over the ones its difficulty and personality give */
	settings?: AiSettings
	/**
	 * Settings by the race the player plays (`Rules.races`), over `settings`: for a player whose race the lobby
	 * chooses or draws (`random`), a build order or waves for each
	 */
	races?: Record<string, AiSettings>
}

/**
 * The seat's options with what the map says of the player under them (`MapPlayer.data.ai`), where the map gives the player
 * to the computer: the lobby's and the scene's say goes over the map's (decision 10), its settings layered over the map's
 * (the map's for the race the player plays over the rest of the map's)
 *
 * @internal
 */
export function mapAiOptions(world: World, playerId: PlayerId, options: AiOptions): AiOptions {
	const player = world.map.player(playerId)
	const map = player?.controller === 'computer' ? (player.data?.ai as MapAi | undefined) : undefined
	if (!map || typeof map !== 'object') return options
	const race = world.players.get(playerId)?.race
	const raced = race !== undefined ? map.races?.[race] : undefined
	return {
		...(map.difficulty !== undefined && { difficulty: map.difficulty }),
		...(map.personality !== undefined && { personality: map.personality }),
		...options,
		...((map.settings || raced || options.settings) && { settings: resolveSettings([map.settings, raced, options.settings]) })
	}
}

/** A seed of a watcher's own numbers: the world's, mixed with the player's */
const watcherSeedOf = (seed: number, player: PlayerId) => (Math.imul((seed ^ 0x7f4a7c15) >>> 0, 1664525) + player * 1013904223) >>> 0

/** The watcher's brain: nothing of its own, the kit's reading of the picture alone */
const WATCHER: BrainDef = { id: MISSION_RULES, modules: [] }

/**
 * Seats a watcher for the mission rules (`missionRules`, campaign plan MS1): a brain with no modules of its own, at a
 * player, on an observer's session (it sees the whole map; `mine` and `enemy` are that player's), which reads the
 * picture as a brain does when asked to (`think`) and answers a rule's condition (`ask`: the kit's `evaluate`). Its
 * numbers are seeded from the world's and the player's, and its memory is the rules' to save
 *
 * @internal
 */
export function ruleWatcher(world: World, player: PlayerId): RulesWatcher {
	const session = new LocalSession(world, player, { observer: true, forComputer: true })
	const brain = createBrain(WATCHER, session, {}, { seed: watcherSeedOf(world.seed, player) })
	return {
		think: () => brain.think(),
		ask: (condition) => evaluate(condition, brain),
		tell: (word, data, tick) => brain.tell(word, data, tick),
		takeTold: (word) => void brain.takeTold(word),
		save: () => brain.save(),
		restore: (memory) => brain.restore(memory as never)
	}
}
