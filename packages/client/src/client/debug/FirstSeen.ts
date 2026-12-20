
/**
 * Milliseconds a frame may take before it is over the budget, where nothing says (`FirstSeen.overMs`): a frame and a
 * half at 60 a second
 *
 * @beta
 */
export const FIRST_SEEN_OVER = 25

/**
 * How many of what was made the first time the log keeps (`FirstSeen.events`): the latest
 *
 * @beta
 */
export const FIRST_SEEN_EVENTS = 200

/**
 * How many frames over the budget the log keeps (`FirstSeen.hitches`): the latest
 *
 * @beta
 */
export const FIRST_SEEN_HITCHES = 30

/**
 * What was made the first time it was drawn (`FirstSeen`): a shader compiled (an effect Babylon had not made yet, for a
 * material and a pass), or a model built (a unit's copy with its own skeleton, a shared mesh)
 *
 * @beta
 */
export interface FirstSeenEvent {
	/** A shader compiled, or a model built */
	kind: 'shader' | 'model'
	/**
	 * A shader's effect by its shaders' names (`default`, `pbr`, `shadowMap`, `depth`, a pass of the picture's), or the
	 * model's file
	 */
	name: string
	/** The material it was compiled for, where a mesh drawn with it was found (the view's pass); a model's: none */
	material?: string
	/** The mesh it was compiled for, where one was found, or a model's root */
	mesh?: string
	/** The unit type it is of, where the one who made it said (a unit's copy, a warm-up's) */
	unit?: string
	/** A model's player colour, as `r,g,b` */
	color?: string
	/**
	 * What made it: `close-up` (a unit of a crowd given its own skeleton up close), `level` (drawn at another level of
	 * detail), `dress` (its model put on), `warm` (a warm-up, `client.warm`), `cut` (a cinematic's transition), `impostor`
	 * (a picture of a model baked for the distance, between frames), or, where
	 * nothing said, `loading` (behind the loading screen, `FirstSeen.loading`: no frame the player sees) or the frame
	 * (`frame`)
	 */
	cause: string
	/** Milliseconds of the page's thread it took where it was made: the shader's code made and handed over, the model's copy built */
	ms: number
	/** A shader's defines, as the engine made it with them: what tells two variants of one material apart */
	defines?: string
	/** A shader's: milliseconds until it was compiled and ready to draw with, where it was not at once */
	readyMs?: number
	/** Whether it was the first of its kind: a model's file and colour built before is not, a shader always is */
	first: boolean
	/** The frame it was made in (`FirstSeen.frame`) */
	frame: number
	/** When, on the page's clock (`performance.now()`) */
	at: number
}

/**
 * A frame over the budget (`FirstSeen.overMs`) and what was made the first time in it: the causes of a hitch that
 * an average hides. A frame with none was slow for another reason (the simulation, the GPU, the browser)
 *
 * @beta
 */
export interface FirstSeenHitch {
	/** The frame (`FirstSeen.frame`) */
	frame: number
	/** From its start to the next frame's, in milliseconds */
	frameMs: number
	/** When it ended, on the page's clock */
	at: number
	/** What was made the first time in it, the longest first */
	causes: FirstSeenEvent[]
	/** Their milliseconds added up */
	causeMs: number
}

/**
 * What the performance list shows of it (`PerfSample.firstSeen`): the frames over the budget with their causes, the
 * latest last, and how much was made the first time while the game played and behind the loading screen
 *
 * @beta
 */
export interface FirstSeenSample {
	/** The budget a frame is over, in milliseconds */
	overMs: number
	/** The latest frames over it, the latest last */
	hitches: FirstSeenHitch[]
	/** Shaders compiled and models built so far, and their milliseconds; `warm` those made by a warm-up */
	shaders: { count: number; ms: number; warm: number }
	/** Models built so far, and their milliseconds, and how many by a warm-up */
	models: { count: number; ms: number; warm: number }
}

/**
 * What made what is made now, as the one who makes it says (`FirstSeen.during`)
 *
 * @beta
 */
export interface FirstSeenContext {
	/** What made it (`FirstSeenEvent.cause`) */
	cause: string
	/** The unit type it is of */
	unit?: string
}
