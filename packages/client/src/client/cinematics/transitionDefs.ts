import type { Vec2 } from '@v12-engine/engine'
import type { CinematicPose } from '#client/client/RtsCamera'
import type { ScreenColor } from '#client/client/screenState'
import type { Ease } from '#client/client/viewTimers'

/*
 * What a transition between two shots is, as data (`transition.ts` draws them): how one is played, what one is, the
 * client's own by name, the registry a cinematic names them in. Nothing here draws: what plays a cinematic reads
 * these without the pass's code (`transition.ts` gives every name here again)
 */

/**
 * How a transition is played: how long (0.6 s when left out), along which curve, through which colour (a fade, a
 * flash), which way (a wipe's angle in radians, 0 from left to right; a push's or a slide's direction), where on the
 * screen (an iris's centre: a point of the map or a unit, found as it plays), the shape of an iris, how soft its edge
 * is, and whether it goes the other way (an iris closing on the point, rather than opening from it)
 *
 * @beta
 */
export interface TransitionOptions {
	/** Seconds the transition takes; 0.6 when left out and its def says nothing */
	seconds?: number
	/** The curve of the transition's progress over its seconds: an `Ease` or its name */
	ease?: Ease | string
	/** The colour a fade or flash goes through */
	color?: ScreenColor
	/** Angle in radians a wipe moves along, 0 from left to right */
	angle?: number
	/** Which way a push or slide moves */
	direction?: 'left' | 'right' | 'up' | 'down'
	/** Centre of an iris: a map point, a unit by name or an entity by id, found as the transition plays */
	at?: Vec2 | { unit: string } | { entity: number }
	/** The shape of an iris */
	shape?: 'circle' | 'diamond' | 'star'
	/** How soft the edge of a wipe or iris is, as a share of the picture */
	soft?: number
	/** Whether it runs the other way, as an iris closing on its point instead of opening from it */
	reverse?: boolean
	/**
	 * Where the old picture comes from: the last frame kept (`kept`, when left out: one copy, for a cut from a shot that
	 * stands still at its end), or the old shot's camera still drawing for the transition's length (`live`: a dissolve
	 * between two moving shots, at the price of a second render of the scene a frame)
	 */
	source?: 'kept' | 'live'
	/**
	 * For `live`: the old shot, a pose, or where it is so many seconds into the transition (it goes on moving). The pose
	 * the camera had as the transition began when left out (a camera key's goes on as it was moving)
	 */
	old?: CinematicPose | ((seconds: number) => CinematicPose)
}

/**
 * What a transition is: its id, and how it is drawn: one of the client's (`builtIn`), or a mask of a game's own
 * (`maskWGSL`: the body of `fn mask(uv: vec2f, t: f32, at: vec2f, soft: f32) -> f32` in WGSL, 1 where the old picture
 * shows and 0 the new)
 *
 * @beta
 */
export interface TransitionDef {
	/** The transition's key in its registry, as `cut.transition` names it */
	id: string
	/** What it is, for the editor's list */
	name?: string
	/** The client's own transition to draw this one with */
	builtIn?: BuiltInTransition
	/** Body of the WGSL `mask` function for a transition of the game's own; 1 where the old picture shows, 0 the new */
	maskWGSL?: string
	/** How it is played when the call says nothing: its own seconds, colour, angle... */
	defaults?: TransitionOptions
}

/**
 * The transitions the client draws itself
 *
 * @beta
 */
export type BuiltInTransition = 'cut' | 'fade' | 'dissolve' | 'wipe' | 'iris' | 'push' | 'slide' | 'blur' | 'zoom' | 'flash'

/** @internal */
export const KINDS: Record<BuiltInTransition, number> = { cut: 0, fade: 1, dissolve: 2, wipe: 3, iris: 4, push: 5, slide: 6, blur: 7, zoom: 8, flash: 9 }
/** The shapes of an iris, by the number the transition's shader reads @internal */
export const SHAPES = { circle: 0, diamond: 1, star: 2 } as const
/** The ways a wipe, a push or a slide goes, as the angle the transition's shader reads @internal */
export const DIRECTIONS = { right: 0, up: Math.PI / 2, left: Math.PI, down: -Math.PI / 2 } as const

const BUILT_INS: TransitionDef[] = [
	{ id: 'cut', name: 'Cut', builtIn: 'cut' },
	{ id: 'fade', name: 'Fade through a colour', builtIn: 'fade', defaults: { color: 'black' } },
	{ id: 'dissolve', name: 'Dissolve', builtIn: 'dissolve' },
	{ id: 'wipe', name: 'Wipe', builtIn: 'wipe', defaults: { soft: 0.05 } },
	{ id: 'iris', name: 'Iris', builtIn: 'iris', defaults: { soft: 0.02 } },
	{ id: 'push', name: 'Push', builtIn: 'push' },
	{ id: 'slide', name: 'Slide', builtIn: 'slide' },
	{ id: 'blur', name: 'Blur away', builtIn: 'blur' },
	{ id: 'zoom', name: 'Zoom through', builtIn: 'zoom' },
	{ id: 'flash', name: 'Flash', builtIn: 'flash', defaults: { color: 'white', seconds: 0.4 } }
]

/**
 * The transitions known: the client's own and a game's (`add`), by id. One of an id already there takes its place
 *
 * @beta
 */
export class TransitionRegistry {
	private readonly defs = new Map<string, TransitionDef>()

	constructor(defs: Iterable<TransitionDef> = BUILT_INS) {
		for (const def of defs) this.add(def)
	}

	/** Puts a transition into the registry under its id, replacing one already there */
	add(def: TransitionDef): void {
		this.defs.set(def.id, def)
	}

	/** Gives the transition with this id, or `undefined` when none is known */
	get(id: string): TransitionDef | undefined {
		return this.defs.get(id)
	}

	/** Gives every transition known, the client's own and a game's, in the order added */
	list(): TransitionDef[] {
		return [...this.defs.values()]
	}
}

/**
 * The seconds a transition takes when neither the call nor its def says
 *
 * @internal
 */
export const TRANSITION_SECONDS = 0.6
