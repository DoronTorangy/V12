/**
 * The Content drawer (S29), as far as it is data: what it lists and how it is found (words, a group, the favourites),
 * the project's files with what picks them, and how it is kept for the next time (favourites, what was used last)
 */
import { describe, expect, it } from 'vitest'
import {
	categoryLabel,
	type ContentItem,
	CONTENT_SIZES,
	fileName,
	filesOf,
	filterContent,
	nextTile,
	readContentPrefs,
	usedNow,
	type ContentHost
} from '#editor/editor/content'
import type { Asset, AssetPlace } from '#editor/editor/assets/index'
import { type AssetCategory, assetCategoryOf, type AssetCategoryHook, categoryName } from '@v12-engine/client'
import { pageStorage } from '@v12-engine/client'

/** As much of an editor as the drawer's files ask for: their addresses, and the game's categories */
const editorOf = (categories: AssetCategory[] = [], categoryOf?: AssetCategoryHook) =>
	({
		assets: { fileUrl: (path: string, own: boolean) => `${own ? '/own/' : '/shared/'}${path}` },
		assetCategoryOf: (file: Parameters<typeof assetCategoryOf>[0]) => assetCategoryOf(file, { categories, categoryOf }),
		assetCategoryName: (id: string, groupName?: string) => categoryName(id, categories, groupName)
	}) as ContentHost

const item = (id: string, name: string, group: string, words = ''): ContentItem => ({ id, name, group, kind: 'type', words })
/** A file of the editor's index, in a place */
const asset = (place: AssetPlace, path: string, kind: Asset['kind'], group?: string, groupName?: string): Asset => ({
	id: `${place}:${path}`,
	place,
	path,
	kind,
	size: 1,
	modified: 0,
	tags: [],
	...(group && { group, groupName })
})

describe('the Content drawer', () => {
	const items = [
		item('type:footman', 'Footman', 'Units', 'footman unit'),
		item('type:farm', 'Farm', 'Buildings', 'farm building'),
		item('doodad:trees/oak.glb', 'oak', 'Doodads', 'trees/oak.glb scenery')
	]

	it('finds by every word in a name, a group or the words of a thing, by group, and the favourites alone', () => {
		expect(filterContent(items, { words: 'foot' }).map((each) => each.id)).toEqual(['type:footman'])
		expect(filterContent(items, { words: 'trees scenery' }).map((each) => each.id)).toEqual(['doodad:trees/oak.glb'])
		expect(filterContent(items, { group: 'Buildings' }).map((each) => each.id)).toEqual(['type:farm'])
		expect(filterContent(items, { favourites: new Set(['type:farm']) }).map((each) => each.id)).toEqual(['type:farm'])
		expect(filterContent(items, {})).toHaveLength(3)
	})

	it('lists the project’s models, each put down as a doodad: the game’s own first; the map’s and the other files are the Assets panel’s', () => {
		const files = filesOf(editorOf(), [
			asset('project', 'models/trees/oak.glb', 'model'),
			asset('game', 'models/rocks/big.glb', 'model'),
			asset('project', 'textures/grass.png', 'texture'),
			asset('game', 'sounds/hit.mp3', 'sound'),
			asset('map', 'models/only-here.glb', 'model')
		])
		expect(files.map(({ id, group, tool, own }) => ({ id, group, tool, own }))).toEqual([
			{ id: 'file:models/rocks/big.glb', group: 'Rocks', tool: { kind: 'doodad', model: 'rocks/big.glb' }, own: true },
			{ id: 'file:models/trees/oak.glb', group: 'Trees', tool: { kind: 'doodad', model: 'trees/oak.glb' }, own: false }
		])
		expect(fileName('trees/oak.glb')).toBe('oak')
	})

	it('ranks what the words typed find: a name that is the words, then one that starts with them, then the rest', () => {
		const ranked = filterContent(
			[
				item('type:knight-captain', 'Knight captain', 'Heroes'),
				item('type:black-knight', 'Black knight', 'Units'),
				item('type:knight', 'Knight', 'Units')
			],
			{ words: 'knight' }
		)
		expect(ranked.map((each) => each.id)).toEqual(['type:knight', 'type:knight-captain', 'type:black-knight'])
	})

	it('shows each file in its category: the game’s, a folder’s, a group of @v12-engine/assets, or its kind’s for none', () => {
		const files = [
			asset('game', 'models/my-weapons/axe.glb', 'model'),
			asset('game', 'models/blades/sword.glb', 'model'),
			asset('package', 'models/rts/barracks.glb', 'model', 'rts', 'Fantasy RTS'),
			asset('project', 'models/lone.glb', 'model')
		]
		const swing = asset('game', 'sounds/swing.mp3', 'sound')
		const grass = asset('project', 'textures/grass.png', 'texture')
		// (the drawer lists the models; the sound and the texture are the Assets panel's, in the same categories)
		const groups = (client: ContentHost) => ({
			...Object.fromEntries(filesOf(client, files).map((each) => [each.file, each.group])),
			[swing.path]: categoryLabel(client, swing),
			[grass.path]: categoryLabel(client, grass)
		})
		expect(groups(editorOf())).toEqual({
			'models/my-weapons/axe.glb': 'My weapons',
			'models/blades/sword.glb': 'Blades',
			'sounds/swing.mp3': 'Sounds',
			'models/rts/barracks.glb': 'Fantasy RTS',
			'models/lone.glb': 'Models',
			'textures/grass.png': 'Textures'
		})
		// declared: the blades and the swing are weapons, with a name of the game's
		const declared = editorOf([{ id: 'my-weapons', name: 'Weapons of mine', files: ['models/blades/*', 'sounds/swing*'] }])
		expect(groups(declared)).toMatchObject({
			'models/my-weapons/axe.glb': 'Weapons of mine',
			'models/blades/sword.glb': 'Weapons of mine',
			'sounds/swing.mp3': 'Weapons of mine',
			'models/rts/barracks.glb': 'Fantasy RTS'
		})
		// the game's code says it before all
		const coded = editorOf([], (each) => (each.kind === 'model' ? 'props' : undefined))
		expect(groups(coded)).toMatchObject({ 'models/rts/barracks.glb': 'Props', 'sounds/swing.mp3': 'Sounds' })
	})

	it('keeps what was used last, latest first, a dozen of them', () => {
		let recent: string[] = []
		for (let n = 0; n < 15; n++) recent = usedNow(recent, `type:${n}`)
		recent = usedNow(recent, 'type:5')
		expect(recent[0]).toBe('type:5')
		expect(recent).toHaveLength(12)
		expect(new Set(recent).size).toBe(12)
	})

	it('starts as a grid of pictures of the usual size, with nothing kept', () => {
		expect(readContentPrefs('nothing-kept', pageStorage)).toEqual({ favourites: [], recent: [], size: CONTENT_SIZES.default, view: 'grid' })
	})
})

describe('the arrows over the drawer (EDF3)', () => {
	/** A group of 5 tiles on rows of 3, a heading's height, then a group of 2 */
	const box = (column: number, y: number) => ({ x: column * 100, y, width: 90, height: 90 })
	const tiles = [box(0, 0), box(1, 0), box(2, 0), box(0, 100), box(1, 100), box(0, 240), box(1, 240)]

	it('goes along the order sideways, row to row and stopping at the ends', () => {
		expect(nextTile(tiles, 0, 'ArrowRight')).toBe(1)
		expect(nextTile(tiles, 3, 'ArrowLeft')).toBe(2)
		expect(nextTile(tiles, 0, 'ArrowLeft')).toBe(0)
		expect(nextTile(tiles, 6, 'ArrowRight')).toBe(6)
	})

	it('goes to the same column of the row above or below, the next group’s too; the nearest where the row is shorter', () => {
		expect(nextTile(tiles, 1, 'ArrowDown')).toBe(4)
		expect(nextTile(tiles, 4, 'ArrowUp')).toBe(1)
		expect(nextTile(tiles, 3, 'ArrowDown')).toBe(5)
		expect(nextTile(tiles, 5, 'ArrowUp')).toBe(3)
		expect(nextTile(tiles, 2, 'ArrowDown')).toBe(4)
	})

	it('stays where there is nothing that way, or for any other key', () => {
		expect(nextTile(tiles, 0, 'ArrowUp')).toBe(0)
		expect(nextTile(tiles, 6, 'ArrowDown')).toBe(6)
		expect(nextTile(tiles, 1, 'Enter')).toBe(1)
		expect(nextTile([], 0, 'ArrowDown')).toBe(0)
	})
})
