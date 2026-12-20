/**
 * The picture's zones in the editor (`MapPictureZone`): marked out with the area tool as mist is, things of the map
 * (added, changed, taken away, each a step back); their look set with the picture's own controls, what a zone says
 * nothing of read as the map's; their blend, own mist and lean of the light; the night's look of their own
 */
import { createMap, createRegistry, type Rules, type Vec2 } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { areaSettings, LookStore, type LookStoreHost } from '#editor/editor/lookSettings'
import { RegionTool } from '#editor/editor/tools/region'
import type { ToolHost, ToolPointer } from '#editor/editor/tools/types'

const game: Rules = { id: 'zoned', name: 'Zoned', units: [], abilities: [] }
const editorFor = () => new MapEditor(createMap({ width: 64, depth: 64 }), createRegistry(game))
const storeOf = (editor: MapEditor) => {
	const client = { edit: (change: (editor: MapEditor) => void) => change(editor) } as LookStoreHost
	return new LookStore(client, () => editor.map.environment ?? {}, { picture: { contrast: 1.2 } })
}

describe('the picture’s zones in the editor', () => {
	it('are marked out, changed and taken away, a step each', () => {
		const editor = editorFor()
		editor.markers.addRegion({ kind: 'circle', x: 20, z: 20, radius: 5 }, 'bog')
		const one = editor.look.add('pictureZones', { shape: { kind: 'rect', x: 40, z: 40, width: 10, depth: 10 } })
		editor.look.add('pictureZones', { shape: { region: 'bog' }, look: { saturation: 0.6 } })
		expect(editor.map.environment?.pictureZones?.map((zone) => zone.id)).toEqual([one.id, one.id + 1])
		editor.look.set('pictureZones', one.id, { blend: 4, look: { exposure: 1.3 } })
		expect(editor.look.item('pictureZones', one.id)).toEqual({
			id: one.id,
			shape: { kind: 'rect', x: 40, z: 40, width: 10, depth: 10 },
			blend: 4,
			look: { exposure: 1.3 }
		})
		expect(editor.steps.undo[0]).toBe('Change a picture zone')
		editor.look.remove('pictureZones', [one.id, one.id + 1])
		expect(editor.map.environment?.pictureZones).toBeUndefined()
		editor.undo()
		expect(editor.map.environment?.pictureZones).toHaveLength(2)
		editor.undo()
		expect(editor.look.item('pictureZones', one.id)?.blend).toBeUndefined()
	})

	it('are drawn with the area tool, for the picture', () => {
		const editor = editorFor()
		const made = {
			doc: editor,
			tool: { picked: { kind: 'area', shape: 'circle', for: 'picture' }, region: null as number | null, area: null as number | null },
			selection: {
				pick(target: Record<string, number> | null) {
					made.tool.area = target ? Object.values(target)[0] : null
				}
			},
			screen: { showRegionDraft() {} },
			changed() {}
		}
		const tool = new RegionTool(made as unknown as ToolHost)
		const at = (x: number, z: number): ToolPointer => ({ x: 0, y: 0, ground: { x, z } satisfies Vec2, shift: false })
		tool.pointerDown(at(30, 30))
		tool.pointerMove(at(36, 30))
		tool.pointerUp(at(36, 30))
		expect(editor.map.environment?.pictureZones).toEqual([{ id: 1, shape: { kind: 'circle', x: 30, z: 30, radius: 6 } }])
		expect(made.tool.area).toBe(1)
		expect(editor.map.regions).toHaveLength(0)
	})

	it('have their look set with the picture’s own controls, what they leave out read as the map’s', () => {
		const editor = editorFor()
		editor.look.setEnvironment({ picture: { exposure: 1.1 } })
		const { id } = editor.look.add('pictureZones', { shape: { kind: 'circle', x: 30, z: 30, radius: 6 } })
		const store = storeOf(editor)
		const ids = areaSettings('pictureZones', id).map((setting) => setting.def.id)
		expect(ids).toContain(`pictureZones.${id}.picture.exposure`)
		expect(ids).toContain(`pictureZones.${id}.blend`)
		// what it says nothing of: the map's, over the game's
		expect(store.get(`pictureZones.${id}.picture.exposure`)).toBe(1.1)
		expect(store.get(`pictureZones.${id}.picture.contrast`)).toBe(1.2)
		store.set(`pictureZones.${id}.picture.saturation`, 0.5)
		expect(editor.look.item('pictureZones', id)?.look).toEqual({ saturation: 0.5 })
		// the map's own picture untouched
		expect(editor.map.environment?.picture).toEqual({ exposure: 1.1 })
		// a look of its own at night, its rows shown once there is
		expect(store.list().some((def) => def.id === `pictureZones.${id}.pictureNight.saturation`)).toBe(false)
		store.set(`pictureZones.${id}.pictureNight`, true)
		expect(store.list().some((def) => def.id === `pictureZones.${id}.pictureNight.saturation`)).toBe(true)
		// at night it is as by day where it says nothing of the night
		expect(store.get(`pictureZones.${id}.pictureNight.saturation`)).toBe(0.5)
		store.set(`pictureZones.${id}.pictureNight.exposure`, 0.7)
		expect(editor.look.item('pictureZones', id)?.look).toEqual({ saturation: 0.5, night: { exposure: 0.7 } })
		// the map's picture controls are the map's alone
		expect(store.list().filter((def) => def.id.startsWith('picture.')).length).toBeGreaterThan(10)
	})

	it('blend over a width, with their own mist and a lean of the light where they say', () => {
		const editor = editorFor()
		const { id } = editor.look.add('pictureZones', { shape: { kind: 'circle', x: 30, z: 30, radius: 6 } })
		const store = storeOf(editor)
		expect(store.get(`pictureZones.${id}.blend`)).toBe(8)
		store.set(`pictureZones.${id}.blend`, 3)
		expect(store.list().some((def) => def.id === `pictureZones.${id}.fogStart`)).toBe(false)
		store.set(`pictureZones.${id}.fog`, true)
		store.set(`pictureZones.${id}.fogEnd`, 40)
		store.set(`pictureZones.${id}.light`, true)
		store.set(`pictureZones.${id}.lightAmount`, 0.25)
		expect(editor.look.item('pictureZones', id)).toMatchObject({
			blend: 3,
			fog: { start: 10, end: 40 },
			light: { tint: [1, 0.9, 0.75], amount: 0.25 }
		})
		store.set(`pictureZones.${id}.fog`, false)
		expect(editor.look.item('pictureZones', id)?.fog).toBeUndefined()
	})
})
