import type { AiConditionData } from './ai/rules'
import { playCinematic } from './cinematics'
import { defineComponent } from './components'
import type { PlayerId } from './entity'
import { gameOver } from './engineEvents'
import { defineEngineEvent } from './events'
import type { GameMap } from './map'
import type { MapProblem } from './mapFields'
import { giveMapObjective, mapObjectivePlayers, mapObjectivesOf } from './mapObjectives'
import type { Vec2 } from './math'
import type { MessageRef } from './messages'
import type { GamePack } from './packs/pack'
import type { Registry, System } from './registry'
import { defeat } from './systems/victory'
import { defineTimer } from './timers'
import type { PlayerRelation, World } from './world'

/*
 * Mission rules as data (campaign plan MS1): what a mission scripts without code, kept on the map (`GameMap.data.rules`),
 * written in the editor's Rules panel, and run by the mission rules pack (`missionRules` of `@v12-engine/engine/ai`, where the
 * computer players' kit it asks the conditions of lives: `ai/missionRules.ts`). A rule is `when` a
 * condition of the computer players' language (`AiConditionData`, `docs/ai/scripting.md`: the hero nears the camp, a region has
 * units in it, an objective is done, a word was told, so many seconds went by) and `do` a list of actions from a closed
 * set: give, complete or fail an objective of the map's, say a line, play a cinematic, spawn a prefab, tell a computer
 * player a word, set what two players are to each other, start a timer, win, lose. No variables and no code by name:
 * what needs code is a pack of the game's, which the rules reach through the words they are told (`tellRules`) and
 * the event each firing is (`ruleFired`).
 *
 * The conditions are asked of a watcher: a brain with no modules of its own, seated at the player the rule is `as`
 * (the first person playing when it says none), which sees the whole map (an observer's session) and reads it as a
 * computer player does (`Brain.view`, `knowledge`), once a second. So `{ units: { of: 'enemy' } }` means that
 * player's enemies, and every form of the table in `docs/ai/scripting.md` works as it does for a brain. A rule fires as its
 * condition turns true, once (`once`) or each time, or again every so many seconds while it holds (`every`), as a
 * brain's rules do. What the rules remember (whether each held, when and how often it fired, the words told and not yet
 * heard, the timers started) is in the world's state, and the watchers' memory in the system's: a save mid-mission has
 * it all, and a game loaded from one goes on where it was
 */

/**
 * The mission rules pack's id
 *
 * @beta
 */
export const MISSION_RULES = 'core.missionRules'

/**
 * The key of the map's data its rules are kept under (`GameMap.data.rules`)
 *
 * @beta
 */
export const MAP_RULES_KEY = 'rules'

/**
 * What a mission rule does, as plain data: one of a closed set of actions. Each takes who it is for (`to`) where that
 * matters: every player a person plays when left out (`mapObjectivePlayers`), as the map's objectives are given
 *
 * @beta
 */
export type MissionActionData =
	/** An objective of the map's (`MapObjective`), by id: given (`give`, the default), done or failed (with why) */
	| { objective: { id: string; do?: 'give' | 'complete' | 'fail'; to?: PlayerId[]; reason?: MessageRef } }
	/**
	 * A line said (`world.dialog.say`): who speaks (a speaker of the view's), what (a message key, or the words), for how
	 * long; the unit that says it (by its name on the map: its face talks in the portrait box) and how (`emotion`)
	 */
	| { say: { speaker: string; text: MessageRef; seconds?: number; to?: PlayerId[]; unit?: string; emotion?: string } }
	/** A cinematic of the view's played (`playCinematic`), to everyone when `to` is left out */
	| { cinematic: { id: string; to?: PlayerId[]; hold?: boolean; skippable?: boolean } }
	/**
	 * A prefab of the game's spawned (`world.spawnPrefab`) at a place: a point or a region of the map by name, a named
	 * thing of the map, or a point; for a player, or neutral
	 */
	| { spawn: { prefab: string; at: string | Vec2; owner?: PlayerId; facing?: number } }
	/** A word told to a computer player (`world.computers.tell`), with what goes with it */
	| { tell: { computer: PlayerId; word: string; data?: unknown } }
	/** What two players are to each other from now on (`world.sides.setRelation`) */
	| { relation: { a: PlayerId; b: PlayerId; how: PlayerRelation } }
	/**
	 * A timer started: so many seconds on, the rules are told its id as a word (a rule `when: { told: id }` fires), and
	 * with `label` it counts down on the players' screens meanwhile (`world.timers.show`). Started again, it starts over
	 */
	| { timer: { id: string; seconds: number; label?: MessageRef; to?: PlayerId[] } }
	/** The game is won by the players' team */
	| { win: true | { to?: PlayerId[] } }
	/** The players are out of the game (`defeat`) */
	| { lose: true | { to?: PlayerId[] } }

/**
 * A rule of a mission, as the map keeps it and the mission rules pack runs it: `when` a condition of the computer
 * players' language holds, `do` its actions. Fires as the condition turns true; `once` the first time only, ever; with
 * `every`, again while it holds, at most so often. Asked `as` a player: whose the units of `of: 'mine'` are, whose
 * objectives `{ objective }` reads; the first player a person plays when left out
 *
 * @beta
 */
export interface MissionRule {
	/** What the log, the checks and the editor know it by; no two the same */
	id: string
	/** When it fires: plain data (`docs/ai/scripting.md`, "Conditions") */
	when: AiConditionData
	/** What it does, in order */
	do: MissionActionData[]
	/** The first time only, ever */
	once?: boolean
	/** Seconds: fired again while its condition holds, at most so often */
	every?: number
	/** The player the condition is asked for */
	as?: PlayerId
}

/** What the rules remember of one rule, in the world's state */
interface RuleMemory {
	/** Whether its condition held at the last check: a rule fires as it turns true */
	was?: boolean
	/** The tick it last fired at */
	fired?: number
	/** How many times it fired */
	count: number
}

/** A word the rules were told and have not heard yet */
interface ToldWord {
	word: string
	data?: unknown
	tick: number
}

/** What the rules keep in the world: plain data, into a save */
interface RulesState {
	rules: Record<string, RuleMemory>
	told: ToldWord[]
	/** The timers the rules started and have not heard yet, by their id in the rules, as the world numbers them */
	timers: Record<string, number>
}

/**
 * What the mission rules remember: in the world's state, so that a save has it
 *
 * @internal
 */
export const missionRulesState = defineComponent<RulesState>({ id: 'core.missionRules', default: () => ({ rules: {}, told: [], timers: {} }) })

/**
 * A mission rule fired: its id. For a pack of the game's that does what the rules cannot
 *
 * @beta
 */
export const ruleFired = defineEngineEvent<{ rule: string }>({ id: 'core.ruleFired' })

/**
 * What a mission rule is now, for the report and the tests: whether its condition held at the last check, how often it
 * fired and when it last did
 *
 * @beta
 */
export interface MissionRuleState {
	/** Whether the rule's condition held at the last check */
	holds: boolean
	/** How many times the rule has fired */
	count: number
	/** The tick the rule last fired at; left out when it has not */
	fired?: number
}

const ACTIONS = ['objective', 'say', 'cinematic', 'spawn', 'tell', 'relation', 'timer', 'win', 'lose'] as const

/** The form of an action, by its one key: none for data that is no action */
const actionKind = (action: unknown): (typeof ACTIONS)[number] | undefined => {
	if (typeof action !== 'object' || action === null) return undefined
	const keys = Object.keys(action)
	return keys.length === 1 && (ACTIONS as readonly string[]).includes(keys[0]) ? (keys[0] as (typeof ACTIONS)[number]) : undefined
}

/** Whether data is a rule's condition: an object of one form */
const isCondition = (when: unknown): when is AiConditionData => typeof when === 'object' && when !== null && Object.keys(when).length > 0

/**
 * The rules a map keeps (`GameMap.data.rules`), in their order: none for a map with none. What is kept there and is no
 * rule (no id, no condition) is left out, so that a file changed by hand breaks no game that reads it; the map's checks
 * say so (`checkMissionRules`). Actions that are of no form the pack knows are left out of a rule the same way
 *
 * @beta
 */
export function missionRulesOf(map: { readonly data: Readonly<Record<string, unknown>> }): MissionRule[] {
	const kept = map.data[MAP_RULES_KEY]
	if (!Array.isArray(kept)) return []
	return kept
		.filter(
			(each): each is MissionRule =>
				typeof each === 'object' && each !== null && typeof each.id === 'string' && each.id !== '' && isCondition(each.when)
		)
		.map((each) => ({
			id: each.id,
			when: each.when,
			do: Array.isArray(each.do) ? each.do.filter((action) => actionKind(action) !== undefined) : [],
			...(each.once !== undefined && { once: each.once === true }),
			...(typeof each.every === 'number' && each.every > 0 && { every: each.every }),
			...(typeof each.as === 'number' && { as: each.as })
		}))
}

/**
 * Tells the mission rules a word, as the game's code does for what the rules cannot know on their own (the boss fell,
 * the player chose): a rule `when: { told: word }` fires at the next check, and the word is heard no more after it.
 * What a rule's timer does as it goes off
 *
 * @beta
 */
export function tellRules(world: World, word: string, data?: unknown): void {
	world.state(missionRulesState).told.push({ word, ...(data !== undefined && { data }), tick: world.tick })
}

/**
 * What a mission rule is now (`MissionRuleState`): none for a rule the world has not, or has not checked yet
 *
 * @beta
 */
export function missionRuleState(world: World, id: string): MissionRuleState | undefined {
	if (!world.states.has(missionRulesState)) return undefined
	const kept = world.state(missionRulesState).rules[id]
	return kept && { holds: !!kept.was, count: kept.count, ...(kept.fired !== undefined && { fired: kept.fired }) }
}

/** The names of the regions a condition asks about, wherever it is in it */
function regionsNamed(when: unknown, out: string[] = []): string[] {
	if (typeof when !== 'object' || when === null) return out
	const condition = when as Record<string, unknown>
	if ('region' in condition && typeof (condition.region as { name?: unknown })?.name === 'string')
		out.push((condition.region as { name: string }).name)
	for (const key of ['all', 'any'] as const)
		if (Array.isArray(condition[key])) for (const each of condition[key] as unknown[]) regionsNamed(each, out)
	if ('not' in condition) regionsNamed(condition.not, out)
	return out
}

/**
 * What is wrong with a map's rules (`GameMap.data.rules`): one with no id or with another's, one with no condition, an
 * action of no form the pack knows, a condition or an action naming what the map or the game has not (a region, an
 * objective, a prefab, a player). Each a click away in the Rules panel
 *
 * @beta
 */
export function checkMissionRules(map: GameMap, registry?: Registry): MapProblem[] {
	const kept = map.data[MAP_RULES_KEY]
	if (kept === undefined) return []
	if (!Array.isArray(kept)) return [{ message: 'The map’s rules are not a list', error: true, rule: 'rules' }]
	const problems: MapProblem[] = []
	const seen = new Set<string>()
	const regions = new Set(map.regions.map((region) => region.name))
	const objectives = new Set(mapObjectivesOf(map).map((objective) => objective.id))
	const players = new Set(map.players.map((player) => player.id))
	kept.forEach((each: Partial<MissionRule> | null, index) => {
		const id = typeof each?.id === 'string' ? each.id : ''
		const name = id || String(index + 1)
		const reveal = { panel: 'rules', entry: id || String(index) }
		const problem = (message: string, rule: string, error = true) => problems.push({ message, error, rule, reveal })
		if (!id) problem(`Rule ${index + 1} has no id`, 'rule-id')
		else if (seen.has(id)) problem(`Two rules have the id "${id}"`, 'rule-id')
		seen.add(id)
		if (!isCondition(each?.when)) problem(`The rule "${name}" has no condition`, 'rule-when')
		else
			for (const region of regionsNamed(each!.when))
				if (!regions.has(region)) problem(`The rule "${name}" asks about a region "${region}" the map has not`, 'rule-name')
		if (each?.as !== undefined && !players.has(each.as)) problem(`The rule "${name}" is asked as a player ${each.as} the map has not`, 'rule-name')
		const actions = Array.isArray(each?.do) ? each.do : []
		if (!actions.length) problem(`The rule "${name}" does nothing`, 'rule-action', false)
		for (const action of actions as unknown[]) {
			const kind = actionKind(action)
			if (!kind) {
				problem(`The rule "${name}" has an action of no form the rules know (${Object.keys(action ?? {}).join(', ') || 'nothing'})`, 'rule-action')
				continue
			}
			const data = (action as Record<string, Record<string, unknown>>)[kind]
			const named = (player: unknown, what: string) => {
				if (typeof player === 'number' && !players.has(player)) problem(`The rule "${name}" ${what} a player ${player} the map has not`, 'rule-name')
			}
			if (kind === 'objective' && !objectives.has(String(data?.id ?? '')))
				problem(`The rule "${name}" names an objective "${data?.id ?? ''}" the map has not`, 'rule-name')
			if (kind === 'spawn' && registry && !registry.prefabs.has(String(data?.prefab ?? '')))
				problem(`The rule "${name}" spawns a prefab "${data?.prefab ?? ''}" the game has not`, 'rule-name')
			if (kind === 'spawn' && typeof data?.at === 'string' && !placeNamed(map, data.at))
				problem(`The rule "${name}" spawns at "${data.at}", which the map has not`, 'rule-name')
			if (kind === 'spawn') named(data?.owner, 'spawns for')
			if (kind === 'tell') named(data?.computer, 'tells')
			if (kind === 'relation') {
				named(data?.a, 'sets')
				named(data?.b, 'sets')
			}
			if (typeof data === 'object' && data !== null && Array.isArray(data.to)) for (const player of data.to) named(player, 'is for')
		}
	})
	return problems
}

/** Whether a map has a place of this name: a point, a region, or something placed and named */
const placeNamed = (map: GameMap, name: string): boolean =>
	map.points.some((point) => point.name === name) ||
	map.regions.some((region) => region.name === name) ||
	map.objects.some((object) => object.name === name)

/** Where a place is in the world: a point or a region of the map by name, a named thing, or the point given */
function placeOf(world: World, at: string | Vec2): Vec2 | undefined {
	if (typeof at !== 'string') return { x: at.x, z: at.z }
	const point = world.map.points.find((each) => each.name === at)
	if (point) return { x: point.x, z: point.z }
	const region = world.map.regions.find((each) => each.name === at)
	if (region) return { x: region.shape.x, z: region.shape.z }
	const named = world.named(at)
	return named && { x: named.pos.x, z: named.pos.z }
}

/**
 * The players a rule's actions are for when they say none: the people, else everyone who can win or lose
 *
 * @internal
 */
export function rulePlayers(world: World): PlayerId[] {
	const people = mapObjectivePlayers(world)
	if (people.length) return people
	return [...world.players.values()]
		.filter((player) => !player.neutral && !player.creeps)
		.map((player) => player.id)
		.sort((a, b) => a - b)
}

/**
 * The timer of a rule's `timer` action: as it goes off, the rules are told its id, and the screens stop counting it
 *
 * @internal
 */
export const ruleTimer = defineTimer<{ word: string; to?: PlayerId[] }>({ id: 'core.missionRules.timer', run: (world, { word, to }, timer) => {
	const state = world.state(missionRulesState)
	if (state.timers[word] === timer.id) delete state.timers[word]
	for (const player of to ?? []) world.timers.hide(player, timer.id)
	tellRules(world, word)
} })

/**
 * Does one action of a rule, now
 *
 * @internal
 */
export function doMissionAction(world: World, rule: MissionRule, action: MissionActionData): void {
	const warn = (line: string) => world.log.warn('rules', `the rule "${rule.id}" ${line}`)
	const people = rulePlayers(world)
	if ('objective' in action) {
		const { id, do: what = 'give', to = people, reason } = action.objective
		if (what === 'give') {
			if (!mapObjectivesOf(world.map).some((objective) => objective.id === id)) return warn(`gives an objective "${id}" the map has not`)
			giveMapObjective(world, id, { players: to })
		} else
			for (const player of to)
				if (world.objectives.has(player, id)) what === 'complete' ? world.objectives.complete(player, id) : world.objectives.fail(player, id, reason)
	} else if ('say' in action) {
		const { speaker, text, seconds, to = people, unit, emotion } = action.say
		world.dialog.say(to, { speaker, text, ...(seconds !== undefined && { seconds }), ...(unit && { unit }), ...(emotion && { emotion }) })
	} else if ('cinematic' in action) {
		const { id, to, hold, skippable } = action.cinematic
		playCinematic(world, id, { to: to ?? 'everyone', hold, skippable })
	} else if ('spawn' in action) {
		const { prefab, at, owner, facing } = action.spawn
		if (!world.registry.prefabs.has(prefab)) return warn(`spawns a prefab "${prefab}" the game has not`)
		const place = placeOf(world, at)
		if (!place) return warn(`spawns at "${String(at)}", which the map has not`)
		world.spawnPrefab(prefab, { at: place, owner, facing })
	} else if ('tell' in action) {
		const { computer, word, data } = action.tell
		if (!world.computers.tell(computer, word, data)) warn(`tells player ${computer} "${word}", and the computer does not play them`)
	} else if ('relation' in action) {
		const { a, b, how } = action.relation
		world.sides.setRelation(a, b, how)
	} else if ('timer' in action) {
		const { id, seconds, label, to = people } = action.timer
		const state = world.state(missionRulesState)
		if (state.timers[id] !== undefined) world.timers.cancel(state.timers[id])
		const shown = label === undefined ? [] : to
		const timer = world.timers.after(seconds, ruleTimer, { word: id, ...(shown.length && { to: shown }) })
		state.timers[id] = timer
		for (const player of shown) world.timers.show(player, timer, { label: label! })
	} else if ('win' in action) {
		const to = action.win === true ? people : (action.win.to ?? people)
		if (world.winner !== null || !to.length) return
		const team = world.player(to[0]).team
		world.winner = team
		world.events.emit(gameOver, { winner: team })
	} else if ('lose' in action) {
		const to = action.lose === true ? people : (action.lose.to ?? people)
		for (const player of to) if (!world.player(player).defeated) defeat(world, player)
	}
}

/**
 * What a rule's condition is asked of: a watcher seated as a player, which reads the game as a computer player does
 * (`ai/computer.ts`'s `ruleWatcher`: a brain with no modules of its own, on an observer's session). The engine itself
 * carries none of the computer players' kit, so the pack that runs the rules is the kit's (`missionRules` of
 * `@v12-engine/engine/ai`), and hands this to `missionRulesPack`
 *
 * @internal
 */
export interface RulesWatcher {
	/** Reads the picture of the game anew */
	think(): void
	/** Whether a condition holds for it now */
	ask(condition: AiConditionData): boolean
	/** A word told to the rules, for `{ told }` to see */
	tell(word: string, data: unknown, tick: number): void
	/** The word heard: taken, it is seen no more */
	takeTold(word: string): void
	/** What it remembers, for a save, and back */
	save(): unknown
	restore(memory: unknown): void
}

/**
 * The system that runs the rules: once a second, each watcher reads the picture, the words told since the last check
 * are heard, and each rule's condition is asked and its actions done as it turns true. The watchers' memory is the
 * system's to save
 */
function rulesSystem(world: World, own: readonly MissionRule[], watch: (world: World, player: PlayerId) => RulesWatcher): System {
	// the map's rules and the code's, read as the first check comes: the system is made before the world has its map
	let read: MissionRule[] | undefined
	const rulesOf = (): MissionRule[] => {
		if (read) return read
		read = []
		const ids = new Set<string>()
		for (const rule of [...missionRulesOf(world.map), ...own]) {
			if (ids.has(rule.id)) {
				world.log.warn('rules', `two rules are called "${rule.id}": the second is left out`)
				continue
			}
			ids.add(rule.id)
			read.push(rule)
		}
		return read
	}
	const watchers = new Map<PlayerId, RulesWatcher>()
	let restored: Record<string, unknown> | undefined
	const defaultPlayer = (): PlayerId | undefined => rulePlayers(world)[0]
	const watcher = (player: PlayerId): RulesWatcher | undefined => {
		let made = watchers.get(player)
		if (made) return made
		if (!world.players.has(player)) return undefined
		made = watch(world, player)
		const memory = restored?.[player]
		if (memory !== undefined) made.restore(memory)
		watchers.set(player, made)
		return made
	}
	return {
		name: 'missionRules',
		phase: 'cleanup',
		every: Math.max(1, Math.round(world.tickRate)),
		offset: 3,
		update() {
			const rules = rulesOf()
			if (!rules.length) return
			const state = world.state(missionRulesState)
			// the words told since the last check: heard by every watcher this once
			const told = state.told.splice(0)
			const asked = new Set<PlayerId>()
			for (const rule of rules) {
				const player = rule.as ?? defaultPlayer()
				if (player !== undefined) asked.add(player)
			}
			for (const player of asked) {
				const made = watcher(player)
				if (!made) continue
				made.think()
				for (const word of told) made.tell(word.word, word.data, word.tick)
			}
			for (const rule of rules) {
				const kept = (state.rules[rule.id] ??= { count: 0 })
				if (rule.once && kept.count > 0) continue
				const player = rule.as ?? defaultPlayer()
				const made = player === undefined ? undefined : watcher(player)
				if (!made) {
					if (kept.was === undefined)
						world.log.warn('rules', `the rule "${rule.id}" is asked as a player ${player} the world has not: it never fires`)
					kept.was = false
					continue
				}
				const holds = made.ask(rule.when)
				const turned = holds && !kept.was
				kept.was = holds
				if (!holds) continue
				const again = rule.every !== undefined && kept.fired !== undefined && world.tick - kept.fired >= Math.round(rule.every * world.tickRate)
				if (!turned && !again) continue
				kept.fired = world.tick
				kept.count++
				world.log.info('rules', `the rule "${rule.id}" fires`)
				world.events.emit(ruleFired, { rule: rule.id })
				for (const action of rule.do) doMissionAction(world, rule, action)
			}
			for (const made of watchers.values()) for (const word of new Set(told.map((each) => each.word))) made.takeTold(word)
		},
		save: () => ({ watchers: Object.fromEntries([...watchers].map(([player, made]) => [player, made.save()])) }),
		restore: (_world, data) => {
			restored = (data as { watchers?: Record<string, unknown> } | undefined)?.watchers
			for (const [player, made] of watchers) if (restored?.[player] !== undefined) made.restore(restored[player])
		}
	}
}

/**
 * The mission rules pack, given what asks a rule's condition (`RulesWatcher`): what `missionRules` of `@v12-engine/engine/ai`
 * makes, with a watcher of the computer players' kit. The map's rules and `rules` of the code's, run as the game plays
 *
 * @internal
 */
export function missionRulesPack(options: { rules?: MissionRule[]; watch: (world: World, player: PlayerId) => RulesWatcher }): GamePack {
	const own = options.rules ?? []
	return {
		id: MISSION_RULES,
		components: [missionRulesState],
		events: [ruleFired],
		timers: [ruleTimer],
		systems: [(world) => rulesSystem(world, own, options.watch)],
		check: (map, registry) => checkMissionRules(map, registry),
		...(own.length && { options: { rules: own.map((rule) => rule.id) } })
	}
}
