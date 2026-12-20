/**
 * A look of grass and bushes read by its groups (`foliageLookParts`): what is said the old way means what it meant;
 * looks laid over each other (`layFoliageLook`: code, the game's file, the map), styles and all, as today's are; a
 * style's look over its layer's
 */
import { describe, expect, it } from 'vitest'
import {
	type CellLayerViewFactories,
	foliage,
	foliageDraw,
	type FoliageLook,
	foliageLookOf,
	foliageLookParts,
	foliageStyleLook,
	layerWithEntry,
	layFoliageLook,
	type MapBushes
} from '@v12-engine/client'

/** The look of the `foliage` part of a layer as it is laid (`layerWithEntry`) */
const laidPart = (look: CellLayerViewFactories) => {
	const [part] = typeof look === 'function' ? [look] : look
	return foliageLookOf(part)!
}

/**
 * Looks laid over each other as they were before the groups, field by field and `shake` field by field (what
 * `layerWithEntry` and the editor's Look section did each by hand): what the one merge is held to for today's fields
 */
function laidBefore(under: FoliageLook, entry: FoliageLook | false | undefined): FoliageLook {
	if (entry === undefined) return under
	if (entry === false) return {}
	const shake =
		entry.shake === undefined || under.shake === undefined || entry.shake === false || under.shake === false
			? (entry.shake ?? under.shake)
			: { ...under.shake, ...entry.shake }
	return { ...under, ...entry, ...(shake !== undefined && { shake }) }
}

describe('a look by its groups', () => {
	it('moves each field said the old way to the group it is of, and leaves the rest', () => {
		const old: FoliageLook = {
			color: [0.2, 0.4, 0.1],
			tip: [0.5, 0.7, 0.3],
			height: 1.4,
			density: 4,
			size: [0.7, 1.3],
			tilt: 9,
			sway: 0.5,
			shake: { strength: 2, radius: 3, who: 'friends' },
			far: { from: 30, to: 60 },
			seeThrough: false,
			sound: false
		}
		expect(foliageLookParts(old)).toEqual({
			height: 1.4,
			density: 4,
			seeThrough: false,
			sound: false,
			colors: { foot: [0.2, 0.4, 0.1], tip: [0.5, 0.7, 0.3] },
			sizes: { each: [0.7, 1.3] },
			rotation: { lean: 9 },
			wind: { sway: 0.5 },
			walked: { bend: 2, radius: 3, who: 'friends' },
			levels: { mid: 30, far: 60, farKeeps: undefined }
		})
		expect(foliageLookParts({ shake: false }).walked).toBe(false)
		expect(foliageLookParts({})).toEqual({})
	})

	it('has the new place win where one look says both, and reads its styles the same way', () => {
		const look: FoliageLook = {
			color: [0, 0, 0],
			colors: { foot: [1, 1, 1], vary: 0.2 },
			sway: 2,
			wind: { stiffness: 0.9 },
			shake: { strength: 2, settle: 3 },
			walked: { bend: 0.5, flatten: 1 },
			styles: { 2: { tip: [1, 0, 0], shake: false }, 3: false }
		}
		expect(foliageLookParts(look)).toEqual({
			colors: { foot: [1, 1, 1], vary: 0.2 },
			wind: { sway: 2, stiffness: 0.9 },
			walked: { bend: 0.5, settle: 3, flatten: 1 },
			styles: { 2: { colors: { tip: [1, 0, 0] }, walked: false }, 3: false }
		})
		// turned off the new way stays off
		expect(foliageLookParts({ shake: { strength: 2 }, walked: false }).walked).toBe(false)
	})

	it('draws models where it names any, unless it says', () => {
		expect(foliageDraw({})).toBe('grass')
		expect(foliageDraw({ models: [{ src: 'forest/bush.glb' }] })).toBe('models')
		expect(foliageDraw({ models: [{ src: 'forest/bush.glb' }], draw: 'grass' })).toBe('grass')
	})
})

describe('looks laid over each other', () => {
	const code: FoliageLook = {
		color: [0.2, 0.4, 0.1],
		tip: [0.5, 0.7, 0.3],
		height: 1.3,
		shake: { strength: 1, radius: 2 },
		far: { from: 20, to: 40, keep: 0.5 }
	}
	const file: MapBushes = { tip: [0.9, 0.8, 0.2], shake: { radius: 3 }, far: { from: 30, to: 50 } }
	const map: MapBushes = { height: 2, shake: false }

	it('are today’s looks laid as they always were: field by field, the shake field by field, the map’s over the file’s over the code’s', () => {
		expect(layFoliageLook(code, file)).toEqual({
			colors: { foot: [0.2, 0.4, 0.1], tip: [0.9, 0.8, 0.2] },
			height: 1.3,
			walked: { bend: 1, radius: 3 },
			levels: { mid: 30, far: 50, farKeeps: undefined }
		})
		// the same as the looks were laid before the groups, read by their groups; and what a layer's part is laid with
		expect(layFoliageLook(code, file)).toEqual(foliageLookParts(laidBefore(code, file)))
		expect(layFoliageLook(code, file, map)).toEqual(foliageLookParts(laidBefore(laidBefore(code, file), map)))
		const withFile = layerWithEntry(foliage(code), file)
		expect(laidPart(withFile)).toEqual(layFoliageLook(code, file))
		expect(laidPart(layerWithEntry(withFile, map))).toEqual(layFoliageLook(code, file, map))
		expect(layFoliageLook(code, file, map)).toMatchObject({ height: 2, walked: false })
	})

	it('are, for every mix of today’s fields, what they were before the groups', () => {
		const fields: FoliageLook[] = [
			{},
			{ color: [0.1, 0.2, 0.3] },
			{ tip: [0.4, 0.5, 0.6], height: 2 },
			{ size: [0.5, 1.5], density: 4, tilt: 3 },
			{ sway: 0.2, seeThrough: false, sound: false },
			{ shake: { strength: 2, who: 'friends' } },
			{ shake: { radius: 4, settle: 2 } },
			{ shake: false, volume: 0.3, leaves: 'leaves' },
			{ far: { from: 10, to: 20, keep: 0.4 } },
			{ far: { from: 30, to: 50 }, models: [{ src: 'forest/bush.glb' }] }
		]
		for (const code of fields)
			for (const file of [...fields, false as const, undefined])
				for (const map of [fields[3], fields[5], fields[7], false as const, undefined]) {
					const before = laidBefore(laidBefore(code, file), map)
					const laid = layFoliageLook(code, file, map)
					// (`false` said nothing is drawn: none, where before it was a look with nothing in it)
					if (map === false || (file === false && map === undefined)) expect(laid).toBe(false)
					else expect(laid).toEqual(foliageLookParts(before))
				}
	})

	it('take a look said the old way over one said the new way, and the other way about', () => {
		expect(layFoliageLook({ colors: { foot: [1, 1, 1], vary: 0.3 } }, { color: [0, 0, 0] })).toEqual({ colors: { foot: [0, 0, 0], vary: 0.3 } })
		expect(layFoliageLook({ sway: 2 }, { wind: { sway: 0.5, waves: 0 } })).toEqual({ wind: { sway: 0.5, waves: 0 } })
	})

	it('lay a style over the style of the same value, and start from nothing over a false', () => {
		const laid = layFoliageLook(
			{ density: 3, styles: { 2: { height: 2, colors: { foot: [0, 1, 0] } }, 3: { density: 1 }, 4: false } },
			{ styles: { 2: { colors: { tip: [1, 1, 0] } }, 3: false, 4: { height: 1 }, 5: { draw: 'models', models: [{ src: 'forest/bush.glb' }] } } }
		)
		expect(laid).toEqual({
			density: 3,
			styles: {
				2: { height: 2, colors: { foot: [0, 1, 0], tip: [1, 1, 0] } },
				3: false,
				4: { height: 1 },
				5: { draw: 'models', models: [{ src: 'forest/bush.glb' }] }
			}
		})
		expect(layFoliageLook({ density: 3 }, false)).toBe(false)
		expect(layFoliageLook({ density: 3 }, false, { height: 2 })).toEqual({ height: 2 })
		expect(layFoliageLook(undefined, undefined)).toBeUndefined()
	})

	it('give a style the layer’s look under its own', () => {
		const look = layFoliageLook({
			density: 3,
			colors: { foot: [0, 1, 0], vary: 0.1 },
			styles: { 2: { height: 2, colors: { foot: [1, 0, 0] } }, 3: false }
		})
		if (!look) throw new Error('a look')
		expect(foliageStyleLook(look, 1)).toEqual({ density: 3, colors: { foot: [0, 1, 0], vary: 0.1 } })
		expect(foliageStyleLook(look, 2)).toEqual({ density: 3, height: 2, colors: { foot: [1, 0, 0], vary: 0.1 } })
		expect(foliageStyleLook(look, 3)).toBe(false)
	})
})
