import type { Registry } from '#engine/registry'
import type { MotionReport } from './motion'
import type { CampInfo, EntityState, OwnEntityState, SessionEvent, Snapshot } from './protocol'

/*
 * Snapshots as changes. The host keeps what it sent a player at each tick, and sends the next one as what changed since
 * the last one the player has said it got (`base`): entities that came, the fields of those that changed, entities
 * that went, and the other parts when they differ. The player rebuilds the whole snapshot from the one at `base`,
 * keeping the very objects of what did not change: the screen tells what changed by them, and goes no further for
 * the rest. Numbers are rounded first (`quantize`), so that what moves by nothing worth drawing is not a change
 */

/**
 * The fog of a team, as runs of the same value: 0s first, then 1s, then 0s... Few runs for a map of open fields
 *
 * @beta
 */
export interface FogMessage {
	/** Whether the whole map is revealed to the team, so the runs are not needed */
	revealed: boolean
	/** Run lengths of the cells the team sees now: 0s first, then 1s, then 0s.. */
	visible: number[]
	/** Run lengths of the cells the team has explored: 0s first, then 1s, then 0s.. */
	explored: number[]
}

/**
 * What a player knows at a tick: the snapshot (without its events, which go their own way), the fog, the camps, the team
 *
 * @beta
 */
export interface Frame {
	/** The snapshot of the tick, without its events */
	snapshot: Snapshot
	/** The team's fog as runs */
	fog: FogMessage
	/** The creep camps the player knows of */
	camps: CampInfo[]
	/** The player's team number */
	team: number
}

/** The parts of a frame besides its entities, sent when they differ from the base's */
type Rest = Omit<Snapshot, 'tick' | 'entities' | 'events'> & { fog: FogMessage; camps: CampInfo[]; team: number }

/**
 * A list or an object sent as the parts of it that changed (`$patch`): by index for a list as long as the one before,
 * by key for an object, each part whole or a patch of its own, and the keys of an object that are gone (`$unset`).
 * What a cooldown of one ability of four, or the gold of one player, sends in place of all of them
 *
 * @beta
 */
export interface WirePatch {
	/** The parts that changed, by index or key: each the part whole, or a patch of its own */
	$patch: Record<string, unknown>
	/** The keys of an object that are gone */
	$unset?: string[]
}

/**
 * An entity that changed, as a list rather than an object (what goes over the wire for each one adds up): its id, the
 * fields that are new, those that are gone, and of what only its owner is told (`own`), the same, and its fields that
 * changed in part, as what changed in them (`WirePatch`: one ability's cooldown). Trailing parts that say nothing are
 * left off, the others `0`
 *
 * @beta
 */
export type EntityChange = [
	id: number,
	set: Partial<EntityState>,
	unset?: (keyof EntityState)[] | 0,
	ownSet?: Partial<OwnEntityState> | 0,
	ownUnset?: (keyof OwnEntityState)[] | 0,
	ownPatch?: Partial<Record<keyof OwnEntityState, WirePatch>>
]

/**
 * A frame as what changed since another (`base`, a tick the player has), or all of it (`base: null`)
 *
 * @beta
 */
export interface Delta {
	/** The tick this delta brings the player's view to */
	tick: number
	/** The tick of the frame this is the changes since, or null for a delta that holds all of the frame */
	base: number | null
	/** Entities that were not in the base frame, whole */
	added: EntityState[]
	/** Entities of the base frame that changed, one `EntityChange` each */
	changed: EntityChange[]
	/** Ids of the entities of the base frame that are gone */
	removed: number[]
	/** The parts of the frame besides its entities that differ from the base's, whole */
	rest: Partial<Rest>
	/** The other parts that changed in part, as what changed in them (`WirePatch`: the gold of one player of four) */
	restPatch?: Partial<Record<keyof Rest, WirePatch>>
	/**
	 * The batches of events the player has not said it got, each by its own number (`n`) and the tick it went out with:
	 * sent again until it does, applied once. Talk between two ticks is a batch of its own (RV14)
	 */
	events: { tick: number; n: number; events: SessionEvent[] }[]
	/**
	 * How the units move that the player predicts (`ConnectOptions.predict`), as of this tick: only for a player who
	 * asked for it (`predict`). Not a part of the frame: whole each time
	 */
	motion?: MotionReport
}

/** Rounded to `step` */
const round = (value: number, step: number) => Math.round(value / step) * step

/**
 * Seconds rounded up to whole ones, a hair over one (what floating point leaves over) not counted: what a plate
 * sweeps changes once a second on the wire, not every round (the plate counts down between)
 */
const secondsUp = (value: number) => Math.ceil(value - 1e-6)

/** Positions on the wire, in 256ths of a unit, and the facing in 256ths of a turn: whole numbers, short to write */
const POSITION = 256
const TURN = 256 / (Math.PI * 2)

/** An entity's numbers as they go over the wire: whole numbers where they can be. `decode` takes them back */
function encode<T extends Partial<EntityState>>(state: T): T {
	const out = { ...state }
	if (out.x !== undefined) out.x = Math.round(out.x * POSITION)
	if (out.z !== undefined) out.z = Math.round(out.z * POSITION)
	if (out.facing !== undefined) out.facing = ((Math.round(out.facing * TURN) % 256) + 256) % 256
	return out
}

function decode<T extends Partial<EntityState>>(state: T): T {
	const out = { ...state }
	if (out.x !== undefined) out.x /= POSITION
	if (out.z !== undefined) out.z /= POSITION
	if (out.facing !== undefined) out.facing /= TURN
	return out
}

/**
 * An entity's state with its numbers rounded for the wire: positions to 1/256 of a unit (16 bits over a map of 256),
 * the facing to a 256th of a turn, health and shield up to whole points (what is alive keeps at least one), mana down
 * (an ability is never shown ready that the simulation would refuse), what is under way to hundredths, the seconds
 * left of buffs and of shared cooldowns up to whole seconds
 *
 * @beta
 */
export function quantize(state: EntityState): EntityState {
	// what the wire's whole numbers come back as (`encode`, then `decode`), in one copy: the host diffs what the player
	// will have, for every entity in sight of every seat each round
	const out: EntityState = { ...state }
	out.x = Math.round(state.x * POSITION) / POSITION
	out.z = Math.round(state.z * POSITION) / POSITION
	out.facing = (((Math.round(state.facing * TURN) % 256) + 256) % 256) / TURN
	out.health = Math.ceil(state.health)
	if (state.shield !== undefined) out.shield = Math.ceil(state.shield)
	if (state.mana !== undefined) out.mana = Math.floor(state.mana)
	// what the rules share for the plates (indicators-plan U3): whole seconds, rounded up (what is about to end is not
	// shown ended). To a tenth, a buff on each of 1,000 footmen doubled what each seat is sent (395 KB/s to 846)
	if (state.buffTimes) out.buffTimes = state.buffTimes.map((left) => (left < 0 ? left : secondsUp(left)))
	if (state.abilities?.some((ability) => ability.cooldown))
		out.abilities = state.abilities.map((ability) => (ability.cooldown ? { ...ability, cooldown: secondsUp(ability.cooldown) } : ability))
	if (state.lifetime) out.lifetime = { left: round(state.lifetime.left, 0.1), total: state.lifetime.total }
	return out
}

/**
 * Whether two values of a field are the same: the very same, or equal as data, field by field and element by element
 * down the way. What a player is told is compared with what they were (`entityState.ts`) by it too
 *
 * @internal
 */
export function same(a: unknown, b: unknown): boolean {
	if (a === b) return true
	if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
	if (Array.isArray(a) || Array.isArray(b)) {
		if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
		for (let i = 0; i < a.length; i++) if (!same(a[i], b[i])) return false
		return true
	}
	const left = a as Record<string, unknown>
	const right = b as Record<string, unknown>
	for (const key in left) {
		if (!(key in right)) return false
		const x = left[key]
		const y = right[key]
		if (x === y) continue
		if (typeof x !== 'object' || typeof y !== 'object' || x === null || y === null) return false
		if (!same(x, y)) return false
	}
	for (const key in right) if (!(key in left)) return false
	return true
}

/** How deep a patch goes into lists and objects: past it, what changed is sent whole */
const PATCH_DEPTH = 4

const isObject = (value: unknown): value is object => typeof value === 'object' && value !== null

/**
 * What to send of a value that changed (`same` said so) to whoever has `before`: the parts of a list or an object
 * that changed (`WirePatch`), or `after` whole where every part did, or where it is not the same kind of thing
 */
function patchOf(before: unknown, after: unknown, depth = PATCH_DEPTH): unknown {
	if (depth === 0 || !isObject(before) || !isObject(after) || Array.isArray(before) !== Array.isArray(after)) return after
	const parts: Record<string, unknown> = {}
	let changed = 0
	if (Array.isArray(before)) {
		const list = after as unknown[]
		if (list.length !== before.length) return after
		for (let i = 0; i < list.length; i++) {
			if (same(before[i], list[i])) continue
			parts[i] = patchOf(before[i], list[i], depth - 1)
			changed++
		}
		return changed === list.length ? after : { $patch: parts }
	}
	const left = before as Record<string, unknown>
	const right = after as Record<string, unknown>
	let fields = 0
	let unset: string[] | undefined
	for (const key in right) {
		if (right[key] === undefined) continue
		fields++
		if (same(left[key], right[key])) continue
		parts[key] = patchOf(left[key], right[key], depth - 1)
		changed++
	}
	for (const key in left) if (left[key] !== undefined && right[key] === undefined) (unset ??= []).push(key)
	if (changed === fields && !unset) return after
	return unset ? { $patch: parts, $unset: unset } : { $patch: parts }
}

const isPatch = (value: unknown): value is WirePatch => isObject(value) && !Array.isArray(value) && '$patch' in value

/** A value a patch was made against, with the patch put in: new lists and objects where it says, the very parts it does not */
function patched(base: unknown, patch: WirePatch): unknown {
	const made = (Array.isArray(base) ? [...base] : { ...(base as Record<string, unknown>) }) as Record<string, unknown>
	for (const [key, part] of Object.entries(patch.$patch)) made[key] = isPatch(part) ? patched((base as Record<string, unknown>)[key], part) : part
	for (const key of patch.$unset ?? []) delete made[key]
	return made
}

/** Whether two entities' components say the same: each as it knows how (`Component.same`), or as text */
function sameComponents(registry: Registry | undefined, a: Record<string, unknown> | undefined, b: Record<string, unknown> | undefined): boolean {
	if (a === b) return true
	if (!a || !b) return false
	for (const id in a) if (!(id in b)) return false
	for (const id in b) {
		if (!(id in a)) return false
		const compare = registry?.component(id)?.same
		if (compare ? !compare(a[id], b[id]) : !same(a[id], b[id])) return false
	}
	return true
}

/**
 * The fields of an object that changed, and those that are gone, or nothing when none did. A field named in `skip` is
 * left to the caller (an entity's `own` part goes field by field on its own)
 */
function fieldsOf<T extends object>(
	registry: Registry | undefined,
	before: T,
	after: T,
	skip?: keyof T
): { set: Partial<T>; unset?: (keyof T)[] } | undefined {
	let set: Partial<T> | undefined
	let unset: (keyof T)[] | undefined
	for (const key in after) {
		if (key === skip || after[key] === undefined) continue
		const changed =
			(key as string) === 'components'
				? !sameComponents(registry, before[key] as Record<string, unknown> | undefined, after[key] as Record<string, unknown> | undefined)
				: !same(before[key], after[key])
		if (changed) (set ??= {} as Partial<T>)[key] = after[key]
	}
	for (const key in before) if (key !== skip && before[key] !== undefined && after[key] === undefined) (unset ??= []).push(key)
	return set || unset ? { set: set ?? {}, ...(unset ? { unset } : {}) } : undefined
}

/** What changed of an entity, or nothing when nothing did. What only its owner is told goes field by field too */
function changeOf(registry: Registry | undefined, before: EntityState, after: EntityState): EntityChange | undefined {
	const ownBefore = before.own
	const ownAfter = after.own
	const fields = fieldsOf<EntityState>(registry, before, after, 'own')
	let own: { set: Partial<OwnEntityState>; unset?: (keyof OwnEntityState)[] } | undefined
	let ownPatch: Partial<Record<keyof OwnEntityState, WirePatch>> | undefined
	let unsetOwn = false
	if (ownBefore && ownAfter) {
		own = fieldsOf(registry, ownBefore, ownAfter)
		// a list or an object that changed in part (one ability's cooldown of four) goes as what changed in it
		if (own)
			for (const key in own.set) {
				const field = key as keyof OwnEntityState
				if (!isObject(ownBefore[field])) continue
				const patch = patchOf(ownBefore[field], own.set[field])
				if (!isPatch(patch)) continue
				;(ownPatch ??= {})[field] = patch
				delete own.set[field]
			}
	} else if (ownAfter) own = { set: ownAfter }
	else if (ownBefore) unsetOwn = true
	if (!fields && !own && !unsetOwn) return undefined
	const unset = [...((fields?.unset ?? []) as (keyof EntityState)[]), ...(unsetOwn ? (['own'] as const) : [])]
	// (the set is this call's own object: its numbers are made the wire's in place)
	const set = fields?.set ?? {}
	if (set.x !== undefined) set.x = Math.round(set.x * POSITION)
	if (set.z !== undefined) set.z = Math.round(set.z * POSITION)
	if (set.facing !== undefined) set.facing = ((Math.round(set.facing * TURN) % 256) + 256) % 256
	const change: EntityChange = [after.id, set]
	if (unset.length || own) change.push(unset.length ? unset : 0)
	if (own) {
		change.push(Object.keys(own.set).length || !ownPatch ? own.set : 0)
		if (own.unset || ownPatch) change.push(own.unset ?? 0)
		if (ownPatch) change.push(ownPatch)
	}
	return change
}

/**
 * Every part of a frame besides its tick, its entities and its events: the snapshot's parts, the engine's and a pack's
 * (`SnapshotField`), and the fog, the camps and the team
 */
const restOf = (frame: Frame): Rest => {
	const { snapshot, fog, camps, team } = frame
	const { tick: _tick, entities: _entities, events: _events, ...parts } = snapshot
	return { ...parts, fog, camps, team }
}

/** A frame's entities by id, worked out once: a base is diffed against round after round while the player's answer is on its way */
const BY_ID = new WeakMap<Frame, Map<number, EntityState>>()
function entitiesById(frame: Frame): Map<number, EntityState> {
	let byId = BY_ID.get(frame)
	if (!byId) {
		byId = new Map()
		for (const entity of frame.snapshot.entities) byId.set(entity.id, entity)
		BY_ID.set(frame, byId)
	}
	return byId
}

/** Places of the base's list looked at past the one expected, for an entity that is not there (`entitiesDiff`) */
const LOOK_AHEAD = 8

/** What changed of the entities between two lists, worked out once for the two (the seats of a side share their lists) */
type EntitiesDiff = Pick<Delta, 'added' | 'changed' | 'removed'>
const entityDiffs = new WeakMap<EntityState[], WeakMap<EntityState[], EntitiesDiff>>()
const wholeDiffs = new WeakMap<EntityState[], EntitiesDiff>()

function entitiesDiff(then: EntityState[] | undefined, now: EntityState[], base: Frame | undefined, registry: Registry | undefined): EntitiesDiff {
	let byBase = then && entityDiffs.get(then)
	const known = then ? byBase?.get(now) : wholeDiffs.get(now)
	if (known) return known
	const made: EntitiesDiff = { added: [], changed: [], removed: [] }
	// the two lists side by side: a world lists its entities in the order they came, so the entity of the base at the
	// same place is most often the one; by id only where it is not (what came, what went just before)
	const list = then ?? []
	let byId: Map<number, EntityState> | undefined
	let at = 0
	let matched = 0
	for (const entity of now) {
		let old: EntityState | undefined
		if (at < list.length && list[at].id === entity.id) old = list[at++]
		else {
			// a few gone just before it: passed over
			for (let ahead = at + 1; ahead < Math.min(at + LOOK_AHEAD, list.length); ahead++)
				if (list[ahead].id === entity.id) {
					old = list[ahead]
					at = ahead + 1
					break
				}
			if (!old && list.length) old = (byId ??= entitiesById(base!)).get(entity.id)
		}
		if (old) matched++
		// the very object it was: nothing changed (the host rounds a state told again to the object it rounded it to)
		if (old === entity) continue
		// another type under the same id (a building upgraded) is sent whole
		if (!old || old.type !== entity.type) {
			if (old) made.removed.push(old.id)
			made.added.push(encode(entity))
			continue
		}
		const change = changeOf(registry, old, entity)
		if (change) made.changed.push(change)
	}
	// every one of the base's found again: none went
	if (matched < list.length) {
		const ids = new Set<number>()
		for (const entity of now) ids.add(entity.id)
		for (const entity of list) if (!ids.has(entity.id)) made.removed.push(entity.id)
	}
	if (then) {
		if (!byBase) entityDiffs.set(then, (byBase = new WeakMap()))
		byBase.set(now, made)
	} else wholeDiffs.set(now, made)
	return made
}

/**
 * A frame as what changed since `base`, or all of it without one. Events are the caller's to add. `registry`: the game's, whose
 * components say how a change of theirs is found (`Component.same`); without it, as text
 *
 * @internal
 */
export function diff(base: Frame | undefined, next: Frame, registry?: Registry): Omit<Delta, 'events'> {
	const delta: Omit<Delta, 'events'> = {
		tick: next.snapshot.tick,
		base: base ? base.snapshot.tick : null,
		added: [],
		changed: [],
		removed: [],
		rest: {}
	}
	const { added, changed, removed } = entitiesDiff(base?.snapshot.entities, next.snapshot.entities, base, registry)
	delta.added = added
	delta.changed = changed
	delta.removed = removed
	const now = restOf(next)
	const then = base && restOf(base)
	const keys = then ? new Set([...Object.keys(now), ...Object.keys(then)]) : Object.keys(now)
	for (const key of keys) {
		const before = then?.[key as keyof Rest]
		const after = now[key as keyof Rest]
		if (then && same(before, after)) continue
		// a part that changed in part (the gold of one player) goes as what changed in it; the fog whole, as the player
		// takes it whole (`RemoteSession`)
		const patch = then && key !== 'fog' ? patchOf(before, after) : after
		if (isPatch(patch)) (delta.restPatch ??= {})[key as keyof Rest] = patch
		else (delta.rest as Record<string, unknown>)[key] = after
	}
	return delta
}

/**
 * The frame a delta makes of the one at its base (none, for a whole one). Entities that did not change are the very
 * objects they were, so that whoever compares them by identity knows they did not. That is the frame before
 * (`latest`) whose object is the same as what is made, which is not always the base: the base is the last frame the
 * host heard was got, a frame or two behind, and the frames in between have objects of their own
 *
 * @internal
 */
export function apply(base: Frame | undefined, delta: Delta, latest?: Frame): Frame {
	const removed = new Set(delta.removed)
	const changed = new Map<number, EntityChange>()
	for (const change of delta.changed) changed.set(change[0], change)
	const before = new Map<number, EntityState>()
	if (latest && latest !== base) for (const entity of latest.snapshot.entities) before.set(entity.id, entity)
	/** The frame before's object for what is made, where it is the same as it; else what is made */
	const kept = (made: EntityState) => {
		const was = before.get(made.id)
		return was && (was === made || sameEntity(was, made)) ? was : made
	}
	const entities: EntityState[] = []
	for (const entity of base?.snapshot.entities ?? []) {
		if (removed.has(entity.id)) continue
		const change = changed.get(entity.id)
		if (!change) {
			entities.push(kept(entity))
			continue
		}
		const [, set, unset, ownSet, ownUnset, ownPatch] = change
		const next = { ...entity, ...decode(set) }
		for (const field of unset || []) delete next[field]
		if (ownSet || ownUnset || ownPatch) {
			const own = { ...entity.own, ...(ownSet || {}) } as OwnEntityState
			for (const field of ownUnset || []) delete own[field]
			for (const [field, patch] of Object.entries(ownPatch ?? {}))
				(own as unknown as Record<string, unknown>)[field] = patched(entity.own?.[field as keyof OwnEntityState], patch)
			next.own = own
		}
		entities.push(kept(next))
	}
	for (const added of delta.added) entities.push(kept(decode(added)))
	const rest = { ...(base ? restOf(base) : {}), ...delta.rest } as Rest
	for (const [key, patch] of Object.entries(delta.restPatch ?? {}))
		(rest as unknown as Record<string, unknown>)[key] = patched(base && restOf(base)[key as keyof Rest], patch)
	const { fog, camps, team, ...parts } = rest
	return { snapshot: { tick: delta.tick, ...parts, entities, events: [] }, fog, camps, team }
}

/**
 * Whether two states of an entity say the same, field by field
 *
 * @internal
 */
export function sameEntity(a: EntityState, b: EntityState): boolean {
	if (a.type !== b.type) return false
	return fieldsOf(undefined, a, b) === undefined
}

/**
 * Characters of a delta's text by what they carry, added to `into`: each field of an entity, of those added and those
 * changed together (`entity.health`; of what only its owner is told, `entity.own.abilities`), the other parts (`rest.fog`),
 * `events`, `removed`, and what is left (ids, brackets, the tick) as `other`, so that they add up to `text`'s length.
 * A field is its key, its value and the comma between, as `JSON.stringify` writes them
 */
export function bytesByKey(delta: Delta, text: string, into: Record<string, number>): void {
	let counted = 0
	const add = (key: string, characters: number) => {
		into[key] = (into[key] ?? 0) + characters
		counted += characters
	}
	const fields = (prefix: string, values: object) => {
		for (const [key, value] of Object.entries(values)) {
			if (value === undefined) continue
			if (key === 'own' && prefix === 'entity.' && value && typeof value === 'object') {
				add('entity.own', key.length + 5)
				fields('entity.own.', value)
			} else add(prefix + key, key.length + 4 + JSON.stringify(value).length)
		}
	}
	for (const entity of delta.added) fields('entity.', entity)
	for (const [, set, unset, ownSet, ownUnset, ownPatch] of delta.changed) {
		fields('entity.', set)
		if (unset) add('entity.unset', JSON.stringify(unset).length + 1)
		if (ownSet) fields('entity.own.', ownSet)
		if (ownUnset) add('entity.own.unset', JSON.stringify(ownUnset).length + 1)
		// a field sent as what changed in it counts as the field
		if (ownPatch) fields('entity.own.', ownPatch)
	}
	for (const part of [delta.rest, delta.restPatch ?? {}])
		for (const [key, value] of Object.entries(part)) if (value !== undefined) add(`rest.${key}`, key.length + 4 + JSON.stringify(value).length)
	if (delta.events.length) add('events', JSON.stringify(delta.events).length)
	if (delta.removed.length) add('removed', JSON.stringify(delta.removed).length)
	add('other', text.length - counted)
}
