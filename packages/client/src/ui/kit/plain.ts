/**
 * The kit for code that builds the page itself, with no Solid of its own (`kit`): the looks as classes, what floats
 * over everything, and a kit component put into an element (`render`). Apart from the kit's index, so that a component
 * of the kit (the gallery) can show it without importing the index that exports it
 */
import { createSignal, type JSX, getOwner, untrack } from 'solid-js'
import { createComponent, render as solidRender } from 'solid-js/web'
import * as classes from './classes'
import { cn } from './cn'
import { pointAt } from './floating'
import { tooltip } from './overlays'
import { SearchField } from './components'
import { Highlight } from './highlight'
import type { MatchRange } from './search'
import { claimSolid } from '#client/client/solidCheck'

/**
 * Puts a Solid component into an element: a panel of the game's own built with the kit. Gives back what takes it out
 * again, which is what a panel's `mount` gives back
 *
 * @beta
 */
export function render<P extends object>(element: HTMLElement, component: (props: P) => JSX.Element, props: P): () => void {
	// (the page runs this Solid: `launch` says so where another is on the page too)
	claimSolid()
	// a root of its own, not taken apart with the HUD whose `mount` called this, that lives until what this gives back is
	// called: under where it was called for what is given there (the words of the player's language, the overlays)
	return solidRender(() => createComponent(component, props), element, undefined, { owner: getOwner() })
}

/**
 * The kit for code that builds the page itself: the looks as classes (`kit.classes.button({ variant: 'primary' })`),
 * tooltips, and putting a kit component into an element. Messages, questions and menus from code are a place's
 * overlays: an app's (`StartedApp.overlays`), a game's, the editor's
 *
 * @public
 */
export const kit = {
	classes,
	cn,
	render,
	tooltip,
	pointAt,
	/** A button built in plain DOM, with the kit's look, a tooltip, and what it does */
	button(
		label: string,
		run: () => void,
		options: {
			variant?: 'default' | 'primary' | 'ghost' | 'danger' | 'chosen'
			size?: 'sm' | 'md' | 'lg' | 'icon' | 'icon-sm'
			tip?: string
			key?: string
		} = {}
	): HTMLButtonElement {
		const element = document.createElement('button')
		element.type = 'button'
		element.className = classes.button({ variant: options.variant, size: options.size })
		element.textContent = label
		element.addEventListener('click', run)
		if (options.tip) tooltip(element, options.tip, { key: options.key })
		return element
	},
	/** A panel built in plain DOM, with the kit's look */
	panel(options: Parameters<typeof classes.panel>[0] = {}): HTMLDivElement {
		const element = document.createElement('div')
		element.className = classes.panel({ padding: 'md', ...options })
		return element
	},
	/**
	 * A field to search a list by, built for plain DOM (`SearchField`): told of the words as they are typed. Gives
	 * back the element, and `set` to put words in it from code
	 */
	searchField(
		onValue: (value: string) => void,
		options: { placeholder?: string; size?: 'sm' | 'md'; shortcut?: boolean } = {}
	): HTMLDivElement & { set(value: string): void } {
		const element = document.createElement('div') as HTMLDivElement & { set(value: string): void }
		const [value, setValue] = createSignal('')
		const change = (next: string) => {
			if (next === untrack(value)) return
			setValue(next)
			onValue(next)
		}
		render(element, SearchField, {
			get value() {
				return value()
			},
			onValue: change,
			placeholder: options.placeholder,
			size: options.size,
			shortcut: options.shortcut
		})
		element.set = change
		return element
	},
	/**
	 * A text with the letters a search found marked (`Highlight`), for a row built in plain DOM: given the words typed
	 * (found in it as the kit's search finds them), or the letters themselves (a `SearchHit`'s ranges)
	 */
	highlight(text: string, found: string | readonly MatchRange[]): HTMLSpanElement {
		const element = document.createElement('span')
		render(element, Highlight, typeof found === 'string' ? { text, query: found } : { text, ranges: found })
		return element
	}
}
