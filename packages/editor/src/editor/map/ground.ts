import { type CellRect, clamp, generateTerrain, heightsFromPixels, type MapResizer, type MapSides, resizeMap, Rng, type Vec2 } from '@v12-engine/engine'
import { mapLooksResizer } from '@v12-engine/client/common'
import { editorDataOf } from './editorData'
import type { MapDocument } from './document'
import type { GenerateOptions } from './types'

/**
 * The ground as a whole: the size of the map, the part of it play happens in, heightmaps, new land, and what is under a place
 *
 * @beta
 */
export class GroundArea {
	constructor(
		/** The map document the area works on */
		readonly doc: MapDocument) {}

	// ---- size, bounds, heightmaps, generating

	/**
	 * Grows or cuts the map on any side (`MapSides`, cells, less than 0 cuts): what is on it moves along, what is no
	 * longer on it is gone. One step of the history
	 */
	resize(sides: MapSides, name?: string): void {
		const next = resizeMap(this.doc.map, sides, [mapLooksResizer, editorResizer])
		const grows = sides.left + sides.right + sides.top + sides.bottom >= 0
		this.doc.run(name ?? (grows ? 'Grow the map' : 'Cut the map'), () => {
			this.doc.history.whole()
			for (const key of Object.keys(this.doc.map)) delete (this.doc.map as unknown as Record<string, unknown>)[key]
			Object.assign(this.doc.map, next)
			this.doc.wholeChanged()
		})
	}

	/**
	 * Moves everything of the map over by whole cells, its size kept (EQ17): the ground, cliffs, water and paint, what
	 * is on it, the bounds, the starts, as a grow on one side and a cut on the other (`resize`) does. What goes past an
	 * edge is gone; the ground at the other goes on as it was at the edge there. One step of the history
	 */
	offset(by: Vec2): void {
		const x = Math.round(by.x)
		const z = Math.round(by.z)
		if (!x && !z) return
		if (Math.abs(x) >= this.doc.map.width || Math.abs(z) >= this.doc.map.depth) throw new Error('That moves everything off the map')
		this.resize({ left: x, right: -x, top: z, bottom: -z }, `Offset the map by ${x}, ${z}`)
	}

	/** Sets the part of the map play happens in (`GameMap.bounds`), or makes it all of it */
	setBounds(bounds: CellRect | undefined): void {
		const { width, depth } = this.doc.map
		this.doc.run(bounds ? 'Set the bounds of play' : 'Play on all of the map', () => {
			this.doc.history.field('bounds')
			if (bounds) {
				const x = clamp(Math.round(bounds.x), 0, width - 1)
				const z = clamp(Math.round(bounds.z), 0, depth - 1)
				this.doc.map.bounds = {
					x,
					z,
					width: clamp(Math.round(bounds.width), 1, width - x),
					depth: clamp(Math.round(bounds.depth), 1, depth - z)
				}
			} else delete this.doc.map.bounds
			this.doc.terrain.bounds = this.doc.map.bounds && { ...this.doc.map.bounds }
			this.doc.changed()
		})
	}

	/** Reads a heightmap into the ground: the pixels of a picture (RGBA), dark at `low` and light at `high` */
	readHeightmap(pixels: ArrayLike<number>, width: number, height: number, low: number, high: number): void {
		this.doc.run('Read a heightmap', () => {
			this.doc.history.layer('ground')
			this.doc.map.ground.set(heightsFromPixels(pixels, width, height, this.doc.map, low, high))
			this.doc.groundChanged()
		})
	}

	/**
	 * Makes new land to edit from (`generateTerrain`): rolling hills, and plateaus with a ramp each towards the middle.
	 * The ground, cliffs and ramps are new; the water, paint and everything on the map stay
	 */
	generate(options: GenerateOptions): void {
		const { width, depth, cliffHeight } = this.doc.map
		const rng = new Rng(options.seed)
		const middle = { x: width / 2, z: depth / 2 }
		const plateaus = Array.from({ length: options.plateaus ?? 0 }, () => {
			const radius = Math.min(width, depth) * (0.08 + rng.next() * 0.07)
			const x = radius + 4 + rng.next() * (width - 2 * radius - 8)
			const z = radius + 4 + rng.next() * (depth - 2 * radius - 8)
			return { x, z, radius, ramps: [{ towards: middle }] }
		})
		const terms = { width, depth, seed: options.seed, hillHeight: options.hillHeight ?? 2.5, hillScale: options.hillScale ?? 28, cliffHeight }
		// the hills alone are the ground; the plateaus are the levels on it
		const hills = generateTerrain(terms)
		const raised = generateTerrain({ ...terms, plateaus })
		this.doc.run('Make new land', () => {
			this.doc.history.layer('ground')
			this.doc.history.layer('levels')
			this.doc.history.layer('ramps')
			this.doc.map.ground.set(hills.heights)
			this.doc.map.levels.set(raised.levels)
			// where the plateaus' slopes are part way between two levels, the cell is a ramp
			const row = width + 1
			for (let cz = 0; cz < depth; cz++) {
				for (let cx = 0; cx < width; cx++) {
					let rise = 0
					for (const corner of [cz * row + cx, cz * row + cx + 1, (cz + 1) * row + cx, (cz + 1) * row + cx + 1])
						rise += (raised.heights[corner] - hills.heights[corner]) / 4
					const steps = rise / cliffHeight
					this.doc.map.ramps[cz * width + cx] = Math.abs(steps - Math.round(steps)) > 0.08 ? 1 : 0
				}
			}
			this.doc.groundChanged()
		})
	}

	/** The cell index (row by width, then column) of the point `x`, `z`, clamped to the map */
	cellAt(x: number, z: number): number {
		const { width, depth } = this.doc.map
		return clamp(Math.floor(z), 0, depth - 1) * width + clamp(Math.floor(x), 0, width - 1)
	}

	/** Height of the land at a point, before cliffs and water */
	groundAt(x: number, z: number): number {
		const { map } = this.doc
		const ix = clamp(Math.round(x), 0, map.width)
		const iz = clamp(Math.round(z), 0, map.depth)
		return map.ground[iz * (map.width + 1) + ix]
	}

	/** Paints every cell of one tile with another, all over the map: one step of the history. Returns how many */
	replaceTile(from: number, to: number): number {
		const { map } = this.doc
		if (from === to) return 0
		let count = 0
		this.doc.run('Replace a paint', () => {
			this.doc.history.layer('tiles')
			for (let c = 0; c < map.tiles.length; c++) {
				if (map.tiles[c] !== from) continue
				map.tiles[c] = to
				count++
			}
			if (count) this.doc.groundChanged()
		})
		return count
	}
}

/**
 * The editor's own of a map moved along as it is grown or cut (`resizeMap`): the views kept on the keys, kept on the
 * map, and where the ground each placed prefab wrote is, forgotten once none of it is on the map
 */
export const editorResizer: MapResizer = (map, resize) => {
	if (!map.editor) return
	const data = editorDataOf(map)
	const views = data.views && Object.fromEntries(Object.entries(data.views).map(([key, view]) => [key, resize.inside(resize.moved(view))]))
	const prefabs = data.prefabs?.map((instance) => {
		if (!instance.ground) return instance
		// moved whole: what it wrote is read by its place in the rect, and an update writes only where the map has it
		const { rect } = instance.ground
		const x = rect.x + resize.sides.left
		const z = rect.z + resize.sides.top
		if (x >= resize.width || z >= resize.depth || x + rect.width <= 0 || z + rect.depth <= 0) {
			const { ground: _, ...rest } = instance
			return rest
		}
		return { ...instance, ground: { ...instance.ground, rect: { ...rect, x, z } } }
	})
	map.editor = { ...map.editor, ...(views && { views }), ...(prefabs && { prefabs }) }
}
