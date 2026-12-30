/**
 * A game's own renderers on the renderer of our own: the client's `RendererFactory` and `FeatureRenderer`
 * (`client/render/kit.ts`, `GameView.renderers`) with no type of Babylon's in what they are handed
 * (spec-client-assembly.md 6.3). A game says them beside its view's other lite parts
 * (`liteView(view, { renderers: [hearthRing, …] })`); the client makes each once the world stands, tells it of every
 * snapshot (`sync`) and of every frame (`frame`), and takes it down with the game.
 *
 * **The kit** (`LiteRenderKit`) is what one draws with and reads, in the place of `RenderKit`'s `scene`:
 * - `draw`: shapes at places in colours and pictures (`draw.ts`, `shapes.ts`), in the place of Babylon's builders and
 *   materials, and what the pointer does to them (`KitCopy.on`);
 * - `view`: the camera as it stands this frame: where it is, its axes, the ray under a point of the screen, a point
 *   of the world at a place of the screen and a distance (what is drawn before the camera, a menu in the world);
 * - `lamps`: the lights besides the sun (`renderer.lamps` through the world's `WorldLamps`: a def in, a handle out);
 * - `fx`: the effects by name, where the world has them (`client.fx`);
 * - `rings`: the ground's own circles by name, and `ring`: one that grows and fades by itself;
 * - `state`, `terrain`, `drawn` and `visualOf`: the entities, the ground, where one is drawn and how tall;
 * - `root`: the element the game is on, for what a renderer puts on the page (a bar over the view);
 * - `eases`, `timers`, `log`.
 *
 * **The list** (`LiteFeatures`) runs them as `EntityRenderer` ran the client's: in their order, each guarded by its
 * name (`renderers[2]`): one that throws while it is made, in a snapshot or in a frame is said once and left out from
 * then on, the rest go on. The kit's copies are sent once a frame after every renderer's `frame`.
 */
import type { Logger, Terrain } from '@v12-engine/engine'
import type { EaseRegistry } from '#client/client/cinematics/eases'
import type { FxDef, FxHandle, FxPlay } from '#client/client/fx/types'
import type { EntityView, GameState, StateChanges } from '#client/client/GameState'
import type { GroundRing } from '#client/client/groundMaterial'
import type { LightDef, LightHandle } from '#client/client/lights'
import type { ViewTimers } from '#client/client/viewTimers'
import type { PickRay } from '#client/client/pickBox'
import type { KitDraw, KitRgb } from './draw'
import type { Service } from './services'

/**
 * One thing a game draws by itself on the renderer: the client's `FeatureRenderer`, member for member
 *
 * @beta
 */
export interface LiteFeatureRenderer {
	/** Follows what a snapshot changed: what came into view, left it, and what happened */
	sync?(changes: StateChanges): void
	/** A frame. `alpha` is how far between the previous and the current tick it is, `dt` the seconds since the last */
	frame(alpha: number, dt: number): void
	/** Takes away what it made and stops its frames */
	dispose(): void
}

/**
 * Makes a renderer of a game's own from the kit: the client's `RendererFactory` over `LiteRenderKit`
 *
 * @beta
 */
export type LiteRendererFactory = (kit: LiteRenderKit) => LiteFeatureRenderer

/** The lights besides the sun, as a renderer adds them (`WorldLamps`) */
export interface KitLamps {
	add(def: LightDef): LightHandle
}

/** The effects by name, as a renderer plays them (`FxView`) */
export interface KitFx {
	play(effect: string | FxDef, options?: FxPlay): FxHandle
	/** An effect by its name, as it is defined now (the game's own over the client's), where there is one */
	get?(effect: string): FxDef | undefined
}

/** The ground's circles by name (`GroundView.rings`): false where the ground draws no more of them */
export interface KitRings {
	set(name: string, ring: GroundRing | null): boolean
}

/**
 * The camera as a game's own renderer reads it (`LiteRenderKit.view`), as it stands this frame (the renderers' frames
 * come after the camera is placed): what puts something before the camera, at a place of the screen
 *
 * @beta
 */
export interface KitView {
	/** Where the camera is */
	readonly eye: Readonly<{ x: number; y: number; z: number }>
	/** The view's width in CSS pixels */
	readonly width: number
	/** Its height in CSS pixels */
	readonly height: number
	/** Its axes in the world, each of length 1: to its right, up the screen, and the way it looks */
	axes(): { right: { x: number; y: number; z: number }; up: { x: number; y: number; z: number }; forward: { x: number; y: number; z: number } }
	/** The ray of the world under a point of the view (CSS pixels from its top left): from the camera, of length 1 */
	rayTo(x: number, y: number): PickRay
	/**
	 * The point of the world `distance` from the camera along the ray under a point of the view, given as shares of
	 * its width and height from its top left (0.5, 0.5 its middle): what stands there stays at that place of the screen
	 */
	at(x: number, y: number, distance: number): { x: number; y: number; z: number }
	/** Where in the view a point of the world is (CSS pixels from its top left), or nothing behind the camera */
	project(x: number, y: number, z: number): { x: number; y: number } | null
}

/**
 * What a game's own renderer is made with
 *
 * @beta
 */
export interface LiteRenderKit {
	/** What the player knows of the game: the entities drawn */
	readonly state: GameState
	/** The ground: heights, the water's */
	readonly terrain: Terrain
	/** Shapes at places, in colours and pictures, and what the pointer does to them */
	readonly draw: KitDraw
	/** The camera as it stands this frame */
	readonly view: KitView
	/** The lights besides the sun and the sky */
	readonly lamps: KitLamps
	/** The effects, where the world plays any */
	readonly fx?: KitFx
	/** The ground's circles, by name */
	readonly rings: KitRings
	/** A ring on the ground that grows from one radius to another and fades, then goes */
	ring(x: number, z: number, colour: KitRgb, from: number, to: number): void
	/** Where an entity is drawn now, between two ticks; nothing for one that is not */
	drawn(id: number): { x: number; y: number; z: number; visible: boolean } | undefined
	/** What an entity's type looks like, as far as a renderer of the game's reads it: how tall it stands */
	visualOf(entity: EntityView): { height?: number } | undefined
	/** The element the game is on: what a renderer puts on the page goes in it */
	readonly root: HTMLElement
	/** The easing curves by name, the client's and the game's */
	readonly eases: EaseRegistry
	/** Timers on the view's clock: what waits or eases over frames */
	readonly timers: ViewTimers
	/** Where a renderer of the game's says what went wrong */
	readonly log: Logger
	/**
	 * Gives a service by its name (`service<RoadsApi>('roads')`), for the other renderers and the game to ask for: once
	 * (`services.ts`; the client's `RenderKit.provide`)
	 */
	provide<T>(service: Service<T>, made: T): void
	/** What provides a service: thrown, naming it, where no renderer does (the client's own: `units`, `marks`) */
	require<T>(service: Service<T>): T
	/** What provides a service, or nothing */
	optional<T>(service: Service<T>): T | undefined
}

/** What says a part of the view threw, once, and leaves it out from then on (`ViewGuard`) */
export interface KitGuard {
	readonly failed: ReadonlySet<string>
	fail(part: string, error: unknown): void
}

/** A game's own renderers, run as one: made in their order, each guarded by its name */
export class LiteFeatures {
	private readonly list: { name: string; renderer: LiteFeatureRenderer }[] = []
	private disposed = false

	constructor(
		private readonly kit: LiteRenderKit,
		factories: readonly LiteRendererFactory[],
		private readonly guard: KitGuard
	) {
		factories.forEach((factory, index) => {
			const name = `renderers[${index}]`
			try {
				this.list.push({ name, renderer: factory(kit) })
			} catch (error) {
				guard.fail(name, error)
			}
		})
	}

	/** How many of them run: those made, less those that threw since */
	get count(): number {
		let count = 0
		for (const each of this.list) if (!this.guard.failed.has(each.name)) count++
		return count
	}

	/** A snapshot's changes, to each in turn */
	sync(changes: StateChanges): void {
		if (this.disposed) return
		for (const { name, renderer } of this.list) {
			if (!renderer.sync || this.guard.failed.has(name)) continue
			try {
				renderer.sync(changes)
			} catch (error) {
				this.guard.fail(name, error)
			}
		}
	}

	/** A frame, to each in turn; then the kit's copies sent */
	frame(alpha: number, dt: number): void {
		if (this.disposed) return
		for (const { name, renderer } of this.list) {
			if (this.guard.failed.has(name)) continue
			try {
				renderer.frame(alpha, dt)
			} catch (error) {
				this.guard.fail(name, error)
			}
		}
		this.kit.draw.flush()
	}

	/** Each taken down, the last made first: every one is, whatever the one before it threw. Safe twice */
	dispose(): void {
		if (this.disposed) return
		this.disposed = true
		for (let i = this.list.length - 1; i >= 0; i--) {
			try {
				this.list[i].renderer.dispose()
			} catch (error) {
				this.guard.fail(`${this.list[i].name} (dispose)`, error)
			}
		}
		this.list.length = 0
	}
}

/** Rings on the ground that grow and fade by themselves, on the ground's circles: what `LiteRenderKit.ring` lays */
export class GrowingRings {
	private readonly rings: { name: string; x: number; z: number; colour: KitRgb; from: number; to: number; age: number }[] = []
	private made = 0

	constructor(
		private readonly ground: KitRings,
		/** Seconds one lasts (the client's ping: 0.6) */
		private readonly lasts = 0.6
	) {}

	add(x: number, z: number, colour: KitRgb, from: number, to: number): void {
		this.rings.push({ name: `kit ring ${this.made++}`, x, z, colour, from, to, age: 0 })
	}

	frame(dt: number): void {
		const { rings } = this
		for (let i = rings.length - 1; i >= 0; i--) {
			const ring = rings[i]
			ring.age += dt
			const t = ring.age / this.lasts
			if (t >= 1) {
				this.ground.set(ring.name, null)
				rings.splice(i, 1)
			} else this.ground.set(ring.name, { x: ring.x, z: ring.z, radius: ring.from + (ring.to - ring.from) * t, width: 0.14, color: ring.colour, alpha: 1 - t })
		}
	}

	dispose(): void {
		for (const ring of this.rings) this.ground.set(ring.name, null)
		this.rings.length = 0
	}
}
