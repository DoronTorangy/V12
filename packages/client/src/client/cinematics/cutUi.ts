import type { Vec2 } from '@v12-engine/engine'
import type { JSX } from 'solid-js'
import { render } from 'solid-js/web'
import type { Cut } from '#client/client/cinematic'
import type { CutInput } from './waits'

/*
 * Interface on the stage (cinematic plan C4): a cinematic's own elements and components, on the screen, over the HUD,
 * or pinned in the world to a unit or a spot and following it; a key or a click of the player's while their hands are
 * off. Everything a cinematic puts up is taken away when it is over, or skipped, or a seek goes past the clip that put
 * it up, so nothing of it is left on the page.
 *
 * In code: `cut.ui.mount(element | component, { layer, at, z })`, `cut.ui.pin`, `cut.input`. In data:
 * the `ui` lane's clips mount a part of the view's cinematic entry by its name (`ui: { title: TitleCard }`) for their
 * stretch, handed the clip's `props`.
 */

/**
 * Where a cinematic's interface goes: over the picture (`screen`, under the HUD's parts that show), over everything
 * (`hud`), or pinned in the world to `at` (`world`: a unit, followed, or a spot of the map)
 *
 * @beta
 */
export type CutUiLayer = 'screen' | 'hud' | 'world'

/**
 * How a cinematic's interface is put up: its layer (`screen` when left out; `world` where it says `at`), where in the
 * world (a unit by name or ref, an id, a spot), how high above it and how far off on the screen, its stacking
 *
 * @beta
 */
export interface CutUiOptions {
	/** Where it goes: over the picture (`screen`, the default), over everything (`hud`) or pinned in the world (`world`, where `at` is said) */
	layer?: CutUiLayer
	/** What it is pinned to in the world: a unit by its name or ref, an entity id, or a spot in cells */
	at?: string | number | Vec2
	/** How far above the spot it is put */
	height?: number
	/** How far off on the screen it is moved, in pixels along x and y */
	offset?: { x?: number; y?: number }
	/** Which part of the element is at the spot: its bottom middle (`above`, when left out), its middle, its top */
	anchor?: 'above' | 'center' | 'below'
	/** Its stacking among other elements of the layer */
	z?: number
}

/**
 * What a component of a cinematic's is given: the cut (its params, its clock, its steps), what the clip that put it up
 * hands it (`props`), and the way to take itself away
 *
 * @beta
 */
export interface CutUiProps {
	/** The cut that put the component up: its params, clock and steps */
	cut: Cut
	/** What the clip that put it up handed it */
	props: Record<string, unknown>
	/** Takes the component away; called by the component to remove itself */
	remove: () => void
}

/**
 * What puts up a cinematic's interface: an element of the game's, a component (given `CutUiProps`), or a function
 * that draws into an element it is given and gives back what takes it apart
 *
 * @beta
 */
export type CutUiContent =
	HTMLElement | { component: (props: CutUiProps) => JSX.Element } | { mount: (element: HTMLElement, props: CutUiProps) => (() => void) | void }

/**
 * Something a cinematic put up: its element, and what takes it away
 *
 * @beta
 */
export interface CutMounted {
	/** The element the interface was put up as */
	readonly element: HTMLElement
	/** Takes the element away and runs what the content returned to take it apart */
	remove(): void
}

/** The stage's side of it: where elements go */
export interface StageUi {
	/** Puts an element over the picture or over everything; gives back what takes it out */
	mount(element: HTMLElement, layer: 'screen' | 'hud', z?: number): () => void
	/** Pins an element to a unit (followed) or a spot of the world; gives back what takes it out */
	pin(
		element: HTMLElement,
		at: { entity: number; height?: number } | { x: number; z: number; height?: number },
		options?: Pick<CutUiOptions, 'offset' | 'anchor'>
	): () => void
}

/**
 * A cinematic's interface (`cut.ui`): see the top of this file
 *
 * @beta
 */
export class CutUi {
	private readonly mounted = new Set<CutMounted>()

	constructor(private readonly cut: Cut) {}

	/**
	 * Puts up an element or a component (`CutUiContent`) on a layer, until it is taken away (`remove`) or the cinematic is
	 * over. Nothing on a stage with no interface (a test's): the element is made all the same, and not shown
	 */
	mount(part: CutUiContent, options: CutUiOptions = {}, props: Record<string, unknown> = {}): CutMounted {
		const { cut } = this
		const element = part instanceof HTMLElement ? part : document.createElement('div')
		if (!(part instanceof HTMLElement)) element.dataset.cutUi = ''
		let taken: (() => void) | undefined
		let drawn: (() => void) | void = undefined
		const mounted: CutMounted = {
			element,
			remove: () => {
				if (!this.mounted.delete(mounted)) return
				drawn?.()
				taken?.()
				element.remove()
			}
		}
		const given: CutUiProps = { cut, props, remove: () => mounted.remove() }
		if (!(part instanceof HTMLElement)) {
			if ('component' in part) drawn = render(() => part.component(given), element)
			else drawn = part.mount(element, given)
		}
		const ui = cut.stage.ui
		const layer = options.layer ?? (options.at !== undefined ? 'world' : 'screen')
		if (ui && layer === 'world') {
			const at = this.spot(options.at, options.height)
			if (at) taken = ui.pin(element, at, { offset: options.offset, anchor: options.anchor })
			else cut.log.warn('cinematic', `nothing to pin to: "${String(options.at)}" is not here`, { at: String(options.at) })
		} else if (ui) taken = ui.mount(element, layer === 'world' ? 'screen' : layer, options.z)
		this.mounted.add(mounted)
		return mounted
	}

	/** Pins an element or a component to a unit (followed) or a spot of the world: `mount` on the `world` layer */
	pin(part: CutUiContent, at: string | number | Vec2, options: Omit<CutUiOptions, 'layer' | 'at'> = {}): CutMounted {
		return this.mount(part, { ...options, layer: 'world', at })
	}

	/** How many things it has up now: for a test, a panel */
	get count(): number {
		return this.mounted.size
	}

	/** Everything it put up taken away: the cinematic is over */
	clear(): void {
		for (const mounted of [...this.mounted]) mounted.remove()
	}

	/** A spot of the world: a unit's (by name, ref or id), followed, or a point */
	private spot(at: string | number | Vec2 | undefined, height?: number) {
		if (at === undefined) return undefined
		if (typeof at === 'object') return { x: at.x, z: at.z, ...(height !== undefined && { height }) }
		const entity = typeof at === 'number' ? at : this.cut.entity(at)
		return entity === undefined ? undefined : { entity, ...(height !== undefined && { height }) }
	}
}

/**
 * A cinematic's keys and clicks while the player's hands are off (`cut.input`): a key or a click waited for (D2's
 * `untilKey`, `untilClick`), or heard as they come until the cinematic is over
 *
 * @beta
 */
export class CutInputs {
	private readonly offs = new Set<() => void>()

	constructor(private readonly cut: Cut) {}

	/** Waits for a key (its code or what it makes; any but Esc when left out), `seconds` at most */
	key(key?: string, seconds?: number): Promise<void> {
		return this.cut.untilKey(key, seconds)
	}

	/** Waits for a click, `seconds` at most */
	click(seconds?: number): Promise<void> {
		return this.cut.untilClick(seconds)
	}

	/** Hears every key and click until the cinematic is over, or what it gives back is called */
	on(listener: (input: CutInput) => void): () => void {
		const off = this.cut.stage.onInput(listener)
		if (!off) return () => {}
		const stop = () => {
			off()
			this.offs.delete(stop)
		}
		this.offs.add(stop)
		return stop
	}

	/** Takes away everything the cut put up that is still up */
	clear(): void {
		for (const off of [...this.offs]) off()
	}
}
