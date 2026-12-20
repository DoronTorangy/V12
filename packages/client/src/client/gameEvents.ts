import type { EventKey, SessionEvent } from '@v12-engine/engine'
import type { GameClientApi } from './clientApi'
import type { FxDef, FxParams, FxPlay } from './fx/types'

/**
 * An event of the game's own, as it came to the screen: see `defineEvent` and its `replicate`
 *
 * @beta
 */
export type GameEventOf<T> = { type: 'game'; event: string; payload: T }

/**
 * Whether a session event is this event of the game's own, for a renderer going through `changes.events`:
 * `if (isGameEvent(event, invaderThrough)) flash(event.payload.x, event.payload.z)`
 *
 * @beta
 */
export function isGameEvent<T>(event: SessionEvent, key: EventKey<T>): event is GameEventOf<T> {
	return event.type === 'game' && event.event === key.id
}

/**
 * How a game's view reacts to one of its events on the screen: a sound, the camera, a message. See `GameView.on`
 *
 * @beta
 */
export interface ViewListener {
	/** The event the listener reacts to */
	event: EventKey<any>
	/** Reacts to the event's payload; gets the client to do something on the screen */
	run(payload: any, client: GameClientApi): void
}

/**
 * Typed help for writing one: `viewListener(invaderThrough, ({ x, z }, client) => client.camera.shake(x, z, 0.6))`
 *
 * @beta
 */
export function viewListener<T>(event: EventKey<T>, run: (payload: T, client: GameClientApi) => void): ViewListener {
	return { event, run }
}

/**
 * How the view reacts to one of the game's events, declared (`GameView.on: { 'mine.exploded': { fx: 'explosion',
 * sound: 'boom' } }`): an effect played where the event says (its `x`, `z` and `y`, or on its `entity`, `id` or
 * `on`), a sound heard from there, the view shaken. `where` and `params` decide from the event's payload in code
 *
 * @beta
 */
export interface EventLook {
	/** An effect of the view's by name (`GameView.fx.defs`), or as it is */
	fx?: string | FxDef
	/** Its knobs, or decided from the event */
	params?: FxParams | ((payload: any) => FxParams | undefined)
	/** Where it plays, from the event, over where the event's own fields say */
	where?: (payload: any) => FxPlay | undefined
	/** A sound of the game's, heard from where the event is, and how loud */
	sound?: string
	/** How loud the sound is, 0..1 */
	volume?: number
	/** How hard the view shakes there, about 1 for a big blast */
	shake?: number
}

/**
 * How the view reacts to the game's own events (`GameView.on`): listeners in a list (`viewListener(event, run)`), or by
 * event id, declared (`EventLook`) or in code (`(payload, client) => …`)
 *
 * @beta
 */
export type ViewListeners = ViewListener[] | Record<string, EventLook | ((payload: any, client: GameClientApi) => void)>

/**
 * Where an event's payload says it happened: its `x`, `z` (and `y`), or its `entity`, `id` or `on`
 *
 * @beta
 */
export function placeOf(payload: unknown): FxPlay {
	if (!payload || typeof payload !== 'object') return {}
	const { x, y, z, entity, id, on } = payload as Record<string, unknown>
	const who =
		[on, entity, id].find((value) => typeof value === 'number') ?? (entity && typeof entity === 'object' ? (entity as { id?: number }).id : undefined)
	if (typeof who === 'number') return { on: who }
	if (typeof x === 'number' && typeof z === 'number') return { at: typeof y === 'number' ? { x, y, z } : { x, z } }
	return {}
}

/**
 * Every listener of the view's, by the id of the event it hears: those in a list, and those by id
 *
 * @beta
 */
export function listenersOf(on: ViewListeners | undefined): { id: string; run: (payload: any, client: GameClientApi) => void }[] {
	if (!on) return []
	if (Array.isArray(on)) return on.map((listener) => ({ id: listener.event.id, run: listener.run }))
	return Object.entries(on).map(([id, reaction]) => ({
		id,
		run: typeof reaction === 'function' ? reaction : (payload: unknown, client: GameClientApi) => react(reaction, payload, client)
	}))
}

/** Plays a declared reaction to an event: its effect, its sound, its shake, where the event says */
function react(look: EventLook, payload: unknown, client: GameClientApi): void {
	const place = { ...placeOf(payload), ...look.where?.(payload) }
	const params = typeof look.params === 'function' ? look.params(payload) : look.params
	if (look.fx) client.fx.play(look.fx, { ...place, params })
	const entity = place.on === undefined ? undefined : client.state.get(place.on)
	const at = entity ? entity.pos : place.at
	if (look.sound) client.sounds.play(look.sound, at && { x: at.x, z: at.z }, look.volume)
	if (look.shake && at) client.camera.shake(at.x, at.z, look.shake)
}
