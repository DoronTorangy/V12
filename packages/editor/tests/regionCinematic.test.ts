/**
 * A cinematic put down as a region of the map (ED4): the region plays it (`MapRegion.cinematic`), as a unit of a
 * player first walks in or by the game's code, set and taken off as steps of the history; the Content drawer's
 * cinematic picks the region tool with it
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'

const game: Rules = { id: 'scenes', name: 'Scenes', units: [], abilities: [] }
const editorFor = () => new MapEditor(createMap({ width: 64, depth: 64 }), createRegistry(game))

describe('a region that plays a cinematic', () => {
	it('is put down with it, named for a cinematic, and keeps it as the map is written', () => {
		const editor = editorFor()
		const region = editor.markers.addRegion({ kind: 'circle', x: 20, z: 20, radius: 4 }, undefined, { id: 'td.ford' })!
		expect(region.name).toBe('cinematic-1')
		expect(editor.map.regions[0].cinematic).toEqual({ id: 'td.ford' })
		expect(editor.markers.addRegion({ kind: 'circle', x: 40, z: 20, radius: 4 })!.cinematic).toBeUndefined()
	})

	it('has it set, played by the game’s code, and taken off, each a step', () => {
		const editor = editorFor()
		const region = editor.markers.addRegion({ kind: 'circle', x: 20, z: 20, radius: 4 }, 'ford')!
		editor.markers.setRegionCinematic(region.id, { id: 'td.ford' })
		editor.markers.setRegionCinematic(region.id, { id: 'td.ford', play: 'code' })
		expect(editor.markers.region(region.id)?.cinematic).toEqual({ id: 'td.ford', play: 'code' })
		editor.markers.setRegionCinematic(region.id, undefined)
		expect(editor.markers.region(region.id)).not.toHaveProperty('cinematic')
		editor.undo()
		expect(editor.markers.region(region.id)?.cinematic).toEqual({ id: 'td.ford', play: 'code' })
		editor.undo()
		expect(editor.markers.region(region.id)?.cinematic).toEqual({ id: 'td.ford' })
	})
})
