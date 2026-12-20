import { betweenLooks, type CinematicPicture, defineLane, groupFields, type Key, type MapPictureLook } from '#client/client/cinematics/api'
import { isObject, number, rgb, text } from '@v12-engine/engine'

/**
 * The picture lane (cinematic plan B5): keys of the picture's look in a cinematic, sampled between: its grade
 * (exposure, contrast, saturation, a tint and how much), bloom, sharpening, a vignette, and the lens: depth of field on a
 * unit (`focus`: its name or a ref, found each frame) or at a distance (a number), its `aperture`, film grain,
 * chromatic aberration. A value no key names is left as the game and the map have it; between two keys it is eased
 * along the later key's `ease`; before the first key it is the first's. When the cinematic is over, the picture is the
 * map's again exactly
 */

/**
 * The picture's look and lens at a key: each field is eased to, and one left out stays as the game and the map have it
 *
 * @beta
 */
export interface PictureValue {
	/** The picture's exposure */
	exposure?: number
	/** The picture's contrast */
	contrast?: number
	/** The picture's colour saturation */
	saturation?: number
	/** The tint's colour as red, green and blue, each 0..1 */
	tint?: [number, number, number]
	/** How much of the tint is mixed in, 0..1 */
	tintAmount?: number
	/** How strongly bright parts glow */
	bloom?: number
	/** How strongly the picture is sharpened */
	sharpen?: number
	/** How strongly the corners are darkened */
	vignette?: number
	/** How strong the film grain is */
	grain?: number
	/** How strong the chromatic aberration is, the colour fringes at the edges */
	aberration?: number
	/** What the depth of field is focused on: a unit by name or ref (found each frame), a distance as a number, or `null` for none */
	focus?: string | number | null
	/** The lens aperture, how shallow the depth of field is */
	aperture?: number
}

/**
 * A key of the picture lane: the picture's look and lens at a moment
 *
 * @beta
 */
export interface PictureKey extends Key {
	/** The look and lens fields this key sets */
	value: PictureValue
}

const LOOK = ['exposure', 'contrast', 'saturation', 'tintAmount', 'bloom', 'sharpen', 'vignette'] as const
const NUMBERS = [...LOOK, 'grain', 'aberration', 'aperture'] as const

/** A key's look and lens as the picture takes them (`CinematicPicture`), its focus found now */
function stateOf(value: PictureValue, entity: (name: string) => number | undefined): CinematicPicture {
	const look: MapPictureLook = {}
	for (const key of LOOK) if (value[key] !== undefined) look[key] = value[key]
	if (value.tint) look.tint = value.tint
	const out: CinematicPicture = { look }
	if (value.grain !== undefined) out.grain = value.grain
	if (value.aberration !== undefined) out.aberration = value.aberration
	if (value.focus === null) out.focus = null
	else if (typeof value.focus === 'number') out.focus = { distance: value.focus, aperture: value.aperture }
	else if (typeof value.focus === 'string') {
		const id = entity(value.focus)
		out.focus = id === undefined ? null : { at: { entity: id }, aperture: value.aperture }
	}
	return out
}

/** Two keys' states `t` of the way */
function between(a: CinematicPicture, b: CinematicPicture, t: number): CinematicPicture {
	const out: CinematicPicture = { look: betweenLooks(a.look ?? {}, b.look ?? {}, t) }
	for (const key of ['grain', 'aberration'] as const) {
		const from = a[key]
		const to = b[key]
		if (from !== undefined || to !== undefined) out[key] = (from ?? 0) + ((to ?? 0) - (from ?? 0)) * t
	}
	if (a.focus !== undefined || b.focus !== undefined) {
		const focus = t < 0.5 ? (a.focus ?? b.focus) : (b.focus ?? a.focus)
		const fa = a.focus?.aperture
		const fb = b.focus?.aperture
		out.focus = focus && { ...focus, ...(fa !== undefined && fb !== undefined && { aperture: fa + (fb - fa) * t }) }
	}
	return out
}

export const pictureLane = defineLane<PictureKey>({
	kind: 'picture',
	name: 'Picture',
	read(item, what) {
		if (!('value' in item) || !isObject(item.value))
			throw new Error(`${what} is a key of the picture: { at, value: { saturation, contrast, focus... } }`)
		const raw = item.value as Record<string, unknown>
		const value: PictureValue = {}
		for (const key of NUMBERS) if (raw[key] !== undefined) value[key] = number(raw[key], `${what}.value.${key}`)
		if (raw.tint !== undefined) value.tint = rgb(raw.tint, `${what}.value.tint`)
		if (raw.focus !== undefined)
			value.focus = raw.focus === null ? null : typeof raw.focus === 'number' ? raw.focus : text(raw.focus, `${what}.value.focus`)
		return { ...item, value } as PictureKey
	},
	sample(cut, keys, t) {
		const picture = cut.stage.picture
		if (!picture || !keys.length) return
		cut.picture.warnIfOff()
		const entity = (name: string) => cut.entity(name)
		let i = 0
		while (i < keys.length && keys[i].at <= t) i++
		const before = keys[Math.max(i - 1, 0)]
		const after = keys[Math.min(i, keys.length - 1)]
		const from = stateOf(before.value, entity)
		if (before === after || t <= before.at) return picture.set({ ...picture.get(), ...from, look: { ...picture.get().look, ...from.look } })
		const span = after.at - before.at
		const eased = cut.eases.of(after.ease ?? 'linear')(span > 0 ? (t - before.at) / span : 1)
		const state = between(from, stateOf(after.value, entity), eased)
		picture.set({ ...picture.get(), ...state, look: { ...picture.get().look, ...state.look } })
	},
	editor: {
		hint: 'The picture’s look, keyed: its grade (exposure, contrast, saturation, a tint), bloom, sharpening, a vignette, and the lens (depth of field on a unit, grain, aberration). The map’s picture comes back when the cinematic is over',
		color: '#9d7bd6',
		icon: 'picture',
		fields: groupFields(
			[
				{ key: 'value.saturation', kind: 'number', label: 'Saturation', optional: true },
				{ key: 'value.contrast', kind: 'number', label: 'Contrast', optional: true },
				{ key: 'value.exposure', kind: 'number', label: 'Exposure', optional: true },
				{ key: 'value.focus', kind: 'unit', label: 'Focus on', optional: true },
				{ key: 'ease', kind: 'ease', label: 'Ease' }
			],
			{ Grade: ['value.saturation', 'value.contrast', 'value.exposure'] }
		),
		label: (key) =>
			Object.entries(key.value)
				.map(([name, value]) => `${name} ${typeof value === 'number' ? Math.round(value * 100) / 100 : value}`)
				.join(' · ') || 'picture'
	}
})
