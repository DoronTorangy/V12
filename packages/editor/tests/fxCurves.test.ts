/**
 * The Effects panel's curves and gradients as keys (AU2): read from every way a field says one, written back as short as
 * says the same, a key added in the widest gap on the line as it is there
 */
import { describe, expect, it } from 'vitest'
import type { FxPart, FxCurve } from '@v12-engine/client'
import {
	addCurveKey,
	addGradientStop,
	alphaOf,
	curveKeys,
	curveOf,
	curveRange,
	gradientCss,
	gradientOf,
	gradientStops,
	hexOf,
	isCurve,
	isCurveField,
	isGradient,
	isGradientField,
	keyOverAt,
	moveOverKey,
	overKeysOf,
	overOf,
	withAlpha
} from '#editor/editor/fxCurves'

describe('a curve over a life', () => {
	it('is read from a number, a pair and keys, and written back as short', () => {
		expect(curveKeys(0.4)).toEqual([{ t: 0, value: 0.4 }])
		expect(curveKeys([0.2, 1])).toEqual([
			{ t: 0, value: 0.2 },
			{ t: 1, value: 1 }
		])
		expect(
			curveKeys([
				[1, 2],
				[0, 0.2, 0.4]
			])
		).toEqual([
			{ t: 0, value: 0.2, max: 0.4 },
			{ t: 1, value: 2 }
		])
		expect(curveOf([{ t: 0, value: 0.4 }])).toBe(0.4)
		expect(
			curveOf([
				{ t: 1, value: 1 },
				{ t: 0, value: 0.2 }
			])
		).toEqual([0.2, 1])
		expect(
			curveOf([
				{ t: 0, value: 0.2, max: 0.4 },
				{ t: 0.5, value: 1 }
			])
		).toEqual([
			[0, 0.2, 0.4],
			[0.5, 1]
		])
	})

	it('is drawn from 0 to past its most, and a key added goes in the widest gap on its line', () => {
		expect(curveRange(curveKeys([0, 2]))).toEqual([0, 2.5])
		expect(curveRange(curveKeys(0))).toEqual([0, 1])
		expect(curveRange(curveKeys([-1, 1]))[0]).toBe(-1)
		const { keys, index } = addCurveKey(curveKeys([0, 2]))
		expect(index).toBe(1)
		expect(keys[1]).toEqual({ t: 0.5, value: 1 })
	})

	it('is told from what is not one, and is a field of the parts that go over a life', () => {
		expect(isCurve([0.2, 1])).toBe(true)
		expect(isCurve([[0, 1, 2]])).toBe(true)
		expect(isCurve(['#fff', '#000'])).toBe(false)
		expect(isCurveField('particles', 'size')).toBe(true)
		expect(isCurveField('trail', 'strength')).toBe(true)
		expect(isCurveField('particles', 'rate')).toBe(false)
	})
})

describe('a colour over a life', () => {
	it('is read from a colour, a pair and stops, numbers or hex, and written back as short', () => {
		expect(gradientStops('#FFF')).toEqual([{ t: 0, color: '#ffffff' }])
		expect(gradientStops([1, 0, 0, 0.5])).toEqual([{ t: 0, color: '#ff000080' }])
		expect(gradientStops(['#ff8030', '#30303000'])).toEqual([
			{ t: 0, color: '#ff8030' },
			{ t: 1, color: '#30303000' }
		])
		expect(
			gradientStops([
				[0.4, '#ff8030', '#ffd060'],
				[0, '#fff']
			])
		).toEqual([
			{ t: 0, color: '#ffffff' },
			{ t: 0.4, color: '#ff8030', other: '#ffd060' }
		])
		expect(gradientOf([{ t: 0, color: '#ffffff' }])).toBe('#ffffff')
		expect(
			gradientOf([
				{ t: 0, color: '#ffffff' },
				{ t: 1, color: '#000000' }
			])
		).toEqual(['#ffffff', '#000000'])
		expect(
			gradientOf([
				{ t: 0, color: '#ffffff' },
				{ t: 0.5, color: '#000000', other: '#ff0000' }
			])
		).toEqual([
			[0, '#ffffff'],
			[0.5, '#000000', '#ff0000']
		])
	})

	it('adds a stop of the colour it is there, keeps how opaque a colour is, and paints a bar', () => {
		const { stops, index } = addGradientStop(gradientStops(['#000000', '#ffffff']))
		expect(index).toBe(1)
		expect(stops[1]).toEqual({ t: 0.5, color: '#808080' })
		expect(alphaOf('#ff000080')).toBe(0.5)
		expect(alphaOf('#ff0000')).toBe(1)
		expect(withAlpha('#00ff00', alphaOf('#ff000080'))).toBe('#00ff0080')
		expect(withAlpha('#00ff0080', 1)).toBe('#00ff00')
		expect(hexOf('#ff0000ff')).toBe('#ff0000')
		expect(gradientCss(stops)).toBe('linear-gradient(to right, #000000 0%, #808080 50%, #ffffff 100%)')
		expect(isGradient(['#fff', [1, 0, 0]])).toBe(true)
		expect(isGradient([0.2, 1])).toBe(false)
		expect(isGradientField('particles', 'color')).toBe(true)
		expect(isGradientField('light', 'color')).toBe(false)
	})
})

describe('what goes over a part’s time, as keys on its bar (FX1)', () => {
	const part: FxPart = {
		for: 2,
		particles: {
			over: {
				rate: [1, 0],
				size: (p) => [
					[0, 1],
					[0.5, p.top],
					[1, 1]
				],
				color: '#ff0000'
			}
		}
	}

	it('are read with the knobs as they are, of a part that has them', () => {
		expect(overOf(part, { top: 3 }).size).toEqual([
			[0, 1],
			[0.5, 3],
			[1, 1]
		])
		expect(overOf({ light: {} }, {})).toEqual({})
		expect(overKeysOf(part, { top: 3 })).toEqual([
			{ channel: 'rate', index: 0, t: 0 },
			{ channel: 'rate', index: 1, t: 1 },
			{ channel: 'size', index: 0, t: 0 },
			{ channel: 'size', index: 1, t: 0.5 },
			{ channel: 'size', index: 2, t: 1 },
			{ channel: 'color', index: 0, t: 0 }
		])
	})

	it('are moved between the ones beside them, as short as says the same', () => {
		const keys: FxCurve = [
			[0, 1],
			[0.5, 3],
			[1, 1]
		]
		expect(moveOverKey('size', keys, 1, 0.25)).toEqual([
			[0, 1],
			[0.25, 3],
			[1, 1]
		])
		expect(moveOverKey('size', keys, 1, 5)).toEqual([
			[0, 1],
			[1, 3],
			[1, 1]
		])
		expect(moveOverKey('rate', [1, 0], 0, 0.5)).toEqual([
			[0.5, 1],
			[1, 0]
		])
		expect(moveOverKey('color', ['#ffffff', '#000000'], 1, 0.5)).toEqual([
			[0, '#ffffff'],
			[0.5, '#000000']
		])
	})

	it('are added on the line as it is there, none where there is one, from what its field says where not keyed', () => {
		expect(keyOverAt('rate', [1, 0], 0.5)).toEqual({
			value: [
				[0, 1],
				[0.5, 0.5],
				[1, 0]
			],
			index: 1
		})
		expect(keyOverAt('rate', [1, 0], 1)).toEqual({ value: [1, 0], index: 1 })
		expect(keyOverAt('size', undefined, 0.25).value).toEqual([
			[0, 1],
			[0.25, 1],
			[1, 1]
		])
		expect(keyOverAt('speed', 2, 0.5).value).toEqual([
			[0, 2],
			[0.5, 2],
			[1, 2]
		])
		expect(keyOverAt('speed', 2, 0)).toEqual({ value: [2, 2], index: 0 })
		expect(keyOverAt('color', ['#ffffff', '#000000'], 0.5)).toEqual({
			value: [
				[0, '#ffffff'],
				[0.5, '#808080'],
				[1, '#000000']
			],
			index: 1
		})
	})
})
