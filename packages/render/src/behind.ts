/**
 * What stands behind what blends: how far from the camera whatever hides is at each pixel, along the view, in cells. A
 * kind of material that blends reads it by the pixel it draws (the water: how much of it one looks through, and where it
 * meets a rock, a quay or a ship's side). Copied from the view's depth between what hides and what blends, only while
 * somebody has asked for it (`Renderer.behind`): the view's own depth cannot be read by the pass that tests against it.
 */
import {
	addRenderDraw,
	computeTextureBinding,
	type ComputeTextureResource,
	computeUniformBufferBinding,
	createComputeTextureResource,
	createRenderBindingSet,
	createRenderDraw,
	createRenderDrawTask,
	createRenderShader,
	createRenderTargetTexture,
	createUniformBuffer,
	disposeRenderBindingSet,
	disposeRenderTargetTexture,
	type EngineContext,
	invalidateComputeTextureResource,
	removeRenderDraw,
	type RenderBindingSet,
	type RenderDraw,
	type RenderDrawTask,
	setRenderDrawTaskTarget,
	updateUniformBuffer
} from '@babylonjs/lite'

const SOURCE = /* wgsl */ `
@group(0) @binding(0) var depth: texture_depth_2d;
@group(0) @binding(1) var<uniform> camera: vec4f;
@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
	return vec4f(vec2f(f32((index << 1u) & 2u), f32(index & 2u)) * 2.0 - 1.0, 0.0, 1.0);
}
@fragment fn fragmentMain(@builtin(position) at: vec4f) -> @location(0) vec4f {
	let stored = textureLoad(depth, vec2i(at.xy), 0);
	// camera: near, far, 1 where it draws with no perspective
	let far = select(camera.x * camera.y / (camera.y - stored * (camera.y - camera.x)), mix(camera.x, camera.y, stored), camera.z > 0.5);
	return vec4f(far, 0.0, 0.0, 1.0);
}
`

/** What of the picture it copies: made again at another size, the picture is another */
interface Seen {
	readonly depth: ComputeTextureResource
	readonly width: number
	readonly height: number
}

export interface Behind {
	/** In the frame's graph between the last of what hides and what blends: not run until somebody asks */
	readonly task: RenderDrawTask
	/** What a kind binds (`Renderer.behind`): made the first time, then the same one for as long as the renderer lives */
	resource(): Promise<ComputeTextureResource>
	/** The picture is another: its size, its depth */
	follow(): void
	/** Every frame, once the camera is known */
	frame(near: number, far: number, flat: boolean): void
}

export function createBehind(engine: EngineContext, seen: () => Seen): Behind {
	const camera = new Float32Array(4)
	const uniform = createUniformBuffer(engine, camera)
	const shader = createRenderShader(engine, {
		name: 'behind',
		renderSource: SOURCE,
		bindings: [
			computeTextureBinding('depth', { group: 0, binding: 0, sampleType: 'depth' }),
			computeUniformBufferBinding('camera', { group: 0, binding: 1 })
		],
		primitive: { topology: 'triangle-list' }
	})
	const task = createRenderDrawTask(engine, { name: 'view, behind', target: engine.scRT, clear: false })
	task.executionEnabled = false
	const targetOf = ({ width, height }: Seen) =>
		createRenderTargetTexture(engine, { lbl: 'behind', format: 'r32float', samples: 1, size: { width, height } })
	let made: { target: ReturnType<typeof targetOf>; resource: ComputeTextureResource } | undefined
	let asked: Promise<ComputeTextureResource> | undefined
	let copy: { draw: RenderDraw; bindings: RenderBindingSet; of: Seen } | undefined

	const letGo = () => {
		if (!copy) return
		removeRenderDraw(task, copy.draw)
		disposeRenderBindingSet(copy.bindings)
		copy = undefined
	}
	const follow = (): void => {
		if (!made) return
		const now = seen()
		if (copy?.of.depth === now.depth) return
		if (copy && (copy.of.width !== now.width || copy.of.height !== now.height)) {
			const next = targetOf(now)
			// (the record a kind's bindings hold stays the same one, its texture the new target's)
			const { texture } = made.target
			const old = { ...made.target, texture: { ...texture } }
			Object.assign(texture, next.texture)
			made.target = { ...next, texture }
			invalidateComputeTextureResource(made.resource)
			disposeRenderTargetTexture(old)
		}
		letGo()
		const bindings = createRenderBindingSet(shader, { depth: now.depth, camera: uniform })
		const draw = createRenderDraw(shader, bindings, { vertexCount: 3 })
		addRenderDraw(task, draw)
		setRenderDrawTaskTarget(task, made.target.rt)
		copy = { draw, bindings, of: now }
	}
	return {
		task,
		resource: () =>
			(asked ??= (async () => {
				const target = targetOf(seen())
				made = { target, resource: await createComputeTextureResource(engine, target.texture, { sampleType: 'unfilterable-float' }) }
				follow()
				task.executionEnabled = true
				return made.resource
			})()),
		follow,
		frame(near, far, flat) {
			if (!made || (camera[0] === near && camera[1] === far && camera[2] === (flat ? 1 : 0))) return
			camera.set([near, far, flat ? 1 : 0])
			updateUniformBuffer(engine, uniform, camera)
		}
	}
}
