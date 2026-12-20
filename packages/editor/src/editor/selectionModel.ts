import { createMemo } from 'solid-js'
import type { MapCamp, MapObject } from '@v12-engine/engine'
import type { EditorClient, EditorTool } from '#editor/editor/EditorClient'
import { kindCollection, type CollectionId, type Named, thingKindOf } from '#editor/editor/MapEditor'

/*
 * The model of the Inspector's selection panel (design review D18): what is selected on the map, read again as the
 * selection, the map or what is inspected changes: its objects and camps (as copies, the editor changing them in place),
 * the things of the game's kinds, the regions, points, paths, lights, effects and decals (each opened in its own tool), the one
 * marker selected alone, what the game's sections are handed; a thing named, the one type's data. No JSX: the panel
 * (`SelectionPanel`) draws it
 */

/**
 * A region, point, path, light or effect of the selection: what to call it, and how to open it in its tool
 *
 * @internal
 */
export interface SelectedMarker {
	/** It among the others, for the list */
	key: string
	/** What it is called */
	name: string
	/** Opens it in its tool, picked there */
	open: () => void
}

/**
 * What the selection panel's model reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type SelectionModelHost = Pick<EditorClient, 'changes' | 'data' | 'doc' | 'kinds' | 'registry' | 'said' | 'selection' | 'setName' | 'setTool'>

/**
 * The selection panel's model
 *
 * @internal
 */
export function createSelectionModel(editor: SelectionModelHost) {
	/** The editor, read again as what the panel shows of it changes */
	const client = () => (editor.changes.of('selection', 'map', 'inspected', 'registries', 'data', 'files'), editor)
	// copies: the editor changes objects in place, and the panel has to see that they changed
	const objects = (): MapObject[] =>
		[...client().selection.ids('objects')].flatMap((id) => {
			const object = client().doc.objects.object(id)
			return object ? [{ ...object }] : []
		})
	const camps = (): MapCamp[] =>
		[...client().selection.ids('camps')].flatMap((id) => {
			const camp = client().doc.objects.camp(id)
			return camp ? [{ ...camp, units: [...camp.units] }] : []
		})
	/** The first object selected */
	const first = () => objects()[0]
	/** Whether the objects selected are all of one type */
	const oneType = () => new Set(objects().map((object) => object.type)).size === 1
	/** How many things of the game's own kinds are selected */
	const things = () =>
		client()
			.kinds.list()
			.reduce((sum, kind) => sum + client().selection.ids(kindCollection(kind.id)).size, 0)
	/** How many doodads are selected */
	const doodads = () => client().selection.ids('doodads').size
	/** What is selected, as a game's sections are handed it */
	const selected = createMemo(() => client().selection.selected())
	/** The kinds of the game's own something is selected of, by the kind's id */
	const thingKinds = () => Object.keys(selected()).flatMap((key) => thingKindOf(key as CollectionId) ?? [])
	/** The spots the first selected object can stand at: what its position inputs step through */
	const spots = () => editor.doc.objects.spots(first()?.type ?? '')
	/** Names the one thing selected, or takes its name away when the field was emptied. The field shows the name it has in the end */
	const rename = (target: Named, field: HTMLInputElement, before: string | undefined) => {
		const wanted = field.value.trim()
		if (!editor.said(editor.setName(target, wanted || undefined)).ok) field.value = before ?? ''
		else field.value = wanted
	}
	/** The one type of what is selected, where the game lets its data be changed (S61) */
	const dataOf = () => {
		const types = new Set(objects().map((object) => object.type))
		const [type] = types
		return types.size === 1 && client().data.fields('units', type).length ? type : undefined
	}
	/** A unit type's level: none for what is not a unit */
	const levelOf = (type: string) => (editor.registry.units.has(type) ? (editor.registry.unit(type).level ?? 1) : 0)

	/** Opens a region, a point or a path in its own tool, picked there: for its name, size and the rest */
	const openMarker = (tool: EditorTool, pick: () => void) => {
		editor.setTool(tool)
		pick()
	}
	/** Regions, points, paths, lights and effects of the selection, as what to call them and how to open each in its tool */
	const markers = (): SelectedMarker[] => {
		const map = client().doc
		return [
			...[...client().selection.ids('regions')].flatMap((id) => {
				const region = map.markers.region(id)
				return region
					? [
							{
								key: `r${id}`,
								name: region.name,
								open: () => openMarker({ kind: 'region', shape: region.shape.kind }, () => editor.selection.pick(id === null ? null : { region: id }))
							}
						]
					: []
			}),
			...[...client().selection.ids('points')].flatMap((id) => {
				const point = map.markers.point(id)
				return point
					? [{ key: `p${id}`, name: point.name, open: () => openMarker({ kind: 'point' }, () => editor.selection.pick({ point: id })) }]
					: []
			}),
			...[...client().selection.ids('paths')].flatMap((id) => {
				const path = map.markers.path(id)
				return path ? [{ key: `l${id}`, name: path.name, open: () => openMarker({ kind: 'path' }, () => editor.selection.pick({ path: id })) }] : []
			}),
			...[...client().selection.ids('lights')].flatMap((id) => {
				const light = map.look.lights.find((each) => each.id === id)
				return light
					? [
							{
								key: `i${id}`,
								name: light.name ?? `Light ${id}`,
								open: () => openMarker({ kind: 'light' }, () => editor.selection.pick(id === null ? null : { light: id }))
							}
						]
					: []
			}),
			...[...client().selection.ids('fx')].flatMap((id) => {
				const effect = map.look.fx.find((each) => each.id === id)
				return effect
					? [
							{
								key: `e${id}`,
								name: effect.name ?? `${effect.fx} ${id}`,
								open: () => openMarker({ kind: 'effect' }, () => editor.selection.pick(id === null ? null : { effect: id }))
							}
						]
					: []
			}),
			...[...client().selection.ids('decals')].flatMap((id) => {
				const decal = map.look.item('decals', id)
				return decal
					? [
							{
								key: `d${id}`,
								name: decal.name ?? map.collections.get('decals').title!(decal),
								open: () => openMarker({ kind: 'decal', look: decal.look }, () => editor.selection.pick({ decal: id }))
							}
						]
					: []
			})
		]
	}
	/** The one region, point, path, light or effect selected, alone: edited here, as an object is */
	const onlyMarker = (): Named | undefined => {
		const c = client()
		if (objects().length || camps().length || c.selection.ids('doodads').size) return undefined
		const all = [
			...[...c.selection.ids('regions')].map((id) => ({ region: id })),
			...[...c.selection.ids('points')].map((id) => ({ point: id })),
			...[...c.selection.ids('paths')].map((id) => ({ path: id })),
			...[...c.selection.ids('lights')].map((id) => ({ light: id })),
			...[...c.selection.ids('fx')].map((id) => ({ effect: id })),
			...[...c.selection.ids('decals')].map((id) => ({ decal: id }))
		]
		return all.length === 1 ? all[0] : undefined
	}
	// the same one while it stays selected, whatever else changes: its fields are not made again (and their focus lost)
	// with each step of an edit
	const markerShown = createMemo(onlyMarker, undefined, { equals: (a, b) => JSON.stringify(a) === JSON.stringify(b) })
	/** Whether anything is selected the panel shows: or it says how to begin */
	const any = () => !!(objects().length || camps().length || markers().length || doodads() || things())
	/** How many can be arranged: more than one, or the arrangements are not offered */
	const arrangeable = () => objects().length + camps().length + client().selection.ids('points').size + doodads() + things()

	return {
		client,
		objects,
		camps,
		first,
		oneType,
		things,
		doodads,
		selected,
		thingKinds,
		spots,
		rename,
		dataOf,
		levelOf,
		markers,
		markerShown,
		any,
		arrangeable
	}
}

/**
 * The selection panel's model (`createSelectionModel`)
 *
 * @internal
 */
export type SelectionModel = ReturnType<typeof createSelectionModel>
