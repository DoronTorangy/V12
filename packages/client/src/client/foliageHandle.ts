/**
 * A layer's grass and bushes as a game's code reaches them on a screen (`client.foliage(layer)`, `FoliageHandle`): this
 * screen's own changes to the look, kept over whatever look the layer is given (the code's, the game's file's, the
 * map's, the rules' `setEnvironment`), and taken in place by the part that draws it (`FoliageLayer.setScreen`), so that
 * a change lays again only the chunks of the styles it reaches.
 */
import { type AreaShape, cellsIn, type Vec2 } from '@v12-engine/engine'
import type { LiteCellLayers } from '../lite/layers/LiteCellLayers'
import {
	type FoliageHandle,
	type FoliageLook,
	type FoliageLookParts,
	foliageLookParts,
	type FoliageStats,
	type FoliageStyleLook,
	foliageStyleLook,
	layFoliageLook
} from './foliageLook'
import { foliage, foliageSourceOf, isFoliagePart } from './foliageSource'
import type { FoliageView as FoliageLayer } from '../lite/foliage/FoliageView'

/**
 * What a handle reads of a screen's layers (`LiteCellLayers`), whose grass is a part told by `foliagePart` and is set
 * again by `foliage` factories
 */
export type FoliageHandleViews = Pick<LiteCellLayers, 'watch' | 'of' | 'looks' | 'set' | 'terrain'>

const NO_STATS: FoliageStats = { chunks: 0, chunksDrawn: 0, instances: 0, instancesDrawn: 0, layMs: 0, frameMs: 0 }

/** A layer's handle, one a layer of a screen: what its code changed, and who listens */
class LayerHandle implements FoliageHandle {
	/** This screen's changes to the look, by its groups: laid over the look the layer is given */
	private own: FoliageLookParts | undefined
	/** The values whose look given this screen took away: drawn as the layer, with what this screen says of them over it */
	private readonly removed = new Set<number>()
	private readonly listeners = new Set<() => void>()
	/** Set while this handle sets the layer's look itself: what the views tell of it then is its own doing */
	private applying = false

	constructor(
		private readonly views: FoliageHandleViews,
		readonly layer: string
	) {
		views.watch((changed) => {
			if (changed !== this.layer || this.applying) return
			// a look given anew (the rules, the game's file, code): this screen's changes over it still
			if (this.changed) this.apply(false)
			this.tell()
		})
	}

	/** Whether this screen changed anything */
	private get changed(): boolean {
		return this.own !== undefined || this.removed.size > 0
	}

	/** The part that draws the layer's grass and bushes now */
	private part(): FoliageLayer | undefined {
		for (const part of this.views.of(this.layer)) if (isFoliagePart(part)) return part as FoliageLayer
		return undefined
	}

	/** The look drawn, from the look given: the styles this screen took away taken out of it, and its changes over it */
	private readonly screen = (given: FoliageLookParts): FoliageLookParts => {
		let under = given
		if (this.removed.size && given.styles) {
			const styles = { ...given.styles }
			for (const value of this.removed) delete styles[value]
			under = { ...given, styles }
		}
		return (this.own && layFoliageLook(under, this.own)) || under
	}

	/**
	 * This screen's changes taken by the part that draws them, in place where it can; else the layer made again with the
	 * look drawn in the place of its `foliage` part's (a change between grass and models, or of models)
	 */
	private apply(tell = true): void {
		const part = this.part()
		if (!part) return
		this.applying = true
		try {
			if (!part.setScreen(this.changed ? this.screen : undefined)) {
				const drawn = this.screen(foliageLookParts(part.look))
				const looks = [...this.views.looks(this.layer)]
				const at = looks.findIndex((factory) => foliageSourceOf(factory) !== undefined)
				if (at >= 0) {
					looks[at] = foliage(drawn)
					this.views.set(this.layer, looks)
					// (the look given the part made is the look drawn: this screen's changes over it are nothing more)
					this.part()?.setScreen(this.screen)
				}
			}
		} finally {
			this.applying = false
		}
		if (tell) this.tell()
	}

	private tell(): void {
		for (const listener of [...this.listeners]) listener()
	}

	get look(): FoliageLookParts {
		return this.part()?.drawnLook ?? {}
	}

	setLook(change: FoliageLook): void {
		for (const [key, style] of Object.entries(change.styles ?? {})) if (style) this.fromNothing(Number(key))
		this.own = layFoliageLook(this.own, change) || undefined
		this.apply()
	}

	/** A style not drawn now, to be given a look: from nothing over the layer, as a look laid over a `false` is */
	private fromNothing(value: number): void {
		if (this.style(value) !== false) return
		this.removed.add(value)
		if (this.own?.styles?.[value] === false) {
			const styles = { ...this.own.styles }
			delete styles[value]
			this.own = { ...this.own, styles }
		}
	}

	style(value: number): Omit<FoliageLookParts, 'styles'> | false {
		return foliageStyleLook(this.look, value)
	}

	setStyle(value: number, change: FoliageStyleLook | false): void {
		if (change) this.fromNothing(value)
		this.own = layFoliageLook(this.own, { styles: { [value]: change } }) || undefined
		this.apply()
	}

	removeStyle(value: number): void {
		this.removed.add(value)
		if (this.own?.styles?.[value] !== undefined) {
			const styles = { ...this.own.styles }
			delete styles[value]
			this.own = { ...this.own, styles }
		}
		this.apply()
	}

	styles(): readonly number[] {
		return Object.keys(this.look.styles ?? {})
			.map(Number)
			.sort((a, b) => a - b)
	}

	disturb(at: Vec2, strength = 1): void {
		this.part()?.disturb(at.x, at.z, strength)
	}

	flatten(where: AreaShape | readonly number[], amount = 1): void {
		const cells = isShape(where) ? cellsIn(this.views.terrain, where) : where
		this.part()?.flatten(cells, amount)
	}

	get stats(): FoliageStats {
		return this.part()?.stats ?? { ...NO_STATS }
	}

	onChange(listener: () => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}
}

const isShape = (where: AreaShape | readonly number[]): where is AreaShape => !Array.isArray(where)

/** Each screen's handles, by layer: one a layer, so that what its code changed and who listens stay */
const HANDLES = new WeakMap<FoliageHandleViews, Map<string, LayerHandle>>()

/**
 * A layer's grass and bushes on a screen (`client.foliage(layer)`): none where it is drawn without them
 *
 * @internal
 */
export function foliageHandle(views: FoliageHandleViews, layer: string): FoliageHandle | undefined {
	let handles = HANDLES.get(views)
	if (!handles) HANDLES.set(views, (handles = new Map()))
	const known = handles.get(layer)
	if (known) return known
	if (!views.of(layer).some((part) => isFoliagePart(part))) return undefined
	const made = new LayerHandle(views, layer)
	handles.set(layer, made)
	return made
}
