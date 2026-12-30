/**
 * The world's glow on the renderer's glow layer (`renderer.glow`): the client's `WorldGlow` (`client/glow.ts`) with no
 * scene. What glows is each view's own (a batch given `Batch.glow`: the units' models and the scenery's, as their
 * models say, `lite/scenery/glow.ts`); this is the layer as a whole, every frame: how bright, how far and whether walls hide it, as the game
 * says (`GameView.world.glow`) times the map (`MapEnvironment.glow`), by the hour (how far the lamps are up: `nightOf`),
 * and that night told to the views whose models glow by the hour (`ModelDef.glow.night`). The layer draws nothing
 * where nothing glows enough to see (the renderer's `GLOW_SEEN`), as the client's turns itself off.
 *
 * A game's glow as code (`GameView.world.glow` a function, the client's `withGlow`) is handed this once: its `look`,
 * `map`, `lamps` and `quality` are the game's to set. The client's `strengthOf` (a say mesh by mesh, Babylon's meshes
 * and materials its arguments) has nothing to be asked of here: what glows is each view's batches, as their models say.
 */
import type { MapGlow } from '#client/client/maps/looks'
import type { MapEnvironment } from '@v12-engine/engine'
import type { Renderer } from '@v12-engine/render'

import type { EnvironmentPart } from './environment'
import { nightOf } from './lamps'

/** How wide the blur is at half the picture's pixels, as the game says nothing (the client's `SPREAD`) */
const SPREAD = 32
/** The picture's share a side the glow is drawn at, by its quality (the client's `GLOW_SIZES`) */
const SIZES = { low: 0.25, high: 0.5 } as const
/** How finely the night is told the views: each change walks their batches that glow */
const NIGHT_STEPS = 64

/** What is told how far into the night it is: the units' view and the scenery's (`night`) */
export interface NightTold {
	night: number
}

export class LiteGlow implements EnvironmentPart {
	/** The game's: how bright, at night, how far, before the map's (`GameView.world.glow`) */
	look: MapGlow = {}
	/** The map's (`MapEnvironment.glow`): times the game's */
	map: MapGlow | undefined
	/** When the lamps come up, as the map says (`MapEnvironment.lamps`): the night of `ModelGlow.night` and `MapGlow.night` */
	lamps: { from?: number; full?: number } = {}
	/** What glows by the hour: told the night as it changes */
	readonly told: NightTold[] = []
	private nightNow = -1

	constructor(private readonly renderer: Renderer) {}

	/** How much is drawn: none, at a quarter of the picture's pixels a side, at half (`QualityKnobs.glow`) */
	get quality(): 'off' | 'low' | 'high' {
		return this.renderer.glow.quality
	}
	set quality(quality: 'off' | 'low' | 'high') {
		this.renderer.glow.quality = quality
	}

	/** How far into the night it was at the last frame, 0 by day, 1 once the lamps are fully up */
	get night(): number {
		return Math.max(0, this.nightNow)
	}

	/** The map's look as it is now (`EnvironmentPart`) */
	apply(environment: MapEnvironment): void {
		this.map = environment.glow
		this.lamps = environment.lamps ?? {}
	}

	/** A frame: how bright and far, by the hour. `daylight` 1 by day, 0 at night, as the lights' */
	frame(daylight: number): void {
		const night = Math.round(nightOf(daylight, this.lamps) * NIGHT_STEPS) / NIGHT_STEPS
		const at = (look: MapGlow | undefined): number => {
			const day = look?.strength ?? 1
			return day + ((look?.night ?? day) - day) * night
		}
		const { glow } = this.renderer
		glow.intensity = at(this.look) * at(this.map)
		glow.hidden = this.map?.hidden ?? this.look.hidden ?? false
		// as far on the screen at either size: fewer pixels, a smaller kernel
		const ratio = SIZES[glow.quality === 'low' ? 'low' : 'high']
		glow.kernel = Math.max(2, Math.round(SPREAD * (this.look.spread ?? 1) * (this.map?.spread ?? 1) * (ratio / 0.5)))
		if (night === this.nightNow) return
		this.nightNow = night
		for (const view of this.told) view.night = night
	}
}
