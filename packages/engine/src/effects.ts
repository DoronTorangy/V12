import { fxStarted, fxStopped } from '#engine/engineEvents'
import { defineComponent } from './components'
import type { Audience } from './dialog'
import type { Entity, PlayerId } from './entity'
import type { Vec2 } from './math'
import { plain } from './plain'
import type { World } from './world'
import { replicateEvent } from './replication'
import type { SessionView } from './replication'

/*
 * Effects are the screen's: fire, a blast, a glow, made and tuned in a game's view (`GameView.fx.defs`). The rules say when
 * one plays, and where, so that every player who sees the place sees it at the same moment (effects plan A3): a mine
 * going off, a shrine waking. Nothing an effect does decides anything in the game; it is not in the world's state, nor
 * in a save. What lasts is shown by what the world keeps (a building's damaged look, a map's own effects)
 */

/**
 * An effect the rules play on the screens, as the engine's `effect` event carries it (`world.fx`)
 *
 * @beta
 */
export interface FxCue {
	/** The rules' handle on it, for `world.stopFx` */
	id: number
	/** Which of the view's effects, by name (`GameView.fx.defs`) */
	effect: string
	/** Where: a place, at a height or on the ground */
	x?: number
	/** The height it is at; on the ground when left out */
	y?: number
	/** The north-south place, in cells */
	z?: number
	/** Or on an entity, by its id: it follows it on the screen, at a point of its model */
	on?: number
	/** The point of the entity's model it follows, by name; the entity's middle when left out */
	point?: string
	/** Its knobs, over the effect's own: plain data, as it goes to every screen */
	params?: Record<string, unknown>
	/** What its random parts go by: the same on every screen */
	seed: number
	/** Who sees it: everyone who sees the place when left out */
	to?: PlayerId[]
	/** Seen over the fog of war, by whom it is for: what is there to be noticed */
	overFog?: boolean
	/** The other end of one drawn between two (`FxOptions.toward`): an entity by its id */
	toward?: number
	/** Or a place, east-west */
	tx?: number
	/** And north-south */
	tz?: number
}

/**
 * How the rules play an effect (`world.fx`)
 *
 * @beta
 */
export interface FxOptions {
	/** A place: on the ground (`{ x, z }`) or at a height (`{ x, y, z }`) */
	at?: Vec2 | { x: number; y: number; z: number }
	/** Or an entity: on the screen it follows it, and ends with it */
	on?: Entity | number
	/** A point of the entity's model (`ModelDef.points`) */
	point?: string
	/** Its knobs, over the effect's own (`EffectDef.params`): plain data */
	params?: Record<string, unknown>
	/** What its random parts go by: one made from the tick when left out, the same on every screen all the same */
	seed?: number
	/** Who sees it: a player, some, or everyone who sees the place (when left out) */
	to?: Audience
	/** Seen over the fog of war by whom it is for, as what is there to be noticed. No when left out */
	overFog?: boolean
	/**
	 * The other end, for an effect drawn between two (a beam, a tether, a link of a chain: the client's `linkFx`): an
	 * entity it follows on the screen, or a place. It starts at `at` or `on`; seen by whoever sees either end
	 *
	 * @beta
	 */
	toward?: Entity | number | Vec2
}

/** A number from a tick and a count, the same wherever the game runs */
const seedOf = (tick: number, count: number): number => {
	let h = Math.imul(tick ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(count + 1, 0xc2b2ae35)
	h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
	return (h ^ (h >>> 15)) >>> 0
}

/**
 * How many effects a world played, for their ids and their seeds: the world's, and saved with it, so that the game
 * loaded from a save gives its next effect the id and the seed the game that went on does (and a stop finds its start)
 */
export const played = defineComponent<number>({ id: 'core.effectsPlayed', default: () => 0 })

/**
 * Plays one of the view's effects on the screens of the players who see where it is (or those it is for), now. What it
 * gives back stops it (`stopFx`). Not in the world's state but for its count: a save, and a player who joins later,
 * know nothing of the effect itself
 *
 * @beta
 */
export function playFx(world: World, effect: string, options: FxOptions = {}): number {
	const count = world.state(played) + 1
	world.setState(played, count)
	const { at, on, point, params, seed, to = 'everyone', overFog, toward } = options
	const entity = typeof on === 'number' ? world.get(on) : on
	if (on !== undefined && !entity) return count
	const other = typeof toward === 'number' ? world.get(toward) : toward && 'pos' in toward ? (toward as Entity) : undefined
	if (typeof toward === 'number' && !other) return count
	const cue: FxCue = {
		id: count,
		effect,
		seed: seed ?? seedOf(world.tick, count),
		...(entity ? { on: entity.id, x: entity.pos.x, z: entity.pos.z } : at && { x: at.x, z: at.z, ...('y' in at && { y: at.y }) }),
		...(point && { point }),
		...(params && { params: plain(params, `params of the effect "${effect}"`, 'FxOptions') as Record<string, unknown> }),
		...(to !== 'everyone' && { to: Array.isArray(to) ? to : [to] }),
		...(overFog && { overFog }),
		...(other ? { toward: other.id } : toward && { tx: (toward as Vec2).x, tz: (toward as Vec2).z })
	}
	world.events.emit(fxStarted, cue)
	return count
}

/**
 * Stops an effect the rules played (`playFx`), on every screen: as its own `stop` says, over `fade` seconds
 *
 * @beta
 */
export function stopFx(world: World, id: number, options: { fade?: number } = {}): void {
	world.events.emit(fxStopped, { id, ...(options.fade !== undefined && { fade: options.fade }) })
}

/** The effects of the rules a seat was shown, by id, for a stop to be told to whom saw the start: the latest so many */
const SHOWN = {}

/**
 * The effects of the rules a seat was shown (`LocalSession.keptEffects`)
 *
 * @internal
 */
export const shownFx = (view: SessionView): Set<number> => view.keep(SHOWN, () => new Set<number>())

/** An effect the rules play: to whom it is for, who sees where it is (what is there to be noticed, over the fog) */
export const toldFx = replicateEvent(fxStarted, 'fx', ({ id, effect, to, overFog, on, toward, ...rest }, view) => {
	if (to && !to.includes(view.player)) return undefined
	const entity = on === undefined ? undefined : view.world.get(on)
	const other = toward === undefined ? undefined : view.world.get(toward)
	const seenEnd = (one: typeof entity) => !!one && (view.knows(one) || (!!overFog && !one.hidden))
	const seen = entity ? seenEnd(entity) : rest.x === undefined || overFog || view.sees(rest.x, rest.z!)
	// one drawn between two: by whoever sees either end
	const seenOther = other ? seenEnd(other) : rest.tx !== undefined && (overFog || view.sees(rest.tx, rest.tz!))
	if (!seen && !seenOther) return undefined
	const shown = shownFx(view)
	shown.add(id)
	// most are never stopped: the oldest are let go of, as a stop that late has nothing left to stop
	if (shown.size > view.mostEffects) shown.delete(shown.values().next().value!)
	return {
		type: 'fx',
		id,
		fx: effect,
		...rest,
		...(on !== undefined && { on }),
		...(overFog && { overFog }),
		...(other && view.knows(other) && { toward: other.id })
	}
})

/** An effect stopped: to whom saw it start */
export const toldFxStopped = replicateEvent(fxStopped, 'fxStop', ({ id, fade }, view) =>
	shownFx(view).delete(id) ? { type: 'fxStop', id, ...(fade !== undefined && { fade }) } : undefined
)
