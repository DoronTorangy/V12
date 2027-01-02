/**
 * A menu's page: what of a menu is on the page and not in the world. From the bottom up:
 *
 * - the **world**, which comes in as the stage lives and runs evenly. One that stands already comes in over the scene before;
 *   one that has to be put up first is put up behind the dark (`curtain`);
 * - a **list of plain buttons**, one a control, out of sight: what the keys (Tab to one, Enter to press it, the arrows to
 *   slide one) and the screen readers use. One focused is lit in the world, one pressed is pressed in the world. Where the
 *   world does not come (it could not be drawn), the list shows itself over the dark, so that a menu is never left with
 *   nothing to press.
 *
 * The world takes the pointer: nothing of the page is in its way
 */
import { applyTokens, type GameClient, loadBeside } from '@v12-engine/client'
import { type GameScene, playScene, type SceneOpenContext } from '@v12-engine/client/app'
import { hudTheme } from '../../look/hud'
import { curtain, heats, runsEvenly } from './curtain'
import type { Control, Page, Stage } from './stage'

/** Seconds in sight with nothing heard of a menu's world after which it is given up, and the plain list shown */
const GIVES_UP = 90

export interface MenuPage extends Page {
	/** What the screen is called, to who cannot see it */
	title: string
	/** How dark the picture's edges are drawn, 0 to 1: 0.4 when left out */
	frame?: number
	/** Told the client of the world as it comes: for a screen that reads its settings */
	onClient?(client: GameClient): void
	/**
	 * What the place was built from, where that can differ from one opening to the next (which chapters are won): a world
	 * kept from before is used again only if it was built from the same
	 */
	state?: string
	/** The worlds (by id) that stay, asleep, once the menus are left from this page for a game: its own alone when left out */
	keeps?: readonly string[]
	/** Once it is seen, whole: when the others may be put up (`prepareWorlds`) */
	onShown?: () => void
}

/**
 * The worlds of the menus that stand: every one that was shown or put up ahead (`prepareWorlds`), all asleep
 * (`GameClient.rest`) but the one looked at. Going from one menu to another is then waking it, and nothing is loaded. Once
 * the menus are left for a game or a film only the one it was left from stands, for the way back
 */
interface Standing {
	world: GameScene
	stage: Stage
	behind: HTMLDivElement
	state: string
	stop(): void
	client?: GameClient
	/** A page shows it now */
	live: boolean
	/** The page that shows it, told of its client */
	hear?: ((client: GameClient) => void) | undefined
	/** It could not be put up, or stopped */
	failed?: boolean
	/** Put up ahead: it need not take turns with what is looked at any more (`loadBeside`) */
	hurry?: () => void
	/** Whoever waits for it, told that it failed */
	fails?: (() => void) | undefined
}

const standing = new Map<string, Standing>()
/** How many pages of the menus are open now: two for the moment one gives way to the next */
let pages = 0
let shelf: HTMLDivElement | undefined

/** Where a world that is not shown is kept: on the page, the size of the page, out of sight */
function shelfOf(): HTMLDivElement {
	if (!shelf) {
		shelf = Object.assign(document.createElement('div'), { style: 'position:fixed;inset:0;visibility:hidden;pointer-events:none;z-index:-1' })
		shelf.dataset.menuShelf = ''
		document.body.append(shelf)
	}
	return shelf
}

function drop(world: Standing): void {
	if (standing.get(world.world.id) === world) standing.delete(world.world.id)
	world.stop()
	world.behind.remove()
	// (whoever waited for it to stand does not any more)
	world.fails?.()
}

/** Takes away every world that stands and is not shown, but those kept */
function dropOthers(kept: readonly string[]): void {
	for (const other of [...standing.values()]) if (!other.live && !kept.includes(other.world.id)) drop(other)
}

/** Whether the computer has room for worlds nobody looks at: each stands on the card with some 400 MB */
const roomy = (): boolean => ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) >= 8

/** What a world that sleeps is drawn at, as a share of the screen: its targets on the card are as small, and as wide for their height */
const ASLEEP = 0.06

/** Puts a world to sleep, out of sight */
function sleep(made: Standing): void {
	made.behind.style.inset = `0 ${(1 - ASLEEP) * 100}% ${(1 - ASLEEP) * 100}% 0`
	made.behind.style.opacity = '0'
	shelfOf().append(made.behind)
	// (some frames drawn as small as that first: the renderer makes its targets again once a size has held for six)
	void runsEvenly(10).then(() => {
		if (!made.live && standing.get(made.world.id) === made) made.client?.rest()
	})
}

function putUp(stage: Stage, world: GameScene, context: SceneOpenContext, state: string, into: HTMLElement): Standing {
	const behind = layer('opacity:0')
	into.append(behind)
	const made: Standing = { world, stage, behind, state, live: false, stop: () => {} }
	standing.set(world.id, made)
	made.stop = playScene(
		world,
		behind,
		// (the page holds the scene before for the stage: the world alone, with nothing on it yet, says nothing)
		{ ...context, args: {}, hold: () => () => {} },
		{
			behind: true,
			// (seen where the loading screen is down: for the first of the menus)
			loading: { mount: (_element, progress) => heats(progress) },
			onLoaded: (client) => {
				made.client = client
				stage.setClient(client)
				made.hear?.(client)
			},
			onFailed: () => {
				made.failed = true
				made.fails?.()
			}
		}
	)
	return made
}

/** A menu's world to put up ahead: what its page will be as far as is known now, and what `MenuPage.state` will say */
export interface Ahead {
	stage: Stage
	world: GameScene
	page: Page
	state?: string
}

/** Puts one world up out of sight, and to sleep once it stands. If its state turns out different as its menu opens, it is made anew */
function prepareWorld({ stage, world, page, state = '' }: Ahead, context: SceneOpenContext): Promise<void> {
	const there = standing.get(world.id)
	if (there && (there.live || there.state === state)) return Promise.resolve()
	if (there) drop(there)
	stage.expect(page)
	// (in turns with the frames of the menu looked at, unless this one is gone to meanwhile: then as fast as it loads)
	const hurry = loadBeside()
	const made = putUp(stage, world, context, state, shelfOf())
	made.hurry = hurry
	return new Promise((done) => {
		const settle = () => {
			hurry()
			done()
		}
		made.fails = () => {
			heard()
			settle()
		}
		const heard = stage.onAlive(async () => {
			// (its first frames drawn now, and not as it wakes)
			await runsEvenly()
			heard()
			if (!made.live && standing.get(world.id) === made) sleep(made)
			settle()
		})
	})
}

let line: Promise<void> = Promise.resolve()

/** Puts the worlds of other menus up while one is looked at, one after another, for as long as the menus are open */
export function prepareWorlds(worlds: () => readonly Ahead[], context: SceneOpenContext): void {
	// (a small computer makes the ones it goes to, as they are gone to)
	if (!roomy()) return
	line = line.then(async () => {
		for (const each of worlds()) if (pages) await prepareWorld(each, context)
	})
}

/** Whether a menu's world stands already, whole, built from this: for who measures */
export const prepared = (world: GameScene, state = ''): boolean => {
	const there = standing.get(world.id)
	return !!there && there.state === state && there.stage.alive
}

const layer = (style: string): HTMLDivElement => Object.assign(document.createElement('div'), { style: `position:absolute;inset:0;${style}` })

/** Opens a menu's page on its stage; what it gives back takes it away */
export function openPage(stage: Stage, world: GameScene, element: HTMLElement, context: SceneOpenContext, page: MenuPage): () => void {
	const root = layer('background:#07060a;overflow:hidden')
	root.dataset.scene = `menu-${stage.place.id}`
	// (the plain list, and whatever is laid over the menu, in the game's look)
	applyTokens(element, hudTheme)
	// (whole as it shows: what brings it in is the scenes' own fade)
	// the world: the one that stands from before (the menu come back to, or put up ahead), else a new one
	let made = standing.get(world.id)
	if (made && (made.live || made.state !== (page.state ?? '') || made.client?.stopped)) {
		drop(made)
		made = undefined
	}
	// (the dark is only for the first of the menus, with nothing before it: another one waits behind the one looked at)
	const dark = made || pages ? undefined : curtain()
	const slept = !!made && stage.alive
	const mine = made ?? putUp(stage, world, context, page.state ?? '', root)
	const behind = mine.behind
	behind.style.inset = '0'
	mine.live = true
	mine.hurry?.()
	pages++
	const list = document.createElement('nav')
	list.setAttribute('aria-label', page.title)
	// a dark frame round the picture, as a painted cover has: the eye stays in its middle
	const frame = layer(
		`pointer-events:none;background:radial-gradient(ellipse 78% 82% at 50% 46%, rgb(0 0 0 / 0) 58%, rgb(6 4 14 / ${page.frame ?? 0.4}) 100%)`
	)
	root.append(behind, frame, list)
	element.append(root)

	const hidden = () => {
		list.className = 'sr-only'
		delete list.dataset.plain
		// (a controller walks it by the keys heard below)
		if (page.controls.length) list.dataset.padKeys = ''
		for (const each of list.children) (each as HTMLElement).className = 'pointer-events-auto'
	}
	const shown = () => {
		list.className = 'pointer-events-auto absolute inset-0'
		list.dataset.plain = ''
		delete list.dataset.padKeys
		for (const each of list.children) (each as HTMLElement).className = ''
	}
	const said = (control: Control) => (control.value?.() ? `${control.label}: ${control.value()}` : control.label)
	const buttons = page.controls.map((control) => {
		const button = document.createElement('button')
		button.type = 'button'
		button.dataset.control = control.id
		// (a click is a screen reader's press, or the pointer's on the plain list; the keyboard's is heard below)
		button.addEventListener('click', () => stage.press(control.id))
		button.addEventListener('focus', () => stage.focus(control.id))
		button.addEventListener('blur', () => stage.focus(undefined))
		list.append(button)
		return { control, button }
	})
	const say = () => {
		for (const { control, button } of buttons) {
			const words = said(control)
			if (button.textContent !== words) button.textContent = words
			button.disabled = !!control.disabled?.()
		}
	}
	say()
	hidden()
	// The keyboard walks the list whatever is drawn over it: the world behind has keys of its own (Tab among them), so the
	// page hears them first. Tab and the arrows go from one to the next, Enter and the space bar press; a thing with a
	// value takes the arrows left and right for itself (above). Not while something else of the page has the keyboard (a
	// dialog over the menu)
	const keyed = (event: KeyboardEvent): void => {
		const has = document.activeElement
		const at = buttons.findIndex((each) => each.button === has)
		if (at < 0 && has && has !== document.body && !behind.contains(has)) return
		const walks = event.key === 'Tab' ? (event.shiftKey ? -1 : 1) : event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
		if (walks && !(at >= 0 && buttons[at].control.step && event.key !== 'Tab')) {
			const free = buttons.filter((each) => !each.button.disabled)
			if (!free.length) return
			const now = free.findIndex((each) => each.button === has)
			free[(now < 0 ? (walks > 0 ? 0 : free.length - 1) : now + walks + free.length) % free.length].button.focus()
		} else if (at >= 0 && (event.key === 'Enter' || event.key === ' ')) {
			if (!event.repeat) stage.press(buttons[at].control.id)
		} else if (at >= 0 && buttons[at].control.step && event.key.startsWith('Arrow')) {
			buttons[at].control.step(event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : -1)
		} else return
		event.preventDefault()
		event.stopPropagation()
	}
	window.addEventListener('keydown', keyed, true)
	const saying = setInterval(say, 400)

	// (the scene before stays until this one's world stands, or until the list has to do without it)
	const held = context.hold()
	const closed = stage.open(page)
	stage.expect(undefined)
	// (for who tries the menus by hand or with a script, as the app leaves its game on the page in development)
	if (context.runtime.dev)
		Object.assign(window, {
			menuStage: stage,
			menuWorlds: () => [...standing.values()].map((each) => ({ id: each.world.id, alive: each.stage.alive, live: each.live }))
		})
	mine.hear = (client) => page.onClient?.(client)
	if (mine.client) {
		mine.client.wake()
		page.onClient?.(mine.client)
	}
	// A place that is slow to come is waited for in the dark, however long. The plain list is for one that cannot come: it
	// failed, or nothing has been heard of it for very long with the page in sight (out of sight a browser draws nothing)
	const without = () => {
		shown()
		show()
	}
	mine.fails = without
	if (mine.failed) queueMicrotask(without)
	let waited = 0
	const late = setInterval(() => {
		if (document.visibilityState === 'visible' && ++waited >= GIVES_UP) {
			clearInterval(late)
			if (!stage.alive) without()
		}
	}, 1000)
	const show = () => {
		held()
		dark?.lift()
	}
	const heard = stage.onAlive(async () => {
		clearInterval(late)
		hidden()
		// (one that slept has its slow frames behind it: only as many more as it takes to be as large as the screen again)
		await runsEvenly(slept ? 4 : undefined)
		behind.style.opacity = '1'
		show()
		if (mine.live) page.onShown?.()
	})
	return () => {
		window.removeEventListener('keydown', keyed, true)
		clearInterval(saying)
		clearInterval(late)
		mine.fails = undefined
		heard()
		show()
		closed()
		pages--
		mine.live = false
		mine.hear = undefined
		// Kept asleep for the way back, from another menu, a mission or a film; taken away if it never came to stand
		if (standing.get(world.id) !== mine) mine.behind.remove()
		else if (!(pages || roomy()) || !mine.client || !stage.alive || mine.client.stopped) drop(mine)
		else sleep(mine)
		if (!pages) dropOthers(page.keeps ?? [world.id])
		root.remove()
	}
}
