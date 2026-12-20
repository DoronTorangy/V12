/**
 * The paints laid into the ground (`groundPaintPlugin.ts`' surface, on the renderer): a picture tiled over the ground,
 * tinted, shown as much as a mask over the whole map says. Up to `GROUND_PAINTS` at once, the later over the earlier.
 *
 * The ground samples sixteen textures at most, so the paints share two: their masks are the four channels of one
 * texture the size of the map (`resolution` texels a cell), their pictures the layers of one array (`PAINT_PICTURE`
 * across). A paint hands its mask as bytes it keeps and changes in place, and says where it wrote; a mask of fewer
 * texels a cell than the texture's is spread over it as a sampler would have (between its texels' middles, clamped).
 * Neither texture is more than a texel until a paint is laid: a ground with none pays nothing for them.
 */
import type { Terrain } from '@v12-engine/engine'
import type { DataTexture, Renderer } from '@v12-engine/render'
import { GROUND_AT, GROUND_PAINTS } from './shaders'

/** A paint's mask: how much shows where, over the whole map, a byte a texel, row by row; the map's size in cells or a multiple of it */
export interface GroundPaintMask {
	pixels: Uint8Array
	width: number
	height: number
}

/** A paint laid into the ground (`GroundPaintSurface.add`) */
export interface GroundPaint {
	/** How much shows where: kept and changed in place by who laid the paint (`wrote` says where) */
	mask: GroundPaintMask
	/** The picture, tiled: an address, or the pixels of one made in code (RGBA, `size` by `size`). None paints the colour alone */
	picture?: string | { pixels: Uint8Array; size: number }
	/** World units one repeat of the picture covers */
	scale: number
	/** What the picture is tinted with, or painted, 0 to 1 each */
	color: readonly [number, number, number]
	/** How much shows at most, 0 to 1 */
	opacity: number
}

/** A paint in the ground: how it is changed, told that its mask was written, and taken away */
export interface GroundPaintHandle {
	change(paint: Partial<Pick<GroundPaint, 'scale' | 'color' | 'opacity'>>): void
	/** The mask's bytes changed in a rectangle of its own texels: all of it where none is given */
	wrote(rectangle?: { x: number; y: number; width: number; height: number }): void
	remove(): void
}

/** The ground's paints, which the parts of layers of cells lay into it: drawn with the ground, lit and fogged as it is */
export interface GroundPaintSurface {
	/** Texels of the masks' texture to a cell, a side: a mask as fine is drawn as it is */
	readonly resolution: number
	/** Lays a paint into the ground, over the paints before it. No more than `GROUND_PAINTS`: one too many is not laid */
	add(paint: GroundPaint): GroundPaintHandle
}

/** The side of a paint's picture as the ground keeps it, in pixels: another size is brought to it */
export const PAINT_PICTURE = 512

/** Texels of the masks to a cell, a side: more for small maps, for the edge to be fine */
export const paintResolution = (width: number, depth: number) => Math.max(1, Math.min(4, Math.floor(1024 / Math.max(width, depth))))

interface Slot {
	paint: GroundPaint
	/** Which channel of the masks and layer of the pictures is its own */
	channel: number
}

export class GroundPaints implements GroundPaintSurface {
	/** The paints laid, in the order they are drawn */
	private readonly slots: Slot[] = []
	/** The masks' texture: a texel until a paint is laid */
	masks!: DataTexture
	/** The pictures' array: a texel a layer until a paint has a picture */
	pictures!: DataTexture
	/** Goes up when a texture was made again: a material made before binds the old one */
	version = 0
	/** The masks as the texture has them, RGBA: a channel is written again where its paint's mask changed */
	private packed = new Uint8Array(4)
	private saidFull = false

	constructor(
		private readonly renderer: Renderer,
		private readonly terrain: Terrain,
		/** The ground's uniforms, where the paints' are written */
		private readonly uniforms: Float32Array,
		/** Runs a step after the ones before it, on the ground's own line of work: textures are made between frames */
		private readonly run: (step: () => void | Promise<void>) => void,
		private readonly warn: (text: string) => void
	) {}

	get resolution(): number {
		return paintResolution(this.terrain.width, this.terrain.depth)
	}

	/** The two textures as small as they are with no paint: made with the ground, and again after its map became another size */
	async make(): Promise<void> {
		this.masks?.dispose()
		this.pictures?.dispose()
		this.masks = await this.renderer.texture({ label: 'ground paint masks', width: 1, height: 1, format: 'rgba8unorm' })
		this.masks.write(new Uint8Array(4))
		this.pictures = await this.renderer.texture({ label: 'ground paint pictures', width: 1, height: 1, layers: GROUND_PAINTS, format: 'rgba8unorm' })
		for (let layer = 0; layer < GROUND_PAINTS; layer++) this.pictures.write(new Uint8Array([255, 255, 255, 255]), { layer })
		this.packed = new Uint8Array(4)
		this.version++
		this.remade()
		// the paints laid before, into the new textures
		for (const slot of this.slots) {
			await this.lay(slot)
			if (slot.paint.picture) await this.picture(slot)
		}
		this.write()
	}

	add(paint: GroundPaint): GroundPaintHandle {
		if (this.slots.length >= GROUND_PAINTS) {
			if (!this.saidFull) this.warn(`The ground has room for ${GROUND_PAINTS} paints at once: another is not laid`)
			this.saidFull = true
			return { change: () => undefined, wrote: () => undefined, remove: () => undefined }
		}
		const taken = new Set(this.slots.map((slot) => slot.channel))
		const slot: Slot = { paint: { ...paint }, channel: [0, 1, 2, 3].find((channel) => !taken.has(channel))! }
		this.slots.push(slot)
		this.write()
		this.run(async () => {
			if (!this.slots.includes(slot)) return
			await this.lay(slot)
			if (slot.paint.picture) await this.picture(slot)
		})
		return {
			change: (change) => {
				Object.assign(slot.paint, change)
				this.write()
			},
			wrote: (rectangle) =>
				this.run(() => {
					if (this.slots.includes(slot)) this.spread(slot, rectangle)
				}),
			remove: () => {
				const at = this.slots.indexOf(slot)
				if (at < 0) return
				this.slots.splice(at, 1)
				if (!this.slots.length) this.saidFull = false
				this.write()
				// its channel emptied for the next to take it
				this.run(() => this.clear(slot.channel))
			}
		}
	}

	/** The paints as the shader reads them, into the ground's uniforms */
	private write(): void {
		const { uniforms, slots, terrain } = this
		uniforms.set([terrain.width, terrain.depth, slots.length, 0], GROUND_AT.paintSize)
		for (let i = 0; i < GROUND_PAINTS; i++) {
			const slot = slots[i]
			const paint = slot?.paint
			const color = paint?.color ?? [1, 1, 1]
			// the repeat of the picture, how much shows, whether there is a paint here, whether it has a picture
			uniforms.set([paint?.scale ?? 1, paint?.opacity ?? 0, paint ? 1 : 0, paint?.picture ? 1 : 0], GROUND_AT.paintInfo + i * 4)
			uniforms.set([color[0], color[1], color[2], slot?.channel ?? 0], GROUND_AT.paintColor + i * 4)
		}
		this.changed()
	}

	/** Called after the paints' uniforms were written: the ground sends them */
	changed: () => void = () => undefined
	/** Called after a texture was made again, on the ground's line of work: what binds the old one is drawn again */
	remade: () => void = () => undefined

	/** A paint's mask into its channel, all of it; the masks' texture made the map's size first where it is not */
	private async lay(slot: Slot): Promise<void> {
		const { width, depth } = this.terrain
		const w = width * this.resolution
		const d = depth * this.resolution
		if (this.masks.width !== w || this.masks.height !== d) {
			// (the one before is let go of once nothing drawn binds it: a frame may be drawn while the new one is made)
			const before = this.masks
			this.masks = await this.renderer.texture({ label: 'ground paint masks', width: w, height: d, format: 'rgba8unorm' })
			this.packed = new Uint8Array(w * d * 4)
			this.masks.write(this.packed)
			this.version++
			this.remade()
			before.dispose()
			for (const other of this.slots) if (other !== slot) this.spread(other)
		}
		this.spread(slot)
	}

	/** A rectangle of a paint's mask (its own texels), or all of it, written into its channel and sent to the card */
	private spread(slot: Slot, rectangle?: { x: number; y: number; width: number; height: number }): void {
		const { masks, packed } = this
		const { mask } = slot.paint
		const w = masks.width
		const d = masks.height
		if (w < 2 || mask.pixels.length < mask.width * mask.height) return
		const sx = mask.width / w
		const sz = mask.height / d
		// the texels of the texture the rectangle reaches: one more each way where the mask is spread between its own
		const same = mask.width === w && mask.height === d
		const pad = same ? 0 : 1
		const x0 = rectangle ? Math.max(Math.floor(rectangle.x / sx) - pad, 0) : 0
		const z0 = rectangle ? Math.max(Math.floor(rectangle.y / sz) - pad, 0) : 0
		const x1 = rectangle ? Math.min(Math.ceil((rectangle.x + rectangle.width) / sx) + pad, w) : w
		const z1 = rectangle ? Math.min(Math.ceil((rectangle.y + rectangle.height) / sz) + pad, d) : d
		if (x1 <= x0 || z1 <= z0) return
		const { pixels } = mask
		const channel = slot.channel
		for (let z = z0; z < z1; z++) {
			for (let x = x0; x < x1; x++) {
				let value: number
				if (same) value = pixels[z * w + x]
				else {
					// between the middles of the mask's texels, as a sampler reads it, clamped at its edge
					const fx = Math.min(Math.max((x + 0.5) * sx - 0.5, 0), mask.width - 1)
					const fz = Math.min(Math.max((z + 0.5) * sz - 0.5, 0), mask.height - 1)
					const ix = Math.floor(fx)
					const iz = Math.floor(fz)
					const tx = fx - ix
					const tz = fz - iz
					const right = Math.min(ix + 1, mask.width - 1)
					const below = Math.min(iz + 1, mask.height - 1)
					const top = pixels[iz * mask.width + ix] * (1 - tx) + pixels[iz * mask.width + right] * tx
					const bottom = pixels[below * mask.width + ix] * (1 - tx) + pixels[below * mask.width + right] * tx
					value = Math.round(top * (1 - tz) + bottom * tz)
				}
				packed[(z * w + x) * 4 + channel] = value
			}
		}
		this.send(x0, z0, x1, z1)
	}

	/** A channel emptied, where the masks' texture is more than a texel */
	private clear(channel: number): void {
		const { packed, masks } = this
		if (masks.width < 2) return
		for (let i = channel; i < packed.length; i += 4) packed[i] = 0
		this.send(0, 0, masks.width, masks.height)
	}

	/** A rectangle of the masks as kept here, sent to the card */
	private send(x0: number, z0: number, x1: number, z1: number): void {
		const { masks, packed } = this
		const w = masks.width
		if (x0 === 0 && x1 === w) {
			masks.write(packed.subarray(z0 * w * 4, z1 * w * 4), { y: z0, height: z1 - z0 })
			return
		}
		const across = (x1 - x0) * 4
		const rows = new Uint8Array(across * (z1 - z0))
		for (let z = z0; z < z1; z++) rows.set(packed.subarray((z * w + x0) * 4, (z * w + x1) * 4), (z - z0) * across)
		masks.write(rows, { x: x0, y: z0, width: x1 - x0, height: z1 - z0 })
	}

	/** A paint's picture into its layer of the array, `PAINT_PICTURE` across; the array made that size first where it is not */
	private async picture(slot: Slot): Promise<void> {
		const { picture } = slot.paint
		if (!picture) return
		let pixels: Uint8Array
		try {
			const source =
				typeof picture === 'string'
					? await fetch(picture).then((response) => {
							if (!response.ok) throw new Error(`${picture} is not there`)
							return response.blob()
						})
					: new ImageData(new Uint8ClampedArray(picture.pixels), picture.size, picture.size)
			const image = await createImageBitmap(source, { resizeWidth: PAINT_PICTURE, resizeHeight: PAINT_PICTURE, resizeQuality: 'high' })
			const canvas = new OffscreenCanvas(PAINT_PICTURE, PAINT_PICTURE)
			const context = canvas.getContext('2d')!
			context.drawImage(image, 0, 0)
			image.close?.()
			pixels = new Uint8Array(context.getImageData(0, 0, PAINT_PICTURE, PAINT_PICTURE).data.buffer)
		} catch (error) {
			this.warn(`A paint's picture did not load: it is painted in its colour (${String(error)})`)
			return
		}
		if (!this.slots.includes(slot)) return
		if (this.pictures.width !== PAINT_PICTURE) {
			const before = this.pictures
			this.pictures = await this.renderer.texture({
				label: 'ground paint pictures',
				width: PAINT_PICTURE,
				height: PAINT_PICTURE,
				layers: GROUND_PAINTS,
				format: 'rgba8unorm',
				mips: true
			})
			const white = new Uint8Array(PAINT_PICTURE * PAINT_PICTURE * 4).fill(255)
			for (let layer = 0; layer < GROUND_PAINTS; layer++) this.pictures.write(white, { layer })
			this.pictures.mips()
			this.version++
			this.remade()
			before.dispose()
			// the pictures of the paints before it, again
			for (const other of this.slots) if (other !== slot && other.paint.picture) await this.picture(other)
		}
		this.pictures.write(pixels, { layer: slot.channel })
		this.pictures.mips(slot.channel)
	}

	dispose(): void {
		this.slots.length = 0
		this.masks?.dispose()
		this.pictures?.dispose()
	}
}
