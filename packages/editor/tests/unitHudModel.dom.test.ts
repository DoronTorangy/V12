/**
 * The Unit HUD panel's model (design review D18), with no page and no stage: where each unit's HUD comes from as the
 * game's hud.json is laid over its code, a HUD made a type's own and changed there, a change refused where part of it is
 * code, the plates and widgets of the one picked added, moved, set and taken away, the rules, and another unit picked
 */
import { createRoot, createSignal } from 'solid-js'
import { describe, expect, it } from 'vitest'
import { HUD_FILE, type HudFile, layFiles, type UnitHudDef, type UnitLook } from '@v12-engine/client'
import { EditorChanges } from '#editor/editor/changes'
import type { EditorPanelProps, EditorPanelState } from '#editor/editor/panels'
import { createUnitHudModel, HUD_DEFAULT, type UnitHudModelHost } from '#editor/editor/unitHudModel'

const look = (unitHud?: UnitLook['unitHud']): UnitLook => ({ height: 1.6, shapes: [], ...(unitHud && { unitHud }) })
/** The game's code: a hero's HUD of its own, worked out in code for the mage, the soldier as the default */
const HERO: UnitHudDef = { plates: { items: [{ text: 'Ranger' }, { bar: 'health' }] } }
const units = [
	{ id: 'soldier', name: 'Soldier', kind: 'unit' },
	{ id: 'ranger', name: 'Ranger', kind: 'unit', hero: true },
	{ id: 'mage', name: 'Mage', kind: 'unit' }
]

function modelOf(start: HudFile = {}) {
	const [file, setFile] = createSignal<HudFile>(start)
	const steps: { name: string; merge?: string }[] = []
	const said: string[] = []
	const editor = {
		changes: new EditorChanges(),
		// the file laid over the code's looks, as a game's view that reads it does
		get view() {
			return layFiles(
				{
					units: { looks: { soldier: look(), ranger: look(HERO), mage: look(() => HERO) } }
				} as never,
				[[HUD_FILE, file()]]
			)
		},
		registry: {
			units: { all: () => units, has: (id: string) => units.some((unit) => unit.id === id) },
			unit: (id: string) => units.find((unit) => unit.id === id)!,
			buffs: { all: () => [] }
		},
		say: (text: string) => said.push(text)
	} as unknown as UnitHudModelHost
	const panel = {
		state<T>(_key: string, initial: T): EditorPanelState<T> {
			const [get, set] = createSignal(initial)
			const value = (() => get()) as EditorPanelState<T>
			value.get = get
			value.set = (next) => void set(next as never)
			return value
		},
		provide: () => {},
		onReveal: () => () => {}
	} as unknown as EditorPanelProps['panel']
	const write = (next: HudFile, name: string, merge?: string) => {
		setFile(next)
		steps.push({ name, merge })
	}
	let dispose!: () => void
	const model = createRoot((off) => ((dispose = off), createUnitHudModel(editor, panel, { file, write })))
	return { model, file, steps, said, dispose }
}

describe('the Unit HUD panel’s model', () => {
	it('says where each unit’s HUD comes from', () => {
		const { model, dispose } = modelOf({ types: { soldier: { plates: { items: [{ bar: 'health' }] } } } })
		expect([HUD_DEFAULT, 'soldier', 'ranger', 'mage'].map(model.originOf)).toEqual(['client', 'file', 'code', 'code'])
		expect(model.listed().map((each) => each.id)).toEqual([HUD_DEFAULT, 'soldier', 'ranger', 'mage'])
		model.picked.set('ranger')
		expect(model.shownDef()).toEqual(HERO)
		expect(model.editable()).toBe(false)
		dispose()
	})

	it('makes a HUD the type’s own, changes it there, and gives it back to the code', () => {
		const { model, file, steps, dispose } = modelOf()
		model.picked.set('ranger')
		model.makeOwn()
		expect(file().types?.ranger).toEqual(HERO)
		expect(model.originOf('ranger')).toBe('tuned')
		model.setRule('within', 20)
		expect(file().types?.ranger).toMatchObject({ within: 20 })
		expect(steps.at(-1)).toEqual({ name: 'Set within (Ranger)', merge: 'hud:ranger:rule:within' })
		model.asCode()
		expect(file().types).toBeUndefined()
		dispose()
	})

	it('refuses to change a HUD worked out in code until it is made its own', () => {
		const { model, file, said, dispose } = modelOf()
		model.picked.set('mage')
		model.setRule('within', 20)
		expect(file()).toEqual({})
		expect(said).toEqual(['Part of this HUD is worked out in code: make it its own in hud.json first (what is code is left out)'])
		dispose()
	})

	it('adds, moves, sets and takes away the widgets of the plate picked, made its own as it is first changed', async () => {
		const { model, file, dispose } = modelOf()
		model.picked.set('soldier')
		// the soldier has the client's own plate: the first change makes a plate of its health its own
		model.addKind('text')
		await Promise.resolve()
		const items = () => (file().types?.soldier?.plates as { items: unknown[] }).items
		expect(items()).toHaveLength(2)
		expect(model.path()).toBe('1')
		model.move(-1)
		expect(model.path()).toBe('0')
		expect(Object.keys(items()[0] as object)).toContain('text')
		model.setField('size', 14)
		expect(items()[0]).toMatchObject({ size: 14 })
		model.removePicked()
		expect(items()).toHaveLength(1)
		expect(model.path()).toBe('')
		dispose()
	})

	it('adds plates, a far one, and takes the picked one away', async () => {
		const { model, file, dispose } = modelOf({ types: { soldier: { plates: { items: [{ bar: 'health' }] } } } })
		model.picked.set('soldier')
		model.newPlate()
		expect(Array.isArray(file().types?.soldier?.plates)).toBe(true)
		model.newFarPlate()
		await Promise.resolve()
		expect(model.plateKey()).toBe('far')
		expect(file().types?.soldier).toMatchObject({ within: 30, far: { items: [{ bar: 'health', width: 24, height: 3 }] } })
		expect(model.plateOptions().map((option) => option.value)).toContain('far')
		model.removePlatePicked()
		expect(file().types?.soldier?.far).toBeUndefined()
		expect(model.plateKey()).toBe(0)
		dispose()
	})

	it('starts another unit at its first plate, nothing picked', () => {
		const { model, dispose } = modelOf({ types: { soldier: { plates: [{ items: [{ bar: 'health' }] }, { items: [{ bar: 'mana' }] }] } } })
		model.picked.set('soldier')
		model.pickPlate(1)
		model.setPath('0')
		model.picked.set('ranger')
		expect([model.plateKey(), model.path()]).toEqual([0, ''])
		dispose()
	})
})
