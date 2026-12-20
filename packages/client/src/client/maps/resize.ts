import type { AreaRef, MapResizer } from '@v12-engine/engine'

/** A shape of an area moved with the map: one by a region is where the region is, which the engine moves */
const areaMoved = (shape: AreaRef, move: Parameters<MapResizer>[1]['shape']): AreaRef | undefined => ('region' in shape ? shape : move(shape))

/**
 * The client's looks of a map (`MapEnvironment`) moved along as it is grown or cut (`resizeMap`): its sounds, lights,
 * effects, decals and waterfalls by their place, gone where they are off the map; its areas of mist, weather and clouds by their shape,
 * what is left of each on the map. What the client keeps with a map, so the client's: given to `resizeMap` beside the
 * engine's own (`resizeMap(map, sides, [mapLooksResizer])`; the editor's resize gives it)
 *
 * @beta
 */
export const mapLooksResizer: MapResizer = (map, resize) => {
	const environment = map.environment
	if (!environment) return
	const { moved, on, shape } = resize
	if (environment.sounds) environment.sounds = environment.sounds.map((sound) => moved(sound)).filter(on)
	if (environment.lights) environment.lights = environment.lights.map((light) => moved(light)).filter(on)
	if (environment.fx) environment.fx = environment.fx.map((effect) => moved(effect)).filter(on)
	if (environment.decals) environment.decals = environment.decals.map((decal) => moved(decal)).filter(on)
	if (environment.waterfalls) environment.waterfalls = environment.waterfalls.map((fall) => moved(fall)).filter(on)
	const areas = <A extends { shape: AreaRef }>(list: readonly A[]): A[] =>
		list.flatMap((area) => {
			const kept = areaMoved(area.shape, shape)
			return kept ? [{ ...area, shape: kept }] : []
		})
	if (environment.mist?.areas) environment.mist = { ...environment.mist, areas: areas(environment.mist.areas) }
	if (environment.weather?.areas) environment.weather = { ...environment.weather, areas: areas(environment.weather.areas) }
	if (environment.cloudLayer?.patches) environment.cloudLayer = { ...environment.cloudLayer, patches: areas(environment.cloudLayer.patches) }
}
