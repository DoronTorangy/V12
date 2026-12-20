/**
 * A game's effects as data (`fx.json`, written by the editor's FX panel, effects plan F1): checked when read, laid over
 * the effects of its code a field at a time, a ready-made one it extends worked in, and written out again as code
 */
import { describe, expect, it } from 'vitest'
import { FX_FILE, fxCode, fxText, plainParts, readFxFile, layFx } from '#client/client/fx/file'
import { laidFile, layFiles } from '#client/client/files/viewFile'
import { PRESET_FX } from '#client/client/fx/presets'
import type { FxDef } from '#client/client/fx/types'

const blast: FxDef = {
	params: { size: 1, color: '#ff8030', smoke: { darkness: 0.4 } },
	knobs: { size: { label: 'Size', min: 0, max: 3 } },
	parts: [{ at: 0, light: { color: '#ffb060', intensity: 6 } }]
}

describe('an fx file', () => {
	it('is read with only what an effect may be as data, and refused when it is wrong', () => {
		const file = {
			'orc.burning': { extends: 'fire', params: { size: 1.4, smoke: { darkness: 0.8 } } },
			ring: { loop: true, parts: [{ decal: { size: 3 } }] }
		}
		expect(readFxFile(file)).toEqual(file)
		expect(() => readFxFile([])).toThrow()
		expect(() => readFxFile({ 'no name': {} })).toThrow(/name/)
		expect(() => readFxFile({ a: { colour: 1 } })).toThrow(/no such field/)
		expect(() => readFxFile({ a: { parts: [{ light: {}, decal: {} }] } })).toThrow(/one of/)
		expect(() => readFxFile({ a: { parts: [{ make: 1 }] } })).toThrow()
		expect(() => readFxFile({ a: { stop: 'later' } })).toThrow(/stop/)
		expect(() => readFxFile({ a: { length: 'long' } })).toThrow(/number/)
		expect(readFxFile({ a: { offset: [0, 0.85, 0] } }).a.offset).toEqual([0, 0.85, 0])
		expect(() => readFxFile({ a: { offset: [0, 1] } })).toThrow(/offset/)
		// a seed kept (AU2): every play of it the same
		expect(readFxFile({ a: { seed: 42 } }).a.seed).toBe(42)
		expect(() => readFxFile({ a: { seed: 'x' } })).toThrow(/number/)
	})

	it("is laid over the code's effects: a knob at a time, the rest as the code says; new ones beside", () => {
		const effects = layFx({ blast }, { blast: { params: { size: 2, smoke: { darkness: 0.9 } } }, spark: { extends: 'blast' } })
		expect(effects.blast.params).toEqual({ size: 2, color: '#ff8030', smoke: { darkness: 0.9 } })
		expect(effects.blast.parts).toBe(blast.parts)
		expect(effects.blast.knobs).toEqual(blast.knobs)
		expect(effects.spark).toEqual({ extends: 'blast' })
		// what each was made of, for the editor: kept by the view the file was laid over
		const view = layFiles(
			{
				units: { looks: {} },
				fx: {
					defs: { blast }
				}
			},
			[[FX_FILE, { blast: { params: { size: 2 } }, spark: { extends: 'blast' } }]]
		)
		expect(laidFile(view, FX_FILE)?.code.fx?.defs?.blast).toBe(blast)
		expect(Object.keys(laidFile(view, FX_FILE)!.file)).toEqual(['blast', 'spark'])
		expect(
			laidFile(
				{
					units: { looks: {} }
				},
				FX_FILE
			)
		).toBeUndefined()
	})

	it('works in a ready-made effect the game did not take', () => {
		const effects = layFx({}, { torch: { extends: 'fire', params: { size: 0.4 } } })
		expect(effects.torch.extends).toBeUndefined()
		expect(effects.torch.parts).toBe(PRESET_FX.fire.parts)
		expect(effects.torch.params?.size).toBe(0.4)
		// one the game took is found by name as it plays
		expect(layFx({ fire: PRESET_FX.fire }, { torch: { extends: 'fire' } }).torch.extends).toBe('fire')
	})

	it('makes parts data, with the knobs read as they are now', () => {
		const parts = plainParts(
			[
				{ particles: { size: (p) => p.size * 2, rate: 10 } },
				{ make: () => ({ dispose() {} }) },
				{ when: (p) => p.size > 5, shake: 1 },
				{ light: { color: (p) => p.color } },
				// a way in code: not data, called with its age (not the knobs) as it plays
				{ for: 2, path: (age) => [age, 0, 0], particles: { rate: 5 } }
			],
			{ size: 1.5, color: '#fff' }
		)
		expect(parts).toEqual([{ particles: { size: 3, rate: 10 } }, { light: { color: '#fff' } }, { for: 2, particles: { rate: 5 } }])
		// every ready-made effect can be made data
		for (const [name, preset] of Object.entries(PRESET_FX)) {
			const plain = plainParts((preset as FxDef).parts ?? [], (preset as FxDef).params ?? {})
			expect(() => readFxFile({ [name]: { parts: plain } }), name).not.toThrow()
		}
	})

	it('is written out sorted, and as code', () => {
		expect(fxText({ b: {}, a: { loop: true } })).toBe('{\n\t"a": {\n\t\t"loop": true\n\t},\n\t"b": {}\n}\n')
		expect(fxCode('orc.burning', { extends: 'fire', params: { size: 1.4, color: '#ff7a1a' } })).toBe(
			"'orc.burning': {\n\textends: 'fire',\n\tparams: {\n\t\tsize: 1.4,\n\t\tcolor: '#ff7a1a'\n\t}\n}"
		)
		// words on two lines stay a string on one
		expect(fxCode('a', { params: { said: "it's\nhere" } })).toBe("a: {\n\tparams: {\n\t\tsaid: 'it\\'s\\nhere'\n\t}\n}")
	})

	it('has an emitter over its part’s time, read and refused, made its own with what the knobs say', () => {
		const file = {
			glow: {
				parts: [
					{
						for: 2,
						particles: {
							rate: 10,
							over: {
								rate: [1, 0],
								size: [
									[0, 1],
									[0.5, 2, 3]
								],
								speed: 2,
								shape: [0.5, 1],
								color: [
									[0, '#ffffff'],
									[1, '#ff0000']
								]
							}
						}
					}
				]
			}
		}
		expect(readFxFile(file)).toEqual(file)
		expect(readFxFile(JSON.parse(fxText(readFxFile(file))))).toEqual(file)
		const over = (value: unknown) => ({ a: { parts: [{ particles: { over: value } }] } })
		expect(() => readFxFile(over([1, 0]))).toThrow(/curves by name/)
		expect(() => readFxFile(over({ alpha: [1, 0] }))).toThrow(/over\.alpha/)
		expect(() => readFxFile(over({ rate: 'many' }))).toThrow(/over\.rate/)
		expect(() => readFxFile(over({ color: 5 }))).toThrow(/over\.color/)
		expect(() => readFxFile({ a: { parts: [{ particles: { rateOver: [1, 0] } }] } })).toThrow(/now over\.rate/)
		expect(plainParts([{ particles: { rate: 1, over: { rate: (p) => [1, p.end], speed: 2 } } }], { end: 0.5 })).toEqual([
			{ particles: { rate: 1, over: { rate: [1, 0.5], speed: 2 } } }
		])
	})
})
