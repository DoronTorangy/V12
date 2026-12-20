/**
 * The Pings fold's model (design review D18), with no page: the kinds of ping as the game's code and its pings.json
 * say, each kind's origin, kinds added, taken away, put back and put in order, a kind's def edited into the file, the
 * wheel's settings, and a kind pinged here
 */
import { createRoot, createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'
import { layFiles, type PingDef, PINGS_FILE, type PingsFile } from '@v12-engine/client'
import { EditorChanges } from '#editor/editor/changes'
import { createPingsModel, type PingsModelHost } from '#editor/editor/pingsModel'

/** The game's code's kinds: one with an effect of code, which the file cannot hold */
const CODE: PingDef[] = [
	{ id: 'look', label: 'Look', glyph: '◉' },
	{ id: 'danger', label: 'Danger', glyph: '!', color: '#ff4b3a', fx: { parts: [] } as unknown as PingDef['fx'] }
]

/** A model over a file kept here, and an editor whose view lays it over the code's kinds as a game's does */
function modelOf(start: PingsFile = {}, allowed = ['look', 'danger']) {
	const [file, setFile] = createSignal<PingsFile>(start)
	const steps: { name: string; merge?: string }[] = []
	const said: string[] = []
	const pinged: string[] = []
	const editor = {
		changes: new EditorChanges(),
		// the file laid over the code's kinds, as a game's view that reads it does (`layFiles`)
		get view() {
			return layFiles(
				{
					pings: { kinds: CODE }
				} as never,
				[[PINGS_FILE, file()]]
			)
		},
		assets: { manifest: { sounds: { horn: {} } } },
		registry: { settings: { talk: { pings: { kinds: allowed } } } },
		playing: () => false,
		pingHere: (def: PingDef) => (pinged.push(def.id), allowed.includes(def.id)),
		say: (text: string) => said.push(text)
	} as unknown as PingsModelHost
	const write = (next: PingsFile, name: string, merge?: string) => {
		setFile(next)
		steps.push({ name, merge })
	}
	const made = createRoot(() => createPingsModel(editor, { file, write }))
	return { model: made, file, steps, said, pinged }
}

describe('the Pings fold’s model', () => {
	it('lists the code’s kinds, says where each is from, and shows the first until one is picked', () => {
		const { model } = modelOf({ kinds: { mine: { label: 'Mine', glyph: 'M' }, danger: { label: 'Watch out', glyph: '!' } } })
		expect(model.listed().map((def) => def.id)).toEqual(['look', 'danger', 'mine'])
		expect(['look', 'danger', 'mine'].map(model.originOf)).toEqual(['code', 'tuned', 'file'])
		expect(model.shown()?.id).toBe('look')
		model.setPicked('mine')
		expect(model.shown()?.label).toBe('Mine')
		expect(model.sounds()).toEqual([{ value: 'horn', label: 'horn' }])
	})

	it('adds a ready-made kind and one of the game’s own, refusing an id the rules cannot name', () => {
		const { model, file, said } = modelOf()
		model.add('assist')
		expect(file().kinds?.assist).toMatchObject({ label: 'Need help', glyph: '✚', says: 'Help me!' })
		expect(model.shown()?.id).toBe('assist')
		expect(model.presetsLeft().some((each) => each.value === 'assist')).toBe(false)
		model.setNewKind('bad id')
		model.addOwn()
		expect(said).toEqual(['A kind of ping is named by letters, digits, _ . : and - (as the rules name it)'])
		model.setNewKind('td.wave')
		model.addOwn()
		expect(file().kinds?.['td.wave']).toEqual({ label: 'td.wave', glyph: '•' })
		expect(model.newKind()).toBe('')
	})

	it('takes a kind of the code’s away and puts it back; forgets one of the file’s own', () => {
		const { model, file } = modelOf({ kinds: { mine: { label: 'Mine' } } })
		model.setPicked('look')
		model.remove('look')
		expect(file().kinds?.look).toBeNull()
		expect(model.originOf('look')).toBe('off')
		expect(model.takenAway().map((def) => def.id)).toEqual(['look'])
		expect(model.listed().map((def) => def.id)).toEqual(['danger', 'mine'])
		model.putBack('look')
		expect(file().kinds && 'look' in file().kinds!).toBe(false)
		model.remove('mine')
		expect(file().kinds).toBeUndefined()
	})

	it('moves a kind by one in the order, and no further than the ends', () => {
		const { model, file, steps } = modelOf()
		model.move('danger', -1)
		expect(file().order).toEqual(['danger', 'look'])
		expect(steps.at(-1)?.name).toBe('Move the danger ping up')
		model.move('danger', -1)
		expect(steps).toHaveLength(1)
	})

	it('edits the kind shown into the file, the code’s as data first, a number merged into one step', () => {
		const { model, file, steps } = modelOf()
		model.setPicked('danger')
		// its effect is code: made the file's own, it is left out
		expect(model.dropped()).toEqual(['fx'])
		model.edit({ seconds: 8 }, 'Change how long a ping stays', 'seconds')
		expect(file().kinds?.danger).toEqual({ label: 'Danger', glyph: '!', color: '#ff4b3a', seconds: 8 })
		expect(steps.at(-1)).toEqual({ name: 'Change how long a ping stays', merge: 'pings.danger.seconds' })
		expect(model.originOf('danger')).toBe('tuned')
		model.edit({ color: undefined }, 'Change a ping’s colour')
		expect(file().kinds?.danger).toEqual({ label: 'Danger', glyph: '!', seconds: 8 })
	})

	it('writes the wheel’s settings, taking away what is put back to the code’s', () => {
		const { model, file, steps } = modelOf()
		model.setWheel({ radius: 120 }, 'Change the wheel’s radius')
		expect(model.wheelOf('radius')).toBe(120)
		expect(steps.at(-1)?.merge).toBe('pings.wheel.radius')
		model.setWheel({ radius: undefined }, 'Change the wheel’s radius')
		expect(file().wheel).toBeUndefined()
		expect(model.ownWheel()).toBe(false)
	})

	it('pings the kind shown here, and says why when it does not go', () => {
		const { model, said, pinged } = modelOf({ kinds: { mine: { label: 'Mine' } } })
		model.pingHere()
		expect(pinged).toEqual(['look'])
		// sent: nothing said
		expect(said).toEqual([])
		model.setPicked('mine')
		expect(model.allowed('mine')).toBe(false)
		model.pingHere()
		expect(said).toEqual(["The rules do not let the Mine ping go: its id is not one of the game's pingKinds"])
	})
})
