/**
 * How what died goes, with no Babylon: the client's `UnitDeaths` (`render/unitDeaths.ts`) where it moves a body, on a
 * placement. How a death looks is worked out as the client works it out (`deathLookOf`: the game's say for anything,
 * the type's for this death, over what the type declares, then as it says for the death's `how`), and then, frame by
 * frame (`stepDeath`):
 *
 * - a **unit with a model** plays its death clip (the look's own, `DeathDef.clip`, else its model's), lies where it
 *   fell until 2.5 seconds after it died (`corpse.lie`; for as long as the game keeps its corpse), then sinks into the
 *   ground over 1.5 (`corpse.sink`) or fades out where it lies (`corpse.fade`: dithered away here). One that flew
 *   comes down to the ground first, in 0.75 of a second (`DROP_TIME`);
 * - a **building with a model** comes down as its collapse says, over 1.2 seconds (`collapse.time`): sinks in one
 *   piece, or topples away from what killed it over the first seven tenths, faster as it goes, and sinks the rest;
 * - **what has no model** shrinks to two fifths and sinks, in 0.35 of a second;
 * - `none` is gone at once; `keep` stays as it was until the game lets go of it (`UnitsView.letGo`), half a minute at most;
 * - a construction called off folds into the ground (0.6 of a second), sinks, or dies a death's look;
 * - a **resource** (a tree, a mine: the client's `StaticModels`) as its look says, else as it is: one that can be felled
 *   tips over and sinks a little in 0.7 of a second (`FELL_TIME`), anything else is gone at once; what burnt away with
 *   nothing said sinks (1.6 seconds), as does what dies another way with no collapse; what breaks into pieces of what
 *   it is made of (`debris`) is gone in them (`debris.ts`; it falls where there is none).
 *
 * What breaks into pieces of what it is made of (`debris`) is gone at once in them (`debris.ts`: `UnitsView` flies
 * them), and what is cut into pieces of itself (`shatter`, a building's collapse that crumbles or explodes: the units'
 * view's `shatter`, `shatter.ts`) in those. Its effects and its sound are the units' view's
 * (`playDeath`), and what is left where it stood its `Remains` (`remains.ts`). TODO(effects): the mark under a body, the
 * dust, what flies off its pieces (`corpse.decal`, `remains.decal`, `collapse.dust`, `pieces`).
 */
import type { EntityView } from '#client/client/GameState'
import type { CollapseLook, ConstructionLook, DeathDef, DeathEvent, DeathLook } from '#client/client/looks'
import type { Placement, UnitVisual } from './looks'

/** Seconds what has no model takes to shrink away */
export const DEATH_TIME = 0.35
/** Seconds a building with a model takes to come down */
export const COLLAPSE_TIME = 1.2
/** Seconds the body of a unit with a model lies there after it died, and then takes to sink away */
export const CORPSE_TIME = 2.5
export const SINK_TIME = 1.5
/** Seconds what died in the air takes to come down out of it */
export const DROP_TIME = 0.75
/** Seconds a death the game keeps waits for it to let go, at most */
export const KEPT_TIME = 30
/** Seconds a construction called off takes to fold into the ground */
export const FOLD_TIME = 0.6

/** Seconds a felled resource takes to come down (the client's statics) */
export const FELL_TIME = 0.7
/** Seconds a resource that sinks as it dies takes, where its death says no other (`collapse: 'sink'`) */
export const RESOURCE_SINK = 1.6

/** A death's look in one shape */
export type ResolvedDeath = Omit<DeathDef, 'how'>

type Dies = Pick<UnitVisual, 'death' | 'onDeath' | 'shatter' | 'debris'>

/** A look by its word, or as it is, in one shape */
const asDeath = (look: DeathLook, visual: Dies): DeathDef => {
	switch (look) {
		case 'fall':
			return {}
		case 'shatter':
			return { shatter: visual.shatter ?? 12 }
		case 'debris':
			return { debris: visual.debris }
		case 'none':
			return { none: true }
		case 'keep':
			return { keep: true }
		default:
			return look
	}
}

/**
 * How a death looks, in one shape: as the game decides it for anything (`game`), else the type for this death
 * (`onDeath`), over what the type declares (`death`; else its `shatter` and `debris`; else a fall), and then as it says
 * for the death's `how`
 */
export function deathLookOf(
	visual: Dies,
	entity: EntityView,
	death: DeathEvent,
	game?: (entity: EntityView, death: DeathEvent) => DeathLook | undefined
): ResolvedDeath {
	const declared = visual.death !== undefined ? asDeath(visual.death, visual) : undefined
	const decided = game?.(entity, death) ?? visual.onDeath?.(entity, death)
	let look: DeathDef =
		decided === undefined
			? (declared ?? asDeath(visual.shatter || visual.debris ? { shatter: visual.shatter, debris: visual.debris } : 'fall', visual))
			: typeof decided === 'string' || !declared
				? asDeath(decided, visual)
				: { ...declared, ...decided }
	const byHow = death.how ? look.how?.[death.how] : undefined
	if (byHow) look = { ...look, ...byHow }
	const { how: _how, ...resolved } = look
	return resolved
}

/** How a building comes down, in one shape */
export function collapseOf(look: ResolvedDeath): { look: CollapseLook; time: number; pieces?: number } {
	const collapse = look.collapse
	if (!collapse) return { look: 'sink', time: COLLAPSE_TIME }
	if (typeof collapse === 'string') return { look: collapse, time: COLLAPSE_TIME }
	return { look: collapse.look ?? 'sink', time: collapse.time ?? COLLAPSE_TIME, pieces: collapse.pieces }
}

/** How a construction called off goes (`ConstructionLook.cancelled`): folding, sinking, or a death's look. Nothing where it was not called off */
export function cancelledLook(
	cancelled: NonNullable<ConstructionLook['cancelled']> | undefined,
	visual: Dies,
	entity: EntityView,
	death: DeathEvent
): ResolvedDeath | undefined {
	if (!cancelled || death.reason !== 'cancelled') return undefined
	const how = cancelled.look ?? 'fold'
	const extra: ResolvedDeath = { ...(cancelled.fx && { fx: { fx: cancelled.fx } }), ...(cancelled.sound && { sound: cancelled.sound }) }
	if (how === 'fold') return { ...extra, collapse: { look: 'sink', time: FOLD_TIME } }
	if (how === 'sink') return { ...extra, collapse: 'sink' }
	return { ...deathLookOf({ ...visual, death: how, onDeath: undefined }, entity, death), ...extra }
}

/** Dead, and on its way out */
export interface UnitDying {
	/** Seconds since it died */
	time: number
	look: ResolvedDeath
	/** Kept as it was for the game's code until it lets go, or half a minute */
	kept: boolean
	/**
	 * What moves it: a unit's body with its clip (`body`), a building's with its collapse (`collapse`), what has no
	 * model (`parts`), a resource as the client's statics moved it (`felled`)
	 */
	way: 'body' | 'collapse' | 'parts' | 'felled'
	/** For a building that topples: which way, on the ground, away from what killed it; and how far over it is, in radians */
	topple?: { x: number; z: number; angle: number }
	/** A resource's way down (`way: 'felled'`): where it stood, and the seconds it sinks for (none: it falls over) */
	felled?: { y: number; sink?: number }
	/** What a resource breaks into (`debris`): flown as debris where there is a view of it, in its place (it falls where none) */
	pieces?: NonNullable<DeathDef['debris']>
	/** A flyer's body on its way down: how high it was over the ground, and the seconds it has fallen for */
	drop?: { height: number; time: number }
	/** How much of it is there as it fades (`corpse.fade`): 1 until it does */
	share: number
}

/** What a death is told of what died */
export interface Dead {
	entity: EntityView
	visual: UnitVisual
	place: Placement
	/** How high over the ground it flew (`UnitLook.altitude`, as it was drawn) */
	altitude?: number
	dying?: UnitDying
}

/**
 * A death begun: how it goes, from its look and what it is drawn with. `model`: whether a model draws it; `way` is a
 * building's collapse where it is no unit. Nothing for one gone at once (`none`)
 */
export function beginDeath(record: Dead, look: ResolvedDeath, model: boolean, death: Pick<DeathEvent, 'from'>): UnitDying | undefined {
	const { entity } = record
	const way = !model ? 'parts' : entity.isUnit ? 'body' : 'collapse'
	const dying: UnitDying = { time: 0, look, kept: !!look.keep, way, share: 1 }
	if (look.keep) return dying
	if (look.none) return undefined
	if (way === 'body' && record.altitude) dying.drop = { height: record.altitude, time: 0 }
	if (way === 'collapse' && collapseOf(look).look === 'topple') {
		// over, away from what killed it: some way when nothing did
		const { from } = death
		const { x, z } = record.place
		const away = from ? { x: x - from.x, z: z - from.z } : { x: Math.cos(entity.id), z: Math.sin(entity.id) }
		const length = Math.hypot(away.x, away.z) || 1
		dying.topple = { x: away.x / length, z: away.z / length, angle: 0 }
	}
	return dying
}

/**
 * A resource's death begun (the client's `StaticModels.dies`): as the game decides for any (`game`), else its look
 * for this death (`onDeath`), else as it declares (`death`, then `debris`), else as it is: one that can be felled
 * (`fellable`) falls, anything else is gone; what burnt away with nothing said sinks. Then as it says for the death's
 * `how`. What breaks into pieces falls (there is no physics); one with no collapse sinks unless felled; a collapse
 * topples as a fall, or sinks for its time. Nothing for one gone at once
 */
export function beginResourceDeath(
	record: Dead,
	death: DeathEvent,
	game?: (entity: EntityView, death: DeathEvent) => DeathLook | undefined
): UnitDying | undefined {
	const { visual, entity, place } = record
	const decided = game?.(entity, death) ?? visual.onDeath?.(entity, death)
	const own: DeathLook =
		visual.death ??
		(death.reason === 'burnt' && decided === undefined
			? { collapse: { look: 'sink', time: RESOURCE_SINK } }
			: visual.debris
				? 'debris'
				: entity.def.fellable
					? 'fall'
					: 'none')
	const look = deathLookOf({ ...visual, death: own, onDeath: undefined }, entity, death, () => decided)
	if (look.none || look.keep) return undefined
	const pieces = look.debris ?? (look.shatter || look.strength !== undefined ? visual.debris : undefined)
	const sink = pieces?.length
		? undefined
		: !look.collapse
			? entity.def.fellable || death.reason === 'felled'
				? undefined
				: RESOURCE_SINK
			: collapseOf(look).look === 'topple'
				? undefined
				: collapseOf(look).time
	const dying: UnitDying = {
		time: 0,
		look,
		kept: false,
		way: 'felled',
		share: 1,
		felled: { y: place.y, ...(sink !== undefined && { sink }) },
		...(pieces?.length && { pieces })
	}
	// (over along its facing, as the client's statics tipped it by its pitch)
	if (sink === undefined) dying.topple = { x: Math.sin(place.yaw), z: Math.cos(place.yaw), angle: 0 }
	return dying
}

/** Whether a unit's body has started to go (sinking, fading): when what it leaves behind is laid. `lies`: the game still keeps its corpse */
export const bodyGoes = (dying: UnitDying, lies: boolean): boolean =>
	dying.way !== 'body' || (!lies && dying.time >= (dying.look.corpse?.lie ?? CORPSE_TIME))

/**
 * A frame of a death: its placement moved along the way it goes, `dt` seconds on (its time counted by the caller).
 * `lies`: the game still keeps its corpse. False once it is gone
 */
export function stepDeath(record: Dead, dt: number, lies: boolean): boolean {
	const { place, visual, entity } = record
	const dying = record.dying!
	if (dying.way === 'felled') {
		const { y, sink } = dying.felled!
		if (sink !== undefined) {
			// down where it stands, a little past its height
			place.y = y - Math.min(dying.time / sink, 1) * visual.height * place.sy * 1.05
			return dying.time < sink
		}
		// over, slowly at first, sinking a little as it goes
		const fall = Math.min(dying.time / FELL_TIME, 1) ** 2
		dying.topple!.angle = fall * Math.PI * 0.47
		place.y = y - fall * 0.5
		return dying.time < FELL_TIME
	}
	if (dying.way === 'body') {
		const { drop } = dying
		if (drop && drop.time < DROP_TIME) {
			// down out of the air, faster as it goes
			const fallen = (drop.time / DROP_TIME) ** 2
			drop.time = Math.min(drop.time + dt, DROP_TIME)
			place.y -= ((drop.time / DROP_TIME) ** 2 - fallen) * drop.height
		}
		const corpse = dying.look.corpse
		const lie = corpse?.lie ?? CORPSE_TIME
		if (lies) dying.time = Math.min(dying.time, lie)
		if (corpse?.fade) {
			const t = Math.max(0, (dying.time - lie) / corpse.fade)
			dying.share = 1 - Math.min(t, 1)
			return t < 1
		}
		const sink = corpse?.sink ?? SINK_TIME
		if (dying.time > lie) place.y -= (dt * visual.height) / sink
		return dying.time < lie + sink
	}
	if (dying.way === 'collapse') {
		const { time } = collapseOf(dying.look)
		const { topple } = dying
		if (topple) {
			// it falls over, faster as it goes, in the first part of its time; then sinks away
			const fall = time * 0.7
			const t = Math.min(dying.time / fall, 1)
			topple.angle = t * t * (Math.PI / 2)
			if (dying.time > fall) place.y -= (dt * visual.height) / Math.max(time - fall, 0.1)
			return dying.time < time
		}
		place.y -= (dt * visual.height) / time
		return dying.time < time
	}
	const t = Math.min(dying.time / DEATH_TIME, 1)
	place.sx = place.sy = place.sz = (1 - t * 0.6) * entity.scale
	place.y -= dt * visual.height * 1.5
	return t < 1
}
