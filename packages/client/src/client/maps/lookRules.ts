/*
 * The checks of what a map looks like (design review E8b): its tiles' borders, lights, effects, decals, lamps, glow, shadows,
 * what is seen through, bushes, detail, the picture and its zones, clouds, weather and mist, each within what it can be. The
 * client's, as what they check is: the editor runs them beside the engine's (`checkMap(map, registry, LOOK_RULES)`)
 */
import { type MapRule, mapTileIds } from '@v12-engine/engine'
import { UNPAINTED, type MapPictureLook } from '#client/client/maps/looks'
import { readMapBushes } from '#client/client/maps/mapBushes'
import { WATER_EDGE } from '#client/client/maps/looks'

/** The borders of tiles the map draws: of tiles there are */
const tileRules: MapRule = {
	id: 'look.tiles',
	check(map, registry, say) {
		// the borders of tiles the map draws: of tiles there are
		for (const transition of map.environment?.transitions ?? []) {
			const strange = transition.between.filter(
				(id) =>
					id !== UNPAINTED &&
					id !== WATER_EDGE &&
					!map.tileset.includes(id) &&
					!registry.tileIds.includes(id) &&
					!mapTileIds(map.environment).includes(id)
			)
			if (strange.length) say({ message: `A border is drawn between tiles there are none of: ${strange.join(', ')}`, rule: 'unknown-tile' })
		}
	}
}

/** What each number of a picture can be: least and most */
const PICTURE_BOUNDS: readonly [keyof MapPictureLook, number, number][] = [
	['exposure', 0, 10],
	['contrast', 0, 4],
	['saturation', 0, 4],
	['tintAmount', 0, 1],
	['gradeAmount', 0, 1],
	['bloom', 0, 4],
	['bloomThreshold', 0, 1],
	['bloomSpread', 0, 4],
	['vignette', 0, 4],
	['sharpen', 0, 4],
	['occlusion', 0, 4],
	['occlusionRadius', 0.05, 20]
]

/** The numbers of a look past what they can be: each with its value and bounds */
const outOfBounds = (look: MapPictureLook | undefined): [keyof MapPictureLook, number, number, number][] =>
	PICTURE_BOUNDS.flatMap(([key, least, most]) => {
		const value = look?.[key] as number | undefined
		return value !== undefined && !(value >= least && value <= most)
			? [[key, value, least, most] as [keyof MapPictureLook, number, number, number]]
			: []
	})

/** What the map looks like beyond its ground: lights, effects, decals, lamps, glow, shadows, the picture, bushes, clouds, weather, mist */
const lookRules: MapRule = {
	id: 'look',
	check(map, registry, say) {
		// lights standing on the map: on it, reaching somewhere, each with an id of its own
		const lightIds = new Set<number>()
		for (const light of map.environment?.lights ?? []) {
			const named = light.name ? `The light ${light.name}` : `Light ${light.id}`
			if (light.x < 0 || light.z < 0 || light.x > map.width || light.z > map.depth)
				say({
					message: `${named} stands past the edge of the map`,
					at: { x: light.x, z: light.z },
					rule: 'light-past-edge',
					about: { light: light.id }
				})
			if (light.range !== undefined && !(light.range > 0))
				say({
					message: `${named} reaches nowhere: its range is ${light.range}`,
					at: { x: light.x, z: light.z },
					rule: 'light-range',
					about: { light: light.id }
				})
			if (light.kind === 'spot' && light.angle !== undefined && !(light.angle > 0 && light.angle < Math.PI))
				say({
					message: `${named}'s cone is ${light.angle} wide: between 0 and π`,
					at: { x: light.x, z: light.z },
					rule: 'light-angle',
					about: { light: light.id }
				})
			if (lightIds.has(light.id)) say({ message: `Two lights have the id ${light.id}`, rule: 'light-id', about: { light: light.id } })
			lightIds.add(light.id)
		}
		// effects playing on the map: on it, playing something, each with an id of its own
		const effectIds = new Set<number>()
		for (const effect of map.environment?.fx ?? []) {
			const named = effect.name ? `The effect ${effect.name}` : `Effect ${effect.id}`
			if (effect.x < 0 || effect.z < 0 || effect.x > map.width || effect.z > map.depth)
				say({
					message: `${named} plays past the edge of the map`,
					at: { x: effect.x, z: effect.z },
					rule: 'effect-past-edge',
					about: { effect: effect.id }
				})
			if (!effect.fx)
				say({
					message: `${named} plays nothing: it names no effect`,
					at: { x: effect.x, z: effect.z },
					rule: 'effect-none',
					about: { effect: effect.id }
				})
			if (effect.scale !== undefined && !(effect.scale > 0))
				say({
					message: `${named} is ${effect.scale} times as big`,
					at: { x: effect.x, z: effect.z },
					rule: 'effect-scale',
					about: { effect: effect.id }
				})
			if (effectIds.has(effect.id)) say({ message: `Two effects have the id ${effect.id}`, rule: 'effect-id', about: { effect: effect.id } })
			effectIds.add(effect.id)
		}
		// marks on the ground: on the map, of a size, as faded as they can be, each with an id of its own
		const decalIds = new Set<number>()
		for (const decal of map.environment?.decals ?? []) {
			const named = decal.name ? `The decal ${decal.name}` : `Decal ${decal.id}`
			const at = { x: decal.x, z: decal.z }
			if (decal.x < 0 || decal.z < 0 || decal.x > map.width || decal.z > map.depth)
				say({ message: `${named} lies past the edge of the map`, at, rule: 'decal-past-edge', about: { decal: decal.id } })
			if (!decal.look) say({ message: `${named} draws nothing: it names no look`, at, rule: 'decal-none', about: { decal: decal.id } })
			if (decal.size !== undefined && !(decal.size > 0))
				say({ message: `${named} is ${decal.size} cells wide`, at, rule: 'decal-size', about: { decal: decal.id } })
			if (decal.fade !== undefined && !(decal.fade >= 0 && decal.fade <= 1))
				say({ message: `${named} is faded ${decal.fade}: between 0 and 1`, at, rule: 'decal-fade', about: { decal: decal.id } })
			if (decalIds.has(decal.id)) say({ message: `Two decals have the id ${decal.id}`, rule: 'decal-id', about: { decal: decal.id } })
			decalIds.add(decal.id)
		}
		// waterfalls placed by hand: on the map, of a width, each with an id of its own
		const fallIds = new Set<number>()
		for (const fall of map.environment?.waterfalls ?? []) {
			const named = fall.name ? `The waterfall ${fall.name}` : `Waterfall ${fall.id}`
			const at = { x: fall.x, z: fall.z }
			if (fall.x < 0 || fall.z < 0 || fall.x > map.width || fall.z > map.depth)
				say({ message: `${named} stands past the edge of the map`, at, rule: 'waterfall-past-edge', about: { waterfall: fall.id } })
			if (fall.width !== undefined && !(fall.width > 0))
				say({ message: `${named} is ${fall.width} cells wide`, at, rule: 'waterfall-width', about: { waterfall: fall.id } })
			if (fall.drop !== undefined && !(fall.drop >= 0))
				say({ message: `${named} falls ${fall.drop}: a drop is 0 or more`, at, rule: 'waterfall-drop', about: { waterfall: fall.id } })
			if (fallIds.has(fall.id)) say({ message: `Two waterfalls have the id ${fall.id}`, rule: 'waterfall-id', about: { waterfall: fall.id } })
			fallIds.add(fall.id)
		}
		const lamps = map.environment?.lamps
		if (lamps && (lamps.full ?? 0.75) <= (lamps.from ?? 0.25))
			say({
				message: `The lights are fully on (${lamps.full ?? 0.75}) before they start to come up (${lamps.from ?? 0.25})`,
				rule: 'lamps-dusk'
			})
		const glow = map.environment?.glow
		for (const key of ['strength', 'night', 'spread'] as const)
			if (glow?.[key] !== undefined && !(glow[key]! >= 0 && glow[key]! <= 10))
				say({ message: `The glow's ${key} is ${glow[key]}: between 0 and 10`, rule: 'glow-range' })
		const shadows = map.environment?.shadows
		if (shadows?.small !== undefined && !(shadows.small >= 0 && shadows.small <= 100))
			say({ message: `Small things for shadows are up to ${shadows.small} cells: between 0 and 100`, rule: 'shadows-range' })
		if (shadows?.near !== undefined && !(shadows.near >= 0 && shadows.near <= 10000))
			say({ message: `Small things cast shadows ${shadows.near} cells from the camera: between 0 and 10000`, rule: 'shadows-range' })
		if (shadows?.smallFade !== undefined && !(shadows.smallFade >= 0 && shadows.smallFade <= 1000))
			say({ message: `Small things stop casting over ${shadows.smallFade} cells: between 0 and 1000`, rule: 'shadows-range' })
		if (
			shadows?.unitsCascades !== undefined &&
			!(Number.isInteger(shadows.unitsCascades) && shadows.unitsCascades >= 0 && shadows.unitsCascades <= 4)
		)
			say({
				message: `Units cast into ${shadows.unitsCascades} parts of the shadows at most: a whole number, 0 (every part they fall in) to 4`,
				rule: 'shadows-range'
			})
		if (shadows?.distance !== undefined && !(shadows.distance >= 0 && shadows.distance <= 10000))
			say({
				message: `Shadows are drawn ${shadows.distance} cells from the camera: between 0 (as far as it sees) and 10000`,
				rule: 'shadows-range'
			})
		if (shadows?.fade !== undefined && !(shadows.fade >= 0 && shadows.fade <= 1000))
			say({ message: `Shadows fade over ${shadows.fade} cells: between 0 (they cut) and 1000`, rule: 'shadows-range' })
		if (shadows?.cascades !== undefined && !(Number.isInteger(shadows.cascades) && shadows.cascades >= 0 && shadows.cascades <= 4))
			say({
				message: `The shadows are in ${shadows.cascades} parts at most: a whole number, 0 (as the quality says) to 4`,
				rule: 'shadows-range'
			})
		const seeThrough = map.environment?.seeThrough
		const seeThroughBounds: ['opacity' | 'fade' | 'radius' | 'near' | 'pointer' | 'silhouettes', number, number][] = [
			['opacity', 0, 1],
			['fade', 0, 10],
			['radius', 0, 20],
			['near', 0, 1],
			['pointer', 0, 20],
			['silhouettes', 0, 1]
		]
		for (const [key, low, high] of seeThroughBounds) {
			const value = seeThrough?.[key]
			if (value !== undefined && !(value >= low && value <= high))
				say({ message: `What is seen through has a ${key} of ${value}: between ${low} and ${high}`, rule: 'see-through-range' })
		}
		// the map's bushes: of a layer of the game's, each a look as data
		for (const [layer, look] of Object.entries(map.environment?.bushes ?? {})) {
			if (registry.cellLayers.length && !registry.cellLayers.some((each) => each.id === layer))
				say({ message: `The map says how the bushes of "${layer}" look: the game has no such layer of cells`, rule: 'bushes' })
			try {
				readMapBushes(look, `The bushes of ${layer}`)
			} catch (error) {
				say({ message: error instanceof Error ? error.message : String(error), rule: 'bushes' })
			}
		}
		const detail = map.environment?.detail
		if (detail?.scale !== undefined && !(detail.scale > 0 && detail.scale <= 10))
			say({ message: `Detail distances are scaled by ${detail.scale}: more than 0, at most 10`, rule: 'detail-range' })
		if (detail?.shadowBias !== undefined && !(Number.isInteger(detail.shadowBias) && detail.shadowBias >= 0 && detail.shadowBias <= 8))
			say({ message: `Shadows are drawn ${detail.shadowBias} levels coarser: a whole number from 0 to 8`, rule: 'detail-range' })
		if (detail?.cull !== undefined && !(detail.cull >= 0 && detail.cull <= 100000))
			say({ message: `Scenery is drawn to ${detail.cull} cells from the camera: between 0 and 100000`, rule: 'detail-range' })
		if (detail?.preload !== undefined && !(detail.preload >= 0 && detail.preload <= 200))
			say({ message: `What is past the view is drawn ${detail.preload} cells ahead: between 0 and 200`, rule: 'detail-range' })
		// the picture: within what each can be, by day and at night
		const picture = map.environment?.picture
		for (const [look, when] of [
			[picture, 'by day'],
			[picture?.night, 'at night']
		] as const)
			for (const [key, value, least, most] of outOfBounds(look))
				say({ message: `The picture's ${key} ${when} is ${value}: between ${least} and ${most}`, rule: 'picture-range' })
		// the picture's zones: by a region that is there, blended over a width, their looks within bounds, each with an id of its own
		const zoneIds = new Set<number>()
		for (const zone of map.environment?.pictureZones ?? []) {
			const ref = zone.shape
			const shape = 'region' in ref ? map.regions.find((region) => region.name === ref.region)?.shape : ref
			const named = zone.name ? `The picture zone ${zone.name}` : `Picture zone ${zone.id}`
			const about = { pictureZone: zone.id }
			if ('region' in ref && !shape)
				say({ message: `${named} lies over the region "${ref.region}", which is not on the map`, rule: 'picture-zone-region', about })
			if (zone.blend !== undefined && !(zone.blend >= 0 && zone.blend <= 1000))
				say({ message: `${named} blends in over ${zone.blend} cells: between 0 and 1000`, at: shape, rule: 'picture-zone-blend', about })
			for (const [look, when] of [
				[zone.look, 'by day'],
				[zone.look?.night, 'at night']
			] as const)
				for (const [key, value, least, most] of outOfBounds(look))
					say({ message: `${named}'s ${key} ${when} is ${value}: between ${least} and ${most}`, at: shape, rule: 'picture-zone-range', about })
			const fog = zone.fog
			if (fog?.start !== undefined && fog.end !== undefined && fog.end <= fog.start)
				say({ message: `${named}'s mist ends (${fog.end}) before it starts (${fog.start})`, at: shape, rule: 'picture-zone-fog', about })
			const lean = zone.light?.amount
			if (lean !== undefined && !(lean >= 0 && lean <= 1))
				say({ message: `${named}'s light leans ${lean} of the way to its colour: between 0 and 1`, at: shape, rule: 'picture-zone-light', about })
			if (zoneIds.has(zone.id)) say({ message: `Two picture zones have the id ${zone.id}`, rule: 'picture-zone-id', about })
			zoneIds.add(zone.id)
		}
		// the cloud layer's patches: by a region that is there
		map.environment?.cloudLayer?.patches?.forEach((patch) => {
			const ref = patch.shape
			if ('region' in ref && !map.regions.some((region) => region.name === ref.region))
				say({
					message: `Cloud patch ${patch.id} lies over the region "${ref.region}", which is not on the map`,
					rule: 'clouds-region',
					about: { cloudPatch: patch.id }
				})
		})
		// weather in places: by a region that is there
		map.environment?.weather?.areas?.forEach((area) => {
			const ref = area.shape
			if ('region' in ref && !map.regions.some((region) => region.name === ref.region))
				say({
					message: `Weather area ${area.id} lies over the region "${ref.region}", which is not on the map`,
					rule: 'weather-region',
					about: { weatherArea: area.id }
				})
		})
		// mist in places: by a region that is there, between heights the right way up
		const mist = map.environment?.mist
		if (mist?.ground && mist.ground.top <= mist.ground.base)
			say({
				message: `The ground mist's top (${mist.ground.top}) is not above its base (${mist.ground.base}): none shows`,
				rule: 'mist-heights'
			})
		mist?.areas?.forEach((area) => {
			const ref = area.shape
			const shape = 'region' in ref ? map.regions.find((region) => region.name === ref.region)?.shape : ref
			const about = { mistArea: area.id }
			if ('region' in ref && !shape)
				say({ message: `Mist area ${area.id} lies over the region "${ref.region}", which is not on the map`, rule: 'mist-region', about })
			if ((area.top ?? 3) <= (area.base ?? 0))
				say({ message: `Mist area ${area.id}'s top is not above its base: none shows`, at: shape, rule: 'mist-heights', about })
		})
	}
}

/**
 * The checks of what a map looks like, in the order they run: what the editor checks a map with beside the engine's
 * (`MAP_RULES`), and a game view's own (`GameView.world.mapRules`)
 *
 * @beta
 */
export const LOOK_RULES: readonly MapRule[] = [tileRules, lookRules]
