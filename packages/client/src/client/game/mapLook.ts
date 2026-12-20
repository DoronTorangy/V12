import type { MapEnvironment } from '@v12-engine/engine'
import type { CellLayerViewFactories } from '../cellLayerViews'
import { layMapBushes } from '../cellLayersFile'
import type { GameView } from '../view'

/**
 * What the map says it looks like now on this screen (`MapEnvironment`): the map's own as the game started, then as
 * the rules last left it (`world.setEnvironment`, for everyone) or this screen's code (`client.setEnvironment`, here
 * alone), with the game's defaults under it. Each change is drawn by the world's environment, and the layers whose
 * bushes it says otherwise of are laid again as it says. A cinematic that changes the look keeps what it was to put back
 */
export class MapLook {
	/** The map's look as last left */
	now: MapEnvironment

	/** @internal */
	constructor(
		private readonly environment: { apply(environment: MapEnvironment, options?: { over?: number }): void },
		private readonly cellLayers: { set(layer: string, look: CellLayerViewFactories | null | undefined): void },
		private readonly view: Pick<GameView, 'ground'>,
		start: MapEnvironment | undefined
	) {
		this.now = start ?? {}
	}

	/**
	 * Changes the look field by field over what it is (a field given as `undefined` goes back to the game's). `over`:
	 * seconds to ease into it over, from what is drawn
	 */
	set(change: Partial<MapEnvironment>, options: { over?: number } = {}): void {
		const next: MapEnvironment = { ...this.now }
		for (const [key, value] of Object.entries(change) as [keyof MapEnvironment, unknown][]) {
			if (value === undefined) delete next[key]
			else Object.assign(next, { [key]: value })
		}
		this.replace(next, options)
	}

	/** The look is `environment`, whole: the rules' last word, or what a cinematic puts back */
	replace(environment: MapEnvironment, options: { over?: number } = {}): void {
		const before = this.now
		this.now = environment
		this.environment.apply(environment, options)
		this.layBushes(before)
	}

	/** The layers whose bushes the map says otherwise of than it did, drawn as it says now over the game's */
	private layBushes(before: MapEnvironment): void {
		const was = before.bushes ?? {}
		const now = this.now.bushes ?? {}
		if (was === now) return
		const looks = layMapBushes(this.view.ground?.cellLayers, now)
		for (const layer of new Set([...Object.keys(was), ...Object.keys(now)]))
			if (JSON.stringify(was[layer]) !== JSON.stringify(now[layer])) this.cellLayers.set(layer, looks[layer])
	}
}
