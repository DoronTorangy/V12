/**
 * The Look panel's Picture (G2): the map's over the game's, by day and at night, written by day or at night. The
 * picture as drawn is the client's
 */
import { describe, expect, it } from 'vitest'
import { PICTURE_NIGHT, pictureSettings } from '#editor/editor/lookSettings'

describe('the Look panel’s Picture', () => {
	const find = (part: 'day' | 'night', key: string, context = {}) =>
		pictureSettings(part, context).find((setting) => setting.def.id.endsWith(`.${key}`))!

	it('reads the map’s over the game’s, by day; at night what is not set is as by day', () => {
		const game = { exposure: 1.2, night: { saturation: 0.6 } }
		expect(find('day', 'exposure', { picture: game }).read({})).toBe(1.2)
		expect(find('day', 'exposure', { picture: game }).read({ picture: { exposure: 0.9 } })).toBe(0.9)
		expect(find('night', 'saturation', { picture: game }).read({})).toBe(0.6)
		expect(find('night', 'exposure', { picture: game }).read({ picture: { exposure: 0.9 } })).toBe(0.9)
		expect(find('day', 'tone').read({})).toBe('none')
		expect(find('day', 'tint').read({})).toBe('#ffffff')
	})

	it('writes by day or at night; what is left of nothing is none', () => {
		expect(find('day', 'bloom').write({}, 0.5)).toEqual({ picture: { bloom: 0.5 } })
		expect(find('night', 'tint').write({ picture: { bloom: 0.5 } }, '#8099ff')).toEqual({ picture: { bloom: 0.5, night: { tint: [0.5, 0.6, 1] } } })
		expect(find('day', 'grade').write({ picture: { grade: 'warm.3dl' } }, ' ')).toEqual({ picture: undefined })
		// the night's own look, made and taken away
		expect(PICTURE_NIGHT.write({}, true)).toEqual({ picture: { night: {} } })
		expect(PICTURE_NIGHT.write({ picture: { night: { bloom: 1 } } }, false)).toEqual({ picture: undefined })
		// shown at night only while the map has a night of its own
		expect(find('night', 'bloom').when!({})).toBe(false)
		expect(find('night', 'bloom').when!({ picture: { night: {} } })).toBe(true)
	})
})
