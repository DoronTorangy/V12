/**
 * What each doodad of the scenery gives as light, as the game's view says (the client's `sceneryLightsOf`): its
 * model's lights (`GameView.ground.scenery[model].lights`), decided for it in code where the game does
 * (`GameView.ground.sceneryLights`), and this one's own over each of them (`MapDoodad.light`: put out, another
 * colour, between hours). For `SceneryOptions.lights`: the scenery places them where the doodad stands
 */
import type { MapDoodad } from '@v12-engine/engine'
import type { ModelLightDef } from '#client/client/looks'
import type { GameView } from '#client/client/view'
import { mapLightWhen } from './lamps'

export function sceneryLightsOf(view: Pick<GameView, 'ground'>): (doodad: MapDoodad) => readonly ModelLightDef[] | undefined {
	return (doodad) => {
		const declared = view.ground?.scenery?.[doodad.model]?.lights ?? []
		const lights = view.ground?.sceneryLights ? (view.ground.sceneryLights(doodad, declared) ?? declared) : declared
		const own = doodad.light
		if (!own) return lights
		const { when, ...rest } = own
		return lights.map((light) => ({ ...light, ...rest, ...(when !== undefined && { when: mapLightWhen(when) }) }))
	}
}
