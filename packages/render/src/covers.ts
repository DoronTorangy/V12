/**
 * The parts of the screen that something opaque of the page lies over: a game's panels. What the view draws there nobody
 * sees, so nothing there is worked out: before anything else of the view a black square is drawn on each, as near as
 * can be, and the card turns away every pixel behind it. The passes after the view's know such a pixel by its depth of
 * 0, which nothing drawn has, and leave it (`post/shaders.ts`); the temporal blend by its alpha of 0 in the history,
 * where it is seen again
 */
import {
	addRenderDraw,
	computeUniformBufferBinding,
	createRenderBindingSet,
	createRenderDraw,
	createRenderShader,
	createUniformBuffer,
	type EngineContext,
	type RenderDrawTask,
	setRenderDrawCount,
	updateUniformBuffer
} from '@babylonjs/lite'

/**
 * A rectangle of the canvas, in shares of its width and height, from its top left
 *
 * @beta
 */
export interface Cover {
	/** Its left edge */
	x: number
	/** Its upper edge */
	y: number
	/** How wide it is */
	width: number
	/** How high it is */
	height: number
}

/**
 * The most of them at once: those past it are drawn behind as ever
 *
 * @beta
 */
export const COVERS = 8

const SOURCE = /* wgsl */ `
@group(0) @binding(0) var<uniform> covers: array<vec4f, ${COVERS}>;
@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
	let cover = covers[index / 6u];
	let corner = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, 1.0), vec2f(0.0, 1.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0))[index % 6u];
	let at = cover.xy + corner * cover.zw;
	return vec4f(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0);
}
@fragment fn fragmentMain() -> @location(0) vec4f { return vec4f(0.0); }
`

/** Puts the squares before everything the view's pass draws (it has no draw yet); what it gives back sets them */
export function createCovers(engine: EngineContext, view: RenderDrawTask): (covers: readonly Cover[]) => void {
	const data = new Float32Array(COVERS * 4)
	const uniform = createUniformBuffer(engine, data)
	const shader = createRenderShader(engine, {
		name: 'covers',
		renderSource: SOURCE,
		bindings: [computeUniformBufferBinding('covers', { group: 0, binding: 0 })],
		primitive: { topology: 'triangle-list', cullMode: 'none' },
		depth: { depthWriteEnabled: true, depthCompare: 'always' }
	})
	const draw = createRenderDraw(shader, createRenderBindingSet(shader, { covers: uniform }), { vertexCount: 0 })
	draw.enabled = false
	addRenderDraw(view, draw)
	let drawn = 0
	return (covers) => {
		const count = Math.min(COVERS, covers.length)
		let changed = false
		for (let at = 0; at < count; at++) {
			const { x, y, width, height } = covers[at]
			for (const [k, value] of [x, y, width, height].entries()) {
				const kept = Math.fround(value)
				if (data[at * 4 + k] === kept) continue
				data[at * 4 + k] = kept
				changed = true
			}
		}
		if (changed) updateUniformBuffer(engine, uniform, data)
		if (count === drawn) return
		drawn = count
		setRenderDrawCount(draw, count * 6)
		draw.enabled = count > 0
	}
}
