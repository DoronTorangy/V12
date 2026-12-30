import { describe, expect, it } from 'vitest'
import { remember } from '@v12-engine/render/testing'

/** A device that makes a new thing of a class of its own for everything asked, as a browser's does */
class Thing {}
function fakeDevice() {
	const made: Record<string, number> = {}
	const make = (name: string) => () => ((made[name] = (made[name] ?? 0) + 1), new Thing())
	const later = (name: string) => async () => make(name)()
	return {
		made,
		device: {
			createShaderModule: make('shader'),
			createBindGroupLayout: make('group'),
			createPipelineLayout: make('layout'),
			createRenderPipeline: make('pipeline'),
			createRenderPipelineAsync: later('later'),
			createComputePipeline: make('compute'),
			createComputePipelineAsync: later('computeLater')
		} as unknown as GPUDevice
	}
}

describe('what a device made before', () => {
	const pipeline = (device: GPUDevice, code: string, format: GPUTextureFormat, label: string) => {
		const module = device.createShaderModule({ code, label })
		const group = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: 1, buffer: {} }] })
		const layout = device.createPipelineLayout({ bindGroupLayouts: [group] })
		return device.createRenderPipelineAsync({ label, layout, vertex: { module }, fragment: { module, targets: [{ format }] } })
	}

	it('is given for the same asked again, whoever asks, and another made for another', async () => {
		const { device, made } = fakeDevice()
		const memo = remember(device)
		const first = await pipeline(device, 'a', 'rgba8unorm', 'an oak')
		expect(await pipeline(device, 'a', 'rgba8unorm', 'a birch')).toBe(first)
		expect(await pipeline(device, 'a', 'rg8unorm', 'an oak')).not.toBe(first)
		expect(await pipeline(device, 'b', 'rgba8unorm', 'an oak')).not.toBe(first)
		expect(made).toEqual({ shader: 2, group: 1, layout: 1, later: 3 })
		expect(memo).toEqual({ asked: 16, made: 7 })
	})

	it('tells what the device made before it was asked to remember apart', () => {
		const { device } = fakeDevice()
		const [one, other] = [device.createPipelineLayout({ bindGroupLayouts: [] }), device.createPipelineLayout({ bindGroupLayouts: [] })]
		remember(device)
		const module = device.createShaderModule({ code: 'a' })
		const of = (layout: GPUPipelineLayout) => device.createRenderPipeline({ layout, vertex: { module } })
		expect(of(one)).toBe(of(one))
		expect(of(one)).not.toBe(of(other))
	})

	it('asks again for one that failed', async () => {
		const { device } = fakeDevice()
		let asked = 0
		device.createRenderPipelineAsync = async () => {
			if (!asked++) throw new Error('lost')
			return new Thing() as GPURenderPipeline
		}
		remember(device)
		await expect(pipeline(device, 'a', 'rgba8unorm', '')).rejects.toThrow('lost')
		expect(await pipeline(device, 'a', 'rgba8unorm', '')).toBeInstanceOf(Thing)
	})
})
