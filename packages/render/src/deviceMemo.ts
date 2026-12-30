/**
 * The same thing asked of the device again is the one made before: shader modules by their code, layouts by their
 * entries, pipelines by their modules, their layout and their state. Lite keeps what a shader object of its own has made,
 * and there is one of those for every material: a hundred models drawn alike asked for a hundred pipelines alike, each
 * one a message to the GPU process and a wait there. None of these holds the card's memory or has anything to destroy,
 * so they are kept for as long as the device.
 */

/** What of a device is made once */
type Made =
	| 'createShaderModule'
	| 'createBindGroupLayout'
	| 'createPipelineLayout'
	| 'createRenderPipeline'
	| 'createRenderPipelineAsync'
	| 'createComputePipeline'
	| 'createComputePipelineAsync'

/**
 * Has a device give what it made before for what is asked again. Gives back how many were asked for and how many made, as they come
 *
 * @internal
 */
export function remember(device: Pick<GPUDevice, Made>): { asked: number; made: number } {
	const memo = { asked: 0, made: 0 }
	/** What was made, by what it says of itself: in the keys of what is made of it */
	const names = new WeakMap<object, number>()
	let count = 0
	const nameOf = (made: object): number => {
		let name = names.get(made)
		if (name === undefined) names.set(made, (name = ++count))
		return name
	}
	const once = <D extends { label?: string }, T extends object>(make: (what: D) => T, keyOf: (what: D) => string): ((what: D) => T) => {
		const kept = new Map<string, T>()
		return (what) => {
			memo.asked++
			const key = keyOf(what)
			let made = kept.get(key)
			if (made) return made
			memo.made++
			kept.set(key, (made = make(what)))
			// (one that failed is asked for again by the next, and says so to each)
			if (made instanceof Promise) made.catch(() => kept.delete(key))
			return made
		}
	}
	/** A descriptor's words: what the device made by its name (also what it made before this), and no labels, which draw nothing */
	const words = (what: unknown): string =>
		JSON.stringify(what, (key, value) => {
			if (key === 'label') return undefined
			if (!value || typeof value !== 'object' || Array.isArray(value)) return value
			const kind = Object.getPrototypeOf(value)
			if (kind === Object.prototype || kind === null) return value
			return value instanceof Set ? [...value] : `#${nameOf(value)}`
		})
	const shader = device.createShaderModule.bind(device)
	const group = device.createBindGroupLayout.bind(device)
	const layout = device.createPipelineLayout.bind(device)
	device.createShaderModule = once(shader, (what) => what.code)
	device.createBindGroupLayout = once(group, words)
	device.createPipelineLayout = once(layout, words)
	device.createRenderPipeline = once(device.createRenderPipeline.bind(device), words)
	device.createRenderPipelineAsync = once(device.createRenderPipelineAsync.bind(device), words)
	device.createComputePipeline = once(device.createComputePipeline.bind(device), words)
	device.createComputePipelineAsync = once(device.createComputePipelineAsync.bind(device), words)
	return memo
}
