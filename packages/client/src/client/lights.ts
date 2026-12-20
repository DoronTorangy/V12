import type { CellRect } from '@v12-engine/engine'
import type { MapLightSource } from '#client/client/maps/looks'
import type { MapLamps } from '#client/client/maps/looks'
import type { Rgb } from '#client/client/render/kit'

/**
 * What a light is on at, given the hour and how much daylight there is: 0 off, 1 fully on
 *
 * @beta
 */
export type LightWhen = 'night' | 'always' | ((at: { hour: number | undefined; daylight: number }) => number)

/**
 * A light of the scene: a lamp, a torch, a glowing rune. Only drawn: what other players must see is the game's to
 * say through the simulation, and its view to light
 *
 * @beta
 */
export interface LightDef {
	/** What it is called: code finds it by it (`WorldLights.named`); a map's light has its own */
	name?: string
	/** Where it is, in the world; or, with `follow`, from that node, in its own units */
	x: number
	/** The light's height in the world */
	y: number
	/** The light's z position in the world */
	z: number
	/** All around it (`point`, the default), or a cone (`spot`) */
	kind?: 'point' | 'spot'
	/** For a spot: which way it shines (down when left out), and how wide its cone is, in radians (0.8) */
	direction?: Rgb
	/** How wide its cone is, in radians: 0.8 when left out */
	angle?: number
	/** Its colour, 0..1 (a warm white when left out) */
	color?: Rgb
	/** How bright, about 0..3 (1) */
	intensity?: number
	/** How far it reaches, in cells (8): nothing past it is lit */
	range?: number
	/** When it is on: at night (the default: it comes up as the sun goes down), always, or as a function says */
	when?: LightWhen
	/** Off, whatever `when` says: a lamp put out (`handle.set({ on: false })`). On when left out */
	on?: boolean
	/** How much it shines on what is smooth, 0..1, of its colour (0.25) */
	specular?: number
	/** For a spot: how its light falls off from the middle of the cone to its edge, 0 even to 10 and more tight (2) */
	focus?: number
	/** Which are drawn first where not all are (quality `low`, a renderer that cannot draw them together): higher first, then the nearest */
	priority?: number
	/** How much it flickers, 0..1, and how fast (a torch: 0.25): steady when left out */
	flicker?: number | { amount: number; speed?: number }
	/**
	 * A glowing ball where it is, in its colour, this wide in cells: the light seen, not only what it lights (a rune, a
	 * will-o'-wisp, a lamp with no model). Brighter and bigger as the light is, flickering with it, glowing past its
	 * edges where the scene glows (`WorldGlow`). None when left out
	 */
	halo?: number
}

/**
 * A light added to the scene: changed, or taken away again
 *
 * @beta
 */
export interface LightHandle {
	/** The light's description, as it is now */
	readonly def: Readonly<LightDef>
	/** Changes some of the light's description; it takes effect at once */
	set(change: Partial<LightDef>): void
	/** Takes the light away */
	dispose(): void
}

/**
 * How many lights are drawn: none, the nearest few in view and steady, or all of them (`QualityKnobs.lights`)
 *
 * @beta
 */
export type LightsQuality = 'off' | 'low' | 'high'

/**
 * The most lights drawn at low quality: the nearest to what the camera looks at
 *
 * @internal
 */
export const LOW_LIGHTS = 32

/** How dark it is when a light that is on at night is fully on, and from how dark it starts to come up */
const NIGHT_FROM = 0.25

const NIGHT_FULL = 0.75

/**
 * How much it is night, 0..1, for what comes up as the sun goes down: 0 until it is as dark as `lamps.from` says, 1
 * once it is as dark as `full` (`MapLamps`), smoothly between. `daylight` is 1 by day, 0 at night
 *
 * @internal
 */
export function nightOf(daylight: number, lamps: Pick<MapLamps, 'from' | 'full'> = {}): number {
	const from = lamps.from ?? NIGHT_FROM
	const full = lamps.full ?? NIGHT_FULL
	const t = Math.min(1, Math.max(0, (1 - daylight - from) / Math.max(1e-3, full - from)))
	return t * t * (3 - 2 * t)
}

/**
 * When a light of a map is on (`MapLightSource.when`), as the scene's lights take it
 *
 * @internal
 */
export function mapLightWhen(when: MapLightSource['when']): LightWhen | undefined {
	if (!when || typeof when === 'string') return when
	const { from, to } = when
	// between two hours, over midnight when the first is the later
	return ({ hour }) => (hour === undefined ? 1 : (from <= to ? hour >= from && hour < to : hour >= from || hour < to) ? 1 : 0)
}

/**
 * Whether a point stands on the cells of an area or the cells round it: the ground's height at a point is of its
 * cell's corners, and a change to an area's cells moves the corners on its edge
 *
 * @internal
 */
export function nearArea(point: { x: number; z: number }, area: CellRect): boolean {
	return point.x >= area.x - 1 && point.x <= area.x + area.width + 1 && point.z >= area.z - 1 && point.z <= area.z + area.depth + 1
}
