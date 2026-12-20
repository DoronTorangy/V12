import { clientLog } from '@v12-engine/client/common'
import { errorFields } from '@v12-engine/engine'
import { createSignal, ErrorBoundary, For, type JSX, onCleanup, onMount, Show, untrack, useContext } from 'solid-js'
import './styles.css'
import { createDockview, type DockviewApi, type DockviewGroupPanel, type IDockviewPanel, type SerializedDockview, themeDark } from 'dockview-core'
import type { EditorClient } from '#editor/editor/EditorClient'
import { DOCK_SIZES, type DockHost, DockModel } from '#editor/editor/dock'
import {
	type EditorPanelDef,
	type EditorPanelProps,
	inPanelEvent,
	type PanelFailure,
	PanelHandle,
	type PanelsDrawer,
	panelName
} from '#editor/editor/panels'
import { PanelError } from './PanelError'
import type { EditorIcon } from '#editor/editor/icons'
import { DOCK_SIDES, type DockSide } from '#editor/editor/layout'
import { Button, type OverlayPlace, OverlayPlaceContext, Popover, render } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import { OwnPiece } from '@v12-engine/client/kit'
import { Icon, IconsContext } from './icons'
import { FoldMemoryContext, FoldsContext } from './rows'
import { foldMemory } from '#editor/editor/foldMemory'
import { Lingering } from './Lingering'

/*
 * The map editor's panels (S22). The scene has the whole of the editor; around it, rails of icons (`Rails.tsx`), one
 * for each panel. A click on an icon opens its panel beside its rail: docked into the layout, where it takes its room
 * from the scene (the panels of the sides), or over the scene, where it stays until one goes back to the scene (those
 * of the bottom, as Unreal's content drawer). Which of the two is the panel's pin, the user's to change. What is
 * docked is `dockview-core`'s: dragged by its tab to another side, into the tabs of another, or out to float on its
 * own; the rails follow where each panel went. The layout is kept for the next time, and layouts by name.
 */

/** The events in a panel whose handlers' exceptions are the panel's failure (`PanelError`) */
const PANEL_EVENTS = [
	'click',
	'dblclick',
	'contextmenu',
	'pointerdown',
	'pointerup',
	'pointermove',
	'keydown',
	'keyup',
	'input',
	'change',
	'wheel',
	'dragstart',
	'drop',
	'submit',
	'focusin',
	'focusout'
] as const

/** How long a docked panel takes to slide in or out, in milliseconds, at the theme's motion of 1; and how small a group of the dock may be made otherwise */
const SLIDE = 260
const LEAST_GROUP = 100
/** Out fast, slow at the end: as the editor's other motion (`--vg-ease-out`) */
const easeOut = (t: number) => 1 - (1 - t) ** 3

/** The least a panel over the scene can be dragged to, and how much of the scene it leaves at least */
const LEAST = 160
const LEFT_OF_SCENE = 120

/** How small and how big a panel can be made, docked at a side: across that side */
function constraintsOf(def: EditorPanelDef, side: DockSide) {
	const across = side === 'bottom' ? 'Height' : 'Width'
	return {
		...(def.minSize !== undefined && { [`minimum${across}`]: def.minSize }),
		...(def.maxSize !== undefined && { [`maximum${across}`]: def.maxSize })
	}
}

/** What can take the keyboard in a panel: the first of it is what `panel.focus()` gives it to */
const FOCUSABLE = 'input, textarea, select, button, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'

/** Where a group of the dock is, next to the scene: the rail its panels belong on. Undefined for one above it, or over it */
function sideBy(group: DOMRect, scene: DOMRect): DockSide | undefined {
	if (group.right <= scene.left + 1) return 'left'
	if (group.left >= scene.right - 1) return 'right'
	if (group.top >= scene.bottom - 1) return 'bottom'
	return undefined
}

/**
 * The dock, with the scene in it: `scene` is the element with the editor's canvases (and what floats over them), put in
 * the middle panel as it is. `key` is where the layout is kept. It fills the element it is in, between the rails. What
 * is open where, and which layout is kept, is its model's (`DockModel`, the editor's `editor.dock`): this draws it with
 * `dockview-core`, and slides the panels in and out
 */
export function EditorDock(props: { client: EditorClient; scene: HTMLElement; key: string }) {
	const { client } = props
	let host!: HTMLDivElement
	let api: DockviewApi | undefined
	/** The editor's overlays and their element: each panel is drawn in a root of its own, handed them (`useOverlays`) */
	const overlayPlace = useContext(OverlayPlaceContext)

	/** Every panel there is, by id: the editor's own, the game's, and those code added */
	const defs = {
		get: (id: string) => client.panels.get(id),
		has: (id: string) => client.panels.has(id)
	}
	/** Something is being dragged out of a panel over the scene: the panels are out of its way until it is dropped */
	const [carrying, setCarrying] = createSignal(false)
	/** Where each open panel is drawn, by id: for one whose panel comes after its place (a layout kept with a game's panel in it) */
	const places = new Map<string, { element: HTMLElement; redraw: () => void; failed: (failure: PanelFailure) => void }>()
	const floating = (panel: IDockviewPanel) => panel.group.api.location.type !== 'grid'

	/** The handle of each panel drawn now (`EditorPanel`), by id; and what has the rails read them again as they come and go */
	const handles = new Map<string, PanelHandle>()
	const [handlesChanged, setHandlesChanged] = createSignal(0)
	const handleOf = (id: string): PanelHandle | undefined => (handlesChanged(), handles.get(id))
	/** Which panel is where: the editor's dock, there before the rails are drawn (they ask it what there is) */
	const model = new DockModel(client, props.key, handleOf)
	client.dock = model
	const handleDock = {
		focus(id: string) {
			model.open(id)
			const element = places.get(id)?.element
			if (element && !element.contains(document.activeElement)) (element.querySelector<HTMLElement>(FOCUSABLE) ?? element).focus()
		},
		close: (id: string) => model.close(id),
		retitle: (id: string, title: string) => api?.getPanel(id)?.api.setTitle(title),
		failed: (id: string, failure: PanelFailure) => places.get(id)?.failed(failure)
	}

	/** Draws a panel into an element with its handle: in the editor's box unless it is bare. Gives back what takes it away */
	const draw = (def: EditorPanelDef, element: HTMLElement, panel: PanelHandle): (() => void) => {
		let into = element
		if (def.frame !== 'bare') {
			into = document.createElement('div')
			into.className = 'relative h-full overflow-y-auto bg-panel px-3 py-2.5 text-[13px] text-foreground'
			element.append(into)
		}
		const props: EditorPanelProps = { editor: client, panel }
		// what throws as it is drawn, or as it is taken away, is the panel's failure: shown in it, not the editor's
		const safely = (takeAway: (() => void) | void, where: string) => () => {
			try {
				takeAway?.()
			} catch (error) {
				panel.failed(error, where)
			}
		}
		if (def.mount) return safely(panel.guard('mount', () => def.mount!(into, client, panel)) ?? undefined, 'mount (taken away)')
		// (the editor's own panels too: its own extension gives each a component)
		const component = def.component
		if (component)
			return safely(
				render(into, Provided, {
					place: overlayPlace,
					icons: () => client.icons,
					draw: component,
					failed: (error: unknown) => panel.failed(error, 'component'),
					...props
				}),
				'component (taken away)'
			)
		return () => {}
	}

	/** Draws a panel into an element, now or once there is such a panel, with a handle of its own. Gives back what takes it out */
	const place = (id: string, element: HTMLElement): (() => void) => {
		let takeAway: (() => void) | undefined
		let handle: PanelHandle | undefined
		// how big its room is, for its handle
		// told at the next frame: a panel laid out again from inside the observer's own call makes the browser report a
		// loop ("ResizeObserver loop completed with undelivered notifications")
		let asked = 0
		const watched = new ResizeObserver(() => {
			if (!asked) asked = requestAnimationFrame(() => ((asked = 0), handle?.resize(element.clientWidth, element.clientHeight)))
		})
		watched.observe(element)
		const takeOut = () => {
			cancelAnimationFrame(asked)
			const going = takeAway
			takeAway = undefined
			going?.()
			handle?.dispose()
			if (handle && handles.get(id) === handle) {
				handles.delete(id)
				setHandlesChanged((n) => n + 1)
			}
			handle = undefined
		}
		// (to take the keyboard when it has nothing else that does; and for the keys of a search field in it)
		element.tabIndex = -1
		element.dataset.panelRoot = id
		// what went wrong in the panel since it was drawn, shown over it (`PanelError`)
		let shownError: (() => void) | undefined
		let failures = 0
		const hideError = () => {
			shownError?.()
			shownError = undefined
			failures = 0
		}
		// a handler of the panel's that throws (a click, a key) is the panel's failure: an event in it is the panel's while it is dispatched
		const inPanel = (event: Event) => {
			if (handle) inPanelEvent(event, handle)
		}
		for (const type of PANEL_EVENTS) element.addEventListener(type, inPanel, { capture: true, passive: true })
		const here = {
			element,
			failed(failure: PanelFailure) {
				const count = ++failures
				// (told in the middle of drawing or disposing: shown once that is done, never as Solid takes a tree apart)
				queueMicrotask(() => {
					if (places.get(id) !== here || failures !== count) return
					shownError?.()
					const box = document.createElement('div')
					element.append(box)
					const off = render(box, Provided, {
						place: overlayPlace,
						icons: () => client.icons,
						client,
						draw: () => (
							<PanelError
								name={handle?.title() ?? panelName(defs.get(id) ?? { id })}
								failure={failure}
								count={count}
								onReload={() => here.redraw()}
								onDismiss={hideError}
							/>
						)
					})
					shownError = () => {
						off()
						box.remove()
					}
				})
			},
			redraw() {
				hideError()
				takeOut()
				element.replaceChildren()
				const def = defs.get(id)
				if (!def) return
				handle = new PanelHandle(def, client, handleDock)
				handle.resize(element.clientWidth, element.clientHeight)
				handles.set(id, handle)
				setHandlesChanged((n) => n + 1)
				takeAway = draw(def, element, handle)
				showing()
				client.panels.opened(handle)
			}
		}
		// (there before it is drawn: what fails as it is drawn is shown in it)
		places.set(id, here)
		here.redraw()
		return () => {
			watched.disconnect()
			for (const type of PANEL_EVENTS) element.removeEventListener(type, inPanel, { capture: true })
			hideError()
			takeOut()
			if (places.get(id) === here) places.delete(id)
		}
	}

	/**
	 * Tells each open panel whether it can be seen now: in front of its group (and the panels not put away, for one
	 * docked), over the scene, or floating; not while it slides out
	 */
	const showing = () => {
		for (const [id, handle] of handles) {
			if (model.isOver(id)) {
				handle.show(true)
				continue
			}
			const panel = api?.getPanel(id)
			handle.show(!!panel && !closing.has(id) && panel.api.isVisible && (floating(panel) || !client.panelsHidden))
		}
	}

	/** The scene's own group has no tab, and nothing is dropped into it as a tab: it is what the rest is around */
	const dressScene = () => {
		const scene = api?.getPanel('scene')
		if (!scene) return
		scene.group.header.hidden = true
		scene.group.locked = true
	}

	/** How big each group docked at a side of the scene is, across that side: what the scene's room is what is left of */
	type Sized = { group: DockviewGroupPanel; side: DockSide; size: number }
	const sizesNow = (): Sized[] => {
		const scene = api?.getPanel('scene')?.group
		if (!api || !scene) return []
		const around = scene.element.getBoundingClientRect()
		return api.groups.flatMap((group) => {
			if (group === scene || group.api.location.type !== 'grid') return []
			const side = sideBy(group.element.getBoundingClientRect(), around)
			return side ? [{ group, side, size: side === 'bottom' ? group.api.height : group.api.width }] : []
		})
	}
	/** Gives the groups at the sides the sizes they had: the scene has what is left. Twice, as one set can take from another set before it */
	const giveBack = (sized: Sized[]) => {
		for (let pass = 0; pass < 2; pass++) {
			for (const { group, side, size } of sized) {
				if (api?.groups.includes(group)) group.api.setSize(side === 'bottom' ? { height: size } : { width: size })
			}
		}
	}
	/**
	 * Does something to the dock that opens or closes a group, with the scene giving or taking all of the room: the dock
	 * would share it out among every group, and a panel opened at the right would make the one at the left wider.
	 * `opened` is the panel it opens, with the size it opens at
	 */
	const sceneGives = (change: () => void, opened?: { id: string; side: DockSide; size: number }) => {
		const sized = sizesNow()
		change()
		const group = opened && api?.getPanel(opened.id)?.group
		if (group && !sized.some((each) => each.group === group)) sized.push({ group, side: opened.side, size: opened.size })
		giveBack(sized)
	}

	/** The panels whose group is sliding in or out now, and how to stop it; those sliding out are closed already, to code */
	const sliding = new Map<string, () => void>()
	const closing = new Map<string, { side: DockSide; size: number }>()
	/** Every slide stopped where it is, and what was sliding out forgotten: for a layout put in place */
	const stopSliding = () => {
		for (const stop of [...sliding.values()]) stop()
		closing.clear()
	}
	/** How long a slide takes now: none at a motion of 0, or with a group maximised (the scene alone) */
	const slideTime = () => (api?.hasMaximizedGroup() ? 0 : SLIDE * (Number.parseFloat(getComputedStyle(host).getPropertyValue('--vg-motion')) || 0))
	/**
	 * Slides the group a panel is alone in from one size to another, across its side: the scene gives or takes the room,
	 * the other groups stay as they are. `then` once it is there
	 */
	const slide = (id: string, side: DockSide, from: number, to: number, then?: () => void) => {
		sliding.get(id)?.()
		const group = api?.getPanel(id)?.group
		const time = slideTime()
		if (!group || time <= 0) return then?.()
		const axis = side === 'bottom' ? 'height' : 'width'
		const others = sizesNow().filter((each) => each.group !== group)
		const sized = (size: number) => {
			group.api.setSize({ [axis]: size })
			giveBack(others)
		}
		let frame = 0
		const start = performance.now()
		const stop = () => {
			cancelAnimationFrame(frame)
			clearTimeout(late)
			sliding.delete(id)
			group.api.setConstraints({ minimumWidth: LEAST_GROUP, minimumHeight: LEAST_GROUP })
		}
		const done = () => {
			sized(to)
			stop()
			then?.()
		}
		const step = () => {
			const t = Math.min(1, (performance.now() - start) / time)
			if (t >= 1) return done()
			sized(from + (to - from) * easeOut(t))
			frame = requestAnimationFrame(step)
		}
		// a page that draws no frames (a tab in the background) still ends where it goes
		const late = setTimeout(done, time + 120)
		group.api.setConstraints({ minimumWidth: 0, minimumHeight: 0 })
		sliding.set(id, stop)
		sized(from)
		frame = requestAnimationFrame(step)
	}

	/** Docks a panel into the layout: as a tab with one of its rail that is docked already, or at its side of the scene */
	const dock = (id: string, side: DockSide) => {
		const def = defs.get(id)
		if (!api || !def) return
		// one of this side still sliding out goes at once: as a tab of its group, this one would stay at the width it had got to
		for (const [other, leaving] of [...closing]) {
			if (leaving.side !== side) continue
			sliding.get(other)?.()
			closing.delete(other)
			sceneGives(() => api?.getPanel(other)?.api.close())
		}
		const said = def.beside ? api.getPanel(def.beside) : undefined
		const mate =
			(said && !floating(said) ? said : undefined) ??
			api.panels.find((panel) => panel.id !== 'scene' && !floating(panel) && model.sideOf(panel.id) === side)
		const panel = { id, component: id, title: handles.get(id)?.title() ?? panelName(def), ...constraintsOf(def, side) }
		const dockview = api
		if (mate) return void dockview.addPanel({ ...panel, position: { referencePanel: mate.id, direction: 'within' } })
		const size = def.size ?? DOCK_SIZES[side]
		sceneGives(
			() => {
				if (side === 'bottom') dockview.addPanel({ ...panel, position: { referencePanel: 'scene', direction: 'below' }, initialHeight: size })
				else dockview.addPanel({ ...panel, position: { direction: side }, initialWidth: size })
			},
			{ id, side, size }
		)
	}

	/** What the model asks of the dock: the panels in the layout and floating, put there and taken out */
	const dockHost: DockHost = {
		ids: () => api?.panels.map((panel) => panel.id).filter((id) => !closing.has(id)) ?? [],
		where(id) {
			const panel = api?.getPanel(id)
			if (!panel) return undefined
			if (floating(panel)) return 'floating'
			return panel.group.activePanel === panel ? 'open' : 'behind'
		},
		leaving: (id) => closing.has(id),
		comeBack(id) {
			const leaving = closing.get(id)
			const group = api?.getPanel(id)?.group
			closing.delete(id)
			if (leaving && group) slide(id, leaving.side, leaving.side === 'bottom' ? group.api.height : group.api.width, leaving.size)
		},
		dock(id, side, slideIn) {
			dock(id, side)
			if (!slideIn) return
			// alone in a group of its own: it slides in from its side
			const group = api?.getPanel(id)?.group
			if (group?.panels.length === 1 && !floating(group.panels[0])) slide(id, side, 0, side === 'bottom' ? group.api.height : group.api.width)
		},
		undock(id, animated) {
			const panel = api?.getPanel(id)
			const scene = api?.getPanel('scene')?.group.element.getBoundingClientRect()
			const side =
				panel && scene && !floating(panel) && panel.group.panels.length === 1 ? sideBy(panel.group.element.getBoundingClientRect(), scene) : undefined
			if (animated && panel && side && slideTime() > 0) {
				// the last of its group: it slides out to its side, and is closed there
				const size = side === 'bottom' ? panel.group.api.height : panel.group.api.width
				closing.set(id, { side, size })
				slide(id, side, size, 0, () => {
					closing.delete(id)
					sceneGives(() => api?.getPanel(id)?.api.close())
					model.changed()
				})
			} else sceneGives(() => api?.getPanel(id)?.api.close())
		},
		activate: (id) => api?.getPanel(id)?.api.setActive(),
		float(id, side) {
			const def = defs.get(id)
			if (!api || !def) return
			const panel = api.getPanel(id)
			const box = { width: 360, height: 440, x: 72, y: 72 }
			if (panel) api.addFloatingGroup(panel, box)
			else api.addPanel({ id, component: id, title: panelName(def), floating: box, ...constraintsOf(def, side) })
		},
		save: () => api?.toJSON() ?? {},
		restore(kept) {
			if (!api) return false
			stopSliding()
			try {
				api.fromJSON(kept as SerializedDockview)
			} catch (error) {
				clientLog.debug('editor', 'a layout of the dock could not be put back: the one there is stays', { error: errorFields(error) })
				return false
			}
			if (!api.getPanel('scene')) return false
			dressScene()
			return true
		},
		clear() {
			if (!api) return
			stopSliding()
			api.clear()
			api.addPanel({ id: 'scene', component: 'scene', title: 'Scene' })
			dressScene()
		},
		shown: () => showing()
	}

	/** What the dock does for the editor's panels (`editor.panels`) while it is there */
	const drawer: PanelsDrawer = {
		open: (id, options) => model.open(id, options),
		close: (id) => model.close(id),
		panel: handleOf,
		added(panel) {
			// a place that was waiting for it (a layout kept with it open), or one drawn by the panel it takes the place of
			places.get(panel.id)?.redraw()
			api?.getPanel(panel.id)?.api.setTitle(panelName(panel))
		},
		removed: (id) => model.forget(id)
	}

	onMount(() => {
		api = createDockview(host, {
			theme: themeDark,
			createComponent(options) {
				const element = document.createElement('div')
				element.className = 'relative h-full w-full overflow-clip'
				let dispose: (() => void) | undefined
				return {
					element,
					init(parameters) {
						if (options.name === 'scene') {
							element.append(props.scene)
							// the view fits its panel just before the next frame is drawn, not between a frame and the page being painted
							const resized = parameters.api.onDidDimensionsChange(() => client.resizeSoon())
							client.resizeSoon()
							dispose = () => resized.dispose()
						} else {
							// a panel at the size the settings say (`EditorPrefs.uiScale`): the scene is not
							element.style.zoom = 'var(--editor-ui-scale, 1)'
							dispose = place(options.name, element)
						}
					},
					dispose: () => dispose?.()
				}
			},
			// in the corner of each group of panels: the one shown, unpinned (over the scene) or floated
			createRightHeaderActionComponent(group) {
				const element = document.createElement('div')
				element.className = 'flex h-full items-center pr-1'
				let dispose: (() => void) | undefined
				return {
					element,
					init() {
						dispose = render(element, Provided, { place: overlayPlace, icons: () => client.icons, draw: GroupActions, client, group, defs, handleOf })
					},
					dispose: () => dispose?.()
				}
			}
		})
		const dockview = api

		// the layout kept from last time, or the one the editor starts with
		model.attach(dockHost)
		// the panels drawn from here on, and those asked to open before the dock was there opened
		client.panels.attach(drawer)

		/** The scene alone (\\): the panels put away, then all of them back */
		let alone = false
		/** The rails follow the panels: one dragged to another side of the scene has its icon there from then on */
		let following = 0
		const follow = () => {
			following = 0
			const scene = dockview.getPanel('scene')?.group.element.getBoundingClientRect()
			if (!scene) return
			let moved = false
			for (const panel of dockview.panels) {
				if (panel.id === 'scene' || floating(panel)) continue
				const side = sideBy(panel.group.element.getBoundingClientRect(), scene)
				if (side && model.movedTo(panel.id, side)) moved = true
			}
			if (moved) model.changed()
		}
		// the editor made bigger or smaller (its window, the rails put away) is the scene made bigger or smaller: the dock
		// would share the change out among every group. What the groups at the sides are is what they were last left at
		let known = sizesNow()
		let room = `${host.clientWidth} ${host.clientHeight}`
		let settling = false
		const keptOn = dockview.onDidLayoutChange(() => {
			const now = `${host.clientWidth} ${host.clientHeight}`
			if (!alone && !settling) {
				if (now !== room) giveBack(known)
				else known = sizesNow()
			}
			room = now
			if (!alone) model.keep()
			showing()
			client.changes.mark('dock')
			// once the dock has laid its groups out
			if (!following) following = requestAnimationFrame(follow)
		})
		// (the dock lays itself out again a moment after its room changed: after that)
		let resized = 0
		const watched = new ResizeObserver(() => {
			cancelAnimationFrame(resized)
			resized = requestAnimationFrame(() => {
				resized = requestAnimationFrame(() => {
					if (!alone && !settling) giveBack(known)
				})
			})
		})
		watched.observe(host)
		// which tab of a group is shown is no change of the layout, and the rails show it
		const shown = dockview.onDidActivePanelChange(() => {
			showing()
			client.changes.mark('dock')
		})

		// the scene alone, and back; the Inspector, there when something is selected; and the panels there are only
		// while the map is edited, or while it is played here, closed as that ends
		let selected = client.statusInfo.selected
		/** The panels of Play here open as it last stopped: opened by themselves as it starts again, kept for next time */
		const playPanels = client.shared('play.panels', [], { keep: true })
		const stopPlayStarted = client.bus.on('play.started', () => model.playChanged(playPanels.get()))
		const stopPlayStopped = client.bus.on('play.stopped', () => {
			playPanels.set(model.playOpen())
			model.playChanged()
		})
		// the panels put away or back, and the first thing selected (the Inspector opens for it, as the settings say)
		const stop = client.changes.on(['view', 'selection'], () => {
			const hide = client.panelsHidden
			if (hide !== alone) {
				alone = hide
				if (hide) {
					model.clearOver()
					dockview.getPanel('scene')?.api.maximize()
				} else {
					// the groups come back as big as they were, once the rails are back and the dock has its room again
					settling = true
					if (dockview.hasMaximizedGroup()) dockview.exitMaximizedGroup()
					requestAnimationFrame(() => {
						dockview.layout(host.clientWidth, host.clientHeight)
						giveBack(known)
						settling = false
					})
				}
			}
			const now = client.statusInfo.selected
			const first = now > 0 && selected === 0
			selected = now
			if (first && client.prefs.inspectorOnSelect && !hide && model.stateOf('inspector') === 'closed') model.open('inspector')
			showing()
		})

		// what is over the scene goes when one goes back to the scene; while something is dragged out of it, it is out of the way
		const back = (event: PointerEvent) => {
			// a press a panel takes in the scene (a key of the cinematic's path, dragged) keeps it
			const box = client.canvas.getBoundingClientRect()
			if (client.pickRequests.grabsAt(event.clientX - box.left, event.clientY - box.top)) return
			if (model.clearOver()) model.changed()
		}
		props.scene.addEventListener('pointerdown', back, true)
		client.changes.mark('dock')

		onCleanup(() => {
			keptOn.dispose()
			shown.dispose()
			stop()
			stopPlayStarted()
			stopPlayStopped()
			cancelAnimationFrame(following)
			cancelAnimationFrame(resized)
			watched.disconnect()
			props.scene.removeEventListener('pointerdown', back, true)
			if (client.dock === model) client.dock = undefined
			client.panels.attach(undefined)
			model.detach()
			api = undefined
			dockview.dispose()
		})
	})

	/** How big a panel over the scene is, within what the editor has room for */
	const sizeOf = (side: DockSide, def: EditorPanelDef | undefined) => {
		const room = side === 'bottom' ? host.clientHeight : host.clientWidth
		const said = Math.min(Math.max(model.sizes()[side], def?.minSize ?? 0), def?.maxSize ?? Infinity)
		return Math.max(Math.min(said, room - LEFT_OF_SCENE), Math.min(LEAST, room))
	}

	return (
		<div class='relative isolate min-h-0 min-w-0 flex-1' data-editor-body>
			<div ref={host} data-editor-dock class='absolute inset-0' />
			<For each={DOCK_SIDES}>
				{(side) => {
					// the last one shown, kept while it slides out
					let last: string | undefined
					return (
						<Lingering when={!!model.over()[side]}>
							{(open) => (
								<Show when={(last = model.over()[side] ?? last)} keyed>
									{(id) => (
										<OverPanel
											client={client}
											side={side}
											panel={defs.get(id)}
											handle={handleOf(id)}
											size={sizeOf(side, defs.get(id))}
											open={open()}
											hidden={carrying()}
											onSize={(size) => model.setSize(side, size)}
											onSized={() => model.changed()}
											onClose={() => model.close(id)}
											onPin={() => model.pin(id, true)}
											onCarry={(carried) => {
												setCarrying(carried)
												// dropped, in the scene or nowhere: back to the scene either way
												if (!carried) model.close(id)
											}}
											place={(element) => place(id, element)}
										/>
									)}
								</Show>
							)}
						</Lingering>
					)
				}}
			</For>
		</div>
	)
}

/** A component of the dock drawn in a root of its own (a panel, the corner of a group), with the game's icons and the editor's folds within its reach */
function Provided<P extends { editor: EditorClient } | { client: EditorClient }>(
	props: P & {
		icons: () => Record<string, EditorIcon>
		draw: (props: P) => JSX.Element
		failed?: (error: unknown) => void
		/** The editor's overlays, where what it opens goes: a root of its own does not inherit them */
		place?: OverlayPlace
	}
) {
	// made once: what it reads as it is made (what of the editor changed, `changes.of`) does not make it again
	const made = () => untrack(() => props.draw(props))
	// a component that throws, as it is made or in an effect of its own later, is the panel's failure: it is gone, the editor goes on
	const guarded = () =>
		props.failed ? (
			<ErrorBoundary
				fallback={(error) => {
					props.failed!(error)
					return null
				}}
			>
				{made()}
			</ErrorBoundary>
		) : (
			made()
		)
	const drawn = () => (
		<IconsContext.Provider value={props.icons}>
			<FoldsContext.Provider value={('editor' in props ? props.editor : props.client).shellState.folds}>
				<FoldMemoryContext.Provider value={foldMemory('editor' in props ? props.editor : props.client)}>{guarded()}</FoldMemoryContext.Provider>
			</FoldsContext.Provider>
		</IconsContext.Provider>
	)
	return props.place ? <OverlayPlaceContext.Provider value={props.place}>{drawn()}</OverlayPlaceContext.Provider> : drawn()
}

const corner =
	'grid size-[26px] place-content-center rounded-panel text-faint-foreground transition-colors hover:bg-panel-raised hover:text-foreground'

/** In the corner of a group of docked panels: the panel shown, taken out of the layout to open over the scene, or to float */
function GroupActions(props: {
	client: EditorClient
	group: DockviewGroupPanel
	defs: { get(id: string): EditorPanelDef | undefined }
	handleOf: (id: string) => PanelHandle | undefined
}) {
	const [shown, setShown] = createSignal(props.group.activePanel?.id)
	// one that floats is taken back by its tab, or closed from its icon
	const [docked, setDocked] = createSignal(props.group.api.location.type === 'grid')
	const moved = props.group.api.onDidLocationChange((event) => setDocked(event.location.type === 'grid'))
	const switched = props.group.api.onDidActivePanelChange((event) => setShown(event.panel?.id))
	onCleanup(() => {
		moved.dispose()
		switched.dispose()
	})
	return (
		<>
			<PanelHeader def={shown() ? props.defs.get(shown()!) : undefined} handle={shown() ? props.handleOf(shown()!) : undefined} />
			<Show when={docked()}>
				<Button
					variant='bare'
					class={corner}
					tip='Unpin: it opens over the scene from its icon, and goes when you go back to the scene'
					aria-label='Unpin'
					onClick={() => shown() && props.client.dock?.pin(shown()!, false)}
				>
					<Icon name='unpin' size={14} />
				</Button>
				<Button
					variant='bare'
					class={corner}
					tip='Float it on its own, over everything'
					aria-label='Float'
					onClick={() => shown() && props.client.dock?.float(shown()!)}
				>
					<Icon name='float' size={14} />
				</Button>
			</Show>
		</>
	)
}

/** The buttons of a panel's own in its title bar (`EditorPanelDef.header`), given the editor and its handle, while it is open */
function PanelHeader(props: { def: EditorPanelDef | undefined; handle: PanelHandle | undefined }) {
	return (
		<>
			<Show when={props.def?.header && props.handle} keyed>
				{(panel) => (
					<OwnPiece own={props.def!.header!} given={{ editor: panel.editor, panel }} class='flex items-center' data-panel-header={panel.id} />
				)}
			</Show>
			<Show when={props.handle && props.def?.help ? props.handle : undefined} keyed>
				{(panel) => <PanelHelp def={props.def!} editor={panel.editor} />}
			</Show>
		</>
	)
}

/** The `?` of a panel's header: what the panel is for, and a link to its page of the docs when the editor knows where they are */
function PanelHelp(props: { def: EditorPanelDef; editor: EditorClient }) {
	const docs = () => {
		const base = props.editor.options.docs
		return base && props.def.docs ? `${base.replace(/\/$/, '')}/${props.def.docs}` : undefined
	}
	return (
		<Popover
			placement='bottom-end'
			trigger={
				<Button variant='bare' class={corner} tip='What this panel is for' aria-label='Help' data-panel-help={props.def.id}>
					<Icon name='help' size={14} />
				</Button>
			}
			class='max-w-[320px]'
		>
			<Popover.Title>{panelName(props.def)}</Popover.Title>
			<div class='grid gap-2 text-[13px]' data-panel-help-text>
				{typeof props.def.help === 'function' ? props.def.help() : <p>{props.def.help}</p>}
				<Show when={docs()}>
					{(href) => (
						<a class='text-accent hover:underline' href={href()} target='_blank' rel='noreferrer'>
							Read more in the docs
						</a>
					)}
				</Show>
			</div>
		</Popover>
	)
}

/** Where a panel over the scene is, by its side, and the edge it is dragged by to make it bigger */
const OVER: Record<DockSide, { box: string; edge: string }> = {
	left: { box: 'inset-y-0 left-0 border-r', edge: 'inset-y-0 -right-1 w-2 cursor-ew-resize' },
	right: { box: 'inset-y-0 right-0 border-l', edge: 'inset-y-0 -left-1 w-2 cursor-ew-resize' },
	bottom: { box: 'inset-x-0 bottom-0 border-t', edge: 'inset-x-0 -top-1 h-2 cursor-ns-resize' }
}

/** A panel open over the scene, beside its rail: there until one goes back to the scene, closes it, or pins it into the layout */
function OverPanel(props: {
	client: EditorClient
	side: DockSide
	panel: EditorPanelDef | undefined
	handle: PanelHandle | undefined
	size: number
	/** Open, or sliding out */
	open: boolean
	/** Out of the way, while something is dragged out of it */
	hidden: boolean
	onSize: (size: number) => void
	onSized: () => void
	onClose: () => void
	onPin: () => void
	onCarry: (carried: boolean) => void
	place: (element: HTMLElement) => () => void
}) {
	let content!: HTMLDivElement
	onMount(() => onCleanup(props.place(content)))
	const resize = (event: PointerEvent) => {
		const edge = event.currentTarget as HTMLElement
		const from = props.side === 'bottom' ? event.clientY : event.clientX
		const size = props.size
		edge.setPointerCapture(event.pointerId)
		const move = (moved: PointerEvent) => {
			const by = (props.side === 'bottom' ? moved.clientY : moved.clientX) - from
			props.onSize(Math.max(size + (props.side === 'left' ? by : -by), LEAST))
		}
		const done = () => {
			edge.removeEventListener('pointermove', move)
			edge.removeEventListener('pointerup', done)
			edge.removeEventListener('pointercancel', done)
			props.onSized()
		}
		edge.addEventListener('pointermove', move)
		edge.addEventListener('pointerup', done)
		edge.addEventListener('pointercancel', done)
	}
	return (
		<section
			class={cn('absolute z-10 flex flex-col border-border bg-panel shadow-floating', OVER[props.side].box, {
				'pointer-events-none': !props.open,
				'pointer-events-none opacity-0': props.hidden
			})}
			style={props.side === 'bottom' ? { height: `${props.size}px` } : { width: `${props.size}px` }}
			data-over-panel={props.open ? props.panel?.id : undefined}
			data-over-box
			data-side={props.side}
			data-state={props.open ? 'open' : 'closed'}
			onKeyDown={(event) => {
				if (event.key !== 'Escape' || event.defaultPrevented) return
				event.stopPropagation()
				props.onClose()
			}}
			// what is dragged out of it is on its way to the scene: the panel is in its way (hidden once the browser has its picture of what is dragged)
			onDragStart={() => setTimeout(() => props.onCarry(true))}
			onDragEnd={() => props.onCarry(false)}
		>
			<header class='flex h-[38px] flex-none items-stretch gap-0.5 border-b border-border pr-1 pl-1 text-[14px]'>
				<h2 class='-mb-px flex items-center gap-1.5 border-b-2 border-accent px-2.5 font-medium text-foreground'>
					<Icon name={props.panel?.icon ?? 'panel'} size={14} class='text-accent' />
					{props.handle?.title() ?? (props.panel && panelName(props.panel))}
				</h2>
				<span class='flex-1' />
				<div class='flex items-center'>
					<PanelHeader def={props.panel} handle={props.handle} />
				</div>
				<Button
					variant='bare'
					class={cn(corner, 'self-center')}
					tip='Pin it into the layout: it stays open, beside the scene'
					aria-label='Pin'
					onClick={() => props.onPin()}
				>
					<Icon name='pin' size={14} />
				</Button>
				<Button variant='bare' class={cn(corner, 'self-center')} tip='Close' data-tip-key='Esc' aria-label='Close' onClick={() => props.onClose()}>
					<Icon name='close' size={14} />
				</Button>
			</header>
			<div ref={content} class='relative min-h-0 flex-1 overflow-clip' style={{ zoom: 'var(--editor-ui-scale, 1)' }} />
			<div class={`absolute ${OVER[props.side].edge}`} onPointerDown={resize} />
		</section>
	)
}
