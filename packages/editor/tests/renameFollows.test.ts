/**
 * A region or a path renamed: what names it on the map by its name follows it, in the same step, as the players whose
 * view starts at a camera follow the camera's new name. A unit's first orders along a path (`MapObjectOrder.path`), the
 * mist, the weather, the clouds and the picture's zones over a region (`{ region }`), the detail levels that change
 * over a region or load as the camera comes over it. Before, a path renamed left the units that patrolled it standing
 * still as the game began (an order along a path the map has not is left out, with no word of it), and a region
 * renamed left its mist over nothing
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

const editorFor = () => new MapEditor(createMap({ width: 64, depth: 64 }), createRegistry(editedGame()), undefined, { ids: 'inRow' })

describe('a rename followed', () => {
	it("takes a path's new name to the orders that follow it, and back with an undo", () => {
		const editor = editorFor()
		const road = editor.markers.addPath(
			[
				{ x: 10, z: 10 },
				{ x: 30, z: 10 }
			],
			'road'
		)!
		const other = editor.markers.addPath(
			[
				{ x: 10, z: 40 },
				{ x: 30, z: 40 }
			],
			'lane'
		)!
		const sentry = editor.objects.place('soldier', 1, { x: 10, z: 12 })!
		const scout = editor.objects.place('soldier', 1, { x: 20, z: 30 })!
		editor.objects.setProperties([sentry.id], { orders: [{ kind: 'patrol', path: 'road' }, { kind: 'hold' }] })
		editor.objects.setProperties([scout.id], { orders: [{ kind: 'move', path: 'lane' }] })
		const ordersOf = (id: number) => editor.map.objects.find((object) => object.id === id)!.orders
		expect(editor.names.setName({ path: road.id }, 'highway')).toBeNull()
		expect(ordersOf(sentry.id)).toEqual([{ kind: 'patrol', path: 'highway' }, { kind: 'hold' }])
		// another path's are left as they are
		expect(ordersOf(scout.id)).toEqual([{ kind: 'move', path: 'lane' }])
		expect(editor.steps.undo[0]).toBe('Name it highway')
		editor.undo()
		expect(editor.markers.path(road.id)!.name).toBe('road')
		expect(ordersOf(sentry.id)).toEqual([{ kind: 'patrol', path: 'road' }, { kind: 'hold' }])
		editor.redo()
		expect(ordersOf(sentry.id)).toEqual([{ kind: 'patrol', path: 'highway' }, { kind: 'hold' }])
		expect(editor.markers.path(other.id)!.name).toBe('lane')
	})

	it("takes a region's new name to the look's places over it and the detail levels that name it, and back with an undo", () => {
		const editor = editorFor()
		const swamp = editor.markers.addRegion({ kind: 'circle', x: 20, z: 20, radius: 5 }, 'swamp')!
		editor.markers.addRegion({ kind: 'circle', x: 50, z: 50, radius: 5 }, 'hill')
		editor.look.add('mistAreas', { shape: { region: 'swamp' }, density: 0.7 })
		editor.look.add('mistAreas', { shape: { region: 'hill' }, density: 0.2 })
		editor.look.add('weatherAreas', { shape: { region: 'swamp' } })
		const tree = editor.markers.addDoodad(
			'tree.glb',
			{ x: 40, z: 40 },
			{
				detail: { levels: [{}, { draw: 'none', region: '!swamp', load: { region: 'swamp' } }] }
			}
		)
		editor.look.setEnvironment({ detail: { models: { 'rock.glb': [{}, { draw: 'impostor', region: 'swamp' }] } } })
		const shapes = () => [...editor.look.mistAreas, ...editor.look.weatherAreas].map((area) => area.shape)
		const treeLevels = () => editor.map.doodads.find((doodad) => doodad.id === tree.id)!.detail!.levels
		const rockLevels = () => editor.map.environment!.detail!.models!['rock.glb']

		expect(editor.names.setName({ region: swamp.id }, 'marsh')).toBeNull()
		expect(shapes()).toEqual([{ region: 'marsh' }, { region: 'hill' }, { region: 'marsh' }])
		expect(treeLevels()).toEqual([{}, { draw: 'none', region: '!marsh', load: { region: 'marsh' } }])
		expect(rockLevels()).toEqual([{}, { draw: 'impostor', region: 'marsh' }])
		expect(editor.steps.undo[0]).toBe('Name it marsh')

		editor.undo()
		expect(shapes()).toEqual([{ region: 'swamp' }, { region: 'hill' }, { region: 'swamp' }])
		expect(treeLevels()).toEqual([{}, { draw: 'none', region: '!swamp', load: { region: 'swamp' } }])
		expect(rockLevels()).toEqual([{}, { draw: 'impostor', region: 'swamp' }])
	})
})
