/**
 * A game's `sounds.json` (campaign plan EQ9): read and checked, written tidy, and laid over the view's own definitions
 * of its sounds, field by field
 */
import { describe, expect, it } from 'vitest'
import { layFiles } from '#client/client/files/viewFile'
import { readSoundsFile, SOUNDS_FILE, soundsText, laySounds, writtenSound } from '#client/client/soundDefs'
import type { GameView } from '#client/client/view'

describe('sounds.json', () => {
	it('reads each sound’s volume, pitch, reach, cutoff and bus, and says what is wrong where', () => {
		const file = readSoundsFile({ sword: { volume: 0.7, pitch: [0.9, 1.1], reach: 20, cutoff: 15, bus: 'effects' }, 'ui/tick': {} })
		expect(file.sword).toEqual({ volume: 0.7, pitch: [0.9, 1.1], reach: 20, cutoff: 15, bus: 'effects' })
		expect(file['ui/tick']).toEqual({})
		expect(() => readSoundsFile({ sword: { volume: -1 } })).toThrow('sword.volume')
		expect(() => readSoundsFile({ sword: { pitch: [1.2, 0.8] } })).toThrow('sword.pitch')
		expect(() => readSoundsFile({ sword: { pitch: 1 } })).toThrow('sword.pitch')
		expect(() => readSoundsFile({ sword: { bus: 'loud' } })).toThrow('sword.bus')
		expect(() => readSoundsFile({ sword: { loudness: 1 } })).toThrow('sword.loudness')
		expect(() => readSoundsFile({ '../up': {} })).toThrow('not the name of a sound')
		expect(() => readSoundsFile([])).toThrow()
	})

	it('is written by name, each field in its order, a pitch on one line, a sound that says nothing left out', () => {
		const text = soundsText({ zap: { bus: 'voice', volume: 1.2 }, axe: { pitch: [0.9, 1.1] }, quiet: {} })
		expect(text).toBe('{\n\t"axe": {\n\t\t"pitch": [0.9, 1.1]\n\t},\n\t"zap": {\n\t\t"volume": 1.2,\n\t\t"bus": "voice"\n\t}\n}\n')
		expect(readSoundsFile(JSON.parse(text))).toEqual({ axe: { pitch: [0.9, 1.1] }, zap: { volume: 1.2, bus: 'voice' } })
		expect(writtenSound({ volume: undefined })).toBeUndefined()
	})

	it('is laid over the view’s definitions field by field, a view with none of its own too', () => {
		expect(laySounds({ axe: { volume: 0.5, reach: 10 } }, { axe: { reach: 20 }, bell: { bus: 'interface' } })).toEqual({
			axe: { volume: 0.5, reach: 20 },
			bell: { bus: 'interface' }
		})
		const view = layFiles({ units: { looks: {} }, sounds: { defs: { axe: { volume: 0.5 } } } } as GameView, [
			[SOUNDS_FILE, { axe: { pitch: [1, 1] } }]
		])
		expect(view.sounds?.defs).toEqual({ axe: { volume: 0.5, pitch: [1, 1] } })
		const none = layFiles({} as GameView, [[SOUNDS_FILE, { axe: { volume: 1 } }]])
		expect(none.sounds?.defs).toEqual({ axe: { volume: 1 } })
	})
})
