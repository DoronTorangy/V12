/**
 * The client's caps (`GameView.world.limits`): how many of a thing it draws, plays or counts at once, and how often some
 * work is done. Each is the number it has always been when left out. What a game that brings thousands of units, or
 * plays on a weak machine, tunes: the defaults are what suits an ordinary game on an ordinary machine
 */

/**
 * The caps a game sets (`GameView.world.limits`)
 *
 * @beta
 */
export interface ViewLimits {
	/** Lights drawn at once at low quality (`LightsQuality`): of those in view, the nearest to what the camera looks at. 32 when left out */
	lights?: number
	/** Sounds that play at once: past it, a new one is let go. 24 when left out */
	voices?: number
	/** Splash particles at once, where rain falls on the ground (`MapWeather`). 400 when left out */
	splashes?: number
	/** Places weather falls in (`MapWeather.areas`), drawn at once: the rest are left out. 8 when left out */
	weatherAreas?: number
	/**
	 * Areas of mist (`MapMist.areas`) drawn at once: the rest are left out. Each is a uniform and a part of the
	 * shader of every material that takes mist, so more of them cost every pixel that has mist. 8 when left out
	 */
	mistAreas?: number
	/** Seconds between two uploads of the ground paint's mask (`groundPaint`), while cells come in or go. 1/30 when left out */
	groundPaintEvery?: number
	/** The longest stretch of time simulated in one frame, in seconds: a slower frame slows the game down instead of spiralling. 0.1 when left out */
	frameTime?: number
	/** Seconds between two updates of the HUD. 0.1 when left out */
	uiInterval?: number
	/**
	 * Seconds between two workings out of what is in view while the camera is still (`ViewRest`): the frames between are
	 * drawn from the list as it was, each thing in it placed anew. A mesh shown or hidden, one that walks into the view, a
	 * level of detail and a skeleton's pose wait for the next, at most this long; a camera that moves and a mesh made or
	 * let go work it out at once. 0 works it out every frame, as Babylon does. 1/64 when left out
	 */
	viewEvery?: number
}

/**
 * The caps as they are when a game sets none
 *
 * @internal
 */
export const DEFAULT_LIMITS: Limits = Object.freeze({
	lights: 32,
	voices: 24,
	splashes: 400,
	weatherAreas: 8,
	mistAreas: 8,
	groundPaintEvery: 1 / 30,
	frameTime: 0.1,
	uiInterval: 0.1,
	viewEvery: 1 / 64
})

/**
 * A game's caps, the defaults for what it leaves out: what a client holds and hands to the parts that read them, each
 * client its own (the editor's scene and the game played in it are two). A number that is not at least 1 (0 for the
 * intervals) is left out, the default taken
 *
 * @beta
 */
export function limitsOf(set: ViewLimits | undefined = {}): Limits {
	const limits: Required<ViewLimits> = { ...DEFAULT_LIMITS }
	const least: Record<keyof ViewLimits, number> = {
		lights: 1,
		voices: 1,
		splashes: 1,
		weatherAreas: 1,
		mistAreas: 1,
		groundPaintEvery: 0,
		frameTime: 0.001,
		uiInterval: 0,
		viewEvery: 0
	}
	const integers = ['lights', 'voices', 'splashes', 'weatherAreas', 'mistAreas'] as const
	for (const key of Object.keys(DEFAULT_LIMITS) as (keyof ViewLimits)[]) {
		const value = set[key]
		const kept = typeof value === 'number' && Number.isFinite(value) && value >= least[key]
		limits[key] = kept ? (integers.includes(key as (typeof integers)[number]) ? Math.floor(value) : value) : DEFAULT_LIMITS[key]
	}
	return Object.freeze(limits)
}

/**
 * The caps as a client holds them
 *
 * @beta
 */
export type Limits = Readonly<Required<ViewLimits>>
