import {
	gameOver,
	abilityCast,
	bounty as bountyEvent,
	constructionFinished,
	damaged,
	entityDied as entityDiedEvent,
	healed,
	heroLevelUp,
	itemPicked,
	resourcesDeposited,
	resourcesSpent,
	traded,
	unitHired,
	unitTrained,
	xpGained
} from '#engine/engineEvents'
import { defineComponent, type Component } from './components'
import type { Entity, PlayerId } from './entity'
import type { EventKey } from './events'
import type { Rules } from './game'
import type { System } from './registry'
import type { World } from './world'
import { boughtBack, heroAssisted, heroOf, heroState, killStreak } from './hero'
import { snapshotField } from './replication'
import type { SessionView } from './replication'

/*
 * The score (a classic RTS score screen): numbers about each player that the rules count as the game goes, from the
 * world's events and from the game's own code. Counted where the rules run, so every machine has the same; kept in the
 * world's state (`core.score`), so a save and a replay have them; told to the players in their snapshots
 * (`Snapshot.score`), each the players the game lets them see (`ScoreSettings.live`, `end`). Nothing is counted for a
 * game that does not ask (`RuleSettings.score`); `presetScore()` is the engine's whole set, to take or pick from.
 */

/**
 * How a stat takes what it is told: `sum` adds it up (the default), `count` adds one each time whatever the amount,
 * `max` keeps the most it was told, `min` the least, `last` what it was told last (a gauge: the army now)
 *
 * @beta
 */
export type ScoreKind = 'sum' | 'count' | 'max' | 'min' | 'last'

/**
 * How a stat's number reads on a screen: a whole `number` (the default), a `decimal` one, a `percent` (0..1), or
 * `time` (seconds, as 3:05). A screen's own (`GameView.hud.score.format`) goes over it
 *
 * @beta
 */
export type ScoreFormat = 'number' | 'decimal' | 'percent' | 'time'

/**
 * What a stat is told of an event, for a player: how much (`amount`, 1 when left out) and what of (`type`: a unit
 * type, an ability, anything the stat is split by, `ScoreStatDef.byType`)
 *
 * @beta
 */
export interface ScoreCount {
	/** Whose number it is */
	player: PlayerId
	/** How much: 1 when left out */
	amount?: number
	/** What it was counted of, for a stat kept `byType`: a unit type, an ability */
	type?: string
}

/**
 * What a stat's source makes of an event: nothing to count (`undefined`), one player (one more for them), what one
 * player is counted, or several of those
 *
 * @beta
 */
export type ScoreCounted = PlayerId | ScoreCount | readonly ScoreCount[] | undefined | void

/**
 * Where a stat's numbers come from: an event of the world's (`'entityDied'`) or of the game's own (`defineEvent`), and
 * what it counts of each (`scoreOn`)
 *
 * @beta
 */
export interface ScoreSource {
	/** The event: one of the engine's (`entityDied`) or of the game's own (`defineEvent`) */
	event: EventKey<any>
	/** What it counts of each: nothing, a player, or what a player is counted */
	count(payload: any, world: World): ScoreCounted
}

/**
 * A number the score keeps for each player (`RuleSettings.score`, `defineStat`): what it is called, how it adds up, where
 * it comes from, and how it is shown. One with no source is counted by the game's code alone (`world.score.add`)
 *
 * @beta
 */
export interface ScoreStatDef {
	/** Its own, among the game's stats: `world.score.add(player, id, …)` names it */
	id: string
	/** What it is called on a screen: its id when left out */
	label?: string
	/** What the screen says it is, in a tip */
	description?: string
	/** The tab of the score screen it is in: `units`, `heroes`, `resources`, `combat`, or the game's own. `other` when left out */
	category?: string
	/** How it adds up: `sum` when left out, `last` for one that only samples */
	kind?: ScoreKind
	/** The events it is counted from */
	from?: ScoreSource | readonly ScoreSource[]
	/**
	 * A gauge: what it is for a player now (their supply used, their gold), read once a second and at each point of the
	 * timeline, and taken as `kind` says (`last` when left out). Nothing taken for `undefined`
	 */
	sample?(world: World, player: PlayerId): number | undefined
	/** Kept by what it was counted of too (`ScoreCount.type`): units killed by unit type, abilities cast by ability */
	byType?: boolean
	/** On the timeline: sampled every `ScoreSettings.every` seconds, for a screen's graph */
	timeline?: boolean
	/** How its number is written: `number` (when left out), `decimal`, `percent` (0 to 1), `time` (seconds) */
	format?: ScoreFormat
	/** Counted, and not on the score screen: for the game's own use (an achievement, a mission's goal) */
	hidden?: boolean
}

/**
 * Who of the players is told a player's numbers: that player alone (`own`), their side (`allies`), `everyone`, or
 * `none`; or a function of the world, who is told (`undefined` for an observer) and whose numbers they are
 *
 * @beta
 */
export type ScoreAudience = 'own' | 'allies' | 'everyone' | 'none' | ((world: World, viewer: PlayerId | undefined, player: PlayerId) => boolean)

/**
 * What a game counts of its players (`RuleSettings.score`): the stats, how often the timeline is sampled, and who is told
 * what while the game goes on and after it ended. `presetScore()` makes one of the engine's stats
 *
 * @beta
 */
export interface ScoreSettings {
	/** The stats, or what makes them of the game (the engine's set makes one of each resource) */
	stats: readonly ScoreStatDef[] | ((game: Rules) => readonly ScoreStatDef[])
	/** Seconds between two points of the timeline: 10 when left out, 0 for no timeline */
	every?: number
	/**
	 * Points the timeline keeps at most: past it, every other point goes and they are twice as far apart, so a long
	 * game keeps its whole story in as much room. 360 when left out
	 */
	maxPoints?: number
	/** Who is told a player's numbers while the game goes on: their side (`allies`) when left out. An observer is told everyone's */
	live?: ScoreAudience
	/** Who is told them once the game is decided: `everyone` when left out */
	end?: ScoreAudience
	/** Seconds between two tellings of the numbers to the screens while the game goes on: 1 when left out */
	refresh?: number
	/** Whose numbers are kept: every player but the neutral ones and the creeps when left out */
	counts?(world: World, player: PlayerId): boolean
	/** The tabs of the score screen, in order, with their names: those of the stats, in the order met, when left out */
	categories?: readonly { id: string; label: string }[]
}

/**
 * The score's rules, its stats made: what the registry keeps (`registry.score`)
 *
 * @beta
 */
export interface ResolvedScore {
	/** The rules as the game gave them */
	readonly rules: ScoreSettings
	/** Every stat, made */
	readonly stats: readonly ScoreStatDef[]
	/** Every stat by its id */
	readonly byId: ReadonlyMap<string, ScoreStatDef>
	/** The tabs of the score screen, in order */
	readonly categories: readonly { id: string; label: string }[]
}

/**
 * What the score keeps in the world (`world.state(scoreData)`), plain data for a save: by stat, by player, the number;
 * by stat, player and type, the numbers of a stat kept `byType`; the ticks of the timeline's points, and by stat and
 * player, the number at each
 *
 * @beta
 */
export interface ScoreData {
	/** By stat, by player: the number */
	values: Record<string, Record<number, number>>
	/** By stat, player and type: the numbers of a stat kept `byType` */
	types: Record<string, Record<number, Record<string, number>>>
	/** Ticks between two points of the timeline, as it is now (doubled each time it was thinned) */
	every: number
	/** The ticks of the timeline's points */
	ticks: number[]
	/** By stat and player: the number at each point of the timeline */
	line: Record<string, Record<number, number[]>>
}

/**
 * The world's component the score is kept in (`core.score`, on the world's own entity): what a save keeps of it
 *
 * @beta
 */
export const scoreData: Component<ScoreData> = defineComponent<ScoreData>({ id: 'core.score', default: () => ({ values: {}, types: {}, every: 0, ticks: [], line: {} }) })

/**
 * What a player is told of the score (`Snapshot.score`): the numbers of the players they may see, as they stood at
 * `tick`. Rounded to hundredths
 *
 * @beta
 */
export interface ScoreState {
	/** The tick the numbers stood at */
	tick: number
	/** The game is decided: these are the numbers it ended with, told as `ScoreSettings.end` says */
	final: boolean
	/** Whose numbers are in it */
	players: PlayerId[]
	/** By stat, by player */
	values: Record<string, Record<number, number>>
	/** By stat, by player, by type: of the stats kept `byType` */
	types?: Record<string, Record<number, Record<string, number>>>
}

/**
 * The timeline a player is told (`Snapshot.scoreLine`): the ticks of its points, and by stat and player the number at
 * each, for the players they may see
 *
 * @beta
 */
export interface ScoreLineState {
	/** Seconds between two points */
	every: number
	/** The ticks of its points */
	ticks: number[]
	/** By stat and player: the number at each point */
	values: Record<string, Record<number, number[]>>
}

/**
 * A source of a stat, typed by its event, the engine's or the game's own: `scoreOn(entityDied, ({ entity, killer }) =>
 * killer && { player: killer.owner })`
 *
 * @beta
 */
export function scoreOn<T>(event: EventKey<T>, count: (payload: T, world: World) => ScoreCounted): ScoreSource {
	return { event, count }
}

/**
 * A stat of the game's own, for `RuleSettings.score`: `defineStat({ id: 'towersLost', label: 'Towers lost', category: 'units',
 * from: scoreOn(entityDied, ({ entity }) => entity.def.tags?.includes('tower') ? entity.owner : undefined) })`.
 * One with no source is counted in code (`world.score.add(player, 'towersLost')`)
 *
 * @public
 */
export function defineStat(def: ScoreStatDef): ScoreStatDef {
	return def
}

const CATEGORY_LABELS: Record<string, string> = { units: 'Units', heroes: 'Heroes', resources: 'Resources', combat: 'Combat', other: 'Other' }

/** The score's rules with their stats made of the game, checked: an id twice, or a timeline of no length, throws */
export function resolveScore(rules: ScoreSettings | undefined | null, game: Rules): ResolvedScore | null {
	if (!rules) return null
	const stats = typeof rules.stats === 'function' ? rules.stats(game) : rules.stats
	const byId = new Map<string, ScoreStatDef>()
	for (const stat of stats) {
		if (byId.has(stat.id)) throw new Error(`The score has the stat "${stat.id}" twice`)
		byId.set(stat.id, stat)
	}
	if (rules.every !== undefined && !(rules.every >= 0)) throw new Error(`The score's timeline is sampled every ${rules.every} seconds: 0 or more`)
	const categories = [...(rules.categories ?? [])]
	for (const stat of stats) {
		const id = stat.category ?? 'other'
		if (!stat.hidden && !categories.some((category) => category.id === id)) categories.push({ id, label: CATEGORY_LABELS[id] ?? id })
	}
	return { rules, stats, byId, categories }
}

/** What a kind makes of a number and what is told */
function combine(kind: ScoreKind | undefined, before: number | undefined, amount: number): number {
	switch (kind) {
		case 'count':
			return (before ?? 0) + 1
		case 'max':
			return before === undefined ? amount : Math.max(before, amount)
		case 'min':
			return before === undefined ? amount : Math.min(before, amount)
		case 'last':
			return amount
		default:
			return (before ?? 0) + amount
	}
}

/** Rounded to hundredths, for the wire */
const hundredths = (value: number) => Math.round(value * 100) / 100

/**
 * The score of a world (`world.score`): counts what its stats are told of the world's events, takes the gauges and
 * the timeline's points, and is what the game's code counts with, and reads, in the rules. What it keeps is the
 * world's state (`scoreData`); nothing of it is kept here but what is made again from the game
 *
 * @beta
 */
export class Score {
	/** Goes up with every change of a number: what a session tells the screens again by */
	version = 0
	/** Goes up with every point of the timeline */
	lineVersion = 0
	private offs: (() => void)[] = []

	constructor(private readonly world: World) {
		this.listen()
	}

	/** The game's score, as its rules say: none for a game that counts nothing */
	get rules(): ResolvedScore | null {
		return this.world.registry.score
	}

	/** Whether the game counts anything */
	get on(): boolean {
		return this.world.registry.score !== null
	}

	/** The stats, in order */
	stats(): readonly ScoreStatDef[] {
		return this.rules?.stats ?? []
	}

	/** Hears the events the stats are counted from: again when the game takes a new version (`reloadGame`) */
	listen(): void {
		for (const off of this.offs) off()
		this.offs = []
		const score = this.rules
		if (!score) return
		const byEvent = new Map<string, { key: EventKey<unknown>; list: { stat: ScoreStatDef; source: ScoreSource }[] }>()
		for (const stat of score.stats) {
			const sources = !stat.from ? [] : Array.isArray(stat.from) ? (stat.from as readonly ScoreSource[]) : [stat.from as ScoreSource]
			for (const source of sources) {
				let heard = byEvent.get(source.event.id)
				if (!heard) byEvent.set(source.event.id, (heard = { key: source.event, list: [] }))
				heard.list.push({ stat, source })
			}
		}
		const world = this.world
		for (const { key, list } of byEvent.values()) {
			this.offs.push(
				world.events.on(key, (payload: unknown) => {
					for (let i = 0; i < list.length; i++) {
						const { stat, source } = list[i]
						// one switched off for having thrown counts nothing more
						if (world.disabled.size && world.disabled.has(`listener:score:${stat.id}`)) continue
						let counted: ScoreCounted
						try {
							counted = source.count(payload, world)
						} catch (error) {
							world.caught(error, { kind: 'listener', id: `score:${stat.id}` })
							continue
						}
						this.take(stat, counted)
					}
				})
			)
		}
		// the last of the gauges and a last point, as the game is decided
		this.offs.push(world.events.on(gameOver, () => this.sample(true)))
	}

	private take(stat: ScoreStatDef, counted: ScoreCounted): void {
		if (counted === undefined || counted === null) return
		if (typeof counted === 'number') this.put(stat, counted, 1, undefined)
		else if (Array.isArray(counted)) for (const each of counted as readonly ScoreCount[]) this.put(stat, each.player, each.amount ?? 1, each.type)
		else {
			const each = counted as ScoreCount
			this.put(stat, each.player, each.amount ?? 1, each.type)
		}
	}

	/** Whether a player's numbers are kept: as the rules say, every player but the neutral ones and the creeps when they do not */
	counts(player: PlayerId): boolean {
		const own = this.rules?.rules.counts
		if (own) return own(this.world, player)
		const found = this.world.players.get(player)
		return !!found && !found.neutral && !found.creeps
	}

	/** Who `counts`, by player id, where the rules leave it to the engine (whether a player is neutral never changes) */
	private counted: boolean[] = []

	/** The players whose numbers are kept, by id */
	players(): PlayerId[] {
		const players: PlayerId[] = []
		for (const id of this.world.players.keys()) if (this.counts(id)) players.push(id)
		return players.sort((a, b) => a - b)
	}

	private put(stat: ScoreStatDef, player: PlayerId, amount: number, type: string | undefined): void {
		if (!Number.isFinite(amount)) return
		if (this.rules!.rules.counts ? !this.counts(player) : !(this.counted[player] ??= this.counts(player))) return
		const data = this.world.state(scoreData)
		const values = (data.values[stat.id] ??= {})
		values[player] = combine(stat.kind, values[player], amount)
		if (stat.byType && type !== undefined) {
			const types = ((data.types[stat.id] ??= {})[player] ??= {})
			types[type] = combine(stat.kind, types[type], amount)
		}
		this.version++
	}

	private stat(id: string): ScoreStatDef {
		const stat = this.rules?.byId.get(id)
		if (!stat) {
			throw new Error(
				this.rules
					? `The score has no stat "${id}": give it in RuleSettings.score (defineStat)`
					: `The game counts no score: give RuleSettings.score (presetScore(), or stats of its own) to count "${id}"`
			)
		}
		return stat
	}

	/** Counts something for a player, as the stat's kind takes it (adds it up for a sum): one when no amount is given */
	add(player: PlayerId, id: string, amount = 1, type?: string): void {
		this.put(this.stat(id), player, amount, type)
	}

	/** Sets a player's number, whatever the stat's kind */
	set(player: PlayerId, id: string, value: number, type?: string): void {
		this.put({ ...this.stat(id), kind: 'last' }, player, value, type)
	}

	/** A player's number of a stat: 0 for one never counted */
	get(player: PlayerId, id: string): number {
		return this.world.state(scoreData).values[id]?.[player] ?? 0
	}

	/** A player's numbers of a stat kept by type, by type */
	byType(player: PlayerId, id: string): Readonly<Record<string, number>> {
		return this.world.state(scoreData).types[id]?.[player] ?? {}
	}

	/** A team's number of a stat: its players' added up, or the most or the least of them for `max` and `min` */
	team(team: number, id: string): number {
		const stat = this.stat(id)
		let total: number | undefined
		for (const player of this.players()) {
			if (this.world.player(player).team !== team) continue
			const value = this.get(player, id)
			total = stat.kind === 'max' || stat.kind === 'min' ? (total === undefined ? value : combine(stat.kind, total, value)) : (total ?? 0) + value
		}
		return total ?? 0
	}

	/** The timeline of a player's number of a stat on it: its points, at `ticks` */
	timeline(player: PlayerId, id: string): { ticks: readonly number[]; values: readonly number[] } {
		const data = this.world.state(scoreData)
		return { ticks: data.ticks, values: data.line[id]?.[player] ?? [] }
	}

	/** Reads the gauges, and on a point of the timeline (or `point`) takes a point. Run once a second by the score's system */
	sample(point = false): void {
		const score = this.rules
		if (!score) return
		const { world } = this
		const players = this.players()
		for (const stat of score.stats) {
			if (!stat.sample || (world.disabled.size && world.disabled.has(`system:score:${stat.id}`))) continue
			const kind = stat.kind ?? 'last'
			for (const player of players) {
				let value: number | undefined
				try {
					value = stat.sample(world, player)
				} catch (error) {
					world.caught(error, { kind: 'system', id: `score:${stat.id}` })
					continue
				}
				if (value !== undefined) this.put(stat.kind ? stat : { ...stat, kind }, player, value, undefined)
			}
		}
		const data = world.state(scoreData)
		const every = Math.round((score.rules.every ?? 10) * world.tickRate)
		if (every <= 0) return
		if (!data.every) data.every = every
		const due = data.ticks.length === 0 || world.tick - data.ticks[data.ticks.length - 1] >= data.every
		if (!due && !(point && data.ticks[data.ticks.length - 1] !== world.tick)) return
		data.ticks.push(world.tick)
		for (const stat of score.stats) {
			if (!stat.timeline) continue
			const line = (data.line[stat.id] ??= {})
			for (const player of players) {
				const points = (line[player] ??= [])
				// a player whose numbers began to be kept late starts at nothing
				while (points.length < data.ticks.length - 1) points.push(0)
				points.push(data.values[stat.id]?.[player] ?? 0)
			}
		}
		// a long game keeps its whole story: every other point goes, and they are twice as far apart
		const max = Math.max(score.rules.maxPoints ?? 360, 8)
		if (data.ticks.length > max) {
			const keep = (list: number[]) => list.filter((_, i) => i % 2 === 0 || i === list.length - 1)
			data.ticks = keep(data.ticks)
			for (const lines of Object.values(data.line)) for (const player in lines) lines[player] = keep(lines[player])
			data.every *= 2
		}
		this.lineVersion++
		this.version++
	}

	/** Whether `viewer` (`undefined` for an observer) is told `player`'s numbers now */
	tells(viewer: PlayerId | undefined, player: PlayerId, final: boolean): boolean {
		const rules = this.rules?.rules
		if (!rules) return false
		const audience = final ? (rules.end ?? 'everyone') : (rules.live ?? 'allies')
		if (typeof audience === 'function') return audience(this.world, viewer, player)
		if (audience === 'none') return false
		if (viewer === undefined || audience === 'everyone') return true
		if (audience === 'own') return viewer === player
		return viewer === player || this.world.player(viewer).team === this.world.player(player).team
	}

	/** What `viewer` is told of the numbers (`Snapshot.score`): nothing for a game that counts none, or a viewer told of no one */
	stateFor(viewer: PlayerId | undefined, final: boolean): ScoreState | undefined {
		const score = this.rules
		if (!score) return undefined
		const players = this.players().filter((player) => this.tells(viewer, player, final))
		if (!players.length) return undefined
		const data = this.world.state(scoreData)
		const values: ScoreState['values'] = {}
		let types: ScoreState['types']
		for (const stat of score.stats) {
			const all = data.values[stat.id]
			if (all) {
				const told: Record<number, number> = {}
				for (const player of players) if (player in all) told[player] = hundredths(all[player])
				values[stat.id] = told
			}
			const byType = stat.byType ? data.types[stat.id] : undefined
			if (byType) {
				const told: Record<number, Record<string, number>> = {}
				for (const player of players) {
					if (!byType[player]) continue
					const each: Record<string, number> = {}
					for (const type in byType[player]) each[type] = hundredths(byType[player][type])
					told[player] = each
				}
				;(types ??= {})[stat.id] = told
			}
		}
		return { tick: this.world.tick, final, players, values, ...(types && { types }) }
	}

	/** What `viewer` is told of the timeline (`Snapshot.scoreLine`): nothing without one */
	lineFor(viewer: PlayerId | undefined, final: boolean): ScoreLineState | undefined {
		const score = this.rules
		if (!score) return undefined
		const data = this.world.state(scoreData)
		if (!data.ticks.length) return undefined
		const players = this.players().filter((player) => this.tells(viewer, player, final))
		if (!players.length) return undefined
		const values: ScoreLineState['values'] = {}
		for (const stat in data.line) {
			const told: Record<number, number[]> = {}
			for (const player of players) if (data.line[stat][player]) told[player] = data.line[stat][player].map(hundredths)
			values[stat] = told
		}
		return { every: data.every / this.world.tickRate, ticks: [...data.ticks], values }
	}
}

/** The score's system: the gauges once a second, a point of the timeline when one is due. Only in a game that counts */
export function scoreSystem(world: World): System {
	return {
		name: 'score',
		phase: 'cleanup',
		every: Math.max(Math.round(world.tickRate), 1),
		update: (world) => world.score.sample()
	}
}

// ---- the engine's stats (`presetScore`)

const enemies = (world: World, a: PlayerId, b: PlayerId) => world.areEnemies(a, b)

/** Whether a death is a loss: what was cancelled, ran out, was removed, a tree felled or a mine dry is not */
const lost = (reason: string) =>
	reason !== 'cancelled' && reason !== 'expired' && reason !== 'removed' && reason !== 'depleted' && reason !== 'felled'

const killedBy = (world: World, entity: Entity, killer: Entity | undefined) =>
	killer && enemies(world, killer.owner, entity.owner) ? killer.owner : undefined

/**
 * The stats `presetScore` has, by id, those of each resource made of the game (`gathered.gold`, `spent.gold`...)
 *
 * @beta
 */
export function engineStats(game: Rules): ScoreStatDef[] {
	const resources = game.resources ?? []
	const currency = game.currency ?? resources[0]?.id
	return [
		// units
		defineStat({ id: 'unitsProduced', label: 'Units produced',
			category: 'units',
			byType: true,
			from: [
				scoreOn(unitTrained, ({ unit }) => ({ player: unit.owner, type: unit.def.id })),
				scoreOn(unitHired, ({ unit, player }) => ({ player, type: unit.def.id }))
			] }),
		defineStat({ id: 'unitsKilled', label: 'Units killed',
			category: 'units',
			byType: true,
			timeline: true,
			from: scoreOn(entityDiedEvent, ({ entity, killer }, world) => {
				if (!entity.isUnit) return undefined
				const by = killedBy(world, entity, killer)
				return by === undefined ? undefined : { player: by, type: entity.def.id }
			}) }),
		defineStat({ id: 'unitsLost', label: 'Units lost',
			category: 'units',
			byType: true,
			from: scoreOn(entityDiedEvent, ({ entity, reason }) =>
				entity.isUnit && lost(reason) ? { player: entity.owner, type: entity.def.id } : undefined
			) }),
		defineStat({ id: 'buildingsBuilt', label: 'Buildings built',
			category: 'units',
			byType: true,
			from: scoreOn(constructionFinished, (building) => ({ player: building.owner, type: building.def.id })) }),
		defineStat({ id: 'buildingsRazed', label: 'Buildings razed',
			category: 'units',
			byType: true,
			from: scoreOn(entityDiedEvent, ({ entity, killer }, world) => {
				if (!entity.isBuilding) return undefined
				const by = killedBy(world, entity, killer)
				return by === undefined ? undefined : { player: by, type: entity.def.id }
			}) }),
		defineStat({ id: 'buildingsLost', label: 'Buildings lost',
			category: 'units',
			from: scoreOn(entityDiedEvent, ({ entity, reason }) => (entity.isBuilding && lost(reason) ? entity.owner : undefined)) }),
		defineStat({ id: 'army', label: 'Army',
			description: 'The supply used now',
			category: 'units',
			kind: 'last',
			timeline: true,
			sample: (world, player) => world.player(player).supplyUsed }),
		defineStat({ id: 'largestArmy', label: 'Largest army',
			description: 'The most supply used at once',
			category: 'units',
			kind: 'max',
			sample: (world, player) => world.player(player).supplyUsed }),
		// heroes
		defineStat({ id: 'heroesKilled', label: 'Heroes killed',
			category: 'heroes',
			byType: true,
			from: scoreOn(entityDiedEvent, ({ entity, killer }, world) => {
				if (!entity.has(heroState)) return undefined
				const by = killedBy(world, entity, killer)
				return by === undefined ? undefined : { player: by, type: entity.def.id }
			}) }),
		defineStat({ id: 'heroesLost', label: 'Heroes lost',
			category: 'heroes',
			from: scoreOn(entityDiedEvent, ({ entity, reason }) => (heroOf(entity) && lost(reason) ? entity.owner : undefined)) }),
		defineStat({ id: 'heroAssists', label: 'Assists',
			description: 'Heroes killed with the help of its heroes: hurt by them, or their killer healed, shielded or buffed',
			category: 'heroes',
			byType: true,
			from: scoreOn(heroAssisted, ({ player, type }) => ({ player, type })) }),
		defineStat({ id: 'longestKillStreak', label: 'Longest kill streak',
			description: 'The most heroes one of its heroes killed without dying',
			category: 'heroes',
			kind: 'max',
			from: scoreOn(killStreak, ({ player, streak, type }) => ({ player, amount: streak, type })) }),
		defineStat({ id: 'buybacks', label: 'Buybacks',
			category: 'heroes',
			from: scoreOn(boughtBack, ({ player, type }) => ({ player, type })) }),
		defineStat({ id: 'highestHeroLevel', label: 'Highest hero level',
			category: 'heroes',
			kind: 'max',
			from: scoreOn(heroLevelUp, ({ hero, level }) => ({ player: hero.owner, amount: level, type: hero.def.id })) }),
		defineStat({ id: 'experience', label: 'Experience gained',
			category: 'heroes',
			byType: true,
			from: scoreOn(xpGained, ({ hero, amount }) => ({ player: hero.owner, amount, type: hero.def.id })) }),
		defineStat({ id: 'creepsKilled', label: 'Creeps killed',
			category: 'heroes',
			from: scoreOn(entityDiedEvent, ({ entity, killer }, world) => (killer && world.player(entity.owner).creeps ? killer.owner : undefined)) }),
		defineStat({ id: 'itemsObtained', label: 'Items obtained',
			category: 'heroes',
			byType: true,
			from: scoreOn(itemPicked, ({ entity, item }) => ({ player: entity.owner, type: item.item })) }),
		defineStat({ id: 'abilitiesCast', label: 'Abilities cast',
			category: 'heroes',
			byType: true,
			from: scoreOn(abilityCast, ({ caster, ability }) => ({ player: caster.owner, type: ability.id })) }),
		// combat
		defineStat({ id: 'damageDealt', label: 'Damage dealt',
			category: 'combat',
			byType: true,
			timeline: true,
			from: scoreOn(damaged, ({ target, source, amount }, world) =>
				source && enemies(world, source.owner, target.owner) ? { player: source.owner, amount, type: source.def.id } : undefined
			) }),
		defineStat({ id: 'damageTaken', label: 'Damage taken',
			category: 'combat',
			from: scoreOn(damaged, ({ target, amount }) => ({ player: target.owner, amount })) }),
		defineStat({ id: 'healing', label: 'Healing done',
			category: 'combat',
			byType: true,
			from: scoreOn(healed, ({ target, source, amount }) => ({ player: (source ?? target).owner, amount, type: (source ?? target).def.id })) }),
		// resources
		...resources.flatMap((resource) => [
			defineStat({ id: `gathered.${resource.id}`, label: `${resource.name} gathered`,
				category: 'resources',
				timeline: resource.id === currency,
				from: scoreOn(resourcesDeposited, ({ player, kind, amount }) => (kind === resource.id ? { player, amount } : undefined)) }),
			defineStat({ id: `spent.${resource.id}`, label: `${resource.name} spent`,
				category: 'resources',
				byType: true,
				from: scoreOn(resourcesSpent, ({ player, cost, on, refund }) =>
					cost[resource.id] ? { player, amount: refund ? -cost[resource.id] : cost[resource.id], type: on } : undefined
				) }),
			...(resource.upkeep
				? [
						defineStat({ id: `upkeep.${resource.id}`, label: `${resource.name} lost to upkeep`,
							category: 'resources',
							from: scoreOn(resourcesDeposited, ({ player, kind, upkeep }) =>
								kind === resource.id && upkeep ? { player, amount: upkeep } : undefined
							) })
					]
				: [])
		]),
		...(currency
			? [
					defineStat({ id: 'bounty', label: 'Bounty',
						description: `${resources.find((resource) => resource.id === currency)?.name ?? currency} for kills`,
						category: 'resources',
						from: scoreOn(bountyEvent, ({ player, amount }) => ({ player, amount })) })
				]
			: []),
		// what went between allies, in a game with something to give
		...(resources.length
			? [
					defineStat({ id: 'tradedOut', label: 'Given to allies',
						category: 'resources',
						byType: true,
						from: scoreOn(traded, ({ from, resource, sent }) => ({ player: from, amount: sent, type: resource })) }),
					defineStat({ id: 'tradedIn', label: 'Given by allies',
						category: 'resources',
						byType: true,
						from: scoreOn(traded, ({ to, resource, received }) => ({ player: to, amount: received, type: resource })) })
				]
			: [])
	]
}

/**
 * What `presetScore` is given: which of the engine's stats (`only`, or all but `without`), stats of the game's own
 * after them, and the score's other rules
 *
 * @beta
 */
export interface PresetScoreOptions extends Omit<ScoreSettings, 'stats'> {
	/** Only these of the engine's stats, by id (`gathered` for every `gathered.<resource>`) */
	only?: readonly string[]
	/** The engine's stats but these, by id or as `only` */
	without?: readonly string[]
	/** Stats of the game's own, after the engine's */
	stats?: readonly ScoreStatDef[]
}

/**
 * The engine's score, for `RuleSettings.score`: a classic RTS score screen. Units produced, killed and lost, buildings
 * built, razed and lost, the army and the largest, heroes killed and lost, the highest hero level, experience, creeps
 * killed, items obtained, abilities cast, damage dealt and taken, healing, and of each resource what was gathered,
 * spent and lost to upkeep, the bounty and what went between allies
 *
 * @public
 */
export function presetScore(options: PresetScoreOptions = {}): ScoreSettings {
	const { only, without, stats: own = [], ...rules } = options
	const named = (list: readonly string[] | undefined, id: string) => !!list?.some((name) => name === id || id.startsWith(`${name}.`))
	return {
		...rules,
		stats: (game) => [...engineStats(game).filter((stat) => (!only || named(only, stat.id)) && !named(without, stat.id)), ...own]
	}
}

/** What a seat was last told of the score, and when: told again once `refresh` seconds passed and it changed, or as the game is decided */
interface ScoreTold {
	score?: ScoreState
	line?: ScoreLineState
	tick: number
	version: number
	lineVersion: number
	final: boolean
}

const TOLD = {}

/** What the seat is told of the score now: the same objects while nothing new is to be told */
function scoreTold(view: SessionView): ScoreTold | undefined {
	const { world } = view
	const counted = world.score.rules
	if (!counted || view.forComputer) return undefined
	const told = view.keep<ScoreTold>(TOLD, () => ({ tick: -Infinity, version: -1, lineVersion: -1, final: false }))
	// asked again within a tick (the score's part, then its line's), it tells the same: nothing new is due
	const final = world.winner !== null || world.failure !== null
	const viewer = view.observer ? undefined : view.player
	const refresh = Math.max(Math.round((counted.rules.refresh ?? 1) * world.tickRate), 1)
	const due = final !== told.final || (world.tick - told.tick >= refresh && world.score.version !== told.version)
	if (due) {
		told.score = world.score.stateFor(viewer, final)
		told.tick = world.tick
		told.version = world.score.version
	}
	if (final !== told.final || world.score.lineVersion !== told.lineVersion) {
		told.line = world.score.lineFor(viewer, final)
		told.lineVersion = world.score.lineVersion
	}
	told.final = final
	return told
}

/** The score the player is told (`Snapshot.score`) */
export const scorePart = snapshotField('score', (view) => scoreTold(view)?.score)

/** The score's line over time the player is told (`Snapshot.scoreLine`) */
export const scoreLinePart = snapshotField('scoreLine', (view) => scoreTold(view)?.line)
