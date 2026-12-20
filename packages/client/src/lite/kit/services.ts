/**
 * The kit's services on the renderer of our own (the client's `RenderKit.provide`, `require`, `optional`, C4): what one
 * renderer gives the others and the game is provided by its name and asked for by it. A name nobody provides is
 * thrown naming it where it is required, and is nothing where it is optional; a name is provided once. A service is
 * the client's `Service<T>` (`service<RoadsApi>('roads')`): the same object names it on either renderer.
 *
 * The client's own on this path (`LiteGameClient`): `units` (the units' view: where each is drawn, its clips, its
 * tint, its outline: `LiteUnitsService`), `marks` (a ring on the ground). Not here: `blood` (the client draws none on
 * this renderer: a game's renderer may provide it) and `spells`.
 */
import type { Service } from '#client/client/render/services'
import type { ClipOptions } from '#client/client/Animator'
import type { MaterialDef } from '#client/client/looks'
import type { Outline } from '@v12-engine/render'
import type { UnitsView } from '../units/UnitsView'
import type { LiteBones } from '../units/bones'

export type { Service }

/**
 * A service by its name (the client's `service`, which games' renderers on either path make theirs with)
 *
 * @beta
 */
export function liteService<T>(name: string): Service<T> {
	return { name }
}

/** The units' service on the renderer of our own (`units`): what the units' view gives the others and the game */
export interface LiteUnitsService {
	/** Where an entity is drawn right now */
	drawn(id: number): { x: number; y: number; z: number; visible: boolean } | undefined
	/** Lays a colour over an entity's model, or takes it off */
	tint(id: number, color: readonly [number, number, number] | null): void
	/** Makes an entity see-through, 1 for not at all */
	setAlpha(id: number, alpha: number): void
	/** Hides an entity, or shows it again */
	hide(id: number, hidden: boolean): void
	/** Takes away the model of a death the game kept */
	letGo(id: number): void
	/** Plays a clip of an entity's model by its name: whether it has the clip */
	playClip(id: number, clip: string, options?: ClipOptions): boolean
	releaseClip(id: number): void
	stopClip(id: number): boolean
	/** The names of the clips of an entity's model */
	clipsOf(id: number): string[]
	/** Seconds from now to each mark still to come in what it plays once */
	marksOf(id: number): Record<string, number>
	/** Seconds its attack clip takes to the blow, where its model marks it */
	swing(id: number): number | undefined
	/** A place on an entity's model by name, in the world */
	point(id: number, name: string): { x: number; y: number; z: number } | undefined
	/** Outlines an entity in a style of the renderer's, or no longer */
	outline(id: number, style: Outline | undefined): void
	/** How high an entity is lifted off the ground now */
	liftOf(id: number): number
	/**
	 * Lays a material over one of an entity's model's for it alone, by its name in the file (`'*'`: every one); `null`
	 * takes it off (`UnitsView.setMaterial`, the client's `kit.setMaterial`)
	 */
	setMaterial?(id: number, name: string, def: MaterialDef | null): void
	/** The parts of an entity's model by their names, where it is kept in parts (`ModelDef.merge: false`): none where merged */
	partsOf?(id: number): string[]
	/**
	 * A part of an entity's model by its name hidden, or recoloured (its colour times `tint`), alone; `undefined` gives it
	 * back (`UnitsView.setPart`, the client's `kit.model(id).meshes` by name). Whether its model has the part
	 */
	setPart?(id: number, name: string, say: { hidden?: boolean; tint?: readonly [number, number, number] } | undefined): boolean
	/**
	 * Turns an entity's bones in code each frame once its clips have posed them, before its pose is drawn
	 * (`UnitsView.afterClips`): until what it gives back is called
	 */
	afterClips(id: number, turn: (bones: LiteBones, dt: number) => void): () => void
	/** Breaks something into pieces of what it is made of at a place (the client's debris, with no physics): whether it did */
	breakApart(at: { x: number; z: number }, pieces: readonly DebrisPieceLike[], options?: { from?: { x: number; z: number }; strength?: number; height?: number }): boolean
}

/** A piece of what breaks apart, as a look says it (the client's `DebrisPiece`) */
export type DebrisPieceLike = Parameters<UnitsView['breakApart']>[1][number]

/** The marks' service on the renderer of our own (`marks`): rings on the ground */
export interface LiteMarksService {
	/** A ring on the ground growing from one radius to another and fading, then gone */
	ring(x: number, z: number, color: readonly [number, number, number], from: number, to: number): void
}

/**
 * The selection's rings' service (`rings`): provided by a game's own in the place of the client's (`GameView.replace.rings`,
 * C16), told as the client's `RingsApi` is
 */
export interface LiteRingsService {
	/** The selection changed: `before` is what was selected */
	setSelection(before: ReadonlySet<number>): void
	/** What a box being dragged would select */
	setPreview(ids: number[]): void
}

/** The client's services by name, as they are on either renderer */
export const LITE_UNITS: Service<LiteUnitsService> = liteService('units')
export const LITE_MARKS: Service<LiteMarksService> = liteService('marks')
export const LITE_RINGS: Service<LiteRingsService> = liteService('rings')

/** What is provided by name, and asked for (`LiteRenderKit.provide`, `require`, `optional`) */
export class LiteServices {
	private readonly provided = new Map<string, unknown>()

	/** Gives a service by its name: once; a second time throws, naming it */
	provide<T>(service: Service<T>, made: T): void {
		if (this.provided.has(service.name)) throw new Error(`\`${service.name}\` is provided twice: one renderer provides each service`)
		this.provided.set(service.name, made)
	}

	/** What provides a service: thrown, naming it, where no renderer does */
	require<T>(service: Service<T>): T {
		if (!this.provided.has(service.name)) throw new Error(`no renderer provides \`${service.name}\`: the client's was taken away (GameView.replace) or is not made yet, and nothing provides it in its place (kit.provide)`)
		return this.provided.get(service.name) as T
	}

	/** What provides a service, or nothing */
	optional<T>(service: Service<T>): T | undefined {
		return this.provided.get(service.name) as T | undefined
	}

	/** A service no longer provided (its renderer let go of): nothing where it was not */
	withdraw(service: Service<unknown>): void {
		this.provided.delete(service.name)
	}
}
