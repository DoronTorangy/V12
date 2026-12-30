import { footprintCell, footprintOf, type GameMap, mapTerrain, type Registry, type Terrain } from '@v12-engine/engine'
import { crc32 } from './crc32'
import { cellColor, type GroundColoring, type TileLook, tileColors, layMapTiles } from './groundColors'
import type { WaterLook } from '#client/client/maps/looks'
import type { Rgb } from '#client/client/render/kit'

/**
 * A picture as its pixels: RGBA, row by row from the top. The map's far side (its largest z, north, where the camera
 * looks at rest) is at the top, as the game's minimap has it: z = 0 is the bottom row
 */
export interface MapPixels {
	width: number
	height: number
	pixels: Uint8Array
}

/** What is drawn over the ground in a picture of a map */
export interface PictureOptions {
	/** Pixels a cell across. 1 when left out */
	scale?: number
	/** The looks of the game's tiles (`GameView.ground.tiles`) */
	tiles?: Readonly<Record<string, TileLook>>
	/** The colours of its unpainted ground (`GameView.ground.colors`) */
	groundColors?: GroundColoring
	/** The room buildings and mines take, the starts, the regions and the paths. All of them when left out */
	footprints?: boolean
	starts?: boolean
	regions?: boolean
	paths?: boolean
	/** Scenery (`MapDoodad`), as a dot of dark green each, as big as what it blocks: none when left out */
	doodads?: boolean
}

/** Draws on the pixels of a picture */
class Canvas {
	constructor(readonly picture: MapPixels) {}

	/**
	 * Sets a pixel, as much of the colour as `alpha` over what is there. `y` is the map's z in pixels: the picture has
	 * z = 0 at its bottom, as the game's minimap does
	 */
	dot(x: number, y: number, color: Readonly<Rgb>, alpha = 1): void {
		const { width, height, pixels } = this.picture
		x = Math.round(x)
		y = height - 1 - Math.round(y)
		if (x < 0 || y < 0 || x >= width || y >= height) return
		const i = (y * width + x) * 4
		for (let c = 0; c < 3; c++) pixels[i + c] = Math.round(pixels[i + c] * (1 - alpha) + color[c] * 255 * alpha)
		pixels[i + 3] = 255
	}

	line(x0: number, y0: number, x1: number, y1: number, color: Readonly<Rgb>, alpha = 1): void {
		const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
		for (let s = 0; s <= steps; s++) this.dot(x0 + ((x1 - x0) * s) / steps, y0 + ((y1 - y0) * s) / steps, color, alpha)
	}

	box(x: number, y: number, width: number, height: number, color: Readonly<Rgb>, fill = false, alpha = 1): void {
		if (fill) {
			for (let dy = 0; dy < height; dy++) for (let dx = 0; dx < width; dx++) this.dot(x + dx, y + dy, color, alpha)
			return
		}
		this.line(x, y, x + width - 1, y, color, alpha)
		this.line(x, y + height - 1, x + width - 1, y + height - 1, color, alpha)
		this.line(x, y, x, y + height - 1, color, alpha)
		this.line(x + width - 1, y, x + width - 1, y + height - 1, color, alpha)
	}

	circle(x: number, y: number, radius: number, color: Readonly<Rgb>, alpha = 1): void {
		const steps = Math.max(Math.ceil(radius * 8), 12)
		for (let s = 0; s < steps; s++) {
			const a = (s / steps) * Math.PI * 2
			const b = ((s + 1) / steps) * Math.PI * 2
			this.line(x + Math.cos(a) * radius, y + Math.sin(a) * radius, x + Math.cos(b) * radius, y + Math.sin(b) * radius, color, alpha)
		}
	}
}

/** What the ground of a picture is drawn with: the colour of each tile, the unpainted ground's, the water's */
export interface GroundPictureOptions {
	/** Pixels a cell across: 1 when left out */
	resolution?: number
	/**
	 * Lit from the top left by the slope where each pixel is, so that hills read as hills, the ground's height sampled at
	 * each pixel (the minimap's); flat, a colour a cell, when left out (the lists' pictures)
	 */
	relief?: boolean
	/** Only this part of the map, in cells, with the far side of the part at the top: all of it when left out */
	area?: { x: number; z: number; width: number; depth: number }
	ground?: GroundColoring
	water?: WaterLook
}

/**
 * The ground of a map as pixels, `resolution` a cell: each the colour of its cell (`cellColor`), with relief where
 * asked. The far side of the map (its largest z) at the top. What the minimap and every picture of a map draw their
 * ground with
 *
 * @beta
 */
export function groundPicture(terrain: Terrain, colors: ReturnType<typeof tileColors>, options: GroundPictureOptions = {}): MapPixels {
	const resolution = Math.max(1, Math.round(options.resolution ?? 1))
	const area = options.area ?? { x: 0, z: 0, width: terrain.width, depth: terrain.depth }
	const columns = area.width * resolution
	const rows = area.depth * resolution
	const pixels = new Uint8Array(columns * rows * 4)
	const step = 1 / resolution
	const look = { ground: options.ground, water: options.water }
	for (let row = 0; row < rows; row++) {
		const z = area.z + Math.floor(row / resolution)
		const cz = options.relief ? area.z + (row + 0.5) * step : z + 0.5
		for (let column = 0; column < columns; column++) {
			const x = area.x + Math.floor(column / resolution)
			const cx = options.relief ? area.x + (column + 0.5) * step : x + 0.5
			const color = cellColor(terrain, x, z, terrain.heightAt(cx, cz), colors, look)
			// light from the top left, so hills read as hills
			const shade = options.relief
				? Math.min(Math.max(1 - (terrain.heightAt(cx + 1, cz - 1) - terrain.heightAt(cx - 1, cz + 1)) * 0.12, 0.55), 1.4)
				: 1
			// the top of the picture is the far side of the world
			const i = ((rows - 1 - row) * columns + column) * 4
			pixels[i] = Math.min(Math.round(color[0] * shade * 255), 255)
			pixels[i + 1] = Math.min(Math.round(color[1] * shade * 255), 255)
			pixels[i + 2] = Math.min(Math.round(color[2] * shade * 255), 255)
			pixels[i + 3] = 255
		}
	}
	return { width: columns, height: rows, pixels }
}

const WHITE: Readonly<Rgb> = [1, 1, 1]
const PATH: Readonly<Rgb> = [1, 0.85, 0.35]
const TREE: Readonly<Rgb> = [0.1, 0.27, 0.1]
const MINE: Readonly<Rgb> = [0.9, 0.72, 0.2]

/**
 * A map seen from above, as pixels: its ground as the minimap colours it (`cellColor`), and over it the room buildings
 * and mines take, the starts in their players' colours, the regions and the paths. No engine running and no browser:
 * it runs in Node and in the tests, for `npm run map picture` and for the pictures of maps in lists
 *
 * @beta
 */
export function mapPicture(map: GameMap, registry: Registry, options: PictureOptions = {}): MapPixels {
	const scale = Math.max(1, Math.round(options.scale ?? 1))
	const terrain = mapTerrain(map)
	const colors = tileColors(registry, layMapTiles(options.tiles, map.environment), map.tileset)
	const picture = groundPicture(terrain, colors, { resolution: scale, ground: options.groundColors, water: map.environment?.water })
	const canvas = new Canvas(picture)
	if (options.paths !== false) {
		for (const path of map.paths) {
			for (let i = 1; i < path.points.length; i++) {
				const a = path.points[i - 1]
				const b = path.points[i]
				canvas.line(a.x * scale, a.z * scale, b.x * scale, b.z * scale, PATH)
			}
		}
	}
	if (options.regions !== false) {
		for (const region of map.regions) {
			const { shape } = region
			const color = region.color ?? WHITE
			if (shape.kind === 'circle') canvas.circle(shape.x * scale, shape.z * scale, shape.radius * scale, color, 0.85)
			else if (shape.kind === 'polygon')
				shape.points.forEach((a, i) => {
					const b = shape.points[(i + 1) % shape.points.length]
					canvas.line((shape.x + a.x) * scale, (shape.z + a.z) * scale, (shape.x + b.x) * scale, (shape.z + b.z) * scale, color, 0.85)
				})
			else
				canvas.box(
					(shape.x - shape.width / 2) * scale,
					(shape.z - shape.depth / 2) * scale,
					shape.width * scale,
					shape.depth * scale,
					color,
					false,
					0.85
				)
		}
	}
	if (options.doodads) {
		for (const doodad of map.doodads) {
			const size = Math.max(1, (doodad.radius ?? 0.5) * scale)
			canvas.box(doodad.x * scale - size / 2, doodad.z * scale - size / 2, size, size, TREE, true, 0.8)
		}
	}
	if (options.footprints !== false) {
		for (const object of map.objects) {
			if (!registry.units.has(object.type)) continue
			const def = registry.unit(object.type)
			if (def.kind === 'unit') continue
			const { w, d } = footprintOf(def)
			const corner = footprintCell(object.x, object.z, w, d)
			const owner = map.players.find((player) => player.id === object.owner)
			// a player's in their colour; what belongs to nobody as what it is: a tree green, a mine gold
			const color = owner?.color ?? (def.kind === 'resource' ? (w < 2 ? TREE : MINE) : WHITE)
			canvas.box(corner.x * scale, corner.z * scale, w * scale, d * scale, color, true, w < 2 ? 0.85 : 0.7)
			if (w >= 2) canvas.box(corner.x * scale, corner.z * scale, w * scale, d * scale, WHITE, false, 0.8)
		}
	}
	if (options.starts !== false) {
		for (const player of map.players) {
			if (!player.start) continue
			const size = Math.max(3, scale * 2)
			canvas.box(player.start.x * scale - size, player.start.z * scale - size, size * 2, size * 2, player.color, true)
			canvas.box(player.start.x * scale - size, player.start.z * scale - size, size * 2, size * 2, WHITE)
		}
	}
	return picture
}

/**
 * Two maps of the same size, as a picture of the second with what changed marked: the ground that is different, in
 * magenta, and what was put down or taken away, in green and red. For a map changed in a pull request
 *
 * @beta
 */
export function mapDiffPicture(before: GameMap, after: GameMap, registry: Registry, options: PictureOptions = {}): MapPixels {
	if (before.width !== after.width || before.depth !== after.depth)
		throw new Error(`The maps are of different sizes: ${before.width} × ${before.depth}, ${after.width} × ${after.depth}`)
	const scale = Math.max(1, Math.round(options.scale ?? 1))
	const picture = mapPicture(after, registry, options)
	const canvas = new Canvas(picture)
	const { width, depth } = after
	for (let cz = 0; cz < depth; cz++) {
		for (let cx = 0; cx < width; cx++) {
			const c = cz * width + cx
			const corners = [cz * (width + 1) + cx, cz * (width + 1) + cx + 1, (cz + 1) * (width + 1) + cx, (cz + 1) * (width + 1) + cx + 1]
			const changed =
				before.levels[c] !== after.levels[c] ||
				before.ramps[c] !== after.ramps[c] ||
				before.water[c] !== after.water[c] ||
				before.tiles[c] !== after.tiles[c] ||
				corners.some((v) => Math.abs(before.ground[v] - after.ground[v]) > 1e-3)
			if (changed) canvas.box(cx * scale, cz * scale, scale, scale, [1, 0, 1], true, 0.45)
		}
	}
	const key = (object: { type: string; owner: number; x: number; z: number }) => `${object.type}:${object.owner}:${object.x}:${object.z}`
	const was = new Set(before.objects.map(key))
	const is = new Set(after.objects.map(key))
	const mark = (object: { x: number; z: number }, color: Readonly<Rgb>) =>
		canvas.circle(object.x * scale, object.z * scale, Math.max(2, scale * 1.2), color)
	for (const object of after.objects) if (!was.has(key(object))) mark(object, [0.2, 1, 0.3])
	for (const object of before.objects) if (!is.has(key(object))) mark(object, [1, 0.2, 0.2])
	return picture
}

/** The Adler-32 of bytes, which a zlib stream ends with */
function adler32(data: Uint8Array): number {
	let a = 1
	let b = 0
	for (let i = 0; i < data.length; i++) {
		a = (a + data[i]) % 65521
		b = (b + a) % 65521
	}
	return ((b << 16) | a) >>> 0
}

/** Bytes as a zlib stream of stored blocks: no compression, nothing but our own code */
export function storedZlib(data: Uint8Array): Uint8Array {
	const blocks = Math.max(1, Math.ceil(data.length / 65535))
	const out = new Uint8Array(2 + data.length + blocks * 5 + 4)
	out[0] = 0x78
	out[1] = 0x01
	let at = 2
	for (let i = 0; i < blocks; i++) {
		const part = data.subarray(i * 65535, Math.min((i + 1) * 65535, data.length))
		out[at++] = i === blocks - 1 ? 1 : 0
		out[at++] = part.length & 0xff
		out[at++] = part.length >> 8
		out[at++] = ~part.length & 0xff
		out[at++] = (~part.length >> 8) & 0xff
		out.set(part, at)
		at += part.length
	}
	new DataView(out.buffer).setUint32(at, adler32(data))
	return out
}

/**
 * A picture as a PNG file. `deflate` makes the zlib stream of its rows: stored blocks of our own when left out, or a
 * compressing one where there is one (`zlib.deflateSync` in Node), for a smaller file
 *
 * @beta
 */
export function encodePng(picture: MapPixels, deflate: (data: Uint8Array) => Uint8Array = storedZlib): Uint8Array {
	const { width, height, pixels } = picture
	// every row starts with how it is filtered: not at all
	const raw = new Uint8Array(height * (width * 4 + 1))
	for (let y = 0; y < height; y++) raw.set(pixels.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1)
	const chunk = (type: string, data: Uint8Array) => {
		const out = new Uint8Array(12 + data.length)
		const view = new DataView(out.buffer)
		view.setUint32(0, data.length)
		for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
		out.set(data, 8)
		view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
		return out
	}
	const header = new Uint8Array(13)
	const view = new DataView(header.buffer)
	view.setUint32(0, width)
	view.setUint32(4, height)
	// 8 bits a channel, RGBA, deflate, no filter but per row, not interlaced
	header.set([8, 6, 0, 0, 0], 8)
	const parts = [
		new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk('IHDR', header),
		chunk('IDAT', deflate(raw)),
		chunk('IEND', new Uint8Array())
	]
	const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
	let at = 0
	for (const part of parts) {
		out.set(part, at)
		at += part.length
	}
	return out
}
