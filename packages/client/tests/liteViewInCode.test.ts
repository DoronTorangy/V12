/**
 * The lite twin of `viewInCode.test.ts`, its light (item 73): the lite world's day (`lite/world/daylight.ts`'
 * `LiteDaylight`, what the renderer's sun and sky are written from) is the day's, with what the game sets over it, as
 * data or from the hour and the report. The bars over an entity and the words over the world (`UnitHudLayer`,
 * `FloatingText`) are the client's own on both paths, on no renderer
 */
import { describe, expect, it } from 'vitest'
import { LiteDaylight } from '#client/lite/world/daylight'

describe('the light (viewInCode.test.ts, lite)', () => {
	const day = { dawn: 6, dusk: 18, length: 480, start: 8 }

	it('is the day’s, with what the game sets over it, as data or from the hour and the report', () => {
		const daylight = new LiteDaylight(day)
		const { sun, ambient } = daylight
		daylight.update(12)
		const noon = sun.intensity
		expect(noon).toBeGreaterThan(1)
		// a storm over the day: dark and grey
		daylight.lighting = (_hour, report) => (report.storm ? { sun: 0.3, sunColor: [0.5, 0.5, 0.6] } : undefined)
		daylight.update(12, { storm: true })
		expect(sun.intensity).toBe(0.3)
		expect(sun.colour).toEqual([0.5, 0.5, 0.6])
		daylight.update(12, {})
		expect(sun.intensity).toBeCloseTo(noon)
		daylight.lighting = { ambient: 2 }
		daylight.update(12)
		expect(ambient.intensity).toBe(2)
	})
})
