/**
 * The Words panel's model (design review D18), with no page and no stage: the kinds the game floats as its floats.json
 * is laid over its code and where each comes from, a kind made its own (a function's from its sample) and changed
 * there, a change refused where it is code, nothing floated and floated again, a kind added
 */
import { createRoot, createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'
import { FLOATS_FILE, type FloatDef, type FloatsFile, layFiles } from '@v12-engine/client'
import { EditorChanges } from '#editor/editor/changes'
import { createFloatsModel, type FloatsModelHost } from '#editor/editor/floatsModel'
import type { EditorPanelProps, EditorPanelState } from '#editor/editor/panels'

/** The game's code: damage as data, healing worked out for each float */
const DAMAGE: FloatDef = { style: { color: '#ff3b30', size: 18 } }
const HEAL = ({ amount }: { amount?: number }): FloatDef => ({ text: `+${amount}`, style: { color: '#4cd964' } })

function modelOf(start: FloatsFile = {}) {
	const [file, setFile] = createSignal<FloatsFile>(start)
	const steps: { name: string; merge?: string }[] = []
	const said: string[] = []
	const editor = {
		changes: new EditorChanges(),
		// the file laid over the code's floats, as a game's view that reads it does
		get view() {
			return layFiles(
				{
					units: { looks: {} },
					hud: { floats: { damage: DAMAGE, heal: HEAL } }
				} as never,
				[[FLOATS_FILE, file()]]
			)
		},
		registry: { units: { all: () => [], has: () => false } },
		say: (text: string) => said.push(text)
	} as unknown as FloatsModelHost
	const panel = {
		state<T>(_key: string, initial: T): EditorPanelState<T> {
			const [get, set] = createSignal(initial)
			const value = (() => get()) as EditorPanelState<T>
			value.get = get
			value.set = (next) => void set(next as never)
			return value
		},
		provide: () => {},
		onReveal: () => () => {},
		shown: () => false
	} as unknown as EditorPanelProps['panel']
	const write = (next: FloatsFile, name: string, merge?: string) => {
		setFile(next)
		steps.push({ name, merge })
	}
	let dispose!: () => void
	const model = createRoot((off) => ((dispose = off), createFloatsModel(editor, panel, { file, write })))
	return { model, file, steps, said, dispose }
}

describe('the Words panel’s model', () => {
	it('lists the kinds the game floats, the client’s first, and says where each comes from', () => {
		const { model, dispose } = modelOf({ xp: { style: { size: 12 } }, damage: { style: { size: 22 } }, miss: null })
		expect(model.kindsListed().map((each) => each.id)).toEqual(['damage', 'heal', 'miss', 'xp'])
		expect(['damage', 'heal', 'miss', 'xp', 'crit'].map(model.originOf)).toEqual(['tuned', 'code', 'off', 'file', 'none'])
		expect(model.addable().some((each) => each.value === 'crit')).toBe(true)
		expect(model.field('style.size')).toBe(22)
		dispose()
	})

	it('makes the kind picked its own, and changes it there a field at a time, merged as it is dragged', () => {
		const { model, file, steps, dispose } = modelOf()
		model.makeOwn()
		expect(file().damage).toEqual(DAMAGE)
		model.setField('style.size', 24)
		expect(file().damage).toEqual({ style: { color: '#ff3b30', size: 24 } })
		expect(steps.at(-1)).toEqual({ name: 'Set style.size (Damage dealt)', merge: 'floats:damage:style.size' })
		model.asCode()
		expect('damage' in file()).toBe(false)
		dispose()
	})

	it('makes a kind worked out in code its own from its sample, and refuses a change before', () => {
		const { model, file, said, dispose } = modelOf()
		model.picked.set('heal')
		model.setField('style.size', 20)
		expect(file()).toEqual({})
		expect(said).toEqual(['Part of these words is worked out in code: make them their own in floats.json first (what is code is left out)'])
		model.makeOwn()
		expect(file().heal).toMatchObject({ style: { color: '#4cd964' } })
		dispose()
	})

	it('floats nothing for a kind, and floats it again', () => {
		const { model, file, dispose } = modelOf()
		model.floatNothing()
		expect(file().damage).toBeNull()
		expect(model.originOf('damage')).toBe('off')
		model.asCode()
		model.picked.set('crit')
		expect(model.originOf('crit')).toBe('none')
		model.floatIt()
		expect(file().crit).toBeDefined()
		dispose()
	})

	it('adds a kind by a game event’s id, the ready-made words for a ready-made one, and refuses what is not an id', () => {
		const { model, file, said, dispose } = modelOf()
		model.addKind('bad kind')
		expect(said).toEqual([`"bad kind" is not a kind: a game event's id, or resource.<pool>`])
		model.addKind('crit')
		expect(file().crit).toBeDefined()
		expect(model.picked()).toBe('crit')
		model.setNewKind('resource.gold')
		model.addKind(model.newKind())
		expect(file()['resource.gold']).toEqual({})
		expect(model.newKind()).toBe('')
		dispose()
	})
})
