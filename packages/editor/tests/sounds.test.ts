/**
 * How the game's sounds are played, in the editor (campaign plan EQ9): its `sounds.json` read from the game's files and
 * laid over the view, a sound's fields set as a step of the history and written tidy, a sound forgotten, a file that
 * does not read said, and a sound played as it is set
 */
import { describe, expect, it, vi } from 'vitest'
import { type GameView, relayFile, type SoundDef, SOUNDS_FILE } from '@v12-engine/client'
import { EditorChanges } from '#editor/editor/changes'
import type { OwnStep } from '#editor/editor/history'
import { EditorSounds, type SoundsHost } from '#editor/editor/parts/sounds'

/** The sounds part over a game's files held in memory, a view with the code's definition of one sound, and a history */
function soundsOver(files: Record<string, string> = {}) {
	const view = { units: { looks: {} }, sounds: { defs: { chop: { volume: 0.5, reach: 12 } } } } as GameView
	const done: OwnStep[] = []
	const heard: [string, SoundDef][] = []
	const listeners: ((text: string | undefined) => void)[] = []
	const host = {
		assets: { soundNames: () => ['bell', 'chop'] },
		changes: new EditorChanges(),
		view,
		files: {
			read: async (path: string) => files[path],
			write: async (path: string, text: string) => void (files[path] = text),
			watch: (_: string, listener: (text: string | undefined) => void) => (listeners.push(listener), () => undefined)
		},
		history: { step: (step: OwnStep) => (step.do(), done.push(step)) },
		takeFile: (def: typeof SOUNDS_FILE, file: unknown) => void relayFile(view, def, file as never),
		drawing: { soundsDefined: vi.fn(), audition: (name: string, def: SoundDef) => (heard.push([name, def]), name !== 'nonesuch') }
	}
	return { sounds: new EditorSounds(host as unknown as SoundsHost), files, done, heard, view, host }
}

describe('the game’s sounds in the editor', () => {
	it('reads sounds.json and lays it over the view’s definitions, field by field', async () => {
		const { sounds, view, host } = soundsOver({ 'sounds.json': '{ "chop": { "pitch": [0.9, 1.1] } }' })
		expect(sounds.names()).toEqual(['bell', 'chop'])
		expect(await sounds.load()).toEqual({ chop: { pitch: [0.9, 1.1] } })
		expect(sounds.def('chop')).toEqual({ pitch: [0.9, 1.1] })
		expect(sounds.defs().chop).toEqual({ volume: 0.5, reach: 12, pitch: [0.9, 1.1] })
		expect(view.sounds?.defs?.chop).toEqual({ volume: 0.5, reach: 12, pitch: [0.9, 1.1] })
		expect(host.drawing.soundsDefined).toHaveBeenCalled()
	})

	it('sets a sound’s fields as a step, written tidy into sounds.json, undone, and forgets one', async () => {
		const { sounds, files, done } = soundsOver()
		await sounds.set('bell', { volume: 0.7, bus: 'interface' })
		await sounds.set('bell', { volume: undefined, cutoff: 9 })
		expect(files['sounds.json']).toBe('{\n\t"bell": {\n\t\t"cutoff": 9,\n\t\t"bus": "interface"\n\t}\n}\n')
		expect(done.map((step) => step.name)).toEqual(['Set how bell is played', 'Set how bell is played'])
		// nothing new: no step
		await sounds.set('bell', { cutoff: 9 })
		expect(done).toHaveLength(2)
		done[1]!.undo()
		expect(sounds.def('bell')).toEqual({ volume: 0.7, bus: 'interface' })
		await sounds.set('bell', null)
		expect(sounds.file()).toEqual({})
		expect(files['sounds.json']).toBe('{}\n')
	})

	it('says what is wrong with a file that does not read, and keeps what it had', async () => {
		const { sounds } = soundsOver({ 'sounds.json': '{ "bell": { "volume": 1 } }' })
		await sounds.load()
		await sounds.load('{ "bell": { "bus": "loud" } }')
		expect(sounds.error()).toContain('bell.bus')
		expect(sounds.def('bell')).toEqual({ volume: 1 })
		await sounds.load('{}')
		expect(sounds.error()).toBeUndefined()
	})

	it('plays a sound as it is set, or as it is given', async () => {
		const { sounds, heard } = soundsOver()
		await sounds.load()
		await sounds.set('chop', { bus: 'voice' })
		expect(sounds.play('chop')).toBe(true)
		expect(heard.at(-1)).toEqual(['chop', { volume: 0.5, reach: 12, bus: 'voice' }])
		expect(sounds.play('bell', { volume: 2 })).toBe(true)
		expect(heard.at(-1)).toEqual(['bell', { volume: 2 }])
		expect(sounds.play('nonesuch')).toBe(false)
	})
})
