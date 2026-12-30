/**
 * A film's pictures as a video holds them: the canvas as it was drawn, what of the page lies over it, and the two made
 * into luma and half as many chroma (NV12, BT.709, 16 to 235) on the graphics card.
 *
 * An encoder given the canvas makes them itself, and which colours it makes them of is the browser's affair (BT.601's in
 * one, whatever the file says): greens and reds come out a little off. Made here they are what the file says they are. A video's
 * dark has fewer steps than a screen's, and a night sky shows them as bands: each value falls to one of its two
 * neighbours by a pattern that moves with the frame, so that a slope stays a slope to the eye
 */

const SHADER = /* wgsl */ `
struct Sizes { width: u32, height: u32, stride: u32, frame: u32, over: u32 }
@group(0) @binding(0) var shot: texture_2d<f32>;
@group(0) @binding(1) var over: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> planes: array<u32>;
@group(0) @binding(3) var<uniform> sizes: Sizes;

fn colour(x: i32, y: i32) -> vec3f {
	let at = clamp(vec2i(x, y), vec2i(0), vec2i(i32(sizes.width), i32(sizes.height)) - 1);
	let drawn = textureLoad(shot, at, 0).rgb;
	if (sizes.over == 0u) { return drawn; }
	let laid = textureLoad(over, at, 0);
	return laid.rgb + drawn * (1.0 - laid.a);
}
fn light(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
/** Which way a value between two steps falls, 0 to 1: evenly spread over neighbours, and another each frame */
fn falls(x: u32, y: u32) -> f32 {
	let moved = 5.588238 * f32(sizes.frame % 64u);
	return fract(52.9829189 * fract(0.06711056 * (f32(x) + moved) + 0.00583715 * (f32(y) + moved)));
}
fn step(value: f32, x: u32, y: u32, high: f32) -> u32 { return u32(clamp(floor(value + falls(x, y)), 16.0, high)); }
fn luma(x: u32, y: u32) -> u32 { return step(16.0005 + 219.0 * light(colour(i32(x), i32(y))), x, y, 235.0); }

/** Four pixels by two at a time: two words of luma, one of chroma */
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
	let x = id.x * 4u;
	let y = id.y * 2u;
	if (x >= sizes.stride || y >= sizes.height) { return; }
	for (var row = 0u; row < 2u; row++) {
		var word = 0u;
		for (var i = 0u; i < 4u; i++) { word |= luma(x + i, y + row) << (8u * i); }
		planes[((y + row) * sizes.stride + x) / 4u] = word;
	}
	var word = 0u;
	for (var i = 0u; i < 2u; i++) {
		// a chroma sample stands on the left of its two pixels, between its two rows
		let cx = i32(x + i * 2u);
		var c = vec3f(0.0);
		for (var row = 0; row < 2; row++) {
			let cy = i32(y) + row;
			c += (colour(cx - 1, cy) + 2.0 * colour(cx, cy) + colour(cx + 1, cy)) / 8.0;
		}
		let grey = light(c);
		let u = step(128.0 + 224.0 * (c.b - grey) / 1.8556, u32(cx) + 17u, y + 31u, 240.0);
		let v = step(128.0 + 224.0 * (c.r - grey) / 1.5748, u32(cx) + 43u, y + 7u, 240.0);
		word |= (u | (v << 8u)) << (16u * i);
	}
	planes[(sizes.height * sizes.stride + y / 2u * sizes.stride + x) / 4u] = word;
}`

/** Frames on their way from the card at once: the next is drawn while the last is read */
const READING = 3

export class FilmPicture {
	private readonly stride: number
	private readonly bytes: number
	private readonly shot: GPUTexture
	private readonly over: GPUTexture
	private readonly planes: GPUBuffer
	private readonly sizes: GPUBuffer
	private readonly pipeline: GPUComputePipeline
	private readonly group: GPUBindGroup
	private readonly free: GPUBuffer[] = []
	private readonly freed: (() => void)[] = []
	private layered = false
	private order: Promise<unknown> = Promise.resolve()
	private frame = 0
	/** What the card said went wrong, if it did */
	private wrong?: string

	private constructor(
		private readonly device: GPUDevice,
		readonly width: number,
		readonly height: number
	) {
		this.stride = Math.ceil(width / 4) * 4
		this.bytes = this.stride * height * 1.5
		const texture = () =>
			device.createTexture({
				size: [width, height],
				format: 'rgba8unorm',
				usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT
			})
		this.shot = texture()
		this.over = texture()
		this.planes = device.createBuffer({ size: this.bytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC })
		this.sizes = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })
		this.pipeline = device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: SHADER }) } })
		this.group = device.createBindGroup({
			layout: this.pipeline.getBindGroupLayout(0),
			entries: [
				{ binding: 0, resource: this.shot.createView() },
				{ binding: 1, resource: this.over.createView() },
				{ binding: 2, resource: { buffer: this.planes } },
				{ binding: 3, resource: { buffer: this.sizes } }
			]
		})
		for (let i = 0; i < READING; i++)
			this.free.push(device.createBuffer({ size: this.bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }))
		device.addEventListener('uncapturederror', ({ error }) => (this.wrong ??= error.message))
		void device.lost.then(({ reason, message }) => reason !== 'destroyed' && (this.wrong ??= `the graphics device was lost: ${message}`))
	}

	/** On a device of its own: nothing of the game's is in its way, nor it in the game's */
	static async create(width: number, height: number): Promise<FilmPicture> {
		const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })
		if (!adapter) throw new Error('This browser has no WebGPU, which a film is made with')
		return new FilmPicture(await adapter.requestDevice(), width, height)
	}

	/** The canvas as it stands: in the task that drew it, as a canvas shown lets go of its picture */
	take(canvas: HTMLCanvasElement): void {
		if (canvas.width !== this.width || canvas.height !== this.height)
			throw new Error(`The canvas is ${canvas.width} by ${canvas.height} pixels, and the film ${this.width} by ${this.height}`)
		this.device.queue.copyExternalImageToTexture({ source: canvas }, { texture: this.shot, colorSpace: 'srgb' }, [this.width, this.height])
	}

	/** What of the page lies over the pictures from now on: null for nothing */
	lay(layer: OffscreenCanvas | null): void {
		this.layered = !!layer
		if (layer)
			this.device.queue.copyExternalImageToTexture({ source: layer }, { texture: this.over, colorSpace: 'srgb', premultipliedAlpha: true }, [
				this.width,
				this.height
			])
	}

	/** The picture taken, with what lies over it: handed to `use` once it is back from the card. What it gives settles then, and says what `use` gave */
	async read<T>(use: (planes: ArrayBuffer, layout: PlaneLayout[]) => T): Promise<{ done: Promise<T> }> {
		while (!this.free.length) await new Promise<void>((done) => this.freed.push(done))
		if (this.wrong) throw new Error(this.wrong)
		const { device, width, height, stride } = this
		const back = this.free.pop()!
		device.queue.writeBuffer(this.sizes, 0, new Uint32Array([width, height, stride, this.frame++, this.layered ? 1 : 0]))
		const encoder = device.createCommandEncoder()
		const pass = encoder.beginComputePass()
		pass.setPipeline(this.pipeline)
		pass.setBindGroup(0, this.group)
		pass.dispatchWorkgroups(Math.ceil(stride / 32), Math.ceil(height / 16))
		pass.end()
		encoder.copyBufferToBuffer(this.planes, 0, back, 0, this.bytes)
		device.queue.submit([encoder.finish()])
		const done = Promise.all([back.mapAsync(GPUMapMode.READ), this.order]).then(() => {
			const used = use(back.getMappedRange(), [
				{ offset: 0, stride },
				{ offset: stride * height, stride }
			])
			back.unmap()
			this.free.push(back)
			this.freed.shift()?.()
			return used
		})
		// (one after the other, as they were drawn)
		this.order = done.then(
			() => undefined,
			() => undefined
		)
		return { done }
	}

	dispose(): void {
		this.device.destroy()
	}
}
