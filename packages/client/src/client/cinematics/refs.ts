import type { Vec2 } from '@v12-engine/engine'
import type { Cut } from '#client/client/cinematic'
import type { CameraPose } from '#client/client/RtsCamera'
import type { Clip, Condition, LaneData, RefDef } from './def'

/*
 * What a cinematic talks of by name, found as it plays (cinematic plan A5). A def names things (`refs`): a unit placed
 * on the map, a param it was handed, the unit that answers a question of the game as the screen sees it now (the hero
 * of the player's nearest the gate), a region's middle, a view of the map, or code of the game's. A ref is resolved
 * when it is asked for (lazily), so the unit nearest the gate when the clip runs is the one taken, not the one when the
 * cinematic began. Everything a lane names a unit by (`unit`, `follow`, an iris's `at`) goes through `cut.entity`, which
 * asks the refs first.
 *
 * A clip may be played under a condition (`when`): on a param, on a ref being alive, any, all or none of others, or a
 * hook of the game's answering yes or no. A script filters clips of its own with `cut.filter`.
 *
 * Fair play: everything is read from what the screen has (the session's snapshots, as the stage gives them), never the
 * world: a remote screen resolves the same refs the same way.
 */

/**
 * An entity as the screen sees it now, for a ref's query and `cut.state`: what it is, whose, where, and its name
 *
 * @beta
 */
export interface CutEntity {
	/** The entity's id in the screen's snapshot, as `world.spawn` gave it */
	id: number
	/** The unit-type or doodad-type name the entity was made from */
	type: string
	/** The player id that owns the entity */
	owner: number
	/** The entity's x position in world cells */
	x: number
	/** The entity's z position in world cells */
	z: number
	/** The player's own */
	mine: boolean
	/** Of a side against the player's */
	enemy: boolean
	/** The name the map or the rules gave it */
	name?: string
}

/**
 * What a ref is: an entity, a point of the map, a view, or a value of a param's
 *
 * @beta
 */
export interface RefValue {
	/** The entity this ref resolved to, as an id; left out when the ref is not an entity */
	entity?: number
	/** The map point this ref resolved to, on the x and z plane; left out when the ref is not a point */
	point?: Vec2
	/** The camera pose this ref resolved to; left out when the ref is not a view */
	pose?: CameraPose
	/** The value of the param this ref resolved to, of whatever type the param holds; left out otherwise */
	value?: unknown
}

/**
 * Code of the game's that answers a ref (`{ code: 'boss' }`) or a condition (`{ hook: 'bossAwake' }`), by name, in the
 * view's cinematic entry (`resolve`, `conditions`) or the script's (`cut.resolve`, `cut.condition`)
 *
 * @beta
 */
export type RefResolver = (cut: Cut) => RefValue | number | Vec2 | undefined

/** A query's target: a ref's name, or a ref */
type Near = string | RefDef

/**
 * What a ref's query asks of the screen's entities
 *
 * @internal
 */
export interface RefQuery {
	/** Only entities of this type name */
	type?: string
	/** Only entities of this owner: the player's own (`me`), a side against it (`enemy`), or a player id */
	owner?: 'me' | 'enemy' | number
	/** Only those within `within` of this (a ref, or a ref's name) */
	near?: Near
	/** Distance in cells from `near` within which an entity must stand; no limit when left out */
	within?: number
	/** The one nearest this (a ref, or a ref's name); `true` for nearest `near` */
	nearest?: boolean | Near
	/** A name the map or the rules gave it */
	name?: string
}

/** Whether something is a point */
const isPoint = (value: unknown): value is Vec2 =>
	!!value && typeof value === 'object' && typeof (value as Vec2).x === 'number' && typeof (value as Vec2).z === 'number'

/** A ref's value as a point of the map: where its entity is now, its point, its view's spot */
export function pointOf(cut: Cut, value: RefValue | undefined): Vec2 | undefined {
	if (!value) return undefined
	if (value.entity !== undefined) return cut.stage.where(value.entity)
	if (value.point) return value.point
	if (value.pose) return { x: value.pose.x, z: value.pose.z }
	return undefined
}

/** A value of the code's or a param's, as a ref's: an id, a point, a unit's name, or one already a ref's */
function asRef(cut: Cut, value: unknown, depth: number): RefValue | undefined {
	if (value === undefined || value === null) return undefined
	if (typeof value === 'number') return { entity: value, value }
	if (typeof value === 'string') {
		const entity = cut.entity(value, depth + 1)
		return entity === undefined ? { value } : { entity, value }
	}
	if (isPoint(value)) return { point: { x: value.x, z: value.z }, value }
	if (typeof value === 'object' && ('entity' in value || 'point' in value || 'pose' in value)) return value as RefValue
	return { value }
}

/**
 * Resolves a ref now (see the top of this file): what it is this moment, or nothing (a unit gone, a param not handed).
 * `depth` keeps refs that name each other from going round for ever
 *
 * @internal
 */
export function resolveRef(cut: Cut, ref: RefDef, depth = 0): RefValue | undefined {
	if (depth > 8) {
		cut.log.warn('cinematic', 'refs name each other round and round', {})
		return undefined
	}
	const { stage } = cut
	if ('name' in ref) {
		const entity = stage.named(ref.name)
		return entity === undefined ? undefined : { entity }
	}
	if ('param' in ref) return asRef(cut, cut.params[ref.param], depth)
	if ('region' in ref) {
		const point = stage.region(ref.region)
		return point && { point }
	}
	if ('camera' in ref) {
		const pose = stage.view(ref.camera)
		return pose && { pose, point: { x: pose.x, z: pose.z } }
	}
	if ('code' in ref) {
		const resolver = cut.resolvers.get(ref.code)
		if (!resolver) {
			cut.log.warn('cinematic', `no code answers the ref "${ref.code}" (the entry's resolve, cut.resolve)`, { ref: ref.code })
			return undefined
		}
		return asRef(cut, resolver(cut), depth)
	}
	if ('query' in ref) return query(cut, ref.query as RefQuery, depth)
	return undefined
}

/** A ref's target given by its name or as a ref */
function target(cut: Cut, near: Near, depth: number): Vec2 | undefined {
	const value = typeof near === 'string' ? cut.ref(near, depth + 1) : resolveRef(cut, near, depth + 1)
	return pointOf(cut, value)
}

/** The entity that answers a query of the screen's entities now */
function query(cut: Cut, q: RefQuery, depth: number): RefValue | undefined {
	const entities = cut.stage.entities()
	if (!entities) return undefined
	const near = q.near === undefined ? undefined : target(cut, q.near, depth)
	if (q.near !== undefined && !near) return undefined
	const nearest = q.nearest === true ? near : q.nearest ? target(cut, q.nearest, depth) : undefined
	let best: CutEntity | undefined
	let bestDistance = Infinity
	for (const entity of entities) {
		if (q.type !== undefined && entity.type !== q.type) continue
		if (q.name !== undefined && entity.name !== q.name) continue
		if (q.owner === 'me' && !entity.mine) continue
		if (q.owner === 'enemy' && !entity.enemy) continue
		if (typeof q.owner === 'number' && entity.owner !== q.owner) continue
		if (near && q.within !== undefined && Math.hypot(entity.x - near.x, entity.z - near.z) > q.within) continue
		if (!nearest) return { entity: entity.id }
		const distance = Math.hypot(entity.x - nearest.x, entity.z - nearest.z)
		if (distance < bestDistance) {
			best = entity
			bestDistance = distance
		}
	}
	return best && { entity: best.id }
}

/**
 * Whether a clip's condition holds now: `{ param: 'hard' }` (a param handed and not false; `equals` for a value),
 * `{ ref: 'hero', alive: true }` (the ref is an entity the screen sees, or not with `alive: false`), `{ any: [...] }`,
 * `{ all: [...] }`, `{ not: {...} }`, `{ hook: 'bossAwake' }` (code of the game's answering), and the world's (CN2):
 * `{ arrived: 'hero' }` (nothing left to carry out, or gone), `{ dead: 'gate' }` (gone from where the screen sees),
 * `{ inRange: ['hero', 'gate', 6] }` (within 6 cells; a ref may be a point)
 *
 * @beta
 */
export function holds(cut: Cut, condition: Condition | undefined, depth = 0): boolean {
	if (!condition) return true
	if (depth > 16) return false
	if (Array.isArray(condition.any)) return (condition.any as Condition[]).some((each) => holds(cut, each, depth + 1))
	if (Array.isArray(condition.all)) return (condition.all as Condition[]).every((each) => holds(cut, each, depth + 1))
	if (condition.not && typeof condition.not === 'object') return !holds(cut, condition.not as Condition, depth + 1)
	if (typeof condition.param === 'string') {
		const value = cut.params[condition.param]
		return 'equals' in condition
			? value === condition.equals
			: value !== undefined && value !== false && value !== null && value !== 0 && value !== ''
	}
	if (typeof condition.ref === 'string') {
		const value = cut.ref(condition.ref)
		const there = value?.entity !== undefined ? !!cut.stage.where(value.entity) : !!value
		return condition.alive === false ? !there : there
	}
	if (typeof condition.hook === 'string') {
		const answer = cut.conditions.get(condition.hook)
		if (!answer) {
			cut.log.warn('cinematic', `no code answers the condition "${condition.hook}" (the entry's conditions, cut.condition)`, { hook: condition.hook })
			return false
		}
		return !!answer(cut)
	}
	// the world's words (CN2): read through `cut.watch`, from whatever world the stage has
	if (condition.arrived !== undefined) return cut.watch.arrived(condition.arrived as string | RefDef)
	if (condition.dead !== undefined) return cut.watch.dead(condition.dead as string | RefDef)
	if (condition.inRange !== undefined) {
		const [a, b, cells] = (Array.isArray(condition.inRange) ? condition.inRange : []) as (string | RefDef | number | null | undefined)[]
		// one being filled in, in the editor: not yet
		if (!a || !b || typeof a === 'number' || typeof b === 'number' || typeof cells !== 'number') return false
		return cut.watch.inRange(a, b, cells)
	}
	cut.log.warn(
		'cinematic',
		'a condition says nothing it can be told by: { param }, { ref }, { any }, { all }, { not }, { hook }, { arrived }, { dead } or { inRange }',
		{}
	)
	return true
}

/**
 * A condition of the file, its world's words checked, through `any`, `all` and `not` (`what` names it in the error). A
 * pair not yet filled in the editor may leave out names: that is for the Problems panel, and it does not hold meanwhile
 *
 * @internal
 */
export function checkCondition(condition: Condition, what: string): void {
	for (const word of ['arrived', 'dead']) {
		const named = condition[word]
		if (named !== undefined && typeof named !== 'string' && (!named || typeof named !== 'object'))
			throw new Error(`${what}.${word} is a unit by its name, or a ref`)
	}
	if (condition.inRange !== undefined && !Array.isArray(condition.inRange)) throw new Error(`${what}.inRange is [a, b, cells]`)
	if (Array.isArray(condition.inRange)) {
		const cells = condition.inRange[2] as unknown
		if (condition.inRange.length > 3 || (cells !== undefined && cells !== null && typeof cells !== 'number'))
			throw new Error(`${what}.inRange is [a, b, cells]`)
	}
	for (const word of ['any', 'all'])
		if (Array.isArray(condition[word])) (condition[word] as Condition[]).forEach((each, i) => checkCondition(each, `${what}.${word}[${i}]`))
	if (condition.not && typeof condition.not === 'object') checkCondition(condition.not as Condition, `${what}.not`)
}

/** The words a ref of the file may be */
const REF_KINDS = ['name', 'param', 'query', 'region', 'camera', 'code']

/**
 * A ref of the file, checked (`what` names it in the error)
 *
 * @internal
 */
export function readRef(raw: unknown, what: string): RefDef {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw))
		throw new Error(`${what} is a ref: { name }, { param }, { query }, { region }, { camera } or { code }`)
	const ref = raw as Record<string, unknown>
	const kinds = REF_KINDS.filter((kind) => kind in ref)
	if (kinds.length !== 1) throw new Error(`${what} is one of ${REF_KINDS.map((kind) => `{ ${kind} }`).join(', ')}`)
	const [kind] = kinds
	if (kind === 'query') {
		const q = ref.query
		if (!q || typeof q !== 'object' || Array.isArray(q)) throw new Error(`${what}.query is { type?, owner?, near?, within?, nearest?, name? }`)
		return { query: { ...(q as RefQuery) } } as RefDef
	}
	if (typeof ref[kind] !== 'string') throw new Error(`${what}.${kind} is a name`)
	return { [kind]: ref[kind] } as RefDef
}

/** The clips of a lane a script's filter leaves out, with a def's conditions: what `cut.play` asks of each clip as it starts */
export type ClipFilter = (clip: Clip, lane: LaneData) => boolean
