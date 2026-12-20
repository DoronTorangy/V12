/**
 * The warm-up on the renderer of our own (`client.warm`, `GameView.world.warm`): the client's (`client/warm.ts`) with
 * its say and its run as they are (`resolveWarm`, `runWarmJobs`, `client/warmLook.ts`), its pieces this renderer's:
 *
 * - **an effect** (`fx`): played once where the camera looks, held for the frames behind the loading screen to draw (or
 *   stopped at once in the background), so that its streams are made (a kind of particles a blend, the glow's rods and
 *   plates, the trails, the marks on the ground) and the pictures of its particles drawn into the effects' sheets;
 *   ready once the renderer has made every pipeline asked so far ready (`renderer.ready()`) and the sheets theirs. The
 *   effects held are stopped at once, their particles cleared, as the warm-up ends;
 * - **a unit type up close** (`units`): the model its look is drawn with read ahead (`UnitsView.prepare`), what the
 *   first unit of it to come up close would wait on, its pipelines made by the frames that draw it. A type of parts,
 *   or of no look, is `none` or `unknown`; one whose model cannot be read, `failed`. Its copies are the batches' (a
 *   copy is a place in a batch on this renderer: nothing to build ahead), its colours its copies' (no material a
 *   colour);
 * - **the transitions** (`transitions`): the stages' shaders are the renderer's own, made with the first cut's frame
 *   (`LiteTransitionPass.warm`);
 * - **the view** is what `LiteGameClient.prepare` does itself behind the loading screen: frames drawn until a round adds
 *   nothing to wait for.
 *
 * Not here: shared models by file (`models`: the scenery reads its own as the map is drawn) and materials of a scene
 * (`materials`: there is no scene); each asked is skipped as `unknown`.
 */
import type { EntityView } from '#client/client/GameState'
import type { FxDef, FxHandle, FxPlay } from '#client/client/fx/types'
import type { ModelDef } from '#client/client/looks'
import { picks, runWarmJobs, WARM_DEFAULTS, type WarmJob, type WarmOptions, type WarmResult, type WarmSkip, type WarmWhat } from '#client/client/warmLook'

/** What the lite warm-up reads and draws with */
export interface LiteWarmHost {
	/** Resolves when every pipeline of what was made so far is ready (`Renderer.ready`) */
	ready(): Promise<void>
	/** A promise of the next frame drawn, or of a moment (`ms`) where none is */
	nextFrame(ms: number): Promise<void>
	/**
	 * How many pipelines the renderer was asked for so far (the first-seen report's count): a piece's are those asked while
	 * it is built, and those the frames after made, read as it is asked whether it is ready
	 */
	shaders?(): number
	/** Does a piece's part as the warm-up's (the first-seen report's cause, its unit type) */
	during?<T>(context: { cause: string; unit?: string }, make: () => T): T
	/** The effects, where the world plays any (`FxView`) */
	fx?: {
		names(): string[]
		get(effect: string): FxDef | undefined
		play(effect: string | FxDef, options?: FxPlay): FxHandle
		/** Steps the effects and draws them (its streams made as it is drawn) */
		update?(dt: number): void
		readonly sheets?: { ready(): Promise<void> }
	}
	/** Where the camera looks: an effect is played there */
	target(): { x: number; y: number; z: number }
	/** The entities known: the unit types on the map */
	entities(): Iterable<EntityView>
	/** Every unit type with a look */
	types(): readonly string[]
	/** The model a type's look is drawn with up close: none for a look of parts, undefined for no look */
	modelOf(type: string): ModelDef | null | undefined
	/** Reads models ahead (`UnitsView.prepare`) */
	prepare?(models: readonly ModelDef[]): Promise<void>
	/** The transitions' pass (`LiteTransitionPass`) */
	transitions?: { warm(): { ready(): boolean } | undefined }
}

/** The effects a warm-up plays, held for the frames behind the loading screen to draw: stopped as it ends */
export interface LiteWarmFx {
	readonly playing: FxHandle[]
	stop(): void
}

export function liteWarmFx(): LiteWarmFx {
	const playing: FxHandle[] = []
	return {
		playing,
		stop: () => {
			for (const handle of playing.splice(0)) handle.stop({ mode: 'at-once', clear: true })
		}
	}
}

/** What becomes ready once the frames after it are drawn and the renderer's pipelines are made: asked again till then */
function settled(host: LiteWarmHost, also?: () => Promise<unknown>): () => boolean {
	let ready = false
	let asked = false
	return () => {
		if (!asked) {
			asked = true
			void (async () => {
				// (drawn once at least, so that its streams and pictures are made, then the pipelines asked for)
				await host.nextFrame(16)
				await Promise.all([host.ready(), also?.()])
				ready = true
			})().catch(() => (ready = true))
		}
		return ready
	}
}

const skippedJob = (piece: Omit<WarmJob, 'build'>, why: WarmSkip['why']): WarmJob => ({ ...piece, build: () => why })

/** The pieces of effects (`WarmWhat.fx`): each played once where the camera looks, held for the frames or stopped at once */
export function liteFxJobs(host: LiteWarmHost, pick: WarmWhat['fx'], held?: LiteWarmFx): WarmJob[] {
	const { fx } = host
	if (!pick || !fx) return []
	const ids = pick === 'all' ? fx.names() : typeof pick === 'function' ? fx.names().filter((id) => picks(pick, id)) : [...pick]
	return ids.map((id) =>
		fx.get(id)
			? {
					kind: 'fx',
					name: id,
					build: () => {
						const handle = fx.play(id, { at: host.target() })
						// (stepped and drawn at once: its streams made now, the piece's)
						fx.update?.(0)
						if (held) held.playing.push(handle)
						else handle.stop({ mode: 'at-once', clear: true })
						return { ready: settled(host, () => fx.sheets?.ready() ?? Promise.resolve()), done: () => {} }
					}
				}
			: skippedJob({ kind: 'fx', name: id }, 'unknown')
	)
}

/** The pieces of unit types (`WarmWhat.units`): the model each is drawn with up close read ahead */
export function liteUnitJobs(host: LiteWarmHost, asked: WarmWhat['units']): WarmJob[] {
	const units = asked ?? WARM_DEFAULTS.units
	if (units === false) return []
	let types: readonly string[]
	if (units === 'map') {
		const seen = new Set<string>()
		for (const entity of host.entities()) if (entity.isUnit) seen.add(entity.def.id)
		types = [...seen]
	} else if (units === 'all') types = host.types()
	else types = typeof units === 'function' ? host.types().filter((type) => picks(units, type)) : [...units]
	return types.map((type) => {
		const model = host.modelOf(type)
		if (model === undefined) return skippedJob({ kind: 'unit', name: type, unit: type }, 'unknown')
		if (model === null || !host.prepare) return skippedJob({ kind: 'unit', name: type, unit: type }, 'none')
		const prepare = host.prepare
		return {
			kind: 'unit',
			name: type,
			model: model.src,
			unit: type,
			build: () => {
				let read = false
				let failed = false
				const loading = prepare([model]).then(
					() => (read = true),
					() => (failed = true)
				)
				const pipelines = settled(host, () => loading)
				return { ready: () => failed || (read && pipelines()), done: () => {} }
			}
		}
	})
}

/** The piece of the transitions (`WarmWhat.transitions`): the client's `transitionJobs` on `LiteTransitionPass` */
export function liteTransitionJobs(pass: LiteWarmHost['transitions'], asked: WarmWhat['transitions']): WarmJob[] {
	const wanted = asked ?? WARM_DEFAULTS.transitions
	if (wanted === false || !pass) return []
	const ids = wanted === true ? [] : wanted
	return [
		{
			kind: 'transition',
			name: ids.length ? ids.join(', ') : 'cut',
			build: () => {
				const made = pass.warm()
				return made ? { ready: () => made.ready(), done: () => {} } : 'none'
			}
		}
	]
}

/** What this renderer has no piece of: skipped as `unknown`, each */
function unknownJobs(what: WarmWhat): WarmJob[] {
	const models = (what.models ?? []).map((model) => skippedJob({ kind: 'model', name: typeof model === 'string' ? model : model.src }, 'unknown'))
	const materials = Array.isArray(what.materials)
		? what.materials.map((material) => skippedJob({ kind: 'material', name: typeof material === 'string' ? material : material.name }, 'unknown'))
		: []
	return [...models, ...materials]
}

/**
 * A warm-up on the renderer: its pieces made (the units', the effects', the transitions'), run in their time as the
 * client's are (`runWarmJobs`), the effects held for the frames (`held`, behind the loading screen) stopped as it ends
 */
export function runLiteWarm(host: LiteWarmHost, what: WarmWhat, options: WarmOptions = {}, held?: LiteWarmFx): Promise<WarmResult> {
	const background = options.priority === 'background'
	const hold = held && !background ? held : undefined
	const jobs: WarmJob[] = [
		...liteUnitJobs(host, what.units),
		...unknownJobs(what),
		...liteFxJobs(host, what.fx, hold),
		...liteTransitionJobs(host.transitions, what.transitions)
	]
	// (what a piece makes is mostly made by the frames after it is built: an effect's streams as it is drawn, a unit's
	// batches as its model comes. The count the run reads is read again as a piece is built and as it is asked whether
	// it is ready, so what the frames between made is the piece's asked next: one piece at a time, its own)
	let counted = host.shaders?.() ?? 0
	const read = () => (counted = host.shaders?.() ?? counted)
	const counting = (job: WarmJob): WarmJob => ({
		...job,
		build: () => {
			const built = job.build()
			read()
			if (typeof built === 'string') return built
			return {
				ready: () => {
					read()
					return built.ready()
				},
				done: (ready) => built.done(ready)
			}
		}
	})
	return runWarmJobs(jobs.map(counting), options, {
		nextFrame: (ms) => host.nextFrame(ms),
		shaders: () => counted,
		during: (job, make) => (host.during ? host.during({ cause: 'warm', ...(job.unit && { unit: job.unit }) }, make) : make())
	}).finally(() => hold?.stop())
}
