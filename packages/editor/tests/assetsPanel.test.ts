/**
 * What the Assets panel works out with no screen (master plan FB2): the tree of places and folders with counts, the
 * filters (kind, place and folder, category, unused, large, tagged, new, favourites, the words typed ranked), the
 * selection as Shift and Ctrl make it, the keys that walk a grid, the tags typed
 */
import { describe, expect, it } from 'vitest'
import type { Asset, AssetPlace } from '#editor/editor/assets/index'
import { assetTree, filterAssets, isLarge, nextInGrid, selectWith, tagsFrom } from '#editor/editor/assets/panel'

const DAY = 24 * 3600 * 1000
const NOW = 100 * DAY

const asset = (place: AssetPlace, path: string, more: Partial<Asset> = {}): Asset => ({
	id: `${place}:${path}`,
	place,
	path,
	kind: path.startsWith('models/') ? 'model' : path.startsWith('sounds/music/') ? 'music' : path.startsWith('sounds/') ? 'sound' : 'texture',
	size: 1000,
	modified: NOW - 30 * DAY,
	tags: [],
	...more
})

const ASSETS: Asset[] = [
	asset('map', 'models/map-only.glb'),
	asset('game', 'models/units/knight.glb', { tags: ['hero', 'horse'], size: 4 * 1024 * 1024 }),
	asset('game', 'models/units/archer.glb', { modified: NOW - DAY }),
	asset('game', 'models/props/barrel.glb'),
	asset('game', 'sounds/hit_1.mp3'),
	asset('game', 'sounds/music/dawn.mp3'),
	asset('game', 'textures/mud.png'),
	asset('project', 'models/trees/oak.glb'),
	asset('package', 'models/rocks/rock.glb', { group: 'nature', groupName: 'Nature' }),
	asset('package', 'models/walls/gate.glb', { group: 'buildings', groupName: 'Buildings' })
]
const used = new Set(['game:models/units/knight.glb', 'game:sounds/hit_1.mp3', 'map:models/map-only.glb'])
const context = {
	categoryOf: (each: Asset) => (each.path.startsWith('models/units/') ? 'units' : undefined),
	categoryLabel: (each: Asset) => (each.path.startsWith('models/units/') ? 'Units' : (each.groupName ?? 'Files')),
	unused: (each: Asset) => (each.place === 'game' || each.place === 'map') && !used.has(each.id),
	facts: (each: Asset) => (each.path.endsWith('archer.glb') ? { triangles: 40000, bones: 10 } : undefined),
	now: NOW
}
const paths = (list: Asset[]) => list.map((each) => each.path)

describe('the Assets panel’s tree', () => {
	it('has each place that has files, its folders under it with counts, the package’s groups by name', () => {
		const tree = assetTree(ASSETS)
		expect(tree.map((node) => [node.id, node.count])).toEqual([
			['map', 1],
			['game', 6],
			['project', 1],
			['package', 2]
		])
		const game = tree[1]
		expect(game.children!.map((node) => [node.label, node.count])).toEqual([
			['models', 3],
			['sounds', 2],
			['textures', 1]
		])
		const models = game.children![0]
		expect(models.children!.map((node) => [node.id, node.count])).toEqual([
			['game/models/props', 1],
			['game/models/units', 2]
		])
		expect(game.children![1].children!.map((node) => node.id)).toEqual(['game/sounds/music'])
		expect(tree[3].children!.map((node) => [node.label, node.folder])).toEqual([
			['Buildings', 'buildings'],
			['Nature', 'nature']
		])
	})
})

describe('the Assets panel’s filters', () => {
	it('narrow by kind, place and folder (folders under it too), and category', () => {
		expect(paths(filterAssets(ASSETS, { kind: 'sound' }, context))).toEqual(['sounds/hit_1.mp3'])
		expect(paths(filterAssets(ASSETS, { place: 'game', folder: 'models' }, context))).toEqual([
			'models/units/knight.glb',
			'models/units/archer.glb',
			'models/props/barrel.glb'
		])
		expect(paths(filterAssets(ASSETS, { place: 'game', folder: 'models/props' }, context))).toEqual(['models/props/barrel.glb'])
		expect(paths(filterAssets(ASSETS, { place: 'package', folder: 'nature' }, context))).toEqual(['models/rocks/rock.glb'])
		expect(paths(filterAssets(ASSETS, { category: 'units' }, context))).toEqual(['models/units/knight.glb', 'models/units/archer.glb'])
		expect(paths(filterAssets(ASSETS, { category: '-', kind: 'model', place: 'game' }, context))).toEqual(['models/props/barrel.glb'])
	})

	it('find the unused, the large (by size or by facts), the tagged, the new and the favourites', () => {
		expect(paths(filterAssets(ASSETS, { unused: true }, context))).toEqual([
			'models/units/archer.glb',
			'models/props/barrel.glb',
			'sounds/music/dawn.mp3',
			'textures/mud.png'
		])
		expect(paths(filterAssets(ASSETS, { large: true }, context))).toEqual(['models/units/knight.glb', 'models/units/archer.glb'])
		expect(isLarge(ASSETS[1])).toBe(true)
		expect(isLarge(ASSETS[2], { triangles: 100, bones: 100 })).toBe(true)
		expect(isLarge(ASSETS[3], { triangles: 100, bones: 2 })).toBe(false)
		expect(paths(filterAssets(ASSETS, { tagged: true }, context))).toEqual(['models/units/knight.glb'])
		expect(paths(filterAssets(ASSETS, { recent: true }, context))).toEqual(['models/units/archer.glb'])
		expect(paths(filterAssets(ASSETS, { favourites: new Set(['game:textures/mud.png']) }, context))).toEqual(['textures/mud.png'])
	})

	it('rank by the words typed: a name that starts with them first, then the rest of what a file says of itself', () => {
		// "kni" is the start of knight's name; "horse" is a tag of it; "nature" a group
		expect(paths(filterAssets(ASSETS, { words: 'kni' }, context))).toEqual(['models/units/knight.glb'])
		// (a typo's nearest may follow what is found as typed: the kit's search)
		expect(paths(filterAssets(ASSETS, { words: 'horse' }, context))[0]).toBe('models/units/knight.glb')
		expect(paths(filterAssets(ASSETS, { words: 'nature' }, context))[0]).toBe('models/rocks/rock.glb')
		const ranked = paths(filterAssets(ASSETS, { words: 'units' }, context))
		expect(ranked.slice(0, 2)).toEqual(['models/units/knight.glb', 'models/units/archer.glb'])
		// a typo finds too
		expect(paths(filterAssets(ASSETS, { words: 'knigth' }, context))[0]).toBe('models/units/knight.glb')
		expect(paths(filterAssets(ASSETS, { words: 'ar' }, context))[0]).toBe('models/units/archer.glb')
		expect(filterAssets(ASSETS, { words: 'nothing-like-this' }, context)).toEqual([])
	})
})

describe('the Assets panel’s selection and keys', () => {
	const ordered = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
	it('picks one with a click, adds or takes out with Ctrl, a span with Shift from the anchor', () => {
		let state = selectWith(ordered, new Set(), undefined, 'b')
		expect([...state.selected]).toEqual(['b'])
		state = selectWith(ordered, state.selected, state.anchor, 'd', { ctrl: true })
		expect([...state.selected]).toEqual(['b', 'd'])
		expect(state.anchor).toBe('d')
		state = selectWith(ordered, state.selected, state.anchor, 'b', { ctrl: true })
		expect([...state.selected]).toEqual(['d'])
		// the anchor moves to what was clicked with Ctrl, taken out or not
		expect(state.anchor).toBe('b')
		state = selectWith(ordered, state.selected, state.anchor, 'f', { shift: true })
		expect([...state.selected]).toEqual(['b', 'c', 'd', 'e', 'f'])
		expect(state.anchor).toBe('b')
		// Shift the other way keeps the anchor; Shift with Ctrl adds the span to what was
		state = selectWith(ordered, state.selected, state.anchor, 'a', { shift: true })
		expect([...state.selected]).toEqual(['a', 'b'])
		state = selectWith(ordered, new Set(['g']), 'd', 'b', { shift: true, ctrl: true })
		expect([...state.selected].sort()).toEqual(['b', 'c', 'd', 'g'])
		// a plain click again picks one alone
		expect([...selectWith(ordered, state.selected, state.anchor, 'a').selected]).toEqual(['a'])
	})

	it('walks a grid with the arrows by its columns, to its ends with Home and End, a screen with the pages', () => {
		expect(nextInGrid(ordered, 'a', 'ArrowRight', 3)).toBe('b')
		expect(nextInGrid(ordered, 'a', 'ArrowDown', 3)).toBe('d')
		expect(nextInGrid(ordered, 'e', 'ArrowUp', 3)).toBe('b')
		expect(nextInGrid(ordered, 'a', 'ArrowLeft', 3)).toBe('a')
		expect(nextInGrid(ordered, 'f', 'ArrowDown', 3)).toBe('g')
		expect(nextInGrid(ordered, 'c', 'Home', 3)).toBe('a')
		expect(nextInGrid(ordered, 'c', 'End', 3)).toBe('g')
		expect(nextInGrid(ordered, 'a', 'PageDown', 2, 2)).toBe('e')
		expect(nextInGrid(ordered, undefined, 'ArrowDown', 3)).toBe('a')
		expect(nextInGrid(ordered, undefined, 'ArrowUp', 3)).toBe('g')
		expect(nextInGrid(ordered, 'a', 'Enter', 3)).toBeUndefined()
		expect(nextInGrid([], 'a', 'ArrowRight', 3)).toBeUndefined()
	})

	it('reads the tags typed, apart by commas or spaces, cleaned and each once', () => {
		expect(tagsFrom(' Gate, wall  stone,gate ')).toEqual(['gate', 'wall', 'stone'])
		expect(tagsFrom('')).toEqual([])
	})
})
