/**
 * The warm-up's say and its run, with no renderer in it (`warm.ts` draws its pieces on Babylon's scene, the renderer of
 * our own on its own: `lite/client/warm.ts`): what is warmed (`WarmWhat`), how (`WarmOptions`), as the game and the map
 * say it (`resolveWarm`), and the pieces run in their time (`runWarmJobs`)
 */
import type { MapEnvironment, PlayerId, PlayerState } from '@v12-engine/engine'
import type { ModelDef } from './looks'
import type { Rgb } from './render/kit'

/*
 * The warm-up (`client.warm`, `GameView.world.warm`): what would be compiled and built the first time it is drawn
 * (a unit's copy with its own skeleton as it comes up close, the shaders of its material in every pass: the view's
 * with the picture's prepass and the temporal pass's velocity, the sun's shadows, the glow; a shared model, an effect's
 * particles, a transition's pass) made ahead, behind the loading screen or a piece a frame, so that the frame that
 * first draws it does not. Measured on the campaign starter's Homecoming: its intro hitched as the first knights came
 * up close, their copies built and their shaders compiled in the frame (`FirstSeen`)
 */

/**
 * Which of something is warmed: every one there is that the default takes, a list, or a test of each
 *
 * @beta
 */
export type WarmPick<T> = readonly T[] | ((item: T) => boolean)

/**
 * What a warm-up makes ahead (`client.warm`, `GameView.world.warm`). Left out, each is as `WARM_DEFAULTS` says: the
 * unit types on the map, in their owners' colours, the model each is drawn with up close, as many copies as there are
 * of it (4 at most), and the transitions' pass
 *
 * @beta
 */
export interface WarmWhat {
	/**
	 * The unit types whose copies are built and compiled: `map` (the types of the units on the map, `units` when left
	 * out), `all` (every type whose model has loaded), a list, a test of each type, or `false` for none. A type whose
	 * model has not loaded is skipped (`not loaded`)
	 */
	units?: false | 'map' | 'all' | WarmPick<string>
	/**
	 * The players' colours each unit type is warmed in: `owners` (the colours of the players who have units of the type
	 * on the map, or every player's where none does: the default), `players` (every player's but the neutral's), a list
	 * of player ids or colours, or a test of each player. A model whose material has no cells in the player's colour is
	 * one material whatever the colour: one copy of it serves them all only where it is the colour asked
	 */
	colors?: 'owners' | 'players' | readonly (PlayerId | Rgb)[] | ((player: PlayerState) => boolean)
	/**
	 * Which of a unit's levels of detail are warmed (`ModelDef.detail`, `GameView.world.detail`): `near` (the model it
	 * is drawn with up close, the default), `all` (each level drawn with a model whose file has loaded), or levels by
	 * index (0 the nearest). A level of a model made in the page, a picture or nothing is skipped
	 */
	levels?: 'near' | 'all' | readonly number[]
	/**
	 * How many copies of each unit type, colour and level are built and kept for the units that come up close to take
	 * (they are let go of past 24): `map` (as many as there are units of it on the map, 4 at most, 1 at least: the
	 * default), or a number. One compiles the shaders; the rest spare the frames the build of each
	 */
	copies?: 'map' | number
	/**
	 * Models by file or as said (`ModelDef`), drawn as shared meshes (the scenery's, the buildings', copies of one mesh):
	 * their mesh built and compiled, in no player's colour. A model of the map's scenery is compiled before the game
	 * starts anyway (`client.prepare`); this is for one that comes later
	 */
	models?: readonly (string | ModelDef)[]
	/**
	 * Materials of the scene (or their names) compiled on the meshes that draw them, or a test of each: one made in code
	 * that nothing draws yet is compiled on a plane of its own, let go of after
	 */
	materials?: WarmPick<string>
	/**
	 * Effects by id (`GameView.fx.defs`, `client.fx`), `all`, or a test of each id: each played once behind the loading
	 * screen, its particles' shaders compiled, its meshes' materials too, and drawn by the view's piece so that the
	 * pipelines its draws need are made (WebGPU makes one as a draw first needs it: an effect not warmed stops the
	 * frame of its first cast for them); then stopped, its systems put back in the pool. In the background (the game
	 * running) or without the view's piece, stopped before a frame draws it. None when left out
	 */
	fx?: 'all' | WarmPick<string>
	/**
	 * The transitions between a cinematic's shots: `true` (the cut's pass and its copy made ahead: the default),
	 * transitions by id (a game's own with a mask or a pass of its own, its pass made too), or `false`. A cinematic
	 * that starts makes the cut's ahead anyway
	 */
	transitions?: boolean | readonly string[]
	/**
	 * The view drawn behind the loading screen, as the camera starts, again until a drawing makes no shader that is not
	 * there: what the first frames draw that nothing else made (the ground and the water in their variants, the crowds'
	 * copies as they are drawn, the picture's passes). With `priority: 'block'` only: in the background the frames draw
	 * it anyway. Yes behind the loading screen when left out (`GameView.world.warm`); in code (`client.warm`), where
	 * the game's frames are drawn too, only when asked
	 */
	view?: boolean
}

/**
 * How a warm-up is run (`client.warm`)
 *
 * @beta
 */
export interface WarmOptions {
	/**
	 * Milliseconds it may take in all: what is not begun by then is skipped (`budget`), and what is not compiled is
	 * left to compile as it is drawn. 4000 when left out
	 */
	budgetMs?: number
	/**
	 * `block`: everything as fast as it can, its pieces built together and compiled side by side, the frames waiting on
	 * it (behind a loading screen: the default); `background`: one piece a frame, its shaders compiled while the game
	 * goes on (a piece is a copy built: a few milliseconds of that frame)
	 */
	priority?: 'block' | 'background'
	/** Stops it: what is not begun is skipped (`aborted`), what was is let go of where it was not done */
	signal?: AbortSignal
	/** Told as each piece is done or skipped: how many of how many, and the piece */
	onProgress?: (progress: WarmProgress) => void
	/**
	 * In the background, whether the next piece waits (asked before each, a frame at a time): the client's warm-up of
	 * the types loaded later waits while a cinematic plays, whose frames are the ones a hitch shows most in. The time
	 * waited is not taken from `budgetMs`
	 */
	waitWhile?: () => boolean
}

/**
 * A warm-up as the game declares it (`GameView.world.warm`, `MapEnvironment.warm`): what (`WarmWhat`) and how
 * (`WarmOptions`, without what only code has), and whether the types loaded later are warmed as they come
 *
 * @beta
 */
export interface WarmLook extends WarmWhat, Omit<WarmOptions, 'signal'> {
	/**
	 * Whether the unit types whose models load after the game started (`GameView.files.later`, the models behind,
	 * `client.loadUnits`) are warmed as they come, in the background. Yes when left out
	 */
	later?: boolean
	/** Told what the warm-up behind the loading screen did (`client.warmed`) */
	onWarmed?: (result: WarmResult) => void
}

/**
 * What the game's warm-up is decided by, where it is a function (`GameView.world.warm`)
 *
 * @beta
 */
export interface WarmContext {
	/** The scene the game is played in, by its name (`runGame`'s): a menu's, a mission's */
	scene?: string
	/** The look of the map played (its own `warm` is laid over what this gives back) */
	map?: MapEnvironment
}

/**
 * The game's say of its warm-up (`GameView.world.warm`): `false` for none behind the loading screen (`client.warm`
 * still warms what code asks), what to warm and how (`WarmLook`), or a function deciding it by scene and map
 *
 * @beta
 */
export type ViewWarm = false | WarmLook | ((context: WarmContext) => false | WarmLook | undefined)

/**
 * A piece of a warm-up done (`WarmResult.warmed`)
 *
 * @beta
 */
export interface WarmItem {
	/** What it was: a unit type's copy, a shared model, a material, an effect, a transition */
	kind: 'unit' | 'model' | 'material' | 'fx' | 'transition' | 'view'
	/** Its name: the unit type, the model's file, the material's, the effect's id, the transition's, `view` */
	name: string
	/** A unit's model file */
	model?: string
	/** The player's colour, as `r,g,b` */
	color?: string
	/** A unit's level of detail (0 the nearest) */
	level?: number
	/** Milliseconds it took, from its start to its shaders compiled */
	ms: number
	/** Of that, milliseconds building it (on the page's thread) */
	buildMs: number
	/** Shaders it compiled that were not yet (the rest were there already) */
	shaders: number
	/** Whether all of it was compiled in time: not, it compiles as it is first drawn */
	ready: boolean
}

/**
 * A piece of a warm-up skipped, and why: `budget` (not begun in its time), `aborted`, `not loaded` (its model has not),
 * `unknown` (no such type, model, material, effect or transition), `none` (nothing to warm: a type of parts, a level
 * of nothing), `full` (as many copies kept as there may be)
 *
 * @beta
 */
export interface WarmSkip {
	/** What it is of (`WarmItem.kind`) */
	kind: WarmItem['kind']
	/** Its name: the unit type, the model's file, the material, the effect or the transition */
	name: string
	/** The player's colour it is in, where it has one */
	color?: string
	/** Its level of detail, where it has one */
	level?: number
	/** Why it is skipped */
	why: 'budget' | 'aborted' | 'not loaded' | 'unknown' | 'none' | 'full' | 'failed'
}

/**
 * How far a warm-up is (`WarmOptions.onProgress`)
 *
 * @beta
 */
export interface WarmProgress {
	/** Pieces done or skipped */
	done: number
	/** Pieces in all */
	total: number
	/** The piece just done, or skipped */
	item?: WarmItem
	/** The piece just skipped, and why */
	skipped?: WarmSkip
}

/**
 * What a warm-up did (`client.warm`, `client.warmed`)
 *
 * @beta
 */
export interface WarmResult {
	/** Each piece done, in the order it was */
	warmed: WarmItem[]
	/** Each piece skipped, and why */
	skipped: WarmSkip[]
	/** Milliseconds it took */
	ms: number
	/** Shaders it compiled in all */
	shaders: number
	/** Whether it ran out of its budget (`budgetMs`) */
	timedOut: boolean
}

/**
 * What a warm-up does when nothing says otherwise (`WarmWhat`, `WarmOptions`)
 *
 * @beta
 */
export const WARM_DEFAULTS: Readonly<{
	units: 'map'
	colors: 'owners'
	levels: 'near'
	copies: 'map'
	transitions: true
	budgetMs: number
	priority: 'block'
	mostCopies: number
}> = { units: 'map', colors: 'owners', levels: 'near', copies: 'map', transitions: true, budgetMs: 4000, priority: 'block', mostCopies: 4 }

/**
 * A piece of a warm-up as the one who knows it makes it (the units, the library, the effects, the transitions): what
 * it is, and how it is built
 *
 * @beta
 */
export interface WarmJob {
	/** What it is of (`WarmItem.kind`) */
	kind: WarmItem['kind']
	/** Its name: the unit type, the model's file, the material, the effect or the transition */
	name: string
	/** The model's file it builds, where it builds one */
	model?: string
	/** The player's colour it is in, where it has one */
	color?: string
	/** Its level of detail, where it has one */
	level?: number
	/** The unit type it is of, for the first-seen report */
	unit?: string
	/** Builds what is compiled, or says why it is not (`WarmSkip.why`) */
	build(): WarmBuilt | WarmSkip['why']
}

/**
 * What a piece built: whether all of it is compiled (asked again until it is, or the time is up: asking starts what is
 * not), and what is done with it after
 *
 * @beta
 */
export interface WarmBuilt {
	/** Whether all of it is compiled: asking starts what is not */
	ready(): boolean
	/** Told once, as the piece ends: whether it was ready, for what is kept of it (a copy kept for a unit) or let go of */
	done(ready: boolean): void
}

/**
 * What a warm-up's pieces are run on (`runWarmJobs`): the frames, and the shaders made so far
 *
 * @internal
 */
export interface WarmMeans {
	/** A promise of the next frame drawn, or of a moment (`ms`) where none is */
	nextFrame(ms: number): Promise<void>
	/** How many shaders (or pipelines) were made so far: a piece's are those made while it is built and asked */
	shaders(): number
	/** Does a piece's part as the piece's own (the first-seen report's cause) */
	during?<T>(job: WarmJob, make: () => T): T
}

/** Milliseconds between two asks of whether what was built is compiled, behind the loading screen */
const POLL = 8

/**
 * Runs a warm-up's pieces (`WarmJob`), on what draws them (`WarmMeans`: the client's scene, the renderer of our own) in its time and as its priority says: `block` builds them all and compiles them
 * side by side, asking every few milliseconds; `background` builds one a frame and goes on to the next once it is
 * compiled, the frames between drawn. Each piece's shaders counted by the first-seen report (made under `warm`)
 *
 * @internal
 */
export async function runWarmJobs(jobs: readonly WarmJob[], options: WarmOptions, means: WarmMeans): Promise<WarmResult> {
	const start = performance.now()
	let until = start + (options.budgetMs ?? WARM_DEFAULTS.budgetMs)
	const background = (options.priority ?? WARM_DEFAULTS.priority) === 'background'
	const result: WarmResult = { warmed: [], skipped: [], ms: 0, shaders: 0, timedOut: false }
	const total = jobs.length
	let done = 0
	const tell = (progress: Omit<WarmProgress, 'done' | 'total'>) => options.onProgress?.({ done: ++done, total, ...progress })
	const skip = (job: WarmJob, why: WarmSkip['why']) => {
		const skipped: WarmSkip = {
			kind: job.kind,
			name: job.name,
			...(job.color && { color: job.color }),
			...(job.level !== undefined && { level: job.level }),
			why
		}
		result.skipped.push(skipped)
		if (why === 'budget') result.timedOut = true
		tell({ skipped })
	}
	type Running = { job: WarmJob; built: WarmBuilt; begun: number; buildMs: number; shaders: number }
	/** Does a piece's part under `warm`, of its unit, counting the shaders it made (the report's count before and after) */
	const counted = <T>(job: WarmJob, make: () => T, into?: Running): T & {} => {
		const before = means.shaders()
		try {
			return (means.during ? means.during(job, make) : make()) as T & {}
		} finally {
			const made = Math.max(0, means.shaders() - before)
			if (into) into.shaders += made
			else lastShaders = made
		}
	}
	let lastShaders = 0
	const finish = (running: Running, ready: boolean) => {
		const { job, built, begun, buildMs } = running
		counted(job, () => built.done(ready), running)
		const item: WarmItem = {
			kind: job.kind,
			name: job.name,
			...(job.model && { model: job.model }),
			...(job.color && { color: job.color }),
			...(job.level !== undefined && { level: job.level }),
			ms: performance.now() - begun,
			buildMs,
			shaders: running.shaders,
			ready
		}
		result.warmed.push(item)
		tell({ item })
	}
	const begin = (job: WarmJob): Running | undefined => {
		const begun = performance.now()
		let built: WarmBuilt | WarmSkip['why']
		try {
			built = counted(job, () => job.build())
		} catch {
			built = 'failed'
		}
		if (typeof built === 'string') {
			skip(job, built)
			return undefined
		}
		return { job, built, begun, buildMs: performance.now() - begun, shaders: lastShaders }
	}
	const ready = (running: Running) => {
		try {
			return counted(running.job, () => running.built.ready(), running)
		} catch {
			return true
		}
	}
	const out = () => (options.signal?.aborted ? 'aborted' : performance.now() > until ? 'budget' : undefined)
	if (background) {
		for (const job of jobs) {
			// (what it waits is not its time)
			for (let waited = performance.now(); options.waitWhile?.() && !options.signal?.aborted; waited = performance.now()) {
				await means.nextFrame(100)
				until += performance.now() - waited
			}
			const why = out()
			if (why) {
				skip(job, why)
				continue
			}
			const running = begin(job)
			if (!running) continue
			// compiled over the frames that follow, the game going on
			let compiled = ready(running)
			while (!compiled && !out()) {
				await means.nextFrame(16)
				compiled = ready(running)
			}
			finish(running, compiled)
			// one piece a frame
			await means.nextFrame(16)
		}
	} else {
		const running: Running[] = []
		for (const job of jobs) {
			const why = out()
			if (why) skip(job, why)
			else {
				const made = begin(job)
				if (made) running.push(made)
			}
		}
		// compiled side by side: asked again until each is, or the time is up
		let left = running.filter((each) => {
			if (!ready(each)) return true
			finish(each, true)
			return false
		})
		while (left.length && !out()) {
			await new Promise((done) => setTimeout(done, POLL))
			left = left.filter((each) => {
				if (!ready(each)) return true
				finish(each, true)
				return false
			})
		}
		for (const each of left) finish(each, false)
		if (left.length && !options.signal?.aborted) result.timedOut = true
	}
	result.ms = performance.now() - start
	result.shaders = result.warmed.reduce((sum, item) => sum + item.shaders, 0)
	return result
}

/**
 * The warm-up behind the loading screen as it is said, the first that says it: the scene's (`runGame`'s, a
 * `PrepareOptions.warm`), the map's (`MapEnvironment.warm`) laid over the game's (`GameView.world.warm`, or what its
 * function gives back for the scene and the map). `false` anywhere is none. The defaults where nothing says
 *
 * @internal
 */
export function resolveWarm(view: ViewWarm | undefined, context: WarmContext, given?: false | WarmLook): false | WarmLook {
	if (given === false) return false
	const game = typeof view === 'function' ? view(context) : view
	const map = context.map?.warm
	if (game === false || map === false) return false
	return { ...game, ...map, ...given }
}

/** A player's colour as the report and the warm-up say it: `r,g,b`, to three places */
export function colorKey(color: readonly number[]): string {
	return color.map((c) => Math.round(c * 1000) / 1000).join(',')
}

/**
 * Whether a warm-up's pick takes an item: every one where nothing is picked, those listed, those a test says
 *
 * @internal
 */
export function picks<T>(pick: WarmPick<T> | undefined, item: T): boolean {
	if (pick === undefined) return true
	return typeof pick === 'function' ? (pick as (item: T) => boolean)(item) : pick.includes(item)
}


declare module '@v12-engine/engine' {
	interface MapEnvironment {
		/**
		 * The warm-up behind the loading screen on this map (`WarmLook`, laid over the game's `GameView.world.warm`), or
		 * `false` for none on it
		 */
		warm?: false | WarmLook
	}
}
