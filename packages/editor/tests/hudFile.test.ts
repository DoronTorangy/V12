/**
 * The HUD over units as data (`hud.json`, written by the editor's Unit HUD panel, indicators-plan U5): checked when
 * read, made data from code (what is code said and left out), laid over the code's (the game's and each type's), laid
 * again as the editor writes it; the panel's model of plates and widgets by path; and a unit's HUD looked at alone on a
 * stand-in whose state is knobs (`HudPreview`)
 */
import { describe, expect, it } from 'vitest'
import { HUD_FILE, hudText, laidFile, layFiles, plainHud, readHudFile, relayFile, layHud } from '@v12-engine/client'
import { LOOKS_FILE, layLooks } from '@v12-engine/client/looks-file'
import type { DrawOp, GameView, UnitHudDef } from '@v12-engine/client'
import type { UnitLook } from '@v12-engine/client'
import { HUD_PREVIEW_KNOBS, HudPreview } from '#editor/editor/hudPreview'
import {
	addPlate,
	addWidget,
	moveWidget,
	plateLabel,
	removePlate,
	removeWidget,
	setPlateField,
	setWidgetField,
	widgetAt,
	widgetTree
} from '#editor/editor/unitHudPlates'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

const look = (unitHud?: UnitLook['unitHud']): UnitLook => ({ height: 1.6, shapes: [], ...(unitHud && { unitHud }) })
const bars: UnitHudDef = { plates: { items: [{ bar: 'health' }] } }

describe('a hud file', () => {
	it('is read with only what a HUD may be as data, and refused where it is code or wrong', () => {
		const file = {
			default: { plates: { show: 'hurt', items: [{ bar: 'health', ghost: { color: '#fff' } }] } },
			types: {
				soldier: {
					plates: [
						{
							when: { selected: true, relation: ['self', 'ally'] },
							items: [{ row: [{ badge: '1' }, { column: [{ bar: 'health' }, { bar: 'mana', for: 'allies' }] }] }]
						},
						{ items: [{ bar: 'health' }] }
					],
					within: 40,
					far: { items: [{ bar: 'health', width: 20, height: 2 }] },
					fixedSize: false,
					render: 'dom',
					grey: false
				}
			}
		}
		expect(readHudFile(file)).toEqual(file)
		expect(readHudFile({})).toEqual({})
		expect(() => readHudFile([])).toThrow()
		expect(() => readHudFile({ units: {} })).toThrow(/default and types/)
		expect(() => readHudFile({ types: { 'no id': bars } })).toThrow(/unit type/)
		expect(() => readHudFile({ default: { items: [] } })).toThrow(/no such field/)
		expect(() => readHudFile({ default: { plates: { items: [{ dom: 1, width: 1, height: 1 }] } } })).toThrow(/code/)
		expect(() => readHudFile({ default: { plates: { items: [{ bar: 'health', text: 'x' }] } } })).toThrow(/one of/)
		expect(() => readHudFile({ default: { plates: [{ items: [], when: { of: 1 } }] } })).toThrow(/code/)
		expect(() => readHudFile({ default: { plates: { items: [], when: { selected: true } } } })).toThrow(/no such field/)
		expect(() => readHudFile({ default: { plates: { items: [] }, render: 'svg' } })).toThrow(/render/)
		expect(() => readHudFile({ default: { plates: { items: [{ bar: 'health', for: 'friends' }] } } })).toThrow(/for/)
		// written out: the default first, the types by id
		expect(JSON.parse(hudText({ types: { b: bars, a: bars }, default: bars }))).toEqual({ default: bars, types: { a: bars, b: bars } })
		expect(Object.keys(JSON.parse(hudText({ types: { b: bars, a: bars } })).types)).toEqual(['a', 'b'])
	})

	it('is made from code: values worked out in code, widgets of its own and code tests said and left out', () => {
		const { def, dropped } = plainHud({
			plates: [
				{
					when: { selected: true, of: () => true },
					items: [
						{ text: (unit) => unit.def.name },
						{ bar: 'health', color: () => '#f00', width: 60 },
						{ row: [{ draw: () => {}, width: 4, height: 4 }, { badge: '3' }] }
					]
				}
			],
			within: 30
		})
		expect(def).toEqual({ plates: [{ when: { selected: true }, items: [{ bar: 'health', width: 60 }, { row: [{ badge: '3' }] }] }], within: 30 })
		expect(dropped).toEqual(['plates.0.items.0 (text in code)', 'plates.0.items.1.color', 'plates.0.items.2.0 (draw)', 'plates.0.when.of'])
		// a plain plate is a def of one plate; read back, it is what the file may have
		expect(plainHud({ items: [{ bar: 'mana' }], show: 'selected' }).def).toEqual({ plates: { items: [{ bar: 'mana' }], show: 'selected' } })
		expect(readHudFile({ default: def })).toEqual({ default: def })
	})

	it("is laid over the code's: the default for the game's, each type's for its look; what each was made of kept", () => {
		const champion: UnitHudDef = { plates: { items: [{ text: 'Ranger' }] } }
		const looks = layLooks({ soldier: look(), ranger: look(champion) }, { soldier: { height: 2 } })
		const laid = layHud({ looks }, { default: bars, types: { soldier: { plates: { items: [{ bar: 'mana' }] } }, ghost: bars } })
		expect(laid.unitHud).toBe(bars)
		expect(laid.looks.soldier.unitHud).toEqual({ plates: { items: [{ bar: 'mana' }] } })
		// what the looks file said stays
		expect(laid.looks.soldier.height).toBe(2)
		expect(laid.looks.ranger.unitHud).toBe(champion)
		// a type with no look has none to take it
		expect((laid.looks as Record<string, UnitLook>).ghost).toBeUndefined()
		// the code's own objects untouched
		expect(looks.soldier.unitHud).toBeUndefined()
		// laid by the view, what each was made of is kept in it: the HUD's file over the looks the looks' file made
		const view = layFiles(
			{
				units: { looks: { soldier: look(), ranger: look(champion) } }
			},
			[
				[LOOKS_FILE, { soldier: { height: 2 } }],
				[HUD_FILE, { types: { soldier: { plates: { items: [{ bar: 'mana' }] } } } }]
			]
		)
		expect(laidFile(view, HUD_FILE)).toMatchObject({ code: { units: { looks: { soldier: { height: 2 } } } }, read: true })
		expect(laidFile(view, HUD_FILE)?.code.units?.looks?.ranger.unitHud).toBe(champion)
		expect(laidFile(view, LOOKS_FILE)?.code.units?.looks?.soldier.height).toBe(look().height)
	})

	it('is laid again as the editor writes it: a type taken out of the file is the code’s again, and after its look is written', () => {
		const champion: UnitHudDef = { plates: { items: [{ text: 'Ranger' }] } }
		const code = { soldier: look(), ranger: look(champion) }
		const view: GameView = layFiles(
			{
				units: { looks: { ...code } }
			},
			[
				[LOOKS_FILE, {}],
				[HUD_FILE, {}]
			]
		)
		relayFile(view, HUD_FILE, { types: { ranger: bars, soldier: bars } })
		expect(view.units.looks.ranger.unitHud).toBe(bars)
		expect(view.units.looks.soldier.unitHud).toBe(bars)
		relayFile(view, HUD_FILE, { types: { soldier: bars }, default: bars })
		expect(view.units.looks.ranger.unitHud).toBe(champion)
		expect(view.units.hud?.def).toBe(bars)
		// its look written (the model setup): the HUD's file laid again over what the looks' file makes of it
		relayFile(view, LOOKS_FILE, { soldier: { height: 3 } })
		expect(view.units.looks.soldier.height).toBe(3)
		expect(view.units.looks.soldier.unitHud).toBe(bars)
		expect(code.soldier.unitHud).toBeUndefined()
		// a view that never read the file: the editor lays it all the same, and says it was not the view
		const unread = { units: { looks: { soldier: look() } as Record<string, UnitLook> } }
		relayFile(unread, HUD_FILE, { types: { soldier: bars } })
		expect(unread.units.looks.soldier.unitHud).toBe(bars)
		expect(laidFile(unread, HUD_FILE)?.read).toBe(false)
	})
})

describe('the Unit HUD panel’s plates and widgets', () => {
	it('adds into what holds others or after what is picked, takes away, moves, sets fields by path', () => {
		const def: UnitHudDef = { plates: { items: [{ text: 'Soldier' }, { column: [{ bar: 'health' }] }] } }
		expect(addWidget(def, 0, { bar: 'mana' }, '1')).toBe('1.1')
		expect(addWidget(def, 0, { badge: '2' }, '0')).toBe('1')
		expect(addWidget(def, 0, { space: 2 })).toBe('3')
		expect(widgetTree((def.plates as { items: [] }).items).map((node) => node.label)).toEqual(['Words: Soldier', 'Badge: 2', 'Column', 'Space: 2'])
		expect(moveWidget(def, 0, '2.1', -1)).toBe('2.0')
		expect(widgetAt((def.plates as { items: [] }).items, '2.0')).toEqual({ bar: 'mana' })
		expect(moveWidget(def, 0, '2.0', -1)).toBe('2.0')
		setWidgetField(def, 0, '2.0', 'ghost.seconds', 0.4)
		setWidgetField(def, 0, '2.0', 'for', 'allies')
		expect(widgetAt((def.plates as { items: [] }).items, '2.0')).toEqual({ bar: 'mana', ghost: { seconds: 0.4 }, for: 'allies' })
		setWidgetField(def, 0, '2.0', 'ghost', undefined)
		removeWidget(def, 0, '1')
		expect(def).toEqual({ plates: { items: [{ text: 'Soldier' }, { column: [{ bar: 'mana', for: 'allies' }, { bar: 'health' }] }, { space: 2 }] } })
	})

	it('makes one plate many as a when is asked for, adds one first, takes them away to one again', () => {
		const def: UnitHudDef = { plates: { items: [{ bar: 'health' }] } }
		setPlateField(def, 0, 'when.hurt', true)
		expect(def.plates).toEqual([{ items: [{ bar: 'health' }], when: { hurt: true } }])
		setPlateField(def, 0, 'when.hurt', undefined)
		expect(def.plates).toEqual([{ items: [{ bar: 'health' }] }])
		expect(addPlate(def, 0)).toBe(0)
		expect(plateLabel(def, 0)).toBe('Plate 1: selected')
		expect(plateLabel(def, 1)).toBe('Plate 2: otherwise')
		removePlate(def, 0)
		expect(def.plates).toEqual({ items: [{ bar: 'health' }] })
	})
})

describe('a unit’s HUD looked at alone', () => {
	const center = (x: number, _y: number, z: number, out: { x: number; y: number }) => {
		out.x = 200 + x * 20
		out.y = 200 + z * 20
		return true
	}
	const ofTag = (ops: DrawOp[], tag: string) => ops.filter((op) => op.kind === 'rect' && op.tag === tag)
	const preview = async (camera?: () => { x: number; y: number; z: number }) => {
		const world = await testWorld(fixtureGame())
		// a clock a second on at each look: what fades in is in
		let time = 0
		return new HudPreview(world.registry, { camera, now: () => (time += 1) })
	}
	const draw = (shown: HudPreview) => {
		// (a HUD fades in: drawn from the second look)
		shown.collect(center)
		const ops = shown.collect(center)
		return ops.items.slice(0, ops.count)
	}

	it('draws the HUD being made for a stand-in, hurt and with mana as the knobs say', async () => {
		const shown = await preview()
		shown.show('hero', { plates: { items: [{ bar: 'health' }, { bar: 'mana' }] } }, { ...HUD_PREVIEW_KNOBS, hurt: 0.5, mana: 0.25 })
		const [health] = ofTag(draw(shown), 'health') as Extract<DrawOp, { kind: 'rect' }>[]
		const [mana] = ofTag(draw(shown), 'mana') as Extract<DrawOp, { kind: 'rect' }>[]
		expect(health).toBeDefined()
		expect(mana).toBeDefined()
		// the bar's inside is its width less its edge: half of it, a quarter
		const inner = 30 - 2
		expect(Math.abs(health.width - inner * 0.5)).toBeLessThanOrEqual(1)
		expect(Math.abs(mana.width - inner * 0.25)).toBeLessThanOrEqual(1)
		// the client's own plate where nothing is said; none for null
		shown.show('hero', undefined, { ...HUD_PREVIEW_KNOBS, selected: true })
		expect(ofTag(draw(shown), 'health')).toHaveLength(1)
		shown.show('hero', null)
		expect(draw(shown)).toHaveLength(0)
	})

	it('leaves out what is for others than who looks, and picks the plate by state', async () => {
		const shown = await preview()
		const hud: UnitHudDef = {
			plates: [{ when: { selected: true }, items: [{ bar: 'health' }, { bar: 'mana', for: 'allies' }] }, { items: [{ text: 'Paladin' }] }]
		}
		shown.show('hero', hud, { ...HUD_PREVIEW_KNOBS, selected: true })
		expect(ofTag(draw(shown), 'mana')).toHaveLength(1)
		shown.show('hero', hud, { ...HUD_PREVIEW_KNOBS, selected: true, viewedAs: 'enemy' })
		expect(ofTag(draw(shown), 'mana')).toHaveLength(0)
		expect(ofTag(draw(shown), 'health')).toHaveLength(1)
		shown.show('hero', hud, { ...HUD_PREVIEW_KNOBS, selected: false })
		expect(shown.plate()).toBe((hud.plates as unknown[])[1])
	})

	it('draws the far plate past within, as far as the camera is', async () => {
		let eye = { x: 0, y: 10, z: 0 }
		const shown = await preview(() => eye)
		const hud: UnitHudDef = { plates: { items: [{ bar: 'health' }] }, within: 20, far: { items: [{ bar: 'health', width: 12 }] } }
		shown.show('soldier', hud)
		expect(shown.plate()).toBe(hud.plates)
		eye = { x: 0, y: 40, z: 0 }
		shown.show('soldier', hud)
		expect(shown.plate()).toBe(hud.far)
	})
})
