/**
 * The picture's look on the renderer of our own: the client's `WorldPicture` (`client/picture.ts`) as far as it is
 * numbers into `renderer.post.settings`. The game's look (`GameView.world.picture`) with the map's over it
 * (`MapEnvironment.picture`), each by day and at night as dark as it is (when the lamps come up: `nightOf`), the
 * picture zones the camera looks into laid over that (`PictureZones.looks`), the tone, exposure, contrast,
 * saturation, tint and vignette, the bloom, sharpening and occlusion; the quality off (`on`), a plain picture as the
 * client's with no pipeline.
 *
 * That matters past the look of it: a look that processes the picture has every material give linear colours (the
 * renderer's `processed`, the client's rule), and what is laid over them after (the mist, the clouds' shadows) is
 * mixed in that space, as on the client. The sandbox's mist was thinner on lite for that alone: its look (ACES, a
 * vignette) was never put on, so its mist was mixed in gamma.
 *
 * `pictureAt`, `blendPicture` and `withZones` are the client's, written again: its file is Babylon's pipeline. A
 * cinematic's say (`cinematic`, the client's `WorldPicture.cinematic`: the picture lane, `cut.picture`) is laid over
 * all of it, and its lens (depth of field on a spot, a unit or at a distance, grain, the colours split) is the
 * renderer's (`PictureSettings.lens`), the distance to what it focuses on worked out every frame. The look changed in
 * code every frame (`adjust`, the client's: by the hour, by what happens), under a cinematic's say; a game's function
 * over the picture is handed this (`GameView.world.picture` as code, the lite world's). Not here: a grade's look-up
 * table (`grade`), Babylon's `pipeline`. Worked out again only when what it is made of changes (the night in 256
 * steps), and every frame while `adjust` is there.
 */
import type { PictureLens, PictureSettings } from '@v12-engine/render'
import type { CinematicPicture } from '#client/client/picture'
import type { MapPicture, MapPictureLook } from '#client/client/maps/looks'

type Rgb = [number, number, number]

/** A zone's look as the camera looks into it, 0 (none) to 1 (all of it): the client's `ZoneLook` (`PictureZones.looks`) */
export interface ZoneLook {
	look: MapPicture
	weight: number
}

/** The picture as drawn, nothing done to it: what a look leaves out (the client's `PLAIN_PICTURE`) */
export const LITE_PLAIN_PICTURE = {
	tone: 'none',
	exposure: 1,
	contrast: 1,
	saturation: 1,
	tint: [1, 1, 1] as Rgb,
	tintAmount: 0,
	gradeAmount: 1,
	bloom: 0,
	bloomThreshold: 0.9,
	bloomSpread: 1,
	vignette: 0,
	vignetteColor: [0, 0, 0] as Rgb,
	sharpen: 0,
	occlusion: 0,
	occlusionRadius: 2
} as const satisfies MapPictureLook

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
] as const
const COLOURS = ['tint', 'vignetteColor'] as const

/** Two looks blended, `t` of the way: numbers and colours eased, the tone and the grade the second's from half way (the client's) */
export function blendPicture(from: MapPictureLook, to: MapPictureLook, t: number): MapPictureLook {
	const a = { ...LITE_PLAIN_PICTURE, ...from }
	const b = { ...LITE_PLAIN_PICTURE, ...to }
	const out: MapPictureLook = { tone: t < 0.5 ? a.tone : b.tone, grade: t < 0.5 ? a.grade : b.grade }
	for (const key of NUMBERS) out[key] = a[key] + (b[key] - a[key]) * t
	for (const key of COLOURS) out[key] = a[key].map((value, i) => value + (b[key][i] - value) * t) as Rgb
	if (a.grade !== b.grade) out.gradeAmount = (t < 0.5 ? a.gradeAmount * (1 - 2 * t) : b.gradeAmount * (2 * t - 1)) || 0
	return out
}

/** The look a game and a map say, by day and at night, as dark as it is: the map's over the game's (the client's) */
export function pictureAt(game: MapPicture, map: MapPicture | undefined, night: number): MapPictureLook {
	const { night: gameNight, ...gameDay } = game
	const { night: mapNight, ...mapDay } = map ?? {}
	const day = { ...gameDay, ...mapDay }
	if (!night || (!gameNight && !mapNight)) return day
	return blendPicture(day, { ...day, ...gameNight, ...mapNight }, night)
}

/** A look with the zones the camera looks into laid over it, each as much as it looks into it (the client's) */
export function withZones(look: MapPictureLook, zones: readonly ZoneLook[], night: number): MapPictureLook {
	let out = look
	for (const zone of zones) {
		if (zone.weight <= 0) continue
		const own = pictureAt({}, zone.look, night)
		out = zone.weight >= 1 ? { ...out, ...own } : blendPicture(out, { ...out, ...own }, zone.weight)
	}
	return out
}

/** A look into the renderer's settings: the quality off, plain (the client drops its pipeline) */
export function writePicture(look: MapPictureLook, settings: PictureSettings, on: boolean, occlusion = true): void {
	const full = on ? { ...LITE_PLAIN_PICTURE, ...look } : LITE_PLAIN_PICTURE
	settings.tone = full.tone
	settings.exposure = full.exposure
	settings.contrast = full.contrast
	settings.saturation = full.saturation
	settings.tint = full.tint
	settings.tintAmount = full.tintAmount
	settings.vignette = full.vignette
	settings.vignetteColour = full.vignetteColor
	settings.bloom = full.bloom
	settings.bloomThreshold = full.bloomThreshold
	settings.bloomSpread = full.bloomSpread
	settings.sharpen = full.sharpen
	settings.occlusion = occlusion ? full.occlusion : 0
	settings.occlusionRadius = full.occlusionRadius
}

export class LitePicture {
	private own: MapPicture = {}
	/** The quality's say (`client.picture.quality`, `occlusion`): the finish on, the occlusion drawn */
	private on = true
	private occluded = true
	private map: MapPicture | undefined
	private zones: readonly ZoneLook[] = []
	private zoneWeights = ''
	private night = -1
	private dirty = true
	private said: CinematicPicture | null = null
	private under: MapPictureLook = {}
	private shown: MapPictureLook = {}
	private readonly lens: PictureLens = { grain: 0, aberration: 0 }
	/** How far from the camera a spot or an entity is, for a focus on it (the client's `WorldPicture.distanceTo`): the world's */
	distanceTo?: (at: { entity: number } | { x: number; z: number }) => number | undefined
	/**
	 * The look changed in code every frame (the client's `WorldPicture.adjust`): given the look as the game, the map,
	 * its zones and the hour have it, and how bright the day is and the hour; what it gives back is drawn (a
	 * cinematic's say over it). None: the look as it is
	 */
	get adjust(): ((look: MapPictureLook, at: { daylight: number; hour: number | undefined }) => MapPictureLook) | undefined {
		return this.adjusting
	}
	set adjust(adjust: ((look: MapPictureLook, at: { daylight: number; hour: number | undefined }) => MapPictureLook) | undefined) {
		this.adjusting = adjust
		this.dirty = true
	}
	private adjusting?: (look: MapPictureLook, at: { daylight: number; hour: number | undefined }) => MapPictureLook

	constructor(private readonly settings: PictureSettings) {}

	/**
	 * A cinematic's say over the picture (`CinematicPicture`), laid over everything else; null for none, which puts the
	 * picture back as the game and the map have it
	 */
	get cinematic(): CinematicPicture | null {
		return this.said
	}
	set cinematic(say: CinematicPicture | null) {
		this.said = say
		this.dirty = true
	}

	/** The look the game, the map, its zones and the hour give now, without a cinematic's over it */
	get beneath(): MapPictureLook {
		return this.under
	}

	/** The look the picture has now, a cinematic's over it */
	get now(): Readonly<MapPictureLook> {
		return this.shown
	}

	/** The game's (`GameView.world.picture`, as data), or a screen's changed while it plays (the client's `picture.look`): put on at the next frame */
	get look(): MapPicture {
		return this.own
	}
	set look(look: MapPicture) {
		this.own = look
		this.dirty = true
	}

	/** The quality: the finish on or off, the occlusion drawn or not */
	quality(on: boolean, occlusion: boolean): void {
		if (on === this.on && occlusion === this.occluded) return
		this.on = on
		this.occluded = occlusion
		this.dirty = true
	}

	/** Once a frame: the map's look as it is now, the zones looked into, how far into the night it is (0 by day) */
	frame(map: MapPicture | undefined, zones: readonly ZoneLook[], night: number, at: { daylight: number; hour: number | undefined } = { daylight: 1 - night, hour: undefined }): void {
		const steps = Math.round(night * 256)
		// (the game's code over it: asked every frame)
		if (this.adjusting) this.dirty = true
		if (map !== this.map || zones !== this.zones || steps !== this.night || zones.length !== this.zoneWeights.length) this.dirty = true
		else if (zones.length) {
			// (a zone's weight changes as the camera moves: looked at, not made into a key, where there are none)
			for (let i = 0; i < zones.length; i++) if (Math.round(zones[i].weight * 256) !== this.zoneWeights.charCodeAt(i)) this.dirty = true
		}
		// a cinematic's lens every frame while it says one: what it focuses on moves
		if (this.said) this.writeLens()
		if (!this.dirty) return
		this.dirty = false
		this.map = map
		this.zones = zones
		this.night = steps
		this.zoneWeights = zones.map((zone) => String.fromCharCode(Math.round(zone.weight * 256))).join('')
		this.under = withZones(pictureAt(this.look, map, steps / 256), zones, steps / 256)
		if (this.adjusting) this.under = this.adjusting(this.under, at)
		const said = this.said
		this.shown = said?.look ? { ...this.under, ...said.look } : this.under
		writePicture(this.shown, this.settings, this.on, this.occluded)
		if (said) this.writeLens()
		else this.settings.lens = undefined
	}

	/** What a cinematic asks of the lens now (the client's `WorldPicture.lens`): a focus distance found for its spot or unit, grain, the colours split; none with the picture off */
	private writeLens(): void {
		const said = this.said
		if (!said || !this.on) {
			this.settings.lens = undefined
			return
		}
		const { lens } = this
		const focus = said.focus
		const distance = focus ? ((focus.at ? this.distanceTo?.(focus.at) : undefined) ?? focus.distance) : undefined
		if (focus && distance !== undefined) {
			lens.focus ??= { distance, aperture: 1.4 }
			lens.focus.distance = distance
			lens.focus.aperture = focus.aperture ?? 1.4
		} else lens.focus = undefined
		lens.grain = said.grain ?? 0
		lens.aberration = said.aberration ?? 0
		this.settings.lens = lens.focus || lens.grain > 1e-3 || lens.aberration > 1e-3 ? lens : undefined
	}
}
