/**
 * The frames a second, and what a frame takes of the processor and of the graphics card, at the top of the screen while
 * the player asks for them (the settings `showFps` and `showFrameTimes`). It lies on the game's root and not in the HUD:
 * a cinematic and a menu with no HUD have it too. The renderer is timed only while its times are shown
 */
import type { Renderer } from '@v12-engine/render'
import { wantFrameTimes } from './passTimes'

/** Seconds between two readings: slow enough to be read */
const EVERY = 0.5

const milliseconds = (ms: number | undefined): string => (ms === undefined ? '–' : `${ms.toFixed(1)} ms`)

/** What it says */
export interface FrameCounterShown {
	/** Shows the frames a second */
	fps: boolean
	/** Shows the milliseconds a frame takes of the CPU and of the GPU */
	times: boolean
}

export class FrameCounter implements FrameCounterShown {
	private element: HTMLOutputElement | undefined
	private readonly asked = { fps: false, times: false }
	private waited = EVERY

	constructor(
		private readonly root: HTMLElement,
		private readonly renderer: Pick<Renderer, 'stats' | 'timePasses'>,
		private readonly framesASecond: () => number
	) {}

	get fps(): boolean {
		return this.asked.fps
	}

	set fps(on: boolean) {
		this.ask('fps', on)
	}

	get times(): boolean {
		return this.asked.times
	}

	set times(on: boolean) {
		if (on !== this.asked.times) wantFrameTimes(this.renderer, 'counter', on)
		this.ask('times', on)
	}

	private ask(what: keyof FrameCounterShown, on: boolean): void {
		this.asked[what] = on
		this.waited = EVERY
		if (this.asked.fps || this.asked.times) return
		this.element?.remove()
		this.element = undefined
	}

	/** A frame of the client's: what is shown is read anew, now and then */
	frame(dt: number): void {
		const { fps, times } = this.asked
		if (!(fps || times)) return
		this.waited += dt
		if (this.waited < EVERY) return
		this.waited = 0
		if (!this.element) {
			this.element = document.createElement('output')
			this.element.dataset.frameCounter = ''
			// (numbers that change twice a second are not read out)
			this.element.setAttribute('aria-live', 'off')
			this.root.append(this.element)
		}
		const said: string[] = []
		if (fps) said.push(`${Math.round(this.framesASecond())} FPS`)
		if (times) {
			const { cpu, gpuMs } = this.renderer.stats()
			said.push(`CPU ${milliseconds(cpu?.reduce((sum, part) => sum + part.ms, 0))}`, `GPU ${milliseconds(gpuMs)}`)
		}
		this.element.textContent = said.join('   ')
	}

	dispose(): void {
		this.fps = false
		this.times = false
	}
}
