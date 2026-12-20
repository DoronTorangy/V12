/**
 * Which things cast the sun's shadow on the renderer of our own (`client.sceneShadows`): the client's `WorldShadows`
 * where it decides. The game's say (`look`, from `GameView.world.shadows`), the map's over it (`map`,
 * `MapEnvironment.shadows`): whether the cascades cull what they keep at all (`cull`: false draws every shadow at any
 * distance, `Renderer.casters.cull`); and the game's code over both, thing by thing (`casts`, `Renderer.casters.casts`),
 * asked for each copy in each cascade it is in, every frame; and how many cascades a unit casts into at most, the
 * nearest its shadow falls in (`unitsCascades`, 2: `Renderer.casters.unitsCascades`). A thing is told as the renderer has it (`Caster`): a copy
 * of a batch, its size and distance, whether the culling keeps it, a unit's, the doodads it is. How far the shadows go
 * (`distance`, `fade`) is the camera's (`lite/camera/ground.ts`); the small things' sizes, the scenery's and the
 * units' batches'.
 */
import type { Caster, Renderer } from '@v12-engine/render'
import type { MapShadows } from '#client/client/maps/looks'

/** A thing that would cast the sun's shadow into a cascade, as the game's code is asked of it (the client's `ShadowCaster`, with no mesh) */
export type LiteShadowCaster = Caster

/** How many cascades a unit is cast into at most where neither the game nor the map says (the client's `SHADOW_DEFAULTS.unitsCascades`) */
export const UNITS_CASCADES = 2

export class LiteSceneShadows {
	private game: MapShadows = {}
	private mapSays: MapShadows | undefined
	private decides?: (caster: LiteShadowCaster) => boolean | undefined

	constructor(private readonly casters: Renderer['casters']) {
		this.apply()
	}

	/** The game's: what it says of shadows, before the map's (`GameView.world.shadows`) */
	get look(): MapShadows {
		return this.game
	}
	set look(look: MapShadows) {
		this.game = look
		this.apply()
	}

	/** The map's (`MapEnvironment.shadows`): over the game's */
	get map(): MapShadows | undefined {
		return this.mapSays
	}
	set map(map: MapShadows | undefined) {
		this.mapSays = map
		this.apply()
	}

	/**
	 * Whether a thing casts its shadow, in code, over what the culling says (`caster.kept`): true it does, false it does
	 * not, nothing as it says. Asked for each thing in each cascade, every frame
	 */
	get casts(): ((caster: LiteShadowCaster) => boolean | undefined) | undefined {
		return this.decides
	}
	set casts(casts: ((caster: LiteShadowCaster) => boolean | undefined) | undefined) {
		this.decides = casts
		this.casters.casts = casts
	}

	private apply(): void {
		const said = { ...this.game, ...this.mapSays }
		this.casters.cull = (said.cull ?? true) !== false
		// (a unit into so many cascades at most, the nearest its shadow falls in: the client's `WorldShadows`' limit)
		this.casters.unitsCascades = this.mapSays?.unitsCascades ?? this.game.unitsCascades ?? UNITS_CASCADES
	}

	/** The renderer's casters as they were: culled, nothing asked */
	dispose(): void {
		this.casters.cull = true
		this.casters.casts = undefined
		this.casters.unitsCascades = undefined
	}
}
