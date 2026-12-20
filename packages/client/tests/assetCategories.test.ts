/**
 * The categories of asset files: the ways a file finds one (the game's code, a declared category's files, a group of
 * @v12-engine/assets, its folder), what one is called, and a file put in one or out of it as `assets.json` keeps them
 */
import { describe, expect, it } from 'vitest'
import {
	assetCategoryOf,
	categoryId,
	categoryName,
	declaredCategories,
	folderCategory,
	matchesFiles,
	mergeCategories,
	withFileIn
} from '#client/client/assetCategories'

describe('a category of asset files', () => {
	it('is found the first way that says one: code, declared files, its group, its folder', () => {
		const axe = { path: 'models/my-weapons/axe.glb', kind: 'model' as const }
		const knight = { path: 'models/units/knight.glb', kind: 'model' as const, group: 'characters' }
		expect(assetCategoryOf(axe)).toBe('my-weapons')
		expect(assetCategoryOf(knight)).toBe('characters')
		expect(assetCategoryOf({ path: 'models/lone.glb', kind: 'model' })).toBeUndefined()
		expect(assetCategoryOf({ path: 'sounds/swing_1.mp3', kind: 'sound' })).toBeUndefined()
		const categories = [{ id: 'heroes', files: ['models/units/**'] }]
		expect(assetCategoryOf(knight, { categories })).toBe('heroes')
		expect(assetCategoryOf(axe, { categories, categoryOf: (file) => (file.path.includes('axe') ? 'axes' : undefined) })).toBe('axes')
		expect(assetCategoryOf(knight, { categories, categoryOf: () => undefined })).toBe('heroes')
	})

	it('reads patterns as the assets package does: * within a folder, ** across them', () => {
		expect(matchesFiles(['models/blades/*'], 'models/blades/sword.glb')).toBe(true)
		expect(matchesFiles(['models/blades/*'], 'models/blades/old/sword.glb')).toBe(false)
		expect(matchesFiles(['models/**'], 'models/blades/old/sword.glb')).toBe(true)
		expect(matchesFiles(['sounds/swing_*.mp3'], 'sounds/swing_2.mp3')).toBe(true)
		expect(matchesFiles(['models/a.glb'], 'models/aXglb')).toBe(false)
	})

	it('is a folder in a kind’s folder, not a sound’s', () => {
		expect(folderCategory('models/trees/oak.glb')).toBe('trees')
		expect(folderCategory('textures/ground/grass.png')).toBe('ground')
		expect(folderCategory('models/oak.glb')).toBeUndefined()
		expect(folderCategory('sounds/music/theme.mp3')).toBeUndefined()
	})

	it('is called as declared, as its group is, or its id in words; and its id is made from a name', () => {
		expect(categoryName('my-weapons')).toBe('My weapons')
		expect(categoryName('rts', [], 'Fantasy RTS')).toBe('Fantasy RTS')
		expect(categoryName('rts', [{ id: 'rts', name: 'Buildings' }], 'Fantasy RTS')).toBe('Buildings')
		expect(categoryId('My Weapons!')).toBe('my-weapons')
		expect(categoryId('  ')).toBe('')
	})

	it('takes a file in, and lets it go from the one it was in, as assets.json keeps them', () => {
		const record = { blades: { name: 'Blades', files: ['models/sword.glb', 'models/knife.glb'] } }
		const moved = withFileIn(record, 'models/sword.glb', 'my-weapons', 'My weapons')
		expect(moved).toEqual({
			blades: { name: 'Blades', files: ['models/knife.glb'] },
			'my-weapons': { name: 'My weapons', files: ['models/sword.glb'] }
		})
		expect(withFileIn(moved, 'models/knife.glb', undefined)).toEqual({ blades: { name: 'Blades' }, 'my-weapons': moved['my-weapons'] })
		// the record given is not changed
		expect(record.blades.files).toHaveLength(2)
	})

	it('of the code and of assets.json are one list: the first says what it is called, the later add files', () => {
		const merged = mergeCategories(
			[{ id: 'props', name: 'Props', files: ['models/props/*'] }],
			declaredCategories({ props: { name: 'Other', files: ['models/crate.glb'] }, 'Bad id': {} })
		)
		expect(merged).toEqual([{ id: 'props', name: 'Props', files: ['models/props/*', 'models/crate.glb'] }])
	})
})
