/**
 * The effects playing at places of a map (`MapEnvironment.fx`): the client's `MapFxView` (`client/mapFx.ts`, its
 * code as it is) on the renderer's effects. Each is played where it stands, for as long as it is on, at the hours
 * and the qualities it says. `MapFxPart` is the environment's part that sets them from the map.
 */
import type { CellRect, MapEnvironment } from '@v12-engine/engine'
import type { FxHandle, FxParams } from '#client/client/fx/types'
import { mergeParams } from '#client/client/fx/values'
import type { MapFx } from '#client/client/maps/looks'
import { FX_AMOUNTS } from '#client/client/quality'
import type { FxView } from './FxView'

/** Whether a point is in an area of cells or a cell from it */
const nearArea = (point: { x: number; z: number }, area: CellRect): boolean =>
	point.x >= area.x - 1 && point.x <= area.x + area.width + 1 && point.z >= area.z - 1 && point.z <= area.z + area.depth + 1

/** How often (seconds) the hour and the quality are looked at again, for what plays only at some of them */
const LOOK_AGAIN = 0.5
/** How many looks nothing ended is played again after effects are ended for the budget: two seconds */
const CALM = 4

/** Whether an effect of the map plays at an hour and a light: always, at night, by day, or between two hours */
export function mapFxWhen(when: MapFx['when'], hour: number | undefined, light: number): boolean {
	if (!when || when === 'always') return true
	if (when === 'night') return light < 0.5
	if (when === 'day') return light >= 0.5
	if (hour === undefined) return true
	const { from, to } = when
	return from <= to ? hour >= from && hour < to : hour >= from || hour < to
}

/**
 * The map's effects, played on a scene's effect system: set again with the map's list as it changes, an effect of the
 * same id with its knobs changed as it plays where that is all that changed, played again from nothing where it plays
 * another, elsewhere, bigger or turned (what it had thrown and laid at the old place taken away). One that ends by
 * itself (a splatter, a burst) plays again once all of it is gone, its marks on the ground too: one of its kind lies
 * there, as it lies, and not a pile of them past the marks the scene keeps (`MOST_DECALS`)
 */
export class MapFxView {
	/** Each effect, what plays of it, and how high it was played or last moved to */
	private readonly shown = new Map<number, { effect: MapFx; handle?: FxHandle; y?: number }>()
	private since = LOOK_AGAIN

	constructor(
		/** The scene's effects, once there are: the game's renderer's (`kit.fx`), the editor's */
		private readonly fx: () => FxView | undefined,
		private readonly heightAt: (x: number, z: number) => number,
		/** The time of day, for what plays at night or between two hours */
		private readonly daylight?: { readonly level: number; readonly hour?: number }
	) {}

	/** The map's effects as they are now */
	set(effects: readonly MapFx[] = []): void {
		const ids = new Set(effects.map((effect) => effect.id))
		for (const [id, shown] of this.shown) {
			if (ids.has(id)) continue
			shown.handle?.stop({ mode: 'at-once', clear: true })
			this.shown.delete(id)
		}
		for (const effect of effects) {
			const shown = this.shown.get(effect.id)
			if (shown?.effect === effect) continue
			if (!shown) {
				this.shown.set(effect.id, { effect })
				continue
			}
			const was = shown.effect
			shown.effect = effect
			// another effect, place, size or turn: played again, with nothing left where it was; a knob: changed as it plays
			const again =
				was.fx !== effect.fx ||
				was.x !== effect.x ||
				was.z !== effect.z ||
				was.height !== effect.height ||
				was.scale !== effect.scale ||
				was.turn !== effect.turn
			if (shown.handle && again) {
				shown.handle.stop({ mode: 'at-once', clear: true })
				shown.handle = undefined
			} else if (shown.handle) {
				// every knob, the effect's own under the map's: one the map no longer says (undone) goes back to the effect's,
				// not kept as it was
				const knobs: Record<string, unknown> = { ...mergeParams(this.fx()?.get(effect.fx)?.params, effect.params) }
				for (const key of Object.keys(was.params ?? {})) if (!(key in knobs)) knobs[key] = undefined
				shown.handle.set(knobs as FxParams)
			}
		}
		this.since = LOOK_AGAIN
		this.frame(0)
	}

	/** How many effects the budget had ended at the last look, and how many looks more nothing is played again for it */
	private dropped = 0
	private calm = 0

	/** Every frame: what is to play now plays, what is not stops (the hour, the quality, its `on`) */
	frame(dt: number): void {
		this.since += dt
		if (this.since < LOOK_AGAIN) return
		this.since = 0
		const fx = this.fx()
		if (!fx) return
		const amount = fx.host.amount?.() ?? 1
		// effects ended for the budget since the last look: none played again for a while, or what was ended for it would
		// be made again and ended again, over and over
		if (fx.dropped !== this.dropped) {
			this.dropped = fx.dropped
			this.calm = CALM
		} else if (this.calm > 0) this.calm--
		const light = this.daylight?.level ?? 1
		const hour = this.daylight?.hour
		for (const shown of this.shown.values()) {
			const { effect } = shown
			const plays =
				effect.on !== false && !!effect.fx && mapFxWhen(effect.when, hour, light) && (!effect.quality || amount >= FX_AMOUNTS[effect.quality] - 1e-6)
			// what ended by itself plays again once its marks are gone too
			if (plays && !shown.handle?.alive && !shown.handle?.marks && this.calm === 0) {
				const at = this.at(effect)
				shown.y = at.y
				shown.handle = fx.play(effect.fx, { at, params: effect.params, scale: effect.scale, rotation: effect.turn })
			} else if (!plays && shown.handle) {
				shown.handle.stop()
				shown.handle = undefined
			}
		}
	}

	/**
	 * After the ground changed, all of it or an area (in cells, a step of a brush): each there over it as high as it
	 * says, where it is now. One whose ground is as high as it was is left where it plays
	 */
	groundChanged(area?: CellRect): void {
		for (const shown of this.shown.values()) {
			const { effect, handle } = shown
			if (!handle || (area && !nearArea(effect, area))) continue
			const at = this.at(effect)
			if (shown.y === at.y) continue
			shown.y = at.y
			handle.move({ at })
		}
	}

	/** What plays of a map's effect, by its id or name: nothing while it does not play */
	of(id: number): FxHandle | undefined {
		return this.shown.get(id)?.handle
	}

	/** A map's effect playing, by its name (`MapFx.name`) */
	named(name: string): FxHandle | undefined {
		for (const shown of this.shown.values()) if (shown.effect.name === name) return shown.handle
		return undefined
	}

	/** Stops the effects playing and forgets them */
	dispose(): void {
		for (const shown of this.shown.values()) shown.handle?.stop({ mode: 'at-once', clear: true })
		this.shown.clear()
	}

	private at(effect: MapFx) {
		return { x: effect.x, y: this.heightAt(effect.x, effect.z) + (effect.height ?? 0), z: effect.z }
	}
}

/** The map's effects of a world: one of the environment's parts (`EnvironmentPart`) */
export class MapFxPart {
	readonly effects: MapFxView

	constructor(fx: () => FxView | undefined, heightAt: (x: number, z: number) => number, daylight?: { readonly level: number; readonly hour?: number }) {
		this.effects = new MapFxView(fx, heightAt, daylight)
	}

	apply(environment: MapEnvironment): void {
		this.effects.set(environment.fx as readonly MapFx[] | undefined)
	}

	frame(dt: number): void {
		this.effects.frame(dt)
	}

	groundChanged(area?: CellRect): void {
		this.effects.groundChanged(area)
	}

	dispose(): void {
		this.effects.dispose()
	}
}
