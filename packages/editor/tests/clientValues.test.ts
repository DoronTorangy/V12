import { describe, expect, it } from 'vitest'
import * as client from '@v12-engine/client'
import { fitAboutHit } from '@v12-engine/client/internal'
import { CLOUD_LAYER, CLOUD_VOLUME, fxLength, MADE_HERE, partLife, partStart, SUN_AROUND, SUN_UP } from '@v12-engine/client/lite-views'
import { GROUND_REPEAT as clientRepeat } from '@v12-engine/client/common'
import * as copies from '#editor/editor/clientValues'
import { LITE_SUMS } from '#editor/lite/sums'

// the editor's copies of the client's values (`clientValues.ts`), and the lite client's sums the stage gives
// (`lite/sums.ts`): each held to the client's own
describe("the client's values the editor keeps", () => {
	it('are the client’s, value for value', () => {
		expect(copies.SUN_AROUND).toBe(SUN_AROUND)
		expect(copies.SUN_UP).toBe(SUN_UP)
		expect(copies.CLOUD_LAYER).toEqual(CLOUD_LAYER)
		expect(copies.CLOUD_VOLUME).toEqual(CLOUD_VOLUME)
		expect(copies.PLAIN_PICTURE).toEqual(client.PLAIN_PICTURE)
		expect(copies.SEE_THROUGH_DEFAULTS).toEqual(client.SEE_THROUGH_DEFAULTS)
		expect(Object.isFrozen(copies.SEE_THROUGH_DEFAULTS)).toBe(Object.isFrozen(client.SEE_THROUGH_DEFAULTS))
		expect(copies.GROUND_REPEAT).toBe(clientRepeat)
		expect(copies.MADE_HERE).toBe(MADE_HERE)
		expect(copies.EVERY_MATERIAL).toBe(client.EVERY_MATERIAL)
	})

	it('are the client’s sums, as they are written', () => {
		// the same text: a change to the client's sum fails here until it is made in the copy too
		const text = (sum: (...args: never[]) => unknown) => sum.toString().replace(/\s+/g, ' ')
		expect(text(copies.seedOf)).toBe(text(client.seedOf))
		expect(text(copies.materialDefOf)).toBe(text(client.materialDefOf))
		expect(copies.seedOf('grass')).toBe(client.seedOf('grass'))
	})

	it('give the stage sums that answer as the client’s', () => {
		const model = { src: 'a.glb', clips: { attack: { marks: [{ name: 'hit', at: 0.25 }] } } } as unknown as client.ModelDef
		for (const clip of ['attack', 'walk'])
			for (const [length, speed] of [
				[1.2, 1],
				[0.8, 2],
				[2, 0],
				[-1, 1]
			]) {
				expect(LITE_SUMS.hitAtOf(model, clip)).toBe(client.hitAtOf(model, clip))
				expect(LITE_SUMS.damagePointFromClip(model, clip, length, speed)).toEqual(client.damagePointFromClip(model, clip, length, speed))
			}
		const fx = { parts: [{ kind: 'particles', at: 0.5, for: 1 }, { kind: 'light', mark: 'impact', for: 2 }] } as unknown as client.FxDef
		const marks = { impact: 0.3 }
		expect(LITE_SUMS.fxLength(fx, {}, () => undefined, marks)).toBe(fxLength(fx, {}, () => undefined, marks))
		for (const part of fx.parts!) {
			expect(LITE_SUMS.partStart(part, marks)).toBe(partStart(part, marks))
			expect(LITE_SUMS.partLife(part, 3, {}, marks)).toBe(partLife(part, 3, {}, marks))
		}
		expect(LITE_SUMS.fitAboutHit(1.5, 0.4, 0.6)).toEqual(fitAboutHit(1.5, 0.4, 0.6))
		expect(LITE_SUMS.MADE_HERE).toBe(MADE_HERE)
		expect([LITE_SUMS.SUN_AROUND, LITE_SUMS.SUN_UP, LITE_SUMS.GROUND_REPEAT]).toEqual([SUN_AROUND, SUN_UP, clientRepeat])
	})
})
