/**
 * What the examples' looks take from the renderer that draws them: the ready-made parts by name, with the looks given.
 * Set before any category's looks are read, by the view as it is fetched (`src/view.ts` imports `./drawnLite.ts`
 * first), so that a category's `looks.ts` names no renderer's code. Types alone of the client here: the list's page
 * can name it
 */
import type { CellLayerViewFactory, DecalLook, FoliageLook, FxDef, GameClientApi, GameView } from '@v12-engine/client'

type LinkName = 'ray' | 'tether' | 'chain'

export interface DrawnParts {
	/** Grass or bushes over a layer's cells (`foliage`): a part of `ground.cellLayers` */
	foliage(look: FoliageLook): CellLayerViewFactory
	/** The links' effects (`linkFx`, `LINK_FX`) */
	linkFx(): Record<string, FxDef>
	LINK_FX: Readonly<Record<LinkName, FxDef>>
	/** The ready-made marks on the ground (`presetDecals`) */
	presetDecals(): Record<string, DecalLook>
	/** Runs `step` before every frame is drawn with the seconds since the last, until what it gives back is called */
	everyFrame(client: GameClientApi, step: (dt: number) => void): () => void
	/** Runs `drawn` after every frame is drawn with the draws it took, until what it gives back is called */
	afterFrames(client: GameClientApi, drawn: (draws: number) => void): () => void
	/** The view with a renderer of the game's own made for this renderer (`ownPart`) among its renderers */
	withRenderer(view: GameView<any>, renderer: unknown): GameView<any>
}

const parts: Partial<DrawnParts> = {}

/** Said once by the view fetched, before its categories' looks are read */
export function setDrawn(made: DrawnParts): void {
	Object.assign(parts, made)
}

const asked = <K extends keyof DrawnParts>(name: K): DrawnParts[K] => {
	const part = parts[name]
	if (!part) throw new Error(`examples: ${name} asked before the view set what draws it (common/drawn.ts)`)
	return part
}

export const foliage = (look: FoliageLook): CellLayerViewFactory => asked('foliage')(look)
export const linkFx = (): Record<string, FxDef> => asked('linkFx')()
export const presetDecals = (): Record<string, DecalLook> => asked('presetDecals')()
/** The links' effects by name, as the renderer drawing them has them */
export const linkNames = (): Readonly<Record<LinkName, FxDef>> => asked('LINK_FX')
export const everyFrame = (client: GameClientApi, step: (dt: number) => void): (() => void) => asked('everyFrame')(client, step)
export const withRenderer = (view: GameView<any>, renderer: unknown): GameView<any> => asked('withRenderer')(view, renderer)
export const afterFrames = (client: GameClientApi, drawn: (draws: number) => void): (() => void) => asked('afterFrames')(client, drawn)

/**
 * A category's own part made on the renderer (a renderer of the game's own, a face over the picture), by name, said by
 * the renderer's side file (`./drawnLite.ts`): nothing where none is said, and the example does without
 */
const own = new Map<string, unknown>()

/** Says a category's own parts of the renderer being drawn with, by name */
export function setOwn(parts: Record<string, unknown>): void {
	for (const [name, part] of Object.entries(parts)) own.set(name, part)
}

/** A category's own part of the renderer being drawn with, by name: nothing where that renderer has none */
export const ownPart = <T>(name: string): T | undefined => own.get(name) as T | undefined

/**
 * The picture's settings of the renderer drawing it: a face over the renderer's look of the picture
 * (`../post/pictureLite.ts`, said by `./drawnLite.ts`), `client.picture` where none is said
 */
export const pictureOf = (client: GameClientApi): GameClientApi['picture'] =>
	ownPart<(client: GameClientApi) => GameClientApi['picture']>('post.picture')?.(client) ?? client.picture
