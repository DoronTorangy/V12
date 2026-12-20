/**
 * The frame's times and counts of the editor's renderer (the Metrics panel reads `sample`, the editor's frame its
 * `client` counter and its `phases`): the phases are the client's own `PhaseTimes`, the counts the renderer's
 * (`Renderer.stats`).
 */
import type { PerfSample } from '@v12-engine/client'
import { PhaseTimes } from '@v12-engine/client/common'
import type { EngineFace } from './engineFace'
import type { Renderer } from './client'

/** A counter of the frame's own time, as far as the editor's frame drives one (`PerfCounter`'s four members) */
class FrameCounter {
	private began = 0
	private readonly took: { at: number; ms: number }[] = []
	fetchNewFrame(): void {}
	beginMonitoring(): void {
		this.began = performance.now()
	}
	endMonitoring(): void {
		if (!this.began) return
		const now = performance.now()
		this.took.push({ at: now, ms: now - this.began })
		this.began = 0
		while (this.took.length && now - this.took[0].at > 1000) this.took.shift()
	}
	addCount(): void {}
	get lastSecAverage(): number {
		return this.took.length ? this.took.reduce((sum, each) => sum + each.ms, 0) / this.took.length : 0
	}
	get slowest(): number {
		return this.took.reduce((most, each) => Math.max(most, each.ms), 0)
	}
	get slow(): number {
		return this.took.filter((each) => each.ms > 20).length
	}
}

export class LitePerf {
	readonly client = new FrameCounter()
	readonly simulation = new FrameCounter()
	readonly phases = new PhaseTimes()
	scenery?: () => PerfSample['scenery']
	detail?: () => PerfSample['detail']
	budget?: () => PerfSample['budget']

	constructor(
		private readonly renderer: Renderer,
		private readonly engine: EngineFace
	) {}

	get enabled(): boolean {
		return this.phases.enabled
	}
	set enabled(on: boolean) {
		this.phases.enabled = on
		// (the renderer's frame timed while the panel is open: the card's time of a frame, its parts on the processor)
		this.renderer.timePasses(on)
	}

	/** The card's time by pass is not told on this path: its whole (`FrameStats.gpuMs`) is in the sample */
	timePasses(): void {}
	passesNow(): undefined {
		return undefined
	}

	sample(entities: number): PerfSample | undefined {
		if (!this.enabled) return undefined
		const stats = this.renderer.stats()
		const fps = this.engine.getFps()
		const timed = this.phases.sample()
		const clientTime = this.client.lastSecAverage
		// the renderer's own parts after the editor's frame (its `game` part is the editor's, timed above)
		const drawing = (stats.cpu ?? []).filter((part) => part.name !== 'game')
		let drawn = 0
		for (const part of drawing) drawn += part.ms
		const memory = (performance as Performance & { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory
		const adapter = (this.renderer.card.device as GPUDevice & { adapterInfo?: { vendor?: string; architecture?: string; device?: string } }).adapterInfo
		return {
			renderer: 'webgpu',
			gpu: [adapter?.vendor, adapter?.architecture || adapter?.device].filter(Boolean).join(' · '),
			fps,
			frameTime: fps > 0 ? 1000 / fps : 0,
			cpuTime: clientTime + drawn,
			simulationTime: 0,
			clientTime,
			sceneTime: drawn,
			...(stats.cpu && { drawing }),
			gpuTime: stats.gpuMs,
			slowFrames: this.client.slow,
			slowestFrame: this.client.slowest,
			drawCalls: stats.draws,
			activeMeshes: stats.copies,
			meshes: 0,
			vertices: 0,
			activeTriangles: stats.triangles,
			textures: 0,
			materials: 0,
			particles: 0,
			clips: 0,
			animations: 0,
			heapUsed: memory ? memory.usedJSHeapSize / 1048576 : undefined,
			heapLimit: memory ? memory.jsHeapSizeLimit / 1048576 : undefined,
			entities,
			phases: timed.phases,
			hitches: timed.hitches,
			scenery: this.scenery?.(),
			detail: this.detail?.(),
			budget: this.budget?.()
		} as PerfSample
	}

	dispose(): void {
		this.enabled = false
	}
}
