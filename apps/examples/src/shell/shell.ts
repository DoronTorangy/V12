/**
 * The examples' frame, as three.js's examples page has it: the list down the left (searched, by category, the one open
 * marked), and the example on the right with a card over it (its name, what it shows, its controls, where its code is).
 * Plain HTML, so the list's page carries nothing of the client: the game is drawn into `content`
 */
import { CATEGORIES, type ExampleDef } from '../examples/define'
import { examples } from '../examples/catalog'
import type { GameClientApi } from '@v12-engine/client'
import { errorFields } from '@v12-engine/engine'
import type { ExampleControl, ExampleLook } from './look'
import { STYLE } from './style'

/** What the frame is told: the example open (none on the list's own page), and how to open another */
export interface ShellOptions {
	current?: ExampleDef
	open: (id: string) => void
	/** The start screen, from the frame's top */
	home: () => void
	/** Fetches an example's code and files ahead, as the pointer comes over its link */
	warm?: (id: string) => void
}

/** The frame put up in an element: where the example is drawn, and what fills in its card once its game is drawn */
export interface Shell {
	/** Where the example (or the list's page) is drawn */
	content: HTMLElement
	/** The example's controls, run with its client once its game is drawn */
	controls(look: ExampleLook | undefined, client: GameClientApi): void
	dispose(): void
}

/** Where the list was scrolled to and what was searched, kept from one example to the next */
const kept = { scroll: 0, search: '', collapsed: false }

/** Puts the frame up in `element`; `dispose` takes it away */
export function mountShell(element: HTMLElement, options: ShellOptions): Shell {
	addStyle()
	const root = make('div', 'vx-root')
	root.classList.toggle('vx-collapsed', kept.collapsed)
	const side = make('aside', 'vx-side')
	const content = make('main', 'vx-content')
	root.append(side, content)
	element.append(root)

	// the top: the name, the start screen, the list folded away
	const top = make('header', 'vx-top')
	const brand = make('button', 'vx-brand')
	brand.innerHTML = 'V12 <span>examples</span>'
	brand.title = 'All the examples'
	brand.onclick = () => options.open('')
	const home = make('button', 'vx-icon')
	home.textContent = '⌂'
	home.title = 'The start screen'
	home.onclick = options.home
	const fold = make('button', 'vx-icon vx-fold')
	fold.textContent = '⟨'
	fold.title = 'Fold the list away'
	fold.onclick = () => {
		kept.collapsed = !kept.collapsed
		root.classList.toggle('vx-collapsed', kept.collapsed)
		fold.textContent = kept.collapsed ? '⟩' : '⟨'
		// the game's canvas is sized by its element: told the element changed
		window.dispatchEvent(new Event('resize'))
	}
	fold.textContent = kept.collapsed ? '⟩' : '⟨'
	top.append(brand, home, fold)
	for (const each of [brand, home, fold]) keepFocusOff(each)

	const search = make('input', 'vx-search') as HTMLInputElement
	search.type = 'search'
	search.placeholder = `Search ${examples.length} examples  ( / )`
	search.value = kept.search
	search.spellcheck = false

	const list = make('nav', 'vx-list')
	side.append(top, search, list)

	const links: { def: ExampleDef; link: HTMLElement; words: string }[] = []
	for (const category of CATEGORIES) {
		const own = examples.filter((each) => each.category === category.id)
		if (!own.length) continue
		const section = make('section', 'vx-section')
		const title = make('h3', '')
		title.textContent = category.title
		title.title = category.summary
		section.append(title)
		for (const def of own) {
			const link = make('a', 'vx-link') as HTMLAnchorElement
			link.href = `?${def.id}`
			link.textContent = def.title
			link.title = def.summary
			if (def.id === options.current?.id) link.classList.add('vx-on')
			keepFocusOff(link)
			// its code and files fetched while the pointer is on its way to press it
			link.onpointerenter = () => def.id !== options.current?.id && options.warm?.(def.id)
			link.onclick = (event) => {
				if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return
				event.preventDefault()
				if (def.id !== options.current?.id) options.open(def.id)
			}
			section.append(link)
			links.push({ def, link, words: [def.title, def.summary, def.id, category.title, ...(def.tags ?? [])].join(' ').toLowerCase() })
		}
		list.append(section)
	}

	const filter = () => {
		kept.search = search.value
		const words = search.value.toLowerCase().split(/\s+/).filter(Boolean)
		for (const each of links) each.link.hidden = !words.every((word) => each.words.includes(word))
		for (const section of list.querySelectorAll('section'))
			(section as HTMLElement).hidden = ![...section.querySelectorAll('a')].some((a) => !a.hidden)
	}
	search.oninput = filter
	search.onkeydown = (event) => {
		if (event.key === 'Enter') links.find((each) => !each.link.hidden)?.link.click()
		if (event.key === 'Escape') {
			search.value = ''
			filter()
			search.blur()
		}
		// the game's keys are not for what is typed here
		event.stopPropagation()
	}
	filter()
	list.onscroll = () => (kept.scroll = list.scrollTop)
	requestAnimationFrame(() => {
		list.scrollTop = kept.scroll
		const on = list.querySelector<HTMLElement>('.vx-on')
		if (on && (on.offsetTop < list.scrollTop || on.offsetTop > list.scrollTop + list.clientHeight - 40)) on.scrollIntoView({ block: 'center' })
	})
	const slash = (event: KeyboardEvent) => {
		if (event.key !== '/' || document.activeElement === search) return
		event.preventDefault()
		event.stopPropagation()
		search.focus()
		search.select()
	}
	window.addEventListener('keydown', slash, true)

	// the card over the example: its name, what it shows, its controls, where its code is
	let card: HTMLElement | undefined
	let controlsBox: HTMLElement | undefined
	let hintLine: HTMLElement | undefined
	if (options.current) {
		const def = options.current
		const category = CATEGORIES.find((each) => each.id === def.category)
		card = make('div', 'vx-card')
		const head = make('div', 'vx-card-head')
		const name = make('h2', '')
		name.textContent = def.title
		const shut = make('button', 'vx-icon')
		shut.textContent = '–'
		shut.title = 'Fold the card'
		shut.onclick = () => card!.classList.toggle('vx-card-folded')
		keepFocusOff(shut)
		head.append(name, shut)
		const about = make('p', 'vx-summary')
		about.textContent = def.summary
		controlsBox = make('div', 'vx-controls')
		controlsBox.innerHTML = '<div class="vx-wait">Loading…</div>'
		hintLine = make('p', 'vx-hint')
		hintLine.textContent = POINT_AT
		const where = make('p', 'vx-where')
		const folder = `src/examples/${def.category}/`
		where.innerHTML = `<span>${category?.title ?? ''}</span> · <code>${folder}</code>`
		where.title = `Its rules in ${folder}index.ts, its look and controls in ${folder}looks.ts${def.source?.length ? `, and ${def.source.join(', ')}` : ''}`
		card.append(head, about, controlsBox, hintLine, where)
		content.append(card)
	}

	const timers: number[] = []
	return {
		content,
		controls(look, client) {
			if (!controlsBox) return
			const shown = (hint?: string) => hintLine && (hintLine.textContent = hint ?? POINT_AT)
			controlsBox.replaceChildren(...(look?.controls ?? []).map((control) => controlOf(control, client, timers, shown)))
			if (hintLine) hintLine.hidden = !look?.controls?.some((control) => control.hint)
		},
		dispose() {
			window.removeEventListener('keydown', slash, true)
			for (const timer of timers) clearInterval(timer)
			root.remove()
		}
	}
}

/** A control as an element, run with the client */
function controlOf(control: ExampleControl, client: GameClientApi, timers: number[], shown: (hint?: string) => void): HTMLElement {
	const row = make('div', `vx-control vx-${control.kind}`)
	if (control.hint) {
		row.title = control.hint
		row.onpointerenter = () => shown(control.hint)
		row.onpointerleave = () => shown()
	}
	const label = make('label', '')
	label.textContent = control.label
	const run = (action: () => void) => {
		try {
			action()
		} catch (error) {
			client.log.error('examples', `The control "${control.label}" failed`, errorFields(error))
		}
	}
	switch (control.kind) {
		case 'button': {
			const button = make('button', 'vx-button')
			button.textContent = control.label
			button.onclick = () => run(() => control.run(client))
			keepFocusOff(button)
			row.append(button)
			break
		}
		case 'toggle': {
			const box = make('input', '') as HTMLInputElement
			box.type = 'checkbox'
			box.checked = control.value
			box.onchange = () => {
				run(() => control.set(client, box.checked))
				box.blur()
			}
			label.prepend(box)
			row.append(label)
			break
		}
		case 'slider': {
			const value = make('span', 'vx-value')
			const range = make('input', '') as HTMLInputElement
			range.type = 'range'
			range.min = String(control.min)
			range.max = String(control.max)
			range.step = String(control.step ?? (control.max - control.min) / 100)
			range.value = String(control.value)
			value.textContent = String(control.value)
			range.oninput = () => {
				value.textContent = range.value
				run(() => control.set(client, Number(range.value)))
			}
			// let go, the arrow keys are the camera's again
			range.onpointerup = () => range.blur()
			label.append(value)
			row.append(label, range)
			break
		}
		case 'select': {
			const choice = make('select', '') as HTMLSelectElement
			for (const option of control.options) choice.append(new Option(option, option, false, option === control.value))
			choice.onchange = () => {
				run(() => control.set(client, choice.value))
				choice.blur()
			}
			row.append(label, choice)
			break
		}
		case 'text': {
			const value = make('span', 'vx-value')
			const update = () => run(() => (value.textContent = control.text(client)))
			update()
			timers.push(window.setInterval(update, 500))
			label.append(value)
			row.append(label)
			break
		}
	}
	return row
}

/** What the hint line says while the pointer is over no control */
const POINT_AT = 'Point at a control to see what it does.'

/**
 * A button or link pressed with the mouse keeps the focus where it was: the game's keys (the arrows, space) stay the
 * game's, not this element's. The keyboard still reaches it with Tab
 */
const keepFocusOff = (element: HTMLElement) => element.addEventListener('mousedown', (event) => event.preventDefault())

const make = (tag: string, className: string): HTMLElement => {
	const element = document.createElement(tag)
	if (className) element.className = className
	return element
}

function addStyle(): void {
	if (document.getElementById('vx-style')) return
	const style = document.createElement('style')
	style.id = 'vx-style'
	style.textContent = STYLE
	document.head.append(style)
}
