import { createSignal, type JSX, onCleanup, onMount, Show } from 'solid-js'
import type { HudClient } from '#client/client/hudClient'
import { type Box, snap } from '#client/client/layout'
import { Button, IconButton, Kbd } from '#client/ui/kit/index'
import { cn } from '#client/ui/kit/cn'
import { Key } from '@solid-primitives/keyed'
import { useWords } from '#client/ui/words'

/*
 * The HUD's sections on the screen (see `packages/client/src/client/layout.ts`): each part and panel in a `Section`, moved and scaled
 * from where the HUD puts it; and the layout mode over them all (`LayoutLayer`), with a box for each to drag, scale,
 * fold and lock. Outside the layout mode, Alt and a drag moves a section too.
 */

/** The element of each section on the screen, by id, to measure it */
type Known = Map<string, { element: HTMLElement; inline: boolean; label: string }>
/** The sections of each HUD shown, by id: each game's own, so that two HUDs on a page never measure each other's */
const registries = new WeakMap<HudClient, Known>()
const sectionsOf = (client: HudClient): Known => {
	let known = registries.get(client)
	if (!known) registries.set(client, (known = new Map()))
	return known
}

/**
 * How much the HUD around an element is scaled (see `client.hud.scale`): the screen's pixels are this many of the
 * HUD's. What is measured on the screen is divided by it to place things in the HUD
 */
function zoomOf(element: Element | undefined | null): number {
	return (element as (Element & { currentCSSZoom?: number }) | null)?.currentCSSZoom ?? 1
}

/** What a section shows of itself on the screen: its own box when it is in the flow, else what is drawn in it */
function boxOf(client: HudClient, id: string): Box | undefined {
	const known = sectionsOf(client).get(id)
	if (!known) return undefined
	const rects = known.inline ? [known.element.getBoundingClientRect()] : [...known.element.children].map((child) => child.getBoundingClientRect())
	let box: Box | undefined
	for (const rect of rects) {
		if (rect.width < 1 || rect.height < 1) continue
		box = box
			? {
					left: Math.min(box.left, rect.left),
					top: Math.min(box.top, rect.top),
					right: Math.max(box.right, rect.right),
					bottom: Math.max(box.bottom, rect.bottom)
				}
			: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
	}
	return box
}

/** Drags a section from a press: moves it, snapped to the screen's edges and the other sections, kept once let go of */
function dragMove(client: HudClient, id: string, event: PointerEvent): void {
	const { layout } = client
	const section = layout.get(id)
	const start = boxOf(client, id)
	if (section.locked || !section.movable || !start) return
	event.preventDefault()
	event.stopPropagation()
	// in the game's own frame: its element is all of the window only when the game is
	const game = client.root.getBoundingClientRect()
	const local = (box: Box): Box => ({
		left: box.left - game.left,
		right: box.right - game.left,
		top: box.top - game.top,
		bottom: box.bottom - game.top
	})
	const others = [...sectionsOf(client).keys()]
		.filter((other) => other !== id)
		.flatMap((other) => (boxOf(client, other) ? [local(boxOf(client, other)!)] : []))
	const from = { x: event.clientX, y: event.clientY, dx: section.dx, dy: section.dy }
	// the whole window hears the drag: it goes on wherever the pointer goes, captured or not
	const target = window
	let frame = 0
	let last = event
	const apply = () => {
		frame = 0
		const view = { width: game.width, height: game.height }
		const snapped = last.shiftKey
			? { dx: last.clientX - from.x, dy: last.clientY - from.y }
			: snap(local(start), last.clientX - from.x, last.clientY - from.y, others, view)
		// the screen's pixels, in the HUD's
		const zoom = zoomOf(sectionsOf(client).get(id)?.element)
		layout.set(id, { dx: from.dx + snapped.dx / zoom, dy: from.dy + snapped.dy / zoom }, { keep: false })
	}
	const move = (next: PointerEvent) => {
		last = next
		// at most once a frame, whatever the mouse sends
		frame ||= requestAnimationFrame(apply)
	}
	const up = (end: PointerEvent) => {
		cancelAnimationFrame(frame)
		// where it was let go of, whether a frame came since or not
		last = end
		apply()
		target.removeEventListener('pointermove', move)
		target.removeEventListener('pointerup', up)
		target.removeEventListener('pointercancel', up)
		layout.keep()
	}
	target.addEventListener('pointermove', move)
	target.addEventListener('pointerup', up)
	target.addEventListener('pointercancel', up)
}

/** Scales a section from a press on its corner: bigger as it is dragged out, about its middle */
function dragScale(client: HudClient, id: string, event: PointerEvent): void {
	const { layout } = client
	const section = layout.get(id)
	const box = boxOf(client, id)
	const known = sectionsOf(client).get(id)
	if (section.locked || !section.scalable || !box || !known) return
	event.preventDefault()
	event.stopPropagation()
	// about its middle as it is now: the point it is scaled about moves there, and it is moved for it to stay put
	if (!known.inline) {
		const page = known.element.getBoundingClientRect()
		const zoom = zoomOf(known.element)
		const now = { x: ((box.left + box.right) / 2 - page.left) / zoom, y: ((box.top + box.bottom) / 2 - page.top) / zoom }
		const unmoved = {
			x: section.ox + (now.x - section.ox - section.dx) / section.scale,
			y: section.oy + (now.y - section.oy - section.dy) / section.scale
		}
		layout.set(id, { ox: unmoved.x, oy: unmoved.y, dx: now.x - unmoved.x, dy: now.y - unmoved.y }, { keep: false })
	}
	const from = { x: event.clientX, y: event.clientY, scale: section.scale, size: Math.max(box.right - box.left, box.bottom - box.top, 40) }
	// the whole window hears the drag: it goes on wherever the pointer goes, captured or not
	const target = window
	const move = (next: PointerEvent) => {
		const grown = (next.clientX - from.x + (next.clientY - from.y)) / 2
		layout.set(id, { scale: Math.round(from.scale * (1 + grown / from.size) * 20) / 20 }, { keep: false })
	}
	const up = () => {
		target.removeEventListener('pointermove', move)
		target.removeEventListener('pointerup', up)
		layout.keep()
	}
	target.addEventListener('pointermove', move)
	target.addEventListener('pointerup', up)
}

/** Folds a section away to a tab where it is, or opens it again */
function fold(client: HudClient, id: string, collapsed: boolean): void {
	const box = boxOf(client, id)
	const page = sectionsOf(client).get(id)?.element.closest('[data-hud]')?.getBoundingClientRect()
	const zoom = zoomOf(sectionsOf(client).get(id)?.element)
	const tab = collapsed && box && page ? { x: (box.left - page.left) / zoom, y: (box.top - page.top) / zoom } : client.layout.get(id).tab
	client.layout.set(id, { collapsed, tab })
}

/**
 * A section of the HUD: what is in it, moved and scaled as the layout says. `inline` for one in the flow of others
 * (a row of the top bar), else it covers the HUD and what is in it places itself
 */
export function Section(props: { client: HudClient; id: string; label?: string; inline?: boolean; children: JSX.Element }) {
	const section = () => props.client.layout.get(props.id)
	let element!: HTMLDivElement
	onMount(() => {
		sectionsOf(props.client).set(props.id, { element, inline: !!props.inline, label: props.label ?? labelOf(props.id) })
		onCleanup(() => {
			if (sectionsOf(props.client).get(props.id)?.element === element) sectionsOf(props.client).delete(props.id)
		})
	})
	const transform = () => {
		const { dx, dy, scale } = section()
		// none at all where it is as the HUD has it: a transform makes a new frame for what is fixed inside it
		return dx || dy || scale !== 1 ? `translate(${dx}px, ${dy}px) scale(${scale})` : undefined
	}
	return (
		<div
			ref={element}
			data-section={props.id}
			class={props.inline ? 'relative' : 'pointer-events-none absolute inset-0'}
			style={{ transform: transform(), 'transform-origin': props.inline ? '50% 50%' : `${section().ox}px ${section().oy}px` }}
			onPointerDown={(event) => {
				// Alt and a drag moves it, whatever mode
				if (event.altKey && event.button === 0) dragMove(props.client, props.id, event)
			}}
		>
			<Show when={!section().collapsed}>{props.children}</Show>
		</div>
	)
}

/** What a section is called in the layout mode: its id in words */
function labelOf(id: string): string {
	const words = id.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ')
	return words.charAt(0).toUpperCase() + words.slice(1)
}

/**
 * Over the HUD: in the layout mode, a box for every section to drag, scale, fold, lock and put back, and what ends
 * it; at any time, the tabs of the folded ones
 */
export function LayoutLayer(props: { client: HudClient }) {
	const layout = props.client.layout
	const [boxes, setBoxes] = createSignal<{ id: string; label: string; box: Box }[]>([])
	let page!: HTMLDivElement
	let frame = 0
	// the boxes follow the sections every frame while the layout mode is on, and nothing runs while it is off
	const measure = () => {
		frame = 0
		if (!layout.editing()) return
		const origin = page.getBoundingClientRect()
		// the boxes are drawn in the HUD, which is scaled: what was measured on the screen is put in its pixels
		const zoom = zoomOf(page)
		const next: { id: string; label: string; box: Box }[] = []
		for (const [id, known] of sectionsOf(props.client)) {
			const box = boxOf(props.client, id)
			if (!box) continue
			next.push({
				id,
				label: known.label,
				box: {
					left: (box.left - origin.left) / zoom,
					top: (box.top - origin.top) / zoom,
					right: (box.right - origin.left) / zoom,
					bottom: (box.bottom - origin.top) / zoom
				}
			})
		}
		setBoxes(next)
		frame = requestAnimationFrame(measure)
	}
	onMount(() => {
		// measured at once on every change (a section moved, the mode turned on), then frame by frame
		const stop = layout.onChange(() => {
			cancelAnimationFrame(frame)
			measure()
		})
		onCleanup(() => {
			stop()
			cancelAnimationFrame(frame)
		})
	})
	onCleanup(() => cancelAnimationFrame(frame))
	const words = useWords()
	const folded = () =>
		Object.entries(layout.all())
			.filter(([, state]) => state.collapsed)
			.map(([id, state]) => ({ id, tab: state.tab ?? { x: 12, y: 120 } }))
	return (
		<div ref={page} class='pointer-events-none absolute inset-0'>
			<Key each={folded()} by={(each) => each.id}>
				{(each) => (
					<Button
						variant='bare'
						class='panel pointer-events-auto absolute flex items-center gap-1.5 px-2 py-1 text-[12px] text-muted-foreground hover:text-foreground'
						style={{ left: `${each().tab.x}px`, top: `${each().tab.y}px` }}
						tip={words.text('ui.layout.folded')}
						onClick={() => fold(props.client, each().id, false)}
					>
						▸ {sectionsOf(props.client).get(each().id)?.label ?? labelOf(each().id)}
					</Button>
				)}
			</Key>
			<Show when={layout.editing()}>
				<div class='absolute inset-0 bg-[color-mix(in_srgb,var(--vg-shade)_25%,transparent)]' />
				<Key each={boxes()} by={(each) => each.id}>
					{(each) => {
						const section = () => layout.get(each().id)
						return (
							<div
								class={cn(
									'pointer-events-auto absolute border-2 border-dashed',
									section().locked ? 'border-muted-foreground' : 'cursor-move border-accent bg-[color-mix(in_srgb,var(--vg-accent)_8%,transparent)]'
								)}
								style={{
									left: `${each().box.left}px`,
									top: `${each().box.top}px`,
									width: `${each().box.right - each().box.left}px`,
									height: `${each().box.bottom - each().box.top}px`
								}}
								onPointerDown={(event) => event.button === 0 && dragMove(props.client, each().id, event)}
							>
								<div
									// over the box, or inside it where there is no room over it
									class={cn('absolute left-0 flex items-center gap-0.5 whitespace-nowrap', each().box.top < 26 ? 'top-0.5 left-0.5' : '-top-6')}
									onPointerDown={(event) => event.stopPropagation()}
								>
									<span class='panel px-1.5 py-0.5 text-[11px] text-accent'>{each().label}</span>
									<Show when={section().collapsible}>
										<IconButton
											size='icon-sm'
											variant='ghost'
											label={words.text('ui.layout.fold')}
											class='size-5 text-[11px]'
											onClick={() => fold(props.client, each().id, true)}
										>
											▾
										</IconButton>
									</Show>
									<IconButton
										size='icon-sm'
										variant='ghost'
										label={words.text(section().locked ? 'ui.layout.unlock' : 'ui.layout.lock')}
										class='size-5 text-[11px]'
										onClick={() => layout.lock(each().id, !section().locked)}
									>
										{section().locked ? '🔒' : '🔓'}
									</IconButton>
									<IconButton
										size='icon-sm'
										variant='ghost'
										label={words.text('ui.layout.reset')}
										class='size-5 text-[11px]'
										onClick={() => layout.reset(each().id)}
									>
										↺
									</IconButton>
								</div>
								<Show when={section().scalable && !section().locked}>
									<div
										class='absolute -right-1.5 -bottom-1.5 size-3 cursor-nwse-resize border border-shade bg-accent'
										data-tip={words.text('ui.layout.scale')}
										onPointerDown={(event) => dragScale(props.client, each().id, event)}
									/>
								</Show>
							</div>
						)
					}}
				</Key>
				<div class='panel pointer-events-auto absolute top-14 left-1/2 flex -translate-x-1/2 items-center gap-3 px-3 py-2 text-[13px]'>
					<span>
						<strong class='text-accent'>{words.text('ui.layout.title')}</strong> {words.text('ui.layout.help')} <Kbd>Alt</Kbd>{' '}
						{words.text('ui.layout.altDrag')}
					</span>
					<Button size='sm' onClick={() => layout.reset()}>
						{words.text('ui.layout.resetAll')}
					</Button>
					<Button
						size='sm'
						variant='primary'
						onClick={() => layout.edit(false)}
						tip={words.text('ui.layout.done.about')}
						hotkey={props.client.keys.key('layout.edit') || undefined}
					>
						{words.text('ui.layout.done')}
					</Button>
				</div>
			</Show>
		</div>
	)
}
