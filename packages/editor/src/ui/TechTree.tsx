import { createMemo, createSignal, For, type JSX, Show } from 'solid-js'
import { type TechNode, techTree } from '@v12-engine/engine'
import type { PanelClient } from '#editor/editor/panels'
import { Button, Dialog, fuzzyBy, type MatchRange, SearchField } from '@v12-engine/client/kit'
import { follow } from './shared'
import { NODE, techLayout, techPath } from './techLayout'

/** How far the picture zooms: its smallest and its largest */
const ZOOM = { min: 0.2, max: 2.5 }

/** How an edge is drawn, by what it says: making solid, requiring dashed */
const EDGE_COLOR: Record<string, string> = {
	trains: 'var(--vg-accent)',
	builds: 'var(--vg-success)',
	hires: 'var(--vg-accent)',
	researches: 'var(--vg-tone-magic)',
	upgradesTo: 'var(--vg-progress)',
	requires: 'var(--vg-muted-foreground)'
}

/** How many letters of a thing's name the drawing has room for */
const NAME_SHOWN = 17

/** A name as the drawing shows it: cut to what fits, with an ellipsis */
const shownName = (name: string) => (name.length > NAME_SHOWN + 1 ? `${name.slice(0, NAME_SHOWN)}…` : name)

/**
 * A name drawn in SVG with the letters the search found lit (`tspan`s in the accent): what `Highlight` is for HTML.
 * The ranges past what is shown of the name are cut with it
 */
export function LitName(props: { name: string; ranges?: readonly MatchRange[] }): JSX.Element {
	const pieces = createMemo(() => {
		const text = shownName(props.name)
		const shown = Math.min(text.length, props.name.length)
		const out: { text: string; lit: boolean }[] = []
		let at = 0
		for (const [from, to] of props.ranges ?? []) {
			if (from >= shown) break
			if (from > at) out.push({ text: text.slice(at, from), lit: false })
			out.push({ text: text.slice(from, Math.min(to, shown)), lit: true })
			at = Math.min(to, shown)
		}
		if (at < text.length) out.push({ text: text.slice(at), lit: false })
		return out
	})
	return <For each={pieces()}>{(piece) => (piece.lit ? <tspan fill='var(--vg-accent)' font-weight='bold' data-tech-lit>{piece.text}</tspan> : piece.text)}</For>
}

/**
 * The game's tech tree (master plan OH13, `techTree`), drawn by tier from left to right: what makes what (solid, by
 * colour: trains, builds, researches, upgrades to) and what needs what (dashed). A click on a thing shows its
 * definition in the Data panel; Save as a picture writes the drawing as an SVG file. Words typed in its search light
 * the things they find (by name or id, a typo's nearest too: the kit's search), the rest dimmed
 */
export function TechTreeDialog(props: { client: PanelClient; open: boolean; close: () => void }): JSX.Element {
	const client = follow(props.client, 'data', 'registries')
	const tree = createMemo(() => techTree(client().registry))
	/** Where each thing is: its tier across, its place in the tier down, ordered to cross the lines least */
	const placed = createMemo(() => techLayout(tree().nodes, tree().edges))
	const [zoom, setZoom] = createSignal(1)
	const [chosen, setChosen] = createSignal<string>()
	const [needs, setNeeds] = createSignal(true)
	const [find, setFind] = createSignal('')
	/** The things the words typed find, by id, with the letters of their names that matched; none while nothing is typed */
	const found = createMemo((): Map<string, MatchRange[]> | undefined => {
		if (!find().trim()) return undefined
		const hits = fuzzyBy(tree().nodes, find(), [{ name: 'name', weight: 2 }, 'id'])
		return new Map(hits.map((hit) => [hit.item.id, hit.matches.find((match) => match.key === 'name')?.ranges ?? []]))
	})
	/** Whether a thing is one the search found, or there is no search */
	const lit = (id: string) => found()?.has(id) ?? true
	let frame: HTMLDivElement | undefined
	/** The things a thing is joined to, and the lines that join them: what a hover lights */
	const near = createMemo(() => {
		const id = chosen()
		const ids = new Set<string>(id ? [id] : [])
		const lines = new Set<string>()
		for (const edge of tree().edges)
			if (id && (edge.from === id || edge.to === id)) {
				ids.add(edge.from).add(edge.to)
				lines.add(`${edge.from}>${edge.to}`)
			}
		return { ids, lines }
	})
	const zoomTo = (to: number, at?: { x: number; y: number }) => {
		const before = zoom()
		const next = Math.min(ZOOM.max, Math.max(ZOOM.min, to))
		if (next === before) return
		const box = frame
		const point = at ?? { x: (box?.clientWidth ?? 0) / 2, y: (box?.clientHeight ?? 0) / 2 }
		const drawn = box ? { x: (box.scrollLeft + point.x) / before, y: (box.scrollTop + point.y) / before } : undefined
		setZoom(next)
		if (box && drawn) {
			box.scrollLeft = drawn.x * next - point.x
			box.scrollTop = drawn.y * next - point.y
		}
	}
	/** The tree as large as it reads in the frame: all its width (never larger than itself), its height scrolled; or all of it */
	const fit = (whole = false) => {
		if (!frame) return
		const across = (frame.clientWidth - 2) / placed().width
		const down = (frame.clientHeight - 2) / placed().height
		setZoom(Math.min(1, Math.max(ZOOM.min, whole ? Math.min(across, down) : across)))
		frame.scrollLeft = 0
		frame.scrollTop = 0
	}
	const wheel = (event: WheelEvent) => {
		event.preventDefault()
		const box = frame!.getBoundingClientRect()
		zoomTo(zoom() * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)), { x: event.clientX - box.left, y: event.clientY - box.top })
	}
	/** A drag on the empty ground moves the picture */
	const drag = (event: PointerEvent) => {
		if (event.button !== 0 || (event.target as Element).closest('[data-tech-node]')) return
		const box = frame!
		const start = { x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop }
		box.setPointerCapture(event.pointerId)
		const move = (at: PointerEvent) => {
			box.scrollLeft = start.left - (at.clientX - start.x)
			box.scrollTop = start.top - (at.clientY - start.y)
		}
		const stop = () => {
			box.removeEventListener('pointermove', move)
			box.removeEventListener('pointerup', stop)
			box.removeEventListener('pointercancel', stop)
		}
		box.addEventListener('pointermove', move)
		box.addEventListener('pointerup', stop)
		box.addEventListener('pointercancel', stop)
	}
	let svg!: SVGSVGElement
	const save = () => {
		const copy = svg.cloneNode(true) as SVGSVGElement
		copy.setAttribute('width', String(placed().width))
		copy.setAttribute('height', String(placed().height))
		const text = new XMLSerializer().serializeToString(copy)
		const link = document.createElement('a')
		link.href = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }))
		link.download = `${client().registry.game}-tech-tree.svg`
		link.click()
		setTimeout(() => URL.revokeObjectURL(link.href), 1000)
	}
	const show = (node: TechNode) => {
		client().data.show(node.kind === 'upgrade' ? 'upgrades' : 'units', node.id)
		props.close()
	}
	return (
		<Dialog
			open={props.open}
			onClose={props.close}
			title='Tech tree'
			size='xl'
			footer={
				<>
					<Button onClick={save} data-tech-save>
						Save as a picture
					</Button>
					<Button variant='primary' onClick={props.close}>
						Close
					</Button>
				</>
			}
		>
			<div class='mb-2 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground' data-search-scope>
				<span class='min-w-0 flex-1'>
					What makes what, left to right by tier (solid: trains, builds, researches, upgrades to), and what needs what (dashed). Hover a thing to
					light its lines; a click shows its definition. Wheel to zoom, drag to move.
				</span>
				<SearchField
					size='sm'
					class='w-44'
					placeholder='Find a thing'
					aria-label='Find a thing in the tree'
					value={find()}
					onValue={setFind}
					data-tech-find
				/>
				<Show when={found()}>
					{(hits) => (
						<span class='tabular-nums' data-tech-found>
							{hits().size} found
						</span>
					)}
				</Show>
				<Button onClick={() => zoomTo(zoom() / 1.25)} aria-label='Zoom out' data-tech-zoom-out>
					-
				</Button>
				<span class='w-10 text-center tabular-nums' data-tech-zoom>
					{Math.round(zoom() * 100)}%
				</span>
				<Button onClick={() => zoomTo(zoom() * 1.25)} aria-label='Zoom in' data-tech-zoom-in>
					+
				</Button>
				<Button onClick={() => fit(true)} data-tech-fit>
					Whole
				</Button>
				<Button onClick={() => setNeeds(!needs())} data-tech-needs pressed={needs()}>
					What needs what
				</Button>
			</div>
			<div
				ref={(element) => {
					frame = element
					element.addEventListener('wheel', wheel, { passive: false })
					requestAnimationFrame(() => fit())
				}}
				class='h-[68vh] cursor-grab touch-none overflow-auto rounded-panel border border-border bg-panel-deep'
				onPointerDown={drag}
				data-tech-tree
			>
				<svg
					ref={svg}
					xmlns='http://www.w3.org/2000/svg'
					width={placed().width * zoom()}
					height={placed().height * zoom()}
					viewBox={`0 0 ${placed().width} ${placed().height}`}
					font-family='sans-serif'
					font-size='12'
				>
					<For each={tree().edges}>
						{(edge) => {
							const from = () => placed().at.get(edge.from)
							const to = () => placed().at.get(edge.to)
							const key = `${edge.from}>${edge.to}`
							const joined = () => near().lines.has(key)
							return (
								<Show when={needs() || edge.kind !== 'requires'}>
									<path
										d={techPath(from()!, to()!)}
										fill='none'
										stroke={EDGE_COLOR[edge.kind]}
										stroke-width={joined() ? 2.6 : 1.4}
										stroke-dasharray={edge.kind === 'requires' ? '4 3' : undefined}
										opacity={joined() ? 1 : chosen() || found() ? 0.08 : 0.6}
										data-tech-edge={key}
									/>
								</Show>
							)
						}}
					</For>
					<For each={[...placed().at.values()]}>
						{(each) => (
							<g
								transform={`translate(${each.x} ${each.y})`}
								class='cursor-pointer'
								onClick={() => show(each.node)}
								onPointerEnter={() => setChosen(each.node.id)}
								onPointerLeave={() => setChosen(undefined)}
								opacity={(chosen() && !near().ids.has(each.node.id)) || !lit(each.node.id) ? 0.35 : 1}
								data-tech-node={each.node.id}
								data-tech-found={found() && lit(each.node.id) ? '' : undefined}
								data-tech-kind={each.node.kind}
								role='button'
								aria-label={each.node.name}
							>
								<rect
									width={NODE.width}
									height={NODE.height}
									rx={each.node.kind === 'upgrade' ? 14 : 5}
									fill='var(--vg-panel)'
									stroke={
										found() && lit(each.node.id)
											? 'var(--vg-accent)'
											: each.node.kind === 'building'
												? 'var(--vg-accent)'
												: each.node.kind === 'upgrade'
													? 'var(--vg-tone-magic)'
													: 'var(--vg-border-strong)'
									}
									stroke-width={found() && lit(each.node.id) ? 2.5 : 1}
								/>
								<text x={NODE.width / 2} y={NODE.height / 2 + 4} text-anchor='middle' fill='var(--vg-foreground)'>
									<LitName name={each.node.name} ranges={found()?.get(each.node.id)} />
								</text>
							</g>
						)}
					</For>
				</svg>
			</div>
		</Dialog>
	)
}
