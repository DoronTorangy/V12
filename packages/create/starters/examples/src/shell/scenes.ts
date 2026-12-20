/**
 * The examples as scenes of the app: the list's own page (`examples`, a card of each example by category) and a game
 * scene for each example, its id its scene's (`/?fx-fireball` opens it straight). Each is drawn in the frame
 * (`./shell.ts`): the list down the left, the example on the right with its card. The client's code is fetched as an
 * example first opens, not with the list
 */
import { gameScene, type Scene, type SceneOpenContext, sceneRef } from '@v12-engine/client/app'
import type { GameClientApi, GameView, LoadProgress } from '@v12-engine/client'
import { errorFields } from '@v12-engine/engine'
import { game } from '../game'
import { examples } from '../examples/catalog'
import { CATEGORIES, exampleField, type ExampleDef } from '../examples/define'
import type { ExampleLook } from './look'
import { registry } from './registry'
import { mountShell, type Shell } from './shell'
import { EXAMPLE_NOTES, exampleNote } from './notes'

/** The list's page's id: where an example's leave button goes */
export const EXAMPLES = 'examples'

/** The categories whose examples show what a player has (gold, lumber, supply) on the HUD's top */
const RESOURCES_SHOWN: readonly string[] = ['rts', 'moba']

/**
 * Whether the page was opened bare (`/?showcase-banner&bare`): the example alone, filling the page, with no list, no
 * card, no HUD and no hands on it. How the docs' home page shows its banner in a frame of its own
 */
const BARE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('bare')

/** Opens an example by its id, or the list's page for none */
const opener = (context: SceneOpenContext<any>) => (id: string) => context.goTo(sceneRef(id || EXAMPLES))

/** Fetches an example ahead of its opening: its code and the files it starts with (models, textures), once */
const warmer = (context: SceneOpenContext<any>) => (id: string) => void context.warm?.(id)

/** What the frame is told by a scene: how to open another, warm it, and go to the start screen */
const shellOptions = (context: SceneOpenContext<any>) => ({
	open: opener(context),
	warm: warmer(context),
	home: () => context.goTo(sceneRef('home'))
})

/** The list's own page: every example as a card, by category */
export const examplesIndex: Scene = {
	id: EXAMPLES,
	name: 'Examples',
	names: [sceneRef('home')],
	open(element, context) {
		const shell = mountShell(element, shellOptions(context))
		const page = document.createElement('div')
		page.className = 'vx-index'
		page.innerHTML = `<h1>Examples</h1><p>What the engine can do, a small scene each. Pick one on the left or below: it plays at
			once, with its controls on a card over it. Each is a few dozen lines in <code>src/examples/</code>, its rules in its
			category's <code>index.ts</code> and its look and controls in its <code>looks.ts</code>: read one, copy it, change it.</p>`
		for (const category of CATEGORIES) {
			const own = examples.filter((each) => each.category === category.id)
			if (!own.length) continue
			const title = document.createElement('h2')
			title.textContent = category.title
			const about = document.createElement('p')
			about.textContent = category.summary
			const grid = document.createElement('div')
			grid.className = 'vx-grid'
			for (const def of own) {
				const tile = document.createElement('a')
				tile.className = 'vx-tile'
				tile.href = `?${def.id}`
				tile.innerHTML = '<strong></strong><span></span>'
				tile.querySelector('strong')!.textContent = def.title
				tile.querySelector('span')!.textContent = def.summary
				tile.onclick = (event) => {
					if (event.metaKey || event.ctrlKey || event.shiftKey) return
					event.preventDefault()
					context.goTo(sceneRef(def.id))
				}
				tile.onpointerenter = () => void context.warm?.(def.id)
				grid.append(tile)
			}
			page.append(title, about, grid)
		}
		shell.content.append(page)
		return () => shell.dispose()
	}
}

/** An example's scene: its game in the frame, its look laid over the game's, its controls on its card once it is drawn */
export function exampleScene(def: ExampleDef): Scene {
	// the frame of the scene open now, which the view's frame phase tells once the game is drawn
	const open: { shell?: Shell } = {}
	const scene = gameScene({
		id: def.id,
		name: def.title,
		game,
		map: def.map ?? (() => exampleField()),
		// the example's own start, or none: the game's (a scout) is for the field alone
		onStart: def.start ?? (() => {}),
		...(def.environment && { environment: def.environment }),
		reveal: def.reveal ?? true,
		exit: { label: 'Examples', scene: sceneRef(EXAMPLES) },
		view: (view) => withExample(view, def, registry.looks[def.id], (client, look) => open.shell?.controls(look, client)),
		// shown at once, the list beside it, with how far its files are: not the scene before it held until it is ready
		loading: { mount: (element, progress) => (BARE ? () => {} : loadingScreen(element, def.title, progress)) }
	})
	return {
		...scene,
		names: [sceneRef(EXAMPLES), sceneRef('home')],
		open(element, context) {
			if (BARE) {
				const drawn = document.createElement('div')
				drawn.style.cssText = 'position:absolute;inset:0'
				element.append(drawn)
				const stop = scene.open(drawn, context)
				return () => {
					stop()
					drawn.remove()
				}
			}
			const shell = mountShell(element, { current: def, ...shellOptions(context) })
			open.shell = shell
			const drawn = document.createElement('div')
			drawn.className = 'vx-game'
			shell.content.prepend(drawn)
			// what it does not show yet, said over it (`./notes.ts`)
			if (EXAMPLE_NOTES[def.id]) shell.content.append(exampleNote(def.id, EXAMPLE_NOTES[def.id]!))
			const stop = scene.open(drawn, context)
			return () => {
				stop()
				shell.dispose()
				if (open.shell === shell) open.shell = undefined
			}
		}
	}
}

/**
 * The game's look with an example's over it, and a phase of the frame that, at the first frame, hands the example's
 * `ready` the client (what it returns run as the game stops) and tells the card its controls can run
 */
function withExample(
	view: GameView,
	def: ExampleDef,
	look: ExampleLook | undefined,
	drawn: (client: GameClientApi, look: ExampleLook | undefined) => void
): GameView {
	const laid = look?.view ? look.view(view) : view
	// the look fetched has the last word: the renderer's units and layers made from it (`./liteLook.ts`)
	const own = registry.finish ? registry.finish(laid) : laid
	let told = false
	return {
		...own,
		// the gold and lumber the RTS and MOBA examples play with are the one game's: shown in theirs alone
		...(!RESOURCES_SHOWN.includes(def.category) && {
			hud: { ...own.hud, widgets: [...(own.hud?.widgets ?? []), { id: 'resources', when: () => false }] }
		}),
		framePhases: [
			...(own.framePhases ?? []),
			{
				name: 'examples.ready',
				run: (_frame, client) => {
					if (told) return
					told = true
					// bare: the picture alone, and nothing the pointer or the keys do to it
					if (BARE) {
						client.hideHud()
						client.lockInput()
						// the page it is shown in told it is drawn (the docs' home page shows it from then on)
						if (window.parent !== window) window.parent.postMessage({ v12: 'drawn', scene: def.id }, location.origin)
					}
					try {
						const undo = look?.ready?.(client)
						if (typeof undo === 'function') client.onStop(() => undo())
					} catch (error) {
						client.log.error('examples', 'The example failed as it was made ready', errorFields(error))
					}
					drawn(client, look)
				}
			}
		]
	}
}

/** The loading screen in the example's place: its name, a spinner, and a bar of how far its files are */
function loadingScreen(element: HTMLElement, title: string, progress: () => LoadProgress): () => void {
	const screen = document.createElement('div')
	screen.className = 'vx-loading'
	screen.innerHTML = '<div class="vx-spinner"></div><strong></strong><div class="vx-bar"><div></div></div><span></span>'
	screen.querySelector('strong')!.textContent = title
	const bar = screen.querySelector<HTMLElement>('.vx-bar > div')!
	const count = screen.querySelector('span')!
	let frame = 0
	const update = () => {
		const { done, total } = progress()
		bar.style.width = `${total ? Math.round((done / total) * 100) : 0}%`
		count.textContent = total ? `${done} of ${total} files` : 'Starting…'
		frame = requestAnimationFrame(update)
	}
	update()
	element.append(screen)
	return () => {
		cancelAnimationFrame(frame)
		screen.remove()
	}
}

/** Every example's scene */
export const exampleScenes = (): Scene[] => examples.map(exampleScene)
