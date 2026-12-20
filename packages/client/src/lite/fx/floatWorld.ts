/**
 * Floats in the world (`FloatDef.render: 'world'`) on the renderer of our own: the client's `FloatWorld`
 * (`client/game/floatWorld.ts`) member for member, what `FloatingText` asks of it, with no Babylon. A float is a
 * plate facing the camera (Babylon's plane with `BILLBOARDMODE_ALL`), its words drawn as the client draws them (the
 * box, the picture, the outline, the words, at twice the style's pixels) into a layer of one texture of layers, its
 * place, size and fade in a record of a stream: every float one draw. Hidden by what stands before it (the depth
 * tested, not written), seen through each other; lit by the sun and the sky where its style says (`lit`), else its
 * own colours; no fog of war on it.
 *
 * A layer is a float's while it is up, given back with it (`release`) for the next; its words drawn again only when
 * they change, and at most ten times a second while a number counts up (`due`, the client's). What differs: a layer
 * is `LAYER_WIDTH` by `LAYER_HEIGHT` texels (a float as big as the client's largest is cut to it); more than
 * `LAYERS` floats up at once, the rest are not drawn; a float is drawn where it was placed the frame before.
 *
 * Not toned, as the client's (its materials left the scene's image processing off): the words are blended `untoned`,
 * which leaves the main view's alpha the share of each pixel that is not theirs, and the finish tone maps that share
 * alone (`packages/render` `post/shaders.ts` `finish`): white words are the page's white whatever the exposure and the
 * tone mapping, their edges blended over the toned world.
 */
import { FRAME, type DataTexture, type Renderer, type Stream, textureBinding } from '@v12-engine/render'
import { imageOf } from '#client/client/game/plateDraw'
import type { ScreenText } from '#client/client/Overlay'

/** Pixels of a float's style to a world unit (the client's `FLOAT_WORLD_PIXELS`) */
export const LITE_FLOAT_PIXELS = 36
/** Texture pixels to a style pixel */
const DENSITY = 2
/** Seconds between two drawings of a float's words while they change */
const REDRAW = 0.1
/** A layer's size in texels, and how many layers: floats up at once at most */
export const LAYER_WIDTH = 1024
export const LAYER_HEIGHT = 128
export const LAYERS = 32
/** Floats in a float's record: its middle and how much of it shows, its right side and whether it is lit, its up side and its layer, its words' share of the layer */
const RECORD = 16
/** Where the words stand among what blends: with the particles, before the glow */
export const FLOAT_ORDER = 30

const source = /* wgsl */ `
${FRAME}
@group(1) @binding(0) var words: texture_2d_array<f32>;
struct Plate {
	@location(0) at: vec4f,
	@location(1) right: vec4f,
	@location(2) up: vec4f,
	@location(3) share: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) @interpolate(flat) shows: f32,
	@location(2) @interpolate(flat) lit: f32,
	@location(3) @interpolate(flat) layer: u32,
	@location(4) normal: vec3f,
	@location(5) world: vec3f,
}
const CORNER = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
@vertex fn vertexMain(@builtin(vertex_index) index: u32, plate: Plate) -> Out {
	let corner = CORNER[index];
	let at = plate.at.xyz + plate.right.xyz * (corner.x - 0.5) + plate.up.xyz * (corner.y - 0.5);
	var out: Out;
	out.clip = frame.viewProjection * vec4f(at, 1.0);
	out.uv = vec2f(corner.x, 1.0 - corner.y) * plate.share.xy;
	out.shows = plate.at.w;
	out.lit = plate.right.w;
	out.layer = u32(plate.up.w);
	out.normal = normalize(cross(plate.up.xyz, plate.right.xyz));
	out.world = at;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let texel = textureSampleLevel(words, repeatSampler, in.uv, i32(in.layer), 0.0);
	var colour = texel.rgb;
	if (in.lit > 0.5) {
		let normal = in.normal;
		let hemi = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normal, frame.skyWay.xyz) * 0.5 + 0.5);
		let sun = max(dot(normal, -frame.sunWay.xyz), 0.0);
		colour = clamp((hemi + frame.sunColour.rgb * sun) * colour, vec3f(0.0), vec3f(1.0));
	}
	let alpha = texel.a * in.shows;
	return vec4f(worldSpace(colour) * alpha, alpha);
}
`

/** What a float drawn in the world has of its own, kept with it in the pool (the client's `WorldWords`, as `FloatingText` reads it) */
export interface LiteWorldWords {
	/** Its layer, while it has one */
	layer: number
	/** Its words' texels across and high, in its layer */
	width: number
	height: number
	dirty: boolean
	drawnAt: number
	lit: boolean
	baseline: number
	/** Where it stands this frame: its record's place, or -1 hidden */
	slot: number
	/** Its record's floats, written by `place` and sent once a frame */
	readonly record: Float32Array
}

/** A float's place as `FloatingText` works it out (the client's `WorldPlace`) */
export interface LiteWorldPlace {
	wx: number
	wy: number
	wz: number
	px: number
	py: number
	scale: number
	opacity: number
}

/**
 * The plates and the texture of layers of the floats drawn in the world of one scene (the client's `FloatWorld`): made
 * as they are first needed, a layer kept for the next float, gone with `dispose`
 *
 * @beta
 */
export class LiteFloatWorld {
	/** Seconds it has been running, for how often a float's words are drawn */
	elapsed = 0
	/** Words drawn and sent to the card so far: what the bench counts */
	drawn = 0
	private texture?: DataTexture
	private asked = false
	private stream?: Stream
	private floats?: Float32Array
	private readonly free: number[] = []
	private readonly every: LiteWorldWords[] = []
	private canvas?: HTMLCanvasElement | OffscreenCanvas | null
	private context?: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null
	private rx = 1
	private ry = 0
	private rz = 0
	private ux = 0
	private uy = 1
	private uz = 0

	constructor(
		/** What `FloatingText` tells it by: a world of one scene (`FloatingOptions.scene`) */
		readonly scene: object,
		private readonly renderer: Renderer,
		/** The camera's view matrix this frame, as Babylon's (its right in 0, 4, 8, its up in 1, 5, 9) */
		private readonly view: () => ArrayLike<number>
	) {
		for (let i = LAYERS - 1; i >= 0; i--) this.free.push(i)
	}

	/** What a float has of its own, with no layer and hidden until it is drawn and placed */
	make(): LiteWorldWords {
		const words: LiteWorldWords = { layer: -1, width: 0, height: 0, dirty: true, drawnAt: -1, lit: false, baseline: 0, slot: -1, record: new Float32Array(RECORD) }
		this.every.push(words)
		return words
	}

	/**
	 * Once a frame before the floats are placed (`FloatingText`'s): what was placed the frame before sent to the card (a
	 * frame behind: nothing tells it when the last is placed), and the camera's axes read
	 */
	frame(): void {
		this.send()
		const m = this.view()
		this.rx = m[0]
		this.ry = m[4]
		this.rz = m[8]
		this.ux = m[1]
		this.uy = m[5]
		this.uz = m[9]
	}

	/** Whether a float's words are to be drawn again now: changed, and not drawn within the last tenth of a second */
	due(words: LiteWorldWords): boolean {
		return words.dirty && this.elapsed - words.drawnAt >= REDRAW
	}

	/** Its words drawn into its layer, as the overlay draws them */
	draw(words: LiteWorldWords, text: ScreenText, lit: boolean): void {
		words.dirty = false
		words.drawnAt = this.elapsed
		words.lit = lit
		const size = text.size ?? 17
		words.baseline = size * 0.35
		if (words.layer < 0) words.layer = this.free.pop() ?? -1
		const c = this.drawing()
		const texture = this.ready()
		if (words.layer < 0 || !c || !texture) {
			// (drawn once there is a layer and a texture)
			words.dirty = true
			return
		}
		const font = text.font ?? `700 ${size}px 'Alegreya Sans', sans-serif`
		const stroke = text.stroke === false ? 0 : (text.stroke?.width ?? 3)
		const pad = text.background ? (text.background.padding ?? 3) : 0
		const icon = text.icon ? size : 0
		const gap = icon ? size * 0.25 : 0
		c.font = font
		const wordsWidth = c.measureText(text.text).width
		const whole = wordsWidth + icon + gap
		const width = Math.min(LAYER_WIDTH, Math.ceil((whole + pad * 2 + stroke * 2 + 4) * DENSITY))
		const height = Math.min(LAYER_HEIGHT, Math.ceil((size * 1.25 + pad * 2 + stroke * 2 + 4) * DENSITY))
		words.width = width
		words.height = height
		c.setTransform(DENSITY, 0, 0, DENSITY, 0, 0)
		c.clearRect(0, 0, LAYER_WIDTH, LAYER_HEIGHT)
		const left = width / DENSITY / 2 - whole / 2
		const baseline = height / DENSITY / 2 + words.baseline
		if (text.background) {
			c.fillStyle = text.background.color
			c.beginPath()
			c.roundRect(left - pad, baseline - size * 0.85 - pad, whole + pad * 2, size + pad * 2, text.background.radius ?? 4)
			c.fill()
		}
		if (text.icon) {
			const image = imageOf(text.icon)
			if (image.complete && image.naturalWidth) c.drawImage(image, left, baseline - size * 0.85, size, size)
			else words.dirty = true
		}
		c.font = font
		c.textAlign = 'center'
		c.textBaseline = 'alphabetic'
		const x = left + icon + gap + wordsWidth / 2
		if (stroke) {
			c.lineWidth = stroke
			c.lineJoin = 'round'
			c.strokeStyle = (text.stroke !== false && text.stroke?.color) || 'rgba(0, 0, 0, 0.8)'
			c.strokeText(text.text, x, baseline)
		}
		c.fillStyle = text.color
		c.fillText(text.text, x, baseline)
		const pixels = c.getImageData(0, 0, width, height).data
		texture.write(new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength), { width, height, layer: words.layer })
		this.drawn++
	}

	/** Its plate stood where it is, sized and faded: its words' middle over its place, as the client's */
	place(words: LiteWorldWords, at: LiteWorldPlace): void {
		if (words.layer < 0 || !words.width || at.opacity <= 0) {
			words.slot = -1
			return
		}
		const perPixel = at.scale / LITE_FLOAT_PIXELS
		const side = at.px / LITE_FLOAT_PIXELS
		const up = -at.py / LITE_FLOAT_PIXELS + words.baseline * perPixel
		const across = (words.width / DENSITY) * perPixel
		const high = (words.height / DENSITY) * perPixel
		const r = words.record
		r[0] = at.wx + this.rx * side + this.ux * up
		r[1] = at.wy + this.ry * side + this.uy * up
		r[2] = at.wz + this.rz * side + this.uz * up
		r[3] = at.opacity < 1 ? at.opacity : 1
		r[4] = this.rx * across
		r[5] = this.ry * across
		r[6] = this.rz * across
		r[7] = words.lit ? 1 : 0
		r[8] = this.ux * high
		r[9] = this.uy * high
		r[10] = this.uz * high
		r[11] = words.layer
		r[12] = words.width / LAYER_WIDTH
		r[13] = words.height / LAYER_HEIGHT
		words.slot = 1
	}

	/** Every float placed sent: what `FloatingText.update` placed */
	send(): void {
		if (!this.texture) {
			this.stream?.send(0)
			return
		}
		const stream = (this.stream ??= this.renderer.stream({
			name: 'floats in the world',
			source,
			bindings: [textureBinding('words', 0, { array: true })],
			resources: { words: this.texture.resource },
			attributes: [0, 1, 2, 3].map((at) => ({ shaderLocation: at, offset: at * 16, format: 'float32x4' as const })),
			stride: RECORD * 4,
			vertices: 6,
			capacity: LAYERS,
			// (laid over as premultiplied, and left out of the tone mapping: the finish leaves the words as drawn)
			blend: 'untoned',
			order: FLOAT_ORDER
		}))
		const floats = (this.floats ??= new Float32Array(stream.data))
		let count = 0
		for (const words of this.every) {
			if (words.slot < 0 || words.layer < 0) continue
			floats.set(words.record, count++ * RECORD)
		}
		if (count || stream.count) stream.send(count)
	}

	/** A float hidden and its layer given back for the next: the float went */
	release(words: LiteWorldWords): void {
		if (words.layer >= 0) this.free.push(words.layer)
		words.layer = -1
		words.slot = -1
		words.width = words.height = 0
		words.dirty = true
		words.drawnAt = -1
	}

	/** How many layers there are, how many wait free, and how many floats were made: for tests and the bench */
	get counts(): { textures: number; free: number; planes: number } {
		return { textures: this.texture ? LAYERS : 0, free: this.free.length, planes: this.every.length }
	}

	/** The texture of layers, asked for once: none until the card has made it */
	private ready(): DataTexture | undefined {
		if (!this.asked) {
			this.asked = true
			void this.renderer.texture({ width: LAYER_WIDTH, height: LAYER_HEIGHT, layers: LAYERS, format: 'rgba8unorm', label: 'floats in the world' }).then((texture) => {
				if (this.asked) this.texture = texture
				else texture.dispose()
			})
		}
		return this.texture
	}

	private drawing(): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null {
		if (this.context === undefined) {
			this.canvas =
				typeof document === 'object'
					? Object.assign(document.createElement('canvas'), { width: LAYER_WIDTH, height: LAYER_HEIGHT })
					: typeof OffscreenCanvas === 'function'
						? new OffscreenCanvas(LAYER_WIDTH, LAYER_HEIGHT)
						: null
			this.context = (this.canvas?.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D | null) ?? null
		}
		return this.context
	}

	/** Takes away its stream and its texture, and forgets every float */
	dispose(): void {
		this.asked = false
		this.stream?.dispose()
		this.stream = undefined
		this.texture?.dispose()
		this.texture = undefined
		this.every.length = 0
	}
}
