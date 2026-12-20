/**
 * The first-seen report on the renderer of our own (`client.firstSeen` on lite): the client's `FirstSeen`
 * (`client/debug/FirstSeen.ts`) member for member, its shaders the renderer's. A shader is a pipeline the renderer
 * makes of a kind of material, its variant and its pass (the view's, a cascade's), its sides and its blend, as it is
 * first asked for one: a batch made of a material (the view's where it is seen, a cascade's where it casts), a material
 * made ready ahead (`Renderer.prepare`, both), a stream of the effects'. Each told once, with what made it (`during`:
 * a warm-up, a unit up close), its milliseconds those of the ask and, once the card has made it, how long that took
 * (`readyMs`, for what was prepared); every model built (`model`: the units' view's), its first of a file and colour
 * said. A frame over the budget is kept with what was made in it, the longest first, none behind a loading screen nor
 * the wait from its last to the first after, the latest `FIRST_SEEN_HITCHES`; a frame of seconds is a hidden tab.
 *
 * Its frames are the renderer's (`onFrame`): it wraps the renderer's `batch`, `prepare` and `stream` while it lives,
 * and gives them back as it is let go of.
 */
import type { Batch, BatchOptions, Geometry, Material, Renderer, Stream, StreamOptions } from '@v12-engine/render'
import {
	FIRST_SEEN_EVENTS,
	FIRST_SEEN_HITCHES,
	FIRST_SEEN_OVER,
	type FirstSeenContext,
	type FirstSeenEvent,
	type FirstSeenHitch,
	type FirstSeenSample
} from '#client/client/debug/FirstSeen'

/** The renderer's key of a pipeline of a material in a pass, as it makes one (its `shaderOf`) */
const keyOf = (material: Material, pass: 'view' | 'cascade'): string =>
	`${material.kind.name} ${material.flags} ${pass} ${material.backFaceCulling} ${pass === 'view' && material.blend} ${material.bindings.length}`

/**
 * What was made the first time on the renderer, and the frames over the budget (the client's `FirstSeen` on lite)
 *
 * @beta
 */
export class LiteFirstSeen {
	/** Milliseconds a frame may take before it is kept as over the budget, with its causes. 25 when left alone */
	overMs = FIRST_SEEN_OVER
	/** The frame under way, counted from the first this saw */
	frame = 0
	private hidden = false
	private waiting = 0
	private context: FirstSeenContext | undefined
	private readonly log: FirstSeenEvent[] = []
	private readonly slow: FirstSeenHitch[] = []
	private current: FirstSeenEvent[] = []
	private readonly made = new Set<string>()
	private readonly built = new Set<string>()
	private readonly totals = { shaders: { count: 0, ms: 0, warm: 0 }, models: { count: 0, ms: 0, warm: 0 } }
	private readonly hitchListeners = new Set<(hitch: FirstSeenHitch) => void>()
	private began: number | undefined
	private readonly undo: (() => void)[] = []

	constructor(
		renderer: Renderer,
		private readonly now: () => number = () => performance.now()
	) {
		const batch = renderer.batch
		const prepare = renderer.prepare
		const stream = renderer.stream
		const self = renderer as { batch: Renderer['batch']; prepare: Renderer['prepare']; stream: Renderer['stream'] }
		self.batch = (geometry: Geometry, material: Material, matrices: Float32Array, count: number, options?: BatchOptions): Batch => {
			const start = this.now()
			const made = batch.call(renderer, geometry, material, matrices, count, options)
			const ms = this.now() - start
			if (options?.seen !== false) this.shader(keyOf(material, 'view'), material, 'view', ms)
			if (options?.castsShadows) this.shader(keyOf(material, 'cascade'), material, 'cascade', ms)
			return made
		}
		self.prepare = (material: Material): Promise<void> => {
			const start = this.now()
			const ready = prepare.call(renderer, material)
			const ms = this.now() - start
			const events = [this.shader(keyOf(material, 'view'), material, 'view', ms), this.shader(keyOf(material, 'cascade'), material, 'cascade', 0)].filter(
				(event): event is FirstSeenEvent => !!event
			)
			if (events.length) {
				this.waiting += events.length
				void ready.then(
					() => this.compiled(events, start),
					() => this.compiled(events, start)
				)
			}
			return ready
		}
		self.stream = (options: StreamOptions): Stream => {
			const start = this.now()
			const made = stream.call(renderer, options)
			this.shader(`stream ${options.name}`, undefined, 'view', this.now() - start, options.name)
			return made
		}
		this.undo.push(() => Object.assign(self, { batch, prepare, stream }))
		this.undo.push(renderer.onFrame(() => this.begin()))
	}

	/**
	 * Behind a loading screen (`client.prepare`): what is made is told as ever, but no frame is kept as over the budget
	 * (the player sees none of them), and the time from the last of them to the first frame after is not a frame's
	 */
	get loading(): boolean {
		return this.hidden
	}
	set loading(on: boolean) {
		if (on === this.hidden) return
		this.hidden = on
		if (!on) this.began = undefined
	}

	/** Pipelines asked for ahead (`prepare`) and not made by the card yet */
	get compiling(): number {
		return this.waiting
	}

	/** Does `make` with what it makes said to be of `context` (a unit up close, a warm-up): what it gives back */
	during<T>(context: FirstSeenContext, make: () => T): T {
		const was = this.context
		this.context = context
		try {
			return make()
		} finally {
			this.context = was
		}
	}

	/** A model built, in `ms`: its file, its colour, its root's name; its unit type and what made it as said (`during`) */
	model(src: string, ms: number, details: { color?: readonly number[]; mesh?: string; unit?: string } = {}): void {
		const { context } = this
		const color = details.color?.map((c) => Math.round(c * 1000) / 1000).join(',')
		const key = `${src}|${color ?? ''}`
		const first = !this.built.has(key)
		this.built.add(key)
		const event: FirstSeenEvent = {
			kind: 'model',
			name: src,
			...(details.mesh && { mesh: details.mesh }),
			...((details.unit ?? context?.unit) && { unit: details.unit ?? context?.unit }),
			...(color && { color }),
			cause: context?.cause ?? (this.hidden ? 'loading' : 'frame'),
			ms,
			first,
			frame: this.frame,
			at: this.now()
		}
		this.totals.models.count++
		this.totals.models.ms += ms
		if (event.cause === 'warm') this.totals.models.warm++
		this.keep(event)
	}

	/** A pipeline asked for: told the first time its key is, named by its kind and variant */
	private shader(key: string, material: Material | undefined, pass: 'view' | 'cascade', ms: number, name?: string): FirstSeenEvent | undefined {
		if (this.made.has(key)) return undefined
		this.made.add(key)
		const { context } = this
		const event: FirstSeenEvent = {
			kind: 'shader',
			name: name ?? `${material!.kind.name}${pass === 'cascade' ? ' (shadow)' : ''}`,
			...(material && { defines: material.flags, material: material.kind.name }),
			...(context?.unit && { unit: context.unit }),
			cause: context?.cause ?? (this.hidden ? 'loading' : 'frame'),
			ms,
			first: true,
			frame: this.frame,
			at: this.now()
		}
		this.totals.shaders.count++
		this.totals.shaders.ms += ms
		if (event.cause === 'warm') this.totals.shaders.warm++
		this.keep(event)
		return event
	}

	private compiled(events: FirstSeenEvent[], start: number): void {
		for (const event of events) event.readyMs = this.now() - start
		this.waiting -= events.length
	}

	private keep(event: FirstSeenEvent): void {
		this.log.push(event)
		if (this.log.length > FIRST_SEEN_EVENTS) this.log.shift()
		this.current.push(event)
	}

	/** A frame begins: the one before it, over the budget, kept with what was made in it */
	private begin(): void {
		const at = this.now()
		const made = this.current
		if (this.began !== undefined && !this.hidden) {
			const interval = at - this.began
			// a frame of seconds is a tab that was hidden, or the page's own wait: not a hitch of the frame
			if (interval > this.overMs && interval < 1000) {
				const causes = [...made].sort((a, b) => b.ms - a.ms)
				const hitch: FirstSeenHitch = { frame: this.frame, frameMs: interval, at, causes, causeMs: causes.reduce((sum, each) => sum + each.ms, 0) }
				this.slow.push(hitch)
				if (this.slow.length > FIRST_SEEN_HITCHES) this.slow.shift()
				for (const listener of [...this.hitchListeners]) listener(hitch)
			}
		}
		this.began = at
		if (made.length) this.current = []
		this.frame++
	}

	/** What was made the first time, the latest last (at most `FIRST_SEEN_EVENTS`); `since` a frame, only from it on */
	events(since?: number): FirstSeenEvent[] {
		return since === undefined ? [...this.log] : this.log.filter((event) => event.frame >= since)
	}

	/** The frames over the budget, the latest last (at most `FIRST_SEEN_HITCHES`), each with what was made in it */
	hitches(): FirstSeenHitch[] {
		return [...this.slow]
	}

	/** Tells `listener` of each frame over the budget as the next begins; gives back what stops it */
	onHitch(listener: (hitch: FirstSeenHitch) => void): () => void {
		this.hitchListeners.add(listener)
		return () => this.hitchListeners.delete(listener)
	}

	/** What the performance list shows: the frames over the budget and the counts so far */
	sample(): FirstSeenSample {
		const { shaders, models } = this.totals
		return { overMs: this.overMs, hitches: this.hitches(), shaders: { ...shaders }, models: { ...models } }
	}

	/** Forgets the log, the frames over the budget and the counts: measuring starts over. What was made stays known as made */
	clear(): void {
		this.log.length = 0
		this.slow.length = 0
		this.current = []
		for (const totals of [this.totals.shaders, this.totals.models]) totals.count = totals.ms = totals.warm = 0
	}

	/** Stops watching the renderer: its methods given back, nothing more told here */
	dispose(): void {
		for (const undo of this.undo.splice(0)) undo()
		this.hitchListeners.clear()
	}
}
