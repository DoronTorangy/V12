/**
 * What a kind of material declares in its own group of bindings (group 1), without reaching for Lite: a block of
 * uniforms, a texture (one, or an array of layers), a sampler. The frame's group (0) is the renderer's.
 */
import {
	computeSamplerBinding,
	computeTextureBinding,
	computeTextureViewBinding,
	computeUniformBufferBinding,
	type ComputeBindingDecl
} from '@babylonjs/lite'

/**
 * A declaration of one binding of a kind's group
 *
 * @beta
 */
export type Binding = ComputeBindingDecl

/**
 * How a texture of group 1 is declared: one or an array of layers, and the kind of numbers it is sampled as
 *
 * @beta
 */
export interface TextureBindingOptions {
	/** An array of layers (`texture_2d_array<f32>`) */
	array?: boolean
	/** `unfilterable-float` for a texture of floats, read with `textureLoad` */
	sampleType?: 'float' | 'unfilterable-float'
}

/**
 * A block of uniforms at a place of group 1 (`var<uniform>`)
 *
 * @beta
 */
export const uniformBinding = (name: string, binding: number): Binding => computeUniformBufferBinding(name, { group: 1, binding })

/**
 * A texture at a place of group 1
 *
 * @beta
 */
export const textureBinding = (name: string, binding: number, options: TextureBindingOptions = {}): Binding =>
	options.array
		? computeTextureViewBinding(name, { group: 1, binding, viewDimension: '2d-array', sampleType: options.sampleType ?? 'float' })
		: computeTextureBinding(name, { group: 1, binding, sampleType: options.sampleType ?? 'float' })

/**
 * A sampler at a place of group 1
 *
 * @beta
 */
export const samplerBinding = (name: string, binding: number): Binding => computeSamplerBinding(name, { group: 1, binding, type: 'filtering' })
