/**
 * The pictures the effects draw with, as the layers of one texture: a layer a picture, a layer a frame of a
 * flipbook. Every particle of every system is then one draw, whatever it is drawn with: a particle says its layer.
 *
 * A name is one of the pictures made in the page (madeTextures.ts) or a file under `textures/` of the game's or the
 * shared art; a file that is not there is drawn with its fallback (a made picture, in every frame's layer), or as
 * white squares where it has none, as the client's. A layer is given at once and its pixels come when they are
 * loaded: until then it is clear, and nothing is drawn of what uses it.
 *
 * **A flipbook's frames as the client drew them.** Babylon's sheet reads a frame's row from the texture's first row
 * of texels and its lines downward from there (`particles.vertex.js`), which is right for a picture loaded as it
 * is; the client loads its pictures turned over (`invertY`), so a flipbook's frames were counted from the picture's
 * bottom row and each drawn upside down. Kept here (`SHEET_AS_CLIENT`), to be the same picture: the flames of
 * `fx/flame.png` point down in the game today. One painted since says so (`Flipbook.upright`) and is read as a page is.
 */
import type { DataTexture, Renderer } from '@v12-engine/render'
import type { Flipbook } from '#client/client/fx/types'
import { clientLog } from '#client/client/log'
import { drawMade, isMade, type MadeTexture, madeSize } from './madeTextures'

/** A flipbook's frames from the picture's bottom row, each upside down: what the client draws today */
export const SHEET_AS_CLIENT = true

export interface SheetOptions {
	/** The address of a picture of the game's by its path under `textures/` */
	url(path: string): string
	/** A layer's side in pixels (256) */
	size?: number
	/** How many layers there are at most (64): pictures and frames past them are drawn as dots, and it is said */
	layers?: number
}

export interface FxSheets {
	readonly texture: DataTexture
	readonly size: number
	/** How many layers are taken */
	readonly used: number
	/** The layers of a picture: its first, and how many frames it has (1 for one picture) */
	layers(name: string, flipbook?: Flipbook, fallback?: string): { first: number; frames: number }
	/** A picture of the caller's own drawing, by a name of its own: its layer. Drawn once, into a canvas of the layer's size */
	drawn(key: string, draw: (context: OffscreenCanvasRenderingContext2D, size: number) => void): number
	/** Settles when every picture asked for so far is on the card */
	ready(): Promise<void>
	dispose(): void
}

export async function createSheets(renderer: Renderer, options: SheetOptions): Promise<FxSheets> {
	const size = options.size ?? 256
	const most = options.layers ?? 64
	const texture = await renderer.texture({ label: 'fx sheets', width: size, height: size, format: 'rgba8unorm', layers: most, mips: true })
	const device = renderer.card.device
	const card = renderer.card.texture(texture)
	const work = new OffscreenCanvas(size, size)
	const context = work.getContext('2d', { willReadFrequently: false })!
	const known = new Map<string, { first: number; frames: number }>()
	const pending = new Set<Promise<void>>()
	let used = 0
	let full = false

	/** What is on the work canvas into a layer, and the layer's mips */
	const put = (layer: number) => {
		device.queue.copyExternalImageToTexture(
			{ source: work },
			{ texture: card, origin: { x: 0, y: 0, z: layer }, premultipliedAlpha: false },
			{ width: size, height: size }
		)
		texture.mips(layer)
	}
	const made = (name: MadeTexture, layer: number) => {
		const side = madeSize(name)
		const canvas = new OffscreenCanvas(side, side)
		drawMade(name, canvas.getContext('2d')!)
		context.clearRect(0, 0, size, size)
		context.imageSmoothingEnabled = true
		context.imageSmoothingQuality = 'high'
		context.drawImage(canvas, 0, 0, side, side, 0, 0, size, size)
		put(layer)
	}
	const file = async (name: string, first: number, columns: number, rows: number, upright: boolean, fallback?: string): Promise<void> => {
		const frames = columns * rows
		try {
			const response = await fetch(options.url(name))
			if (!response.ok) throw new Error(`${response.status}`)
			const bitmap = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
			const cellWidth = Math.floor(bitmap.width / columns)
			const cellHeight = Math.floor(bitmap.height / rows)
			for (let frame = 0; frame < frames; frame++) {
				const row = Math.floor(frame / columns)
				const column = frame - row * columns
				const turned = frames > 1 && SHEET_AS_CLIENT && !upright
				context.save()
				context.clearRect(0, 0, size, size)
				context.imageSmoothingEnabled = true
				context.imageSmoothingQuality = 'high'
				if (turned) {
					context.translate(0, size)
					context.scale(1, -1)
				}
				const top = turned ? bitmap.height - (row + 1) * cellHeight : row * cellHeight
				context.drawImage(bitmap, column * cellWidth, top, cellWidth, cellHeight, 0, 0, size, size)
				context.restore()
				put(first + frame)
			}
			bitmap.close()
		} catch {
			// not there (a game without the shared art): its fallback in every frame, or white squares
			for (let frame = 0; frame < frames; frame++) {
				if (fallback && isMade(fallback)) made(fallback, first + frame)
				else {
					context.fillStyle = '#ffffff'
					context.fillRect(0, 0, size, size)
					put(first + frame)
				}
			}
		}
	}

	const sheets: FxSheets = {
		texture,
		size,
		get used() {
			return used
		},
		layers(name, flipbook, fallback) {
			const isFile = !isMade(name) && name.includes('.')
			const columns = isFile && flipbook ? Math.max(1, flipbook.columns) : 1
			const rows = isFile && flipbook ? Math.max(1, flipbook.rows) : 1
			const upright = !!flipbook?.upright
			const key = `${name}|${columns}x${rows}${upright ? ' upright' : ''}|${fallback ?? ''}`
			let layers = known.get(key)
			if (layers) return layers
			const frames = columns * rows
			if (used + frames > most) {
				if (!full)
					clientLog.error('fx', `The effects' pictures: more than ${most} layers are wanted (SheetOptions.layers); "${name}" is drawn as a dot`)
				full = true
				return name === 'dot' ? { first: 0, frames: 1 } : sheets.layers('dot')
			}
			known.set(key, (layers = { first: used, frames }))
			used += frames
			if (isFile) {
				const loading = file(name, layers.first, columns, rows, upright, fallback).finally(() => pending.delete(loading))
				pending.add(loading)
			} else made(isMade(name) ? name : 'dot', layers.first)
			return layers
		},
		drawn(key, draw) {
			let layers = known.get(`drawn|${key}`)
			if (!layers) {
				if (used + 1 > most) return 0
				known.set(`drawn|${key}`, (layers = { first: used++, frames: 1 }))
				context.save()
				context.clearRect(0, 0, size, size)
				draw(context, size)
				context.restore()
				put(layers.first)
			}
			return layers.first
		},
		async ready() {
			while (pending.size) await Promise.all([...pending])
		},
		dispose() {
			texture.dispose()
		}
	}
	// (the dot first: what a picture past the last layer is drawn with)
	sheets.layers('dot')
	return sheets
}
