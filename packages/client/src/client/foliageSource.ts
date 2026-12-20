/**
 * What a game names grass and bushes by (`foliage`), apart from the code that draws them (`lite/foliage`'s
 * `FoliageView` and what it reads: the chunks, the shapes, the shader, the bushes' models, the fire, the walked
 * grass), which the world's layers fetch with the client: a game's view names `foliage` with none of it.
 */
import type { CellLayerContext, CellLayerView, CellLayerViewFactory } from './cellLayerViews'
import type { FoliageLook } from './foliageLook'

/** What `foliage` is given: a look, or a function of the part's context that makes one */
type FoliageSource = FoliageLook | ((context: CellLayerContext) => FoliageLook)

/** What `foliage` was given, kept on the part it makes: what `layCellLayers` lays a file's look over */
const LOOKS = new WeakMap<CellLayerViewFactory, FoliageSource>()

/** The parts that draw grass and bushes (`FoliageLayer`), as they are made: what `client.foliage(layer)` reaches */
const PARTS = new WeakSet<CellLayerView>()

/** How a part is made, once the code that draws them is here (`lite/layers` says it as it is loaded) */
let make: ((context: CellLayerContext, look: FoliageLook) => CellLayerView) | undefined

/**
 * The look a part made by `foliage` was given: none for another part, or for one given a function of its context
 * (`foliageSourceOf`)
 *
 * @beta
 */
export const foliageLookOf = (factory: CellLayerViewFactory): FoliageLook | undefined => {
	const look = LOOKS.get(factory)
	return typeof look === 'function' ? undefined : look
}

/**
 * What a part made by `foliage` was given: its look, or the function of its context that makes it. None for another part
 *
 * @internal
 */
export const foliageSourceOf = (factory: CellLayerViewFactory): FoliageSource | undefined => LOOKS.get(factory)

/**
 * Bushes over every cell of a layer, as a part of its look (`GameView.ground.cellLayers`): tall grass made in code (every tuft
 * a copy of one shape, by chunks of the map), or the game's own models (`models`, copies by chunks of the map); laid out again as
 * its cells change, swaying in the wind, shaken by who goes into them (`shake`) and rustling as they do, see-through
 * around the player's own units. A ready-made part, which a game takes or leaves: `{ bush: foliage({ color, tip,
 * height }) }`, `{ bush: foliage({ models: [{ src: 'forest/bush_common_flowers.glb' }] }) }`. A look that needs the
 * layer is given as a function of the part's context (`CellLayerContext`), asked as the part is made. Drawn by the
 * renderer's foliage (`lite/foliage`'s `FoliageView`), which the layers' code says as it is loaded (`foliageMade`)
 *
 * @beta
 */
export function foliage(look: FoliageLook | ((context: CellLayerContext) => FoliageLook) = {}): CellLayerViewFactory {
	const factory: CellLayerViewFactory = (context) => {
		const given = typeof look === 'function' ? look(context) : look
		if (!make) throw new Error('foliage: the code that draws grass and bushes is not loaded (the layers of cells, `lite/layers`)')
		return make(context, given)
	}
	LOOKS.set(factory, look)
	return factory
}

/**
 * How a part of grass and bushes is made, said by the code that draws them as it is loaded (`lite/layers`), and each
 * part made, told (`foliagePart`)
 *
 * @internal
 */
export function foliageMade(maker: (context: CellLayerContext, look: FoliageLook) => CellLayerView): void {
	make ??= maker
}

/** A part that draws grass and bushes, told as it is made (`FoliageView`) @internal */
export function foliagePart(part: CellLayerView): void {
	PARTS.add(part)
}

/** Whether a part draws grass and bushes (`FoliageView`) @internal */
export const isFoliagePart = (part: CellLayerView): boolean => PARTS.has(part)
