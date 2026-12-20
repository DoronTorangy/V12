/**
 * A game's `quality.json` (master plan FH5): read and checked, laid over what the code says of the quality (the file's
 * cap and presets over the code's, field by field), written back in order
 */
import { describe, expect, it } from 'vitest'
import { QUALITY_FILE, qualityText, readQualityFile, layQuality } from '#client/client/qualityFile'
import { laidFile, layFiles } from '#client/client/files/viewFile'

describe('a quality.json', () => {
	it('is read and checked', () => {
		expect(readQualityFile({})).toEqual({})
		expect(readQualityFile({ pixels: 2_000_000.4, presets: { low: { renderScale: 0.5, antialias: 'taa' } } })).toEqual({
			pixels: 2_000_000,
			presets: { low: { renderScale: 0.5, antialias: 'taa' } }
		})
		expect(() => readQualityFile([])).toThrow(/an object/)
		expect(() => readQualityFile({ pixels: -1 })).toThrow(/pixels/)
		expect(() => readQualityFile({ presets: { ultra: {} } })).toThrow(/"ultra" is no preset/)
		expect(() => readQualityFile({ presets: { high: { renderScale: 1.5 } } })).toThrow(/from 0.25 to 1/)
		expect(() => readQualityFile({ presets: { high: { antialias: 'yes' } } })).toThrow(/off, fxaa, taa or msaa/)
		// a file from before there were ways: true was the GPU's samples, false the pass
		expect(readQualityFile({ presets: { low: { antialias: false }, high: { antialias: true } } }).presets).toEqual({
			low: { antialias: 'fxaa' },
			high: { antialias: 'msaa' }
		})
	})

	it('is laid over the code’s quality, field by field, and remembers both', () => {
		const code = { budget: 50, pixels: 8_000_000, presets: { low: { shadows: 'off' as const, renderScale: 0.5 }, high: { renderScale: 1 } } }
		const file = { pixels: 3_000_000, presets: { low: { renderScale: 0.4 }, medium: { antialias: 'fxaa' as const } } }
		const laid = layQuality(code, file)
		expect(laid.budget).toBe(50)
		expect(laid.pixels).toBe(3_000_000)
		expect(laid.presets).toEqual({
			low: { shadows: 'off', renderScale: 0.4 },
			medium: { antialias: 'fxaa' },
			high: { renderScale: 1 }
		})
		const view = layFiles(
			{
				units: { looks: {} },
				world: {
					quality: code
				}
			},
			[[QUALITY_FILE, file]]
		)
		expect(view.world.quality).toEqual(laid)
		expect(laidFile(view, QUALITY_FILE)).toMatchObject({ code: { world: { quality: code } }, file, read: true })
		// nothing laid: the code's, as it was
		expect(layQuality(code, {})).toEqual({ ...code })
	})

	it('is written in order, a tab in', () => {
		expect(qualityText({ presets: { high: { renderScale: 0.9 }, low: { antialias: 'fxaa' } }, pixels: 0 })).toBe(
			`{\n\t"pixels": 0,\n\t"presets": {\n\t\t"low": {\n\t\t\t"antialias": "fxaa"\n\t\t},\n\t\t"high": {\n\t\t\t"renderScale": 0.9\n\t\t}\n\t}\n}\n`
		)
	})
})
