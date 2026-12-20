// ambient occlusion draws what the scene's depth and normals are into several targets at once, on either renderer
import type { MapPicture, MapPictureLook } from '#client/client/maps/looks'

/**
 * Whether the picture is finished at all (`QualityKnobs.picture`): `off` draws the scene as it is, whatever the game
 * and the map say of it
 *
 * @beta
 */
export type PictureQuality = 'off' | 'on'

/**
 * How ambient occlusion is drawn where a look asks for it (`QualityKnobs.occlusion`): not at all, at a sixteenth of the
 * screen's pixels with 8 samples, at a quarter of them with 16 (`occlusion.ts`: blurred there and brought up to the
 * screen's pixels by depth)
 *
 * @beta
 */
export type OcclusionQuality = 'off' | 'low' | 'high'

/**
 * What each quality of ambient occlusion draws it with
 *
 * @internal
 */
export const OCCLUSION_QUALITY: Readonly<Record<Exclude<OcclusionQuality, 'off'>, { scale: number; samples: number }>> = {
	low: { scale: 4, samples: 8 },
	high: { scale: 2, samples: 16 }
}

/**
 * The picture as drawn: nothing done to it. What a look leaves out is this
 *
 * @beta
 */
export const PLAIN_PICTURE: Readonly<Required<Omit<MapPictureLook, 'grade'>>> & { grade?: string } = {
	tone: 'none',
	exposure: 1,
	contrast: 1,
	saturation: 1,
	tint: [1, 1, 1],
	tintAmount: 0,
	gradeAmount: 1,
	bloom: 0,
	bloomThreshold: 0.9,
	bloomSpread: 1,
	vignette: 0,
	vignetteColor: [0, 0, 0],
	sharpen: 0,
	occlusion: 0,
	occlusionRadius: 2
}

const NUMBERS = [
	'exposure',
	'contrast',
	'saturation',
	'tintAmount',
	'gradeAmount',
	'bloom',
	'bloomThreshold',
	'bloomSpread',
	'vignette',
	'sharpen',
	'occlusion',
	'occlusionRadius'
] as const satisfies readonly (keyof MapPictureLook)[]

const COLORS = ['tint', 'vignetteColor'] as const satisfies readonly (keyof MapPictureLook)[]

/**
 * Two looks blended, `t` of the way from the first to the second: numbers and colours eased, the tone and the grade
 * the second's from half way
 *
 * @internal
 */
export function blendPicture(from: MapPictureLook, to: MapPictureLook, t: number): MapPictureLook {
	const a = { ...PLAIN_PICTURE, ...from }
	const b = { ...PLAIN_PICTURE, ...to }
	const out: MapPictureLook = { tone: t < 0.5 ? a.tone : b.tone, grade: t < 0.5 ? a.grade : b.grade }
	for (const key of NUMBERS) out[key] = a[key] + (b[key] - a[key]) * t
	for (const key of COLORS) out[key] = a[key].map((value, i) => value + (b[key][i] - value) * t) as [number, number, number]
	// a grade coming or going fades rather than jumps
	if (a.grade !== b.grade) out.gradeAmount = (t < 0.5 ? a.gradeAmount * (1 - 2 * t) : b.gradeAmount * (2 * t - 1)) || 0
	return out
}

/**
 * The look a game and a map say, by day and at night, as dark as it is: the map's over the game's
 *
 * @internal
 */
export function pictureAt(game: MapPicture, map: MapPicture | undefined, night: number): MapPictureLook {
	const { night: gameNight, ...gameDay } = game
	const { night: mapNight, ...mapDay } = map ?? {}
	const day = { ...gameDay, ...mapDay }
	if (!night || (!gameNight && !mapNight)) return day
	return blendPicture(day, { ...day, ...gameNight, ...mapNight }, night)
}

/**
 * A zone's look as the picture lays it over the map's (`WorldPicture.zones`): its look by day and at night, and how
 * much of it, 0 (none) to 1 (all of it)
 *
 * @beta
 */
export interface ZoneLook {
	look: MapPicture
	weight: number
}

/**
 * A look with the zones the camera looks into laid over it, each as much as it looks into it: the look itself where
 * there are none (nothing made)
 *
 * @internal
 */
export function withZones(look: MapPictureLook, zones: readonly ZoneLook[], night: number): MapPictureLook {
	let out = look
	for (const zone of zones) {
		if (zone.weight <= 0) continue
		const own = pictureAt({}, zone.look, night)
		out = zone.weight >= 1 ? { ...out, ...own } : blendPicture(out, { ...out, ...own }, zone.weight)
	}
	return out
}

/**
 * Whether a look does anything to the picture
 *
 * @internal
 */
export function finishes(look: MapPictureLook): boolean {
	const full = { ...PLAIN_PICTURE, ...look }
	return (
		full.tone !== 'none' ||
		Math.abs(full.exposure - 1) > 1e-3 ||
		Math.abs(full.contrast - 1) > 1e-3 ||
		Math.abs(full.saturation - 1) > 1e-3 ||
		full.tintAmount > 1e-3 ||
		(!!full.grade && full.gradeAmount > 1e-3) ||
		full.bloom > 1e-3 ||
		full.vignette > 1e-3 ||
		full.sharpen > 1e-3
	)
}

/**
 * A cinematic's say over the picture (cinematic plan B5): a look laid over everything else (the game's, the map's,
 * `adjust`), and what only a cinematic asks: depth of field (the picture sharp at a distance from the camera, or on a
 * unit, blurred before and behind, `aperture` the f-stop: smaller, blurrier), film grain, chromatic aberration (the
 * colours split at the edges, as a cheap lens does). Each is turned on in the pipeline only while it is asked
 *
 * @beta
 */
export interface CinematicPicture {
	/** The look laid over the picture (`MapPictureLook`); none for the picture as it is */
	look?: MapPictureLook
	/** Where the lens focuses: on an entity (by id) or a point of the ground, at a `distance` from the camera, with an `aperture` f-stop. Null turns depth of field off */
	focus?: { at?: { entity: number } | { x: number; z: number }; distance?: number; aperture?: number } | null
	/** Amount of film grain, 0 for none; 0 when left out */
	grain?: number
	/** Amount of chromatic aberration, the colour split at the edges; 0 when left out */
	aberration?: number
}
