/**
 * A game's own passes over the picture on the renderer of our own: the client's `PicturePasses` (`client/picturePasses.ts`,
 * `WorldPicture.addPass` and `GameView.world.passes`) over the renderer's (`renderer.post.addPass`, post/gamePasses.ts).
 * Each in its place (`before`: `taa`, `tone`, `screen` where left out, `end`, as the client's chain has them) and its
 * `order` there; off until it is ready (its maker answered, its WGSL made a shader with nothing wrong), so that no
 * frame draws one half made; off with the picture (`client.picture.quality` `off`) unless `essential`; `enabled`;
 * `remove`; a maker that fails, or WGSL the card refuses, said once and left out.
 *
 * A pass here is WGSL (the renderer's: `fn shade(uv: vec2f, colour: vec4f) -> vec4f`, what it may read beside in
 * post/gamePasses.ts), given as it is, as `{ wgsl }`, or by a maker that answers either (at once or later). What is no
 * WGSL is refused and left out, the rest of the picture drawn.
 */
import { errorFields } from '@v12-engine/engine'
import type { PostPass, PostPlace, Renderer } from '@v12-engine/render'
import { clientLog } from '#client/client/log'
import type { PicturePassDef, PicturePassOptions, PicturePlace } from '#client/client/picturePasses'

/** The client's places as the renderer's (the old chain's `ChainPlace`s) */
export const LITE_PLACES: Readonly<Record<PicturePlace, PostPlace>> = { taa: 'beforeTaa', tone: 'beforeTone', screen: 'beforeScreen', end: 'end' }

/** What a pass's maker is told: where it goes, and whether it sees the picture before it is finished (linear, past white) */
export interface LitePassContext {
	before: PicturePlace
	linear: boolean
}

/** A pass's WGSL as the renderer takes it, or as an object that carries it */
export type LitePassWgsl = string | { readonly wgsl: string }

/** A pass on the renderer of our own: its WGSL, or what makes it (at once or later) */
export type LitePassSource = LitePassWgsl | ((context: LitePassContext) => LitePassWgsl | Promise<LitePassWgsl>)

/** What is said of a pass that is no WGSL */
const NO_WGSL = 'a pass over the picture is WGSL (`fn shade(uv: vec2f, colour: vec4f) -> vec4f`: `wgsl` in its def, or a maker that answers it); it is left out, the rest of the picture drawn'

const wgslOf = (made: unknown): string | undefined =>
	typeof made === 'string' ? made : made && typeof made === 'object' && typeof (made as { wgsl?: unknown }).wgsl === 'string' ? (made as { wgsl: string }).wgsl : undefined

/** A pass of a game's own as the client's `PicturePass` reads: the renderer's under it once made */
export class LitePicturePass {
	readonly name: string
	readonly before: PicturePlace
	readonly order: number
	readonly essential: boolean
	/** The renderer's pass, once its WGSL is known */
	pass: PostPass | undefined
	private on = true
	making = false
	failed = false
	removed = false
	/** What the card said of its WGSL, said once */
	said = false

	constructor(
		readonly source: LitePassSource,
		options: PicturePassOptions,
		private readonly owner: LitePicturePasses
	) {
		this.before = options.before ?? 'screen'
		this.order = options.order ?? 0
		this.essential = !!options.essential
		this.name = options.name ?? 'pass'
	}

	/** Made, and its shader ready: in the chain from then, while it is `enabled` */
	get ready(): boolean {
		return !!this.pass?.ready
	}

	/** Whether the last frame drew it */
	get drawn(): boolean {
		return !!this.pass?.drawn
	}

	/** Off takes it out of the chain, kept made, so that it is on again at once */
	get enabled(): boolean {
		return this.on
	}
	set enabled(on: boolean) {
		this.on = on
		this.owner.frame()
	}

	remove(): void {
		this.owner.remove(this)
	}
}

/**
 * The game's own passes over the picture, on the renderer's chain: added, made, in their places once ready, off with
 * the picture unless essential
 */
export class LitePicturePasses {
	private readonly list: LitePicturePass[] = []
	private finishedNow = true
	/** Heard as a maker fails or the card refuses a pass's WGSL: the client's log where nothing else is told */
	onError: (name: string, error: unknown) => void = (name, error) =>
		clientLog.error('client', `the pass ${name} could not be made`, { pass: name, error: errorFields(error) })

	constructor(private readonly post: Pick<Renderer['post'], 'addPass'>) {}

	/** Whether the picture is finished at all (`client.picture.quality`): those that are not essential are drawn only while it is */
	get finished(): boolean {
		return this.finishedNow
	}
	set finished(on: boolean) {
		this.finishedNow = on
		this.frame()
	}

	/**
	 * A pass of the game's own (`LitePassSource`), put in the chain once ready. A def of `GameView.world.passes` gives
	 * its `wgsl` here (its `make` is Babylon's): one with none is refused by name and left out
	 */
	add(source: LitePassSource | object, options: PicturePassOptions = {}): LitePicturePass {
		const pass = new LitePicturePass(source as LitePassSource, options, this)
		this.list.push(pass)
		// a Babylon PostProcess given made (an object with no WGSL): refused at once
		if (typeof source !== 'function' && wgslOf(source) === undefined) this.refuse(pass)
		else this.make(pass)
		return pass
	}

	/** The defs a game declares (`GameView.world.passes`): each by its `wgsl`, or its maker's */
	addDefs(defs: readonly PicturePassDef[] | undefined): void {
		for (const { make, wgsl, ...options } of defs ?? []) {
			if (wgsl !== undefined) this.add(wgsl, options)
			else if (make) this.add(make, options)
		}
	}

	/** The passes added, in the order they were */
	get passes(): readonly LitePicturePass[] {
		return this.list
	}

	/** Each pass's renderer side on or off as it should be: on, and the picture finished or the pass essential */
	frame(): void {
		for (const pass of this.list) if (pass.pass) pass.pass.enabled = pass.enabled && (this.finishedNow || pass.essential)
		for (const pass of this.list)
			if (pass.pass?.error && !pass.said) {
				pass.said = true
				pass.failed = true
				this.onError(pass.name, new Error(pass.pass.error))
			}
	}

	private refuse(pass: LitePicturePass): void {
		pass.failed = true
		this.onError(pass.name, new Error(NO_WGSL))
	}

	private make(pass: LitePicturePass): void {
		const { source } = pass
		let made: LitePassWgsl | Promise<LitePassWgsl>
		try {
			made = typeof source === 'function' ? source({ before: pass.before, linear: pass.before === 'taa' || pass.before === 'tone' }) : source
		} catch (error) {
			pass.failed = true
			this.onError(pass.name, error)
			return
		}
		if (!(made instanceof Promise)) return this.took(pass, made)
		pass.making = true
		made.then(
			(done) => {
				pass.making = false
				this.took(pass, done)
			},
			(error: unknown) => {
				pass.making = false
				pass.failed = true
				if (!pass.removed) this.onError(pass.name, error)
			}
		)
	}

	/** Its WGSL known: the renderer's pass made, on as it should be; a maker's answer that is none refused */
	private took(pass: LitePicturePass, made: unknown): void {
		if (pass.removed) return
		const wgsl = wgslOf(made)
		if (wgsl === undefined) return this.refuse(pass)
		try {
			pass.pass = this.post.addPass(LITE_PLACES[pass.before], wgsl, { name: pass.name, order: pass.order, enabled: pass.enabled && (this.finishedNow || pass.essential) })
		} catch (error) {
			pass.failed = true
			this.onError(pass.name, error)
		}
	}

	remove(pass: LitePicturePass): void {
		if (pass.removed) return
		pass.removed = true
		const at = this.list.indexOf(pass)
		if (at >= 0) this.list.splice(at, 1)
		pass.pass?.remove()
		pass.pass = undefined
	}

	/** Every pass taken out and let go of */
	dispose(): void {
		for (const pass of [...this.list]) this.remove(pass)
	}
}
