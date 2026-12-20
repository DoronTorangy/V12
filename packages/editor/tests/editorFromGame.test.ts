/**
 * No game by name in the editor (S34): what the palette's groups are and whose their units are, what makes camps,
 * what the eraser takes, what the starts must walk to and how high the ground goes are the game's to say, with
 * today's when it says nothing; a group's name means nothing
 */
import { describe, expect, it } from 'vitest'
import { checkMap, createMap, createRegistry, type Rules, MAP_CREEPS, MAP_NEUTRAL, type Vec2 } from '@v12-engine/engine'
import { type BrushOptions, type BrushTool, MapEditor } from '#editor/editor/MapEditor'
import { campTypes, defaultPalette, paletteOwner } from '#editor/editor/palette'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const brush: BrushOptions = { radius: 3, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0 }
/** A stroke held at one place for a while */
function hold(editor: MapEditor, tool: BrushTool, at: Vec2, options: Partial<BrushOptions> = {}, seconds = 2): void {
	editor.brushes.beginStroke(tool, at, { ...brush, ...options })
	for (let t = 0; t < seconds * 30; t++) editor.brushes.continueStroke(at, 1 / 30)
	editor.brushes.endStroke()
}
const highest = (editor: MapEditor) => Math.max(...editor.map.ground)

/** The fixture game, with what its editor says in place of today's */
const game = (editor: Rules['editor']): Rules => ({ ...fixture, editor: { ...fixture.editor, ...editor } })

describe('the palette', () => {
	it('is today’s groups when the game says none: resources nobody’s, creeps the creeps’ and what camps are made of', () => {
		const registry = createRegistry(fixture)
		const groups = defaultPalette(registry)
		const creeps = groups.find((group) => group.camps)!
		expect(creeps.owner).toBe(MAP_CREEPS)
		expect(paletteOwner(creeps, creeps.types[0], 1)).toBe(MAP_CREEPS)
		const units = groups.find((group) => group.name === 'Units')!
		expect(paletteOwner(units, units.types[0], 2)).toBe(2)
		expect(paletteOwner(units, registry.unit('mine'), 2)).toBe(MAP_NEUTRAL)
	})

	it('is the game’s, whose groups say whose and what makes camps, whatever they are called', () => {
		const registry = createRegistry(
			game({
				palette: (registry) => [
					{ name: 'Monsters', types: [registry.unit('soldier')], owner: MAP_CREEPS, camps: true },
					{ name: 'Creeps', types: [registry.unit('worker')] }
				]
			})
		)
		const groups = registry.module!.editor!.palette!(registry)
		expect(campTypes(groups).map((def) => def.id)).toEqual(['soldier'])
		// called Creeps, and nothing more: the player picked
		expect(paletteOwner(groups[1], groups[1].types[0], 3)).toBe(3)
	})
})

describe('the eraser', () => {
	it('takes what the game says it can be set to', () => {
		const module = game({ erase: [{ id: 'walls', name: 'Walls', takes: (def) => def.id === 'tower' }] })
		const editor = new MapEditor(createMap({ width: 48, depth: 48 }), createRegistry(module))
		editor.objects.place('tower', 1, { x: 20, z: 20 })
		editor.objects.place('soldier', 1, { x: 21, z: 21 })
		expect(editor.brushes.eraseKinds.map((kind) => kind.id)).toEqual(['walls'])
		hold(editor, 'erase', { x: 20, z: 20 }, { radius: 6, erase: 'trees' }, 0)
		expect(editor.map.objects).toHaveLength(2)
		hold(editor, 'erase', { x: 20, z: 20 }, { radius: 6, erase: 'walls' }, 0)
		expect(editor.map.objects.map((object) => object.type)).toEqual(['soldier'])
	})
})

describe('the ground', () => {
	it('goes as high as the game says, 16 when it says nothing', () => {
		const today = new MapEditor(createMap({ width: 48, depth: 48 }), createRegistry(fixture))
		hold(today, 'raise', { x: 20, z: 20 }, { radius: 6, strength: 20 }, 3)
		expect(highest(today)).toBe(16)
		const low = new MapEditor(createMap({ width: 48, depth: 48 }), createRegistry(game({ heights: [-2, 5] })))
		hold(low, 'raise', { x: 20, z: 20 }, { radius: 6, strength: 20 }, 3)
		expect(highest(low)).toBe(5)
	})
})

describe('the walking checks', () => {
	it('look for what the game says the starts must reach, a mine when it says nothing', () => {
		const map = createMap({ width: 48, depth: 48 })
		map.players.push({ id: 1, name: 'Red', team: 1, color: [1, 0, 0], start: { x: 5, z: 5 } })
		// walled in by water: nobody walks to it
		for (let z = 28; z <= 40; z++) for (let x = 28; x <= 40; x++) map.water[z * map.width + x] = 2
		map.objects.push({ id: 7, type: 'tower', owner: 0, x: 34, z: 34, facing: 0, scale: 1 })
		map.objects.push({ id: 8, type: 'mine', owner: 0, x: 34, z: 34, facing: 0, scale: 1 })
		const unreachable = (module: Rules) =>
			checkMap(map, createRegistry(module))
				.filter((problem) => problem.rule === 'unreachable')
				.map((problem) => (problem.about as { object: number }).object)
		expect(unreachable(fixture)).toEqual([8])
		expect(unreachable(game({ reach: (def) => def.id === 'tower' }))).toEqual([7])
	})
})
