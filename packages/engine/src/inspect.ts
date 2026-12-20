import { harvesterOf } from './orders/harvest'
import { dashing } from './dashing'
import { productionOf } from './systems/productionQueue'
import { deposit, Entity, type EntityId, fighting, moving, type PlayerId } from './entity'
import { isGameEvent } from './events'
import type { AiReport } from './ai/report'
import type { Vec2 } from './math'
import { statsOf } from './stats'
import type { World } from './world'

/**
 * What the debug tools see of the rules: everything in the world (`listWorld`), an entity, a player or the world as the
 * rules have it (`inspect`), a number of it changed (`setInspected`), and the events and hooks of the last seconds
 * (`EventLog`). Everything they give is plain data,
 * so that it can come from a simulation that runs somewhere else, the way the snapshots do
 */

/**
 * A value as plain data, to be shown: entities become `footman#12`, definitions their id, numbers are rounded, and
 * what is deep or long is cut short
 *
 * @internal
 */
export function summarize(value: unknown, depth = 0): unknown {
	if (value === null || value === undefined || typeof value === 'string' || typeof value === 'boolean') return value
	if (typeof value === 'number') return Number.isInteger(value) || !Number.isFinite(value) ? value : Math.round(value * 1000) / 1000
	if (typeof value === 'function') return undefined
	if (typeof value !== 'object') return String(value)
	if (value instanceof Entity) return `${value.def.id}#${value.id}`
	if (value instanceof Map || value instanceof Set) return `${value.constructor.name}(${value.size})`
	if (ArrayBuffer.isView(value)) return `${value.constructor.name}(${(value as unknown as ArrayLike<number>).length})`
	if (Array.isArray(value)) {
		if (depth > 3) return `[${value.length}]`
		const items = value.slice(0, 12).map((item) => summarize(item, depth + 1))
		if (value.length > 12) items.push(`… ${value.length - 12} more`)
		return items
	}
	const record = value as Record<string, unknown>
	const plain = Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null
	// what is inside something else and has an id of its own is said by that id: a definition, a projectile
	if (depth > 0 && typeof record.id === 'string' && (!plain || 'name' in record)) return record.id
	if (depth > 0 && typeof record.id === 'number' && !plain) return `${value.constructor.name.toLowerCase()} ${record.id}`
	if (depth > 3) return '{…}'
	const out: Record<string, unknown> = {}
	for (const key in record) {
		const item = summarize(record[key], depth + 1)
		if (item !== undefined) out[key] = item
	}
	return out
}

/**
 * A part of what is inspected, as the inspector shows it
 *
 * @beta
 */
export interface InspectedSection {
	/** The heading of the section in the inspector, such as `stats` or a component's name */
	title: string
	/** What it holds, plain data. Entities in it are written `footman#12`, for the inspector to link to */
	value: unknown
	/** Where it is kept, for `setInspected`. Left out for what is worked out, or not to be changed by hand, like stats */
	path?: (string | number)[]
	/** State of the game's own (a component), rather than the engine's */
	own?: boolean
}

/**
 * What the inspector can look at: an entity, a player, or the world itself
 *
 * @beta
 */
export type InspectTarget = { entity: EntityId } | { player: PlayerId } | { world: true }

/**
 * Something as the simulation has it, for the inspector
 *
 * @beta
 */
export interface Inspection {
	/** What is inspected: an entity by id, a player by id, or the world itself */
	target: InspectTarget
	/** What it is called: `Footman #14`, a player's name, `World` */
	title: string
	/** What else says what it is: type and owner, team */
	about: string
	/** The tick of the simulation the inspection was taken at */
	tick: number
	/** Whether the inspected entity or player is still there; false once it has been removed or defeated */
	alive: boolean
	/** Where it is, for an entity */
	at?: Vec2
	/** What is so of it that is not a number: hidden, asleep, scenery */
	flags: string[]
	/** The parts of it the inspector lists, in order */
	sections: InspectedSection[]
	/**
	 * What the computer that plays a player is thinking, where a brain does (`Brain.report`, with the seat's timing):
	 * what the debug panel's AI tab draws. A computer player of another kind is a section (`Computer player`)
	 */
	ai?: AiReport
}

/** The parts of an entity the engine keeps, by field, with what the inspector calls them */
const PARTS: [keyof Entity, string][] = [
	['orders', 'Orders'],
	['abilities', 'Abilities'],
	['buffs', 'Buffs']
]

/** The engine's parts that are components, by id, with what the inspector calls them */
const PART_COMPONENTS: Record<string, string> = { [moving.id]: 'Movement', [fighting.id]: 'Combat', [deposit.id]: 'Resource' }

/** The numbers of an entity of its own, not in a part */
const OWN_NUMBERS = ['health', 'maxHealth', 'mana', 'maxMana', 'facing', 'expires', 'unseenIn'] as const

/** What `setInspected` may change of an entity: the numbers of its own, the parts and the components. Never where it is, nor its type */
const EDITABLE = new Set<string>([...OWN_NUMBERS, ...PARTS.map(([key]) => key), 'components'])

/** The world's own state the inspector shows apart, rather than as a component */
const TIMERS_STATE = 'core.timers'

/** Whether a timer's data says something about the entity: a field that names it by id */
function mentions(data: unknown, id: EntityId, depth = 0): boolean {
	if (!data || typeof data !== 'object' || depth > 3) return false
	for (const [key, value] of Object.entries(data)) {
		if (typeof value === 'number' && value === id && /id|entity|unit|target|source|caster|owner/i.test(key)) return true
		if (typeof value === 'object' && mentions(value, id, depth + 1)) return true
	}
	return false
}

/** An entity by id as the inspector links to it, or nothing when there is none */
const named = (world: World, id: EntityId | undefined | null): string | undefined => {
	const entity = id ? world.get(id) : undefined
	return entity && `${entity.def.id}#${entity.id}`
}

/**
 * The other entities an entity has to do with, by what they are to it: what it is told to go for, fight, gather
 * from, who put a buff on it; and the other way, who is after it. The world has no tree of entities: these are its
 * relations
 */
function relationsOf(world: World, entity: Entity): Record<string, string> {
	const out: Record<string, string> = {}
	const add = (what: string, id: EntityId | undefined | null) => {
		const name = named(world, id)
		if (name && id !== entity.id) out[what] = name
	}
	entity.orders.forEach((order, index) => add(`orders[${index}] ${order.type}`, order.init.target))
	add('goes to', entity.get(moving)?.goalEntity)
	add('fights', entity.get(fighting)?.autoTarget)
	add('swings at', entity.get(fighting)?.swingTarget)
	add('was hit by', entity.get(fighting)?.lastAttacker)
	add('gathers from', harvesterOf(entity)?.resource)
	add('rallies to', productionOf(entity)?.rally?.target)
	for (const buff of entity.buffs) add(`buff ${buff.id} from`, buff.source)
	let after = 0
	for (const other of world.units.values()) {
		if (other === entity || !other.alive) continue
		if (other.orders[0]?.init.target === entity.id || other.get(fighting)?.autoTarget === entity.id) {
			if (++after > 8) break
			add(`after it ${after}`, other.id)
		}
	}
	return out
}

function inspectEntity(world: World, id: EntityId): Inspection | null {
	const entity = world.get(id)
	if (!entity) return null
	const state: Record<string, unknown> = {}
	for (const key of OWN_NUMBERS) if (entity[key] !== null) state[key] = summarize(entity[key])
	const flags: string[] = []
	if (entity.hidden) flags.push('hidden')
	if (entity.asleep) flags.push('asleep')
	if (entity.unseen) flags.push('unseen')
	if (entity.scenery) flags.push('scenery')
	if (entity.get(dashing)) flags.push('dashing')
	if (entity.scale !== 1) flags.push(`scale ${entity.scale}`)
	if (entity.look) flags.push(`look ${entity.look}`)
	const sections: InspectedSection[] = [
		{ title: 'State', value: state, path: [] },
		{ title: 'Stats', value: summarize({ ...statsOf(world, entity) }) }
	]
	const related = relationsOf(world, entity)
	if (Object.keys(related).length) sections.push({ title: 'Related', value: related })
	for (const [key, title] of PARTS) {
		const value = entity[key]
		if (value === undefined || value === null || (Array.isArray(value) && !value.length)) continue
		sections.push({ title, value: summarize(value), path: [key] })
	}
	for (const [component, value] of Object.entries(entity.components)) {
		const part = PART_COMPONENTS[component]
		sections.push({ title: part ?? component, value: summarize(value), path: ['components', component], own: !part })
	}
	const timers = world.timers.list().filter((timer) => mentions(timer.data, id))
	if (timers.length) sections.push({ title: 'Timers', value: summarize(timers) })
	const owner = world.players.get(entity.owner)?.name ?? String(entity.owner)
	return {
		target: { entity: id },
		title: `${entity.def.name} #${id}`,
		about: `${entity.def.id}, ${owner}`,
		tick: world.tick,
		alive: entity.alive,
		at: { x: entity.pos.x, z: entity.pos.z },
		flags,
		sections
	}
}

/** The components kept in a state store, each a section of its own */
const componentSections = (values: Record<string, unknown>): InspectedSection[] =>
	Object.entries(values)
		.filter(([id]) => id !== TIMERS_STATE)
		.map(([id, value]) => ({ title: id, value: summarize(value), path: ['state', id], own: true }))

function inspectPlayer(world: World, id: PlayerId): Inspection | null {
	const player = world.players.get(id)
	if (!player) return null
	const objectives = world.objectives.of(id)
	const sections: InspectedSection[] = [
		{ title: 'Resources', value: summarize(player.resources), path: ['resources'] },
		{
			title: 'Player',
			value: { team: player.team, supplyUsed: player.supplyUsed, supplyCap: player.supplyCap, entities: world.index.ownedBy(id).size }
		},
		{ title: 'Upgrades', value: Object.fromEntries(player.upgrades), path: ['upgrades'] }
	]
	if (player.researching.size) sections.push({ title: 'Researching', value: [...player.researching] })
	if (objectives.length) sections.push({ title: 'Objectives', value: summarize(objectives) })
	sections.push(...componentSections(player.states.values))
	// the computer that plays it, where one does: what it is thinking, as it says (`ComputerPlayer.inspect`). A brain's
	// is its report, with the seat's milliseconds: the AI tab's
	const seat = world.computers.get(id)
	const thinking = seat?.computer.inspect?.()
	const ai = isReport(thinking) ? { ...thinking, timing: seat!.timing() } : undefined
	if (thinking !== undefined && !ai) sections.push({ title: 'Computer player', value: summarize(thinking) })
	const flags = [player.neutral && 'neutral', player.creeps && 'creeps', player.defeated && 'defeated'].filter((flag): flag is string => !!flag)
	return {
		target: { player: id },
		title: player.name,
		about: `player ${id}, team ${player.team}`,
		tick: world.tick,
		alive: !player.defeated,
		flags,
		sections,
		...(ai && { ai })
	}
}

/** Whether what a computer player says of itself is a brain's report */
const isReport = (value: unknown): value is AiReport =>
	!!value &&
	typeof value === 'object' &&
	(value as AiReport).v === 1 &&
	typeof (value as AiReport).brain === 'string' &&
	Array.isArray((value as AiReport).goals)

function inspectWorld(world: World): Inspection {
	const sections: InspectedSection[] = [
		{
			title: 'World',
			value: summarize({
				tick: world.tick,
				time: world.time,
				hour: world.registry.day ? world.hour : undefined,
				winner: world.winner,
				entities: world.entities.size,
				actors: world.units.size,
				projectiles: world.projectiles.length,
				missiles: world.missiles.length,
				items: world.items.length
			})
		},
		...componentSections(world.states.values),
		{ title: 'Timers', value: summarize(world.timers.list()) },
		{ title: 'Systems', value: world.systems.map((system) => `${system.name} (${system.phase})`) }
	]
	return { target: { world: true }, title: 'World', about: `${world.players.size} players`, tick: world.tick, alive: true, flags: [], sections }
}

/**
 * Something as the simulation has it right now, or null when there is no such entity or player
 *
 * @beta
 */
export function inspect(world: World, target: InspectTarget): Inspection | null {
	if ('entity' in target) return inspectEntity(world, target.entity)
	if ('player' in target) return inspectPlayer(world, target.player)
	return inspectWorld(world)
}

/** Walks a path to what holds the last key. Null when it does not lead anywhere */
function holderOf(root: unknown, path: readonly (string | number)[]): Record<string | number, unknown> | null {
	let holder = root as Record<string | number, unknown>
	for (const key of path.slice(0, -1)) {
		const next = holder[key]
		if (!next || typeof next !== 'object') return null
		holder = next as Record<string | number, unknown>
	}
	return holder
}

/**
 * Changes a number where `inspect` showed it: of an entity `['health']`, `['abilities', 0, 'cooldown']`,
 * `['components', 'td.bounty', 'gold']`; of a player `['resources', 'gold']`, `['upgrades', 'armor']`,
 * `['state', 'td.score', 'kills']`; of the world `['state', 'td.waves', 'wave']`. An entity's health is kept within what
 * it can have, and none left kills it. Whether it was changed: false for what is not a number or a switch (a boolean), or not to be changed
 *
 * @internal
 */
export function setInspected(world: World, target: InspectTarget, path: readonly (string | number)[], value: number | boolean): boolean {
	if (!path.length || (typeof value === 'number' && !Number.isFinite(value))) return false
	const last = path[path.length - 1]
	if ('player' in target) {
		const player = world.players.get(target.player)
		if (!player) return false
		// upgrades go through the player, which tells whatever is worked out from them
		if (path[0] === 'upgrades' && path.length === 2) {
			if (typeof value !== 'number') return false
			player.setUpgrade(String(last), Math.max(0, Math.round(value)))
			return true
		}
		const root = path[0] === 'resources' ? player : path[0] === 'state' ? { state: player.states.values } : null
		const holder = root && holderOf(root, path)
		if (!holder || typeof holder[last] !== typeof value) return false
		holder[last] = value
		return true
	}
	if ('world' in target) {
		if (path[0] !== 'state' || path[1] === TIMERS_STATE) return false
		const holder = holderOf({ state: world.states.values }, path)
		if (!holder || typeof holder[last] !== typeof value) return false
		holder[last] = value
		return true
	}
	const entity = world.get(target.entity)
	if (!entity?.alive || !EDITABLE.has(String(path[0]))) return false
	const holder = holderOf(entity, path)
	if (!holder || typeof holder[last] !== typeof value) return false
	if (typeof value === 'number' && path.length === 1 && last === 'health') {
		if (value <= 0) {
			world.kill(entity)
			return true
		}
		value = Math.min(value, entity.maxHealth)
	}
	if (typeof value === 'number' && path.length === 1 && last === 'mana') value = Math.max(0, Math.min(value, entity.maxMana))
	holder[last] = value
	// levels, buffs and the like go into its stats: they are worked out again
	entity.statsCache = null
	return true
}

/**
 * An entity as the list of all of them shows it
 *
 * @beta
 */
export interface EntityRow {
	/** The entity's id */
	id: EntityId
	/** The id of the entity's unit type */
	type: string
	/** The entity's display name */
	name: string
	/** The player that owns it */
	owner: PlayerId
	/** What kind of thing it is: `unit`, `building` or `resource` */
	kind: string
	/** Its health now */
	health: number
	/** Its largest health */
	maxHealth: number
	/** Type of what it is doing, null for nothing */
	order: string | null
	/** Whether it is scenery, kept out of play and shown as ground dressing */
	scenery: boolean
	/** Whether it is hidden from the players */
	hidden: boolean
}

/**
 * A player as the list shows it
 *
 * @beta
 */
export interface PlayerRow {
	/** The player's id */
	id: PlayerId
	/** The player's name */
	name: string
	/** The team the player is on */
	team: number
	/** Whether it is a neutral player (creeps and the like), not one of the sides */
	neutral: boolean
	/** Whether the player has lost the game */
	defeated: boolean
}

/**
 * Everything in the world, for the list of the debug tools: what is out of sight, hidden or scenery too
 *
 * @beta
 */
export interface WorldListing {
	/** The tick of the simulation the listing was taken at */
	tick: number
	/** Every player of the world, as `PlayerRow` */
	players: PlayerRow[]
	/** Every entity of the world, as `EntityRow`, hidden and scenery ones too */
	entities: EntityRow[]
}

/**
 * Every player and entity of the world, in a few numbers each
 *
 * @internal
 */
export function listWorld(world: World): WorldListing {
	const entities: EntityRow[] = []
	for (const entity of world.entities.values()) {
		if (!entity.alive) continue
		entities.push({
			id: entity.id,
			type: entity.def.id,
			name: entity.def.name,
			owner: entity.owner,
			kind: entity.def.kind,
			health: Math.ceil(entity.health),
			maxHealth: Math.ceil(entity.maxHealth),
			order: entity.orders[0]?.type ?? null,
			scenery: entity.scenery,
			hidden: entity.hidden
		})
	}
	const players = [...world.players.values()].map(({ id, name, team, neutral, defeated }) => ({ id, name, team, neutral, defeated }))
	return { tick: world.tick, players, entities }
}

/**
 * Something that happened in the rules, as the event log keeps it
 *
 * @beta
 */
export interface LoggedEvent {
	/** In the order they were logged, for asking for what came after */
	seq: number
	/** The tick it happened in */
	tick: number
	/** Whether it is an engine `event` or a `hook` */
	kind: 'event' | 'hook'
	/** The engine's name for it, or a game's id */
	name: string
	/** One of the game's own, rather than the engine's */
	own: boolean
	/** What it said, plain data. For a hook, what the first run of it in the tick was given */
	detail?: unknown
	/** The listeners that ran on an event, or the handlers of a hook */
	ran: string[]
	/** How many times a hook ran in the tick */
	count?: number
}

/**
 * What a world tells whoever follows it of the rules as they run, see `World.trace`
 *
 * @beta
 */
export interface Trace {
	/** A hook with handlers ran. `own`: a hook of the game's */
	hook(name: string, handlers: readonly { id: string }[], own: boolean, event: unknown): void
	/** A listener of the game is about to run, on the event going out */
	listener(id: string): void
}

/**
 * The events and hooks of the last seconds of a world, the game's own among them, with the listeners and handlers
 * that ran on them. Hooks run often (every target search asks one), so a hook is one line a tick, with how many times.
 * Following costs a little: it is only on while `attach`ed
 *
 * @beta
 */
export class EventLog implements Trace {
	private readonly list: LoggedEvent[] = []
	private seq = 0
	/** The hooks of the tick going on, by name */
	private hooks = new Map<string, LoggedEvent>()
	private hooksAt = -1
	/** The event going out, which listeners that run belong to */
	private current: LoggedEvent | null = null
	private world: World | null = null
	private untap: (() => void) | null = null

	constructor(
		/** Seconds of it that are kept */
		readonly seconds = 10,
		/** Lines kept at most, however short a time they took */
		readonly max = 2000
	) {}

	/** Starts following a world */
	attach(world: World): void {
		this.detach()
		this.world = world
		world.trace = this
		this.untap = world.events.tap((type, payload) => this.event(type, payload))
	}

	/** Stops following it. What was logged stays */
	detach(): void {
		const { world } = this
		if (!world) return
		if (world.trace === this) world.trace = null
		this.untap?.()
		this.untap = null
		this.world = null
		this.current = null
	}

	/** Whether the log is attached to a world, following what happens in it */
	get attached(): boolean {
		return this.world !== null
	}

	/** What was logged, oldest first. The same list, kept up to date: to read, not to keep */
	get entries(): readonly LoggedEvent[] {
		return this.list
	}

	/** Empties the log and the hooks it is counting for the current tick */
	clear(): void {
		this.list.length = 0
		this.hooks.clear()
	}

	private event(type: PropertyKey, payload: unknown): void {
		const world = this.world!
		// what is held for the end of a tick goes out once the tick is counted
		const tick = world.events.releasing ? world.tick - 1 : world.tick
		const name = String(type)
		this.current = this.add({ tick, kind: 'event', name, own: isGameEvent(name), detail: summarize(payload, 1), ran: [] })
	}

	/** Notes that the listener with this id ran on the event going out; part of `Trace` */
	listener(id: string): void {
		this.current?.ran.push(id)
	}

	/** Notes that the hook ran, with the ids of its handlers and whether it is a game's own; a hook run again in the same tick only adds to its count */
	hook(name: string, handlers: readonly { id: string }[], own: boolean, event: unknown): void {
		const { tick } = this.world!
		if (tick !== this.hooksAt) {
			this.hooks.clear()
			this.hooksAt = tick
		}
		const known = this.hooks.get(name)
		if (known) {
			known.count!++
			return
		}
		const entry = this.add({ tick, kind: 'hook', name, own, detail: summarize(event, 1), ran: handlers.map((handler) => handler.id), count: 1 })
		this.hooks.set(name, entry)
	}

	private add(entry: Omit<LoggedEvent, 'seq'>): LoggedEvent {
		const logged = { seq: ++this.seq, ...entry }
		this.list.push(logged)
		const oldest = logged.tick - this.seconds * this.world!.tickRate
		let drop = 0
		while (drop < this.list.length && (this.list.length - drop > this.max || this.list[drop].tick < oldest)) drop++
		if (drop) this.list.splice(0, drop)
		return logged
	}
}
