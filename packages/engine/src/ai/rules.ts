import type { Vec2 } from '#engine/math'
import type { Waves } from './waves'
import type { ObjectiveStatus } from '#engine/objectives'
import type { EntityState } from '#engine/session/protocol'
import { type Brain, type Told } from './brain'
import { type AiModule, type AiModuleDef, defineModule } from './module'
import type { AiRole } from './roles'
import type { UnitSet } from './view'
import type { Squad } from './squads'

/*
 * Rules and words from the game (AI plan, B2): what a mission scripts for its computer player, in the computer's own
 * terms. Before this, a mission that wanted "when the hero crosses the river, the camp attacks" wrote a system that
 * reached into the world and gave orders to the computer's units beside the computer that thought on its own, and the
 * two fought over them. Now it is a rule of the brain's:
 *
 *   when({ units: { role: 'hero', of: 'enemy', near: 'the ford' } }).once().do((ai) => ai.tell('attack', { at: ford }))
 *
 * - **A condition** (`AiCondition`) is a question with a yes or no: a function of the brain, or plain data (`{ time: {
 *   after: 300 } }`, `{ all: [...] }`) that a map's file, a mission's JSON, and later the editor can hold. The data
 *   forms are listed in `docs/ai/scripting.md`, each with what it asks; a game adds its own (`GameAi.conditions`, a brain's `BrainDef.conditions`) and names it
 *   (`{ is: 'mygame.bridgeDown', args: { name: 'north' } }`). Waves, build orders and target priorities (B3, C2, D2) take the same conditions.
 * - **A rule** (`when(condition).do(action)`) does its action when its condition becomes true: on the think it turns
 *   from no to yes, not on every think it stays yes (a trigger, as a map editor's are). `once()` fires it the first
 *   time only, ever; `every(seconds)` fires it again while the condition holds, at most so often; `priority(n)` checks
 *   it before rules of less. Rules are a module (`rules([...])`), checked each think in order: put it ahead of the
 *   modules that act, so that what a rule takes is not given orders by them first.
 * - **Words** are what the game tells a computer (`world.computers.tell(player, 'attack', { at })`): kept in the brain
 *   until taken (a save keeps a word not yet heard), read with `ai.told(word)`, taken by a told rule (`when.told(word)`,
 *   whose action gets the word's data) or by the `words()` module, which answers the words every brain may be told:
 *   `attack`, `defend`, `retreat`, `hold`, `pause` (and `resume`, which the brain answers itself, paused as it is).
 * - **Who may move a unit.** A rule that orders units takes them first (`ai.goals.take(ids, 'told', { id, seconds })`):
 *   no goal claims them while the rule holds them, and the melee player's focus fire leaves them be. What a rule took
 *   is let go of when its time is up, and the goals have them again.
 *
 * What the rules remember (which fired, when, and whether each held at the last check) is plain data in the brain's
 * memory, so a loaded game does not fire a `once` rule twice.
 */

/**
 * At least `min` and at most `max`, each left out for no bound: a count, an amount, a level
 *
 * @beta
 */
export interface AiRange {
	/** The lowest it may be; no lower bound when left out */
	min?: number
	/** The highest it may be; no upper bound when left out */
	max?: number
}

/**
 * Whose units a condition counts: the player’s own (the default), its rivals’ in sight, its allies’
 *
 * @beta
 */
export type AiWhose = 'mine' | 'enemy' | 'ally'

/**
 * A condition as plain data: what a map's file, a mission's JSON or the editor holds. Each form is one question; the
 * table in `docs/ai/scripting.md` says what each asks
 *
 * @beta
 */
export type AiConditionData =
	/** Every one of them */
	| { all: AiCondition[] }
	/** One of them at least */
	| { any: AiCondition[] }
	/** The other way round */
	| { not: AiCondition }
	/** How much it has of a resource */
	| { resource: { id: string } & AiRange }
	/**
	 * How many units there are, of a type, a role or a tag, whose (`of`), near a named entity, point or region (`near`,
	 * `within`), finished only (`finished`); and for `of: 'enemy'`, those remembered out of sight too (`known`). At
	 * least one where neither `min` nor `max` is given
	 */
	| {
			units: {
				type?: string
				role?: AiRole
				tag?: string
				of?: AiWhose
				near?: string | Vec2
				within?: number
				finished?: boolean
				known?: boolean
			} & AiRange
	  }
	/** Its supply: free (cap less used), used, cap */
	| { supply: { free?: AiRange; used?: AiRange; cap?: AiRange } }
	/** Seconds into the game: from `after`, before `before` */
	| { time: { after?: number; before?: number } }
	/**
	 * Whether its own are being hit: damage seen to its entities within so many seconds (5 when left out), anywhere, or
	 * near a named entity, a point or a region (`near`, `within` the reach: 16)
	 */
	| { underAttack: true | { seconds?: number; near?: string | Vec2; reach?: number } }
	/** Whether a rival's unit of a type or a role was seen, within so many seconds where given (ever, when left out) */
	| { seen: { type?: string; role?: AiRole; within?: number } }
	/** The difficulty it plays on (its profile's: `AiOptions.difficulty`, normal when left out), one or any of a list */
	| { difficulty: string | string[] }
	/** Whether the game told it this word and nothing took it yet */
	| { told: string }
	/** Yes so often, by the brain's own numbers (`ai.rng`): `0.3` is three times in ten. The same game says the same */
	| { chance: number }
	/** Its heroes: one at least of this type (any where left out), alive where `alive` says, of a level */
	| { hero: { type?: string; alive?: boolean; level?: AiRange } }
	/** The index of the wave whose turn it is (`ai.waves.index`, the waves sent and skipped before it); where it has no waves, the attacks it sent (its knowledge's `own.attacks`) */
	| { wave: AiRange }
	/** One of its own objectives, by id, in this status (or any of these) */
	| { objective: { id: string; status: ObjectiveStatus | ObjectiveStatus[] } }
	/** A value of the game's report to this player (`Rules.report`), by its path (`'waves.next'`): equal to, or within */
	| { report: { path: string; equals?: unknown } & AiRange }
	/**
	 * A value of a component the game replicates to this player (`Component.replicate`) on an entity: one the map or
	 * the rules named (`entity`), or the first of its own of a type (`type`). By path in it, where it is an object
	 */
	| { component: { id: string; entity?: string; type?: string; path?: string; equals?: unknown } & AiRange }
	/** How many units are in a region of the map, whose (`of`: its own when left out), of a type or a role */
	| { region: { name: string; of?: AiWhose; type?: string; role?: AiRole } & AiRange }
	/** A condition of the game's own or the brain's (`GameAi.conditions`, `BrainDef.conditions`), by id, with its arguments (`{ is: 'mygame.bridge', args: { name: 'north' } }`) */
	| { is: string; args?: Record<string, unknown> }

/**
 * A condition: a question with a yes or no, as a function of the brain, or as plain data (`AiConditionData`)
 *
 * @beta
 */
export type AiCondition = ((ai: Brain) => boolean) | AiConditionData

/**
 * A condition of a game's own or a brain's, for the data form (`{ is: id, args }`): a map's file names it, the game
 * (`GameAi.conditions`) or the brain (`BrainDef.conditions`) gives the code, by an id prefixed as components are
 * (`mygame.bridgeDown`)
 *
 * @beta
 */
export type AiConditionTest = (ai: Brain, args: Record<string, unknown>) => boolean

const inRange = (value: number, range: AiRange, least = 1) =>
	range.min === undefined && range.max === undefined
		? value >= least
		: (range.min === undefined || value >= range.min) && (range.max === undefined || value <= range.max)

/** A value at a path of dots in plain data (`'waves.next'`): the value itself for no path */
function at(value: unknown, path: string | undefined): unknown {
	if (!path) return value
	let here = value
	for (const key of path.split('.')) {
		if (!here || typeof here !== 'object') return undefined
		here = (here as Record<string, unknown>)[key]
	}
	return here
}

/** Whether a value is as asked: equal to `equals`, or a number within the range */
const matches = (value: unknown, asked: { equals?: unknown } & AiRange) =>
	'equals' in asked ? value === asked.equals : typeof value === 'number' && inRange(value, asked, -Infinity)

/** Whose units: the brain's sets of them */
function whose(ai: Brain, of: AiWhose | undefined, known?: boolean): UnitSet {
	const { view } = ai
	if (of === 'enemy') return known ? view.enemies.known() : view.enemies
	if (of === 'ally') return view.allies
	return view.mine
}

/** Narrowed to a type, a role, a tag */
function kind(units: UnitSet, asked: { type?: string; role?: AiRole; tag?: string }): UnitSet {
	let set = units
	if (asked.type !== undefined) set = set.ofType(asked.type)
	if (asked.role !== undefined) set = set.withRole(asked.role)
	if (asked.tag !== undefined) set = set.withTag(asked.tag)
	return set
}

/** Where a condition means: a named entity the player knows of, or a point; nothing for a name it does not know */
function place(ai: Brain, near: string | Vec2): Vec2 | undefined {
	if (typeof near !== 'string') return near
	const named = ai.view.named(near)
	if (named) return { x: named.x, z: named.z }
	return undefined
}

/** Whether a point is near a place: a region by name, a named entity or a point within `reach` */
function nearPlace(ai: Brain, point: Vec2, near: string | Vec2, reach: number): boolean {
	if (typeof near === 'string' && ai.view.region(near)) return ai.view.inRegion(near, point)
	const to = place(ai, near)
	if (!to) return false
	const dx = point.x - to.x
	const dz = point.z - to.z
	return dx * dx + dz * dz <= reach * reach
}

/**
 * Whether a condition holds for the brain now: a function is asked, data is read as its form says. A form the kit
 * does not know (a game's own not defined) is no, and the log says so once
 *
 * @beta
 */
export function evaluate(condition: AiCondition, ai: Brain): boolean {
	if (typeof condition === 'function') return !!condition(ai)
	if (!condition || typeof condition !== 'object') return false
	const { view } = ai
	if ('all' in condition) return condition.all.every((each) => evaluate(each, ai))
	if ('any' in condition) return condition.any.some((each) => evaluate(each, ai))
	if ('not' in condition) return !evaluate(condition.not, ai)
	if ('resource' in condition) return inRange(view.me.resources[condition.resource.id] ?? 0, condition.resource, -Infinity)
	if ('units' in condition) {
		const asked = condition.units
		let set = kind(whose(ai, asked.of, asked.known), asked)
		if (asked.finished) set = set.finished()
		if (asked.near !== undefined) {
			const near = asked.near
			const reach = asked.within ?? 16
			set = set.where((unit) => nearPlace(ai, unit, near, reach))
		}
		return inRange(set.length, asked)
	}
	if ('supply' in condition) {
		const { me } = view
		const asked = condition.supply
		return (
			(!asked.free || inRange(me.supplyCap - me.supplyUsed, asked.free, -Infinity)) &&
			(!asked.used || inRange(me.supplyUsed, asked.used, -Infinity)) &&
			(!asked.cap || inRange(me.supplyCap, asked.cap, -Infinity))
		)
	}
	if ('time' in condition) {
		const { after, before } = condition.time
		return (after === undefined || ai.time >= after) && (before === undefined || ai.time < before)
	}
	if ('underAttack' in condition) {
		const asked = condition.underAttack === true ? {} : condition.underAttack
		const hits = ai.knowledge.events.damage(asked.seconds ?? 5).filter((hit) => hit.owner === ai.playerId)
		if (asked.near === undefined) return hits.length > 0
		const near = asked.near
		return hits.some((hit) => nearPlace(ai, hit.at, near, asked.reach ?? 16))
	}
	if ('seen' in condition) {
		const asked = condition.seen
		const since = asked.within === undefined ? -Infinity : ai.tick - asked.within * ai.session.tickRate
		for (const [type, seen] of Object.entries(ai.knowledge.enemy.typesSeen())) {
			if (seen.last < since) continue
			if (asked.type !== undefined && type !== asked.type) continue
			if (asked.role !== undefined && !view.hasRole(type, asked.role)) continue
			return true
		}
		return false
	}
	if ('difficulty' in condition) {
		const playing = ai.profile.difficulty ?? 'normal'
		return Array.isArray(condition.difficulty) ? condition.difficulty.includes(playing) : condition.difficulty === playing
	}
	if ('told' in condition) return ai.told(condition.told).length > 0
	if ('chance' in condition) return ai.rng.next() < condition.chance
	if ('hero' in condition) {
		const asked = condition.hero
		return view.me.heroes.some(
			(hero) =>
				(asked.type === undefined || hero.type === asked.type) &&
				(asked.alive === undefined || hero.alive === asked.alive) &&
				(!asked.level || inRange(hero.level, asked.level, -Infinity))
		)
	}
	// the index of the wave whose turn it is, where the brain has waves (D2); else the attacks it sent
	if ('wave' in condition) {
		// the waves it was given, where it has any, else the attacks it made
		const waves = ai.made<Waves>('waves')
		return inRange(waves?.given ? waves.index : ai.knowledge.own.attacks().length, condition.wave, -Infinity)
	}
	if ('objective' in condition) {
		const { id, status } = condition.objective
		const objective = view.me.objectives.find((each) => each.id === id)
		return !!objective && (Array.isArray(status) ? status.includes(objective.status) : objective.status === status)
	}
	if ('report' in condition) return matches(at(view.report, condition.report.path), condition.report)
	if ('component' in condition) {
		const asked = condition.component
		const entity: EntityState | undefined =
			asked.entity !== undefined ? view.named(asked.entity) : asked.type !== undefined ? view.mine.ofType(asked.type).first() : undefined
		return !!entity && matches(at(entity.components?.[asked.id], asked.path), asked)
	}
	if ('region' in condition) {
		const asked = condition.region
		if (!view.region(asked.name)) return false
		const set = kind(whose(ai, asked.of), asked).where((unit) => view.inRegion(asked.name, unit))
		return inRange(set.length, asked)
	}
	if ('is' in condition) {
		const { is, args = {} } = condition
		const own = ai.def.conditions?.[is] ?? ai.registry.module?.ai?.conditions?.[is]
		if (!own) {
			warnOnce(ai, `a condition names "${is}", which neither the game nor the brain has (GameAi.conditions, BrainDef.conditions): it is no`)
			return false
		}
		return !!own(ai, args)
	}
	warnOnce(ai, `a condition of no form the kit knows (${Object.keys(condition).join(', ')}): it is no`)
	return false
}

const warned = new WeakMap<Brain, Set<string>>()
function warnOnce(ai: Brain, line: string): void {
	let said = warned.get(ai)
	if (!said) warned.set(ai, (said = new Set()))
	if (said.has(line)) return
	said.add(line)
	ai.log.warn('ai', line)
}

/**
 * What a rule does, as plain data: a word the brain tells itself (`{ say: 'attack', data: { at } }`), answered by the
 * `words()` module or a told rule of its own, the same think where they come after the rules
 *
 * @beta
 */
export interface AiActionData {
	/** The word the brain tells itself, which the `words()` module or a rule of its own answers */
	say: string
	/** What goes with the word, for whoever answers it; nothing when left out */
	data?: unknown
}

/**
 * What a rule does: a function of the brain and, for a told rule, what came with the word; or plain data
 * (`AiActionData`)
 *
 * @beta
 */
export type AiAction = ((ai: Brain, data?: unknown) => void) | AiActionData

/**
 * A rule of a brain (`when(condition).do(action)`): checked each think by the `rules()` module, its action done as
 * its condition becomes true. Code: given again by the brain's definition, as goals are; what it remembers is data
 *
 * @beta
 */
export interface AiRule {
	/** Its name: what the memory, the report and the log know it by. `rule 1`, `rule 2`… in the module's list when left out */
	readonly id?: string
	/** When it fires: a condition, or a word told (`when.told`) */
	readonly when: AiCondition | { word: string }
	/** What it does */
	readonly action: AiAction
	/** Whether it fires the first time only, ever */
	readonly once?: boolean
	/** Seconds: fired again while its condition holds, at most so often. Left out, it fires as it turns true */
	readonly every?: number
	/** Checked before rules of less: 0 when left out */
	readonly priority?: number
}

/**
 * A rule being written: `when(...)`, then any of `once`, `every`, `priority`, `named`, then `do`
 *
 * @beta
 */
export interface RuleBuilder {
	/** Fires the first time only, ever */
	once(): RuleBuilder
	/** Fires again while the condition holds, at most every so many seconds */
	every(seconds: number): RuleBuilder
	/** Checked before rules of less */
	priority(n: number): RuleBuilder
	/** Its name, for the memory, the report and the log */
	named(id: string): RuleBuilder
	/** What it does: the rule */
	do(action: AiAction): AiRule
}

function builder(rule: Omit<AiRule, 'action'>): RuleBuilder {
	return {
		once: () => builder({ ...rule, once: true }),
		every: (seconds) => builder({ ...rule, every: seconds }),
		priority: (n) => builder({ ...rule, priority: n }),
		named: (id) => builder({ ...rule, id }),
		do: (action) => ({ ...rule, action })
	}
}

/**
 * A rule: `when(condition).do(action)`, with `once()`, `every(seconds)`, `priority(n)`, `named(id)` between. The
 * condition is a function of the brain or plain data (`AiCondition`). `when.told(word)` fires once for each time the
 * word is told, taking it, its action given the word's data
 *
 * @beta
 */
export const when = Object.assign((condition: AiCondition): RuleBuilder => builder({ when: condition }), {
	/** A rule that fires for each time the game tells the brain this word (`world.computers.tell`), and takes it */
	told: (word: string): RuleBuilder => builder({ when: { word } })
})

/** What the rules remember of one rule */
interface RuleMemory {
	/** Whether its condition held at the last check: a rule fires as it turns true */
	was?: boolean
	/** The tick it last fired at */
	fired?: number
	/** How many times it fired */
	count: number
}

/**
 * What a rule is now, for the report: whether it held at the last check, how often and when it last fired
 *
 * @internal
 */
export interface RuleReport {
	/** The rule's id */
	id: string
	/** How important the rule is, which orders the rules */
	priority: number
	/** Whether the rule fires at most once */
	once: boolean
	/** Whether its condition held at the last check */
	holds: boolean
	/** How many times it fired */
	count: number
	/** The tick it last fired at; nothing if never */
	fired?: number
}

const isWord = (when: AiRule['when']): when is { word: string } =>
	typeof when === 'object' &&
	when !== null &&
	'word' in when &&
	typeof (when as { word: unknown }).word === 'string' &&
	Object.keys(when).length === 1

/** Does a rule's action */
function act(ai: Brain, action: AiAction, data?: unknown): void {
	if (typeof action === 'function') action(ai, data)
	else ai.tell(action.say, action.data, ai.tick)
}

/**
 * The rules module: checks its rules each think, in their order (by `priority`, then as given), and does each one's
 * action as its condition turns true. Ahead of the modules that act on units, where a brain lists it: what a rule
 * takes is then not given orders by them first. Its id is `rules` (give `id` for a second one)
 *
 * @beta
 */
export const rules = (list: AiRule[], options: { id?: string } = {}): AiModuleDef =>
	defineModule({ id: options.id ?? 'rules', make: (ai: Brain): AiModule => {
		const named = list.map((rule, i) => ({ ...rule, id: rule.id ?? `rule ${i + 1}` }))
		const seen = new Set<string>()
		for (const rule of named) {
			if (seen.has(rule.id)) throw new Error(`The brain "${ai.def.id}" has two rules called "${rule.id}"`)
			seen.add(rule.id)
		}
		const ordered = named.map((rule, i) => ({ rule, i })).sort((a, b) => (b.rule.priority ?? 0) - (a.rule.priority ?? 0) || a.i - b.i)
		let memory: Record<string, RuleMemory> = {}
		const of = (id: string) => (memory[id] ??= { count: 0 })
		const fire = (rule: AiRule & { id: string }, data?: unknown, word?: Told) => {
			const kept = of(rule.id)
			kept.fired = ai.tick
			kept.count++
			ai.decide(`rule "${rule.id}" fires${word ? `: told "${word.word}"` : ''}`, { kind: 'rule' })
			act(ai, rule.action, data)
		}
		return {
			id: options.id ?? 'rules',
			phase: 'hear',
			version: 1,
			think: () => {
				for (const { rule } of ordered) {
					const kept = of(rule.id)
					if (rule.once && kept.count > 0) continue
					if (isWord(rule.when)) {
						// each time the word was told, once; a `once` rule takes the first and leaves the rest
						const words = ai.takeTold(rule.when.word, rule.once ? 1 : Infinity)
						for (const word of words) fire(rule, word.data, word)
						kept.was = words.length > 0
						continue
					}
					const holds = evaluate(rule.when, ai)
					const turned = holds && !kept.was
					kept.was = holds
					if (!holds) continue
					const again = rule.every !== undefined && kept.fired !== undefined && ai.tick - kept.fired >= Math.round(rule.every * ai.session.tickRate)
					if (turned || again) fire(rule)
				}
			},
			save: () => structuredClone(memory),
			restore: (data) => {
				memory = data && typeof data === 'object' ? structuredClone(data as Record<string, RuleMemory>) : {}
			},
			inspect: () => ({
				rules: ordered.map(({ rule }): RuleReport => {
					const kept = of(rule.id)
					return {
						id: rule.id,
						priority: rule.priority ?? 0,
						once: !!rule.once,
						holds: !!kept.was,
						count: kept.count,
						...(kept.fired !== undefined && { fired: kept.fired })
					}
				}),
				...(Object.keys(ai.goals.taken()).length && {
					taken: Object.fromEntries(Object.entries(ai.goals.taken()).map(([id, hold]) => [id, { units: hold.units.length, until: hold.until }]))
				})
			})
		}
	} })

/**
 * What the words a brain may be told (`words()`) come with: where (`at`, a point, or a name the map or rules gave an
 * entity or region), and for how many seconds the army is the word's, not the goals' (`seconds`)
 *
 * @beta
 */
export interface WordData {
	/** Where: a point, or the name an entity or region was given by the map or the rules */
	at?: Vec2 | string
	/** For how many seconds the army is the word's rather than the goals' */
	seconds?: number
}

/** The squad the words put the army in, owned by the word's hold (`word:attack`) */
const WORD_SQUAD = 'word'

/** The seconds each word holds the army for, where its data says none */
const WORD_SECONDS: Record<string, number> = { attack: 60, defend: 30, retreat: 15, hold: 30 }

/**
 * The words module: answers the words any brain may be told (`world.computers.tell(player, word, data)`), taking them:
 *
 * - `attack` `{ at?, seconds? }`: the army (its fighters) attacks there, fighting what it meets on the way; where no
 *   place is given, at the nearest building of a rival's it knows of, else at the first rival's base the seat was told
 *   (`AiOptions.enemyBases`).
 * - `defend` `{ at?, seconds? }`: the army goes to fight there, home when left out.
 * - `retreat` `{ seconds? }`: the army comes home, fighting nothing on the way.
 * - `hold` `{ seconds? }`: the army stands where it is, fighting what comes in reach.
 * - `pause`: the brain sits still until told `resume` (or `world.computers.resume`); `resume` the brain answers itself.
 *
 * The army goes as one squad on the kit's task of the word (`attack`, `defend`, `retreat`, `hold`, in the squad
 * `word`), so that where the brain has the `squads()` module it regroups, focuses, kites and falls back on the odds as
 * any squad does. The army is the word's for `seconds` (attack 60, defend 30, retreat 15, hold 30): no goal claims it
 * meanwhile, then the squad goes and the goals have it again. Its id is `words`; put it after `rules`, so that a rule's `{ say }` is answered that think
 *
 * @beta
 */
export const words = (): AiModuleDef =>
	defineModule({ id: 'words', make: (ai: Brain): AiModule => {
		const army = () => ai.view.mine.fighters().alive()
		const point = (at: Vec2 | string | undefined): Vec2 | undefined => {
			if (at === undefined) return undefined
			if (typeof at !== 'string') return at
			const named = ai.view.named(at)
			if (named) return { x: named.x, z: named.z }
			const region = ai.view.region(at)
			// a circle or a rectangle, both about their middle
			if (region) return { x: region.shape.x, z: region.shape.z }
			return undefined
		}
		/**
		 * The army on the word's task: `plan` says what it does (`undefined`: nothing to do), and puts the squad on it.
		 * The army is a squad of the word's hold (`word:<word>`), so the squads module regroups, focuses, kites and falls
		 * back for it; when the hold lapses, the squad goes and the goals have the army again
		 */
		const order = (word: string, data: WordData, plan: (ids: number[]) => { what: string; give: (squad: Squad) => void } | undefined) => {
			const units = army()
			if (!units.length) {
				ai.decide(`told "${word}", with no army to do it`, { kind: 'word' })
				return
			}
			const ids = units.map((unit) => unit.id)
			const planned = plan(ids)
			if (planned === undefined) return
			const owner = `word:${word}`
			ai.goals.take(ids, 'told', { id: owner, seconds: data.seconds ?? WORD_SECONDS[word] })
			for (const other of Object.keys(WORD_SECONDS)) if (other !== word) ai.goals.release(`word:${other}`)
			planned.give(ai.squads.make(WORD_SQUAD, ids, { owner }))
			ai.decide(`told "${word}": ${planned.what}`, { kind: 'word' })
		}
		return {
			id: 'words',
			phase: 'hear',
			after: ['rules'],
			think: () => {
				for (const told of [...ai.told()]) {
					const data = (told.data && typeof told.data === 'object' ? told.data : {}) as WordData
					switch (told.word) {
						case 'attack':
							ai.takeTold('attack')
							order('attack', data, (ids) => {
								const centre = ai.view.mine.where((unit) => ids.includes(unit.id)).centre()
								const target = point(data.at) ?? (centre && ai.view.enemies.known().buildings().nearest(centre)) ?? ai.options.enemyBases?.[0]
								if (!target) {
									ai.decide('told "attack", and knows of nowhere to attack', { kind: 'word' })
									return undefined
								}
								const at = { x: target.x, z: target.z }
								return {
									what: `the army of ${ids.length} attacks at (${Math.round(target.x)}, ${Math.round(target.z)})`,
									give: (squad) => squad.attack(at)
								}
							})
							break
						case 'defend':
							ai.takeTold('defend')
							order('defend', data, (ids) => {
								const home = ai.view.home()
								const target = point(data.at) ?? (home && { x: home.x, z: home.z })
								if (!target) return undefined
								return {
									what: `the army of ${ids.length} goes to fight at (${Math.round(target.x)}, ${Math.round(target.z)})`,
									give: (squad) => squad.defend(target)
								}
							})
							break
						case 'retreat':
							ai.takeTold('retreat')
							order('retreat', data, (ids) => {
								const home = ai.view.home()
								if (!home) return undefined
								const at = { x: home.x, z: home.z }
								return { what: `the army of ${ids.length} comes home`, give: (squad) => squad.retreat(at, 'told to') }
							})
							break
						case 'hold':
							ai.takeTold('hold')
							order('hold', data, (ids) => {
								return { what: `the army of ${ids.length} holds where it stands`, give: (squad) => squad.task('hold', {}) }
							})
							break
						case 'pause':
							ai.takeTold('pause')
							ai.paused = true
							ai.decide('told "pause": sits still until told "resume"', { kind: 'word' })
							break
					}
				}
			}
		}
	} })
