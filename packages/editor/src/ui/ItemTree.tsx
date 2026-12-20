import { createMemo, createSignal, For, type JSX, Show } from 'solid-js'
import type { PanelClient } from '#editor/editor/panels'
import { Button, Dialog, type MatchRange, searchItems, SearchField, Select, TextField } from '@v12-engine/client/kit'
import { addPart, itemTree, removePart } from '#editor/editor/itemTree'
import { follow, note } from './shared'
import { LitName } from './TechTree'
import { itemTreeLayout, NODE, techPath } from './techLayout'

/** How far the picture zooms: its smallest and its largest */
const ZOOM = { min: 0.2, max: 2.5 }

/** Room over the columns for their headings */
const HEAD = 22

/** A tier's name as a column's heading */
const heading = (tier: string) => tier.charAt(0).toUpperCase() + tier.slice(1)

/**
 * The game's item tree (items-and-spells plan, phase 9): its items by tier, a column each, a line from each part to
 * what it builds (`×2` where it takes two), each with its price, red where it costs less than its parts and marked
 * where the rules' check finds a problem in it. A search (by name, a typo's nearest too, `#tag`), a calling and a tag
 * light what fits and dim the rest. An item dragged onto another becomes one of its parts, the × on a line takes the
 * part out, a click shows the item in Data; Shift or Ctrl and a click pick several, to tag at once. Every change is
 * the Data panel's, kept with Keep. Save as a picture writes the drawing as an SVG
 */
export function ItemTreeDialog(props: { client: PanelClient; open: boolean; close: () => void }): JSX.Element {
	const client = follow(props.client, 'data', 'registries')
	const data = () => client().data
	const items = () => client().registry.items.all()
	const tree = createMemo(() => itemTree(items(), { currency: client().registry.currency, problems: data().problems() }))
	const placed = createMemo(() => itemTreeLayout(tree()))
	const [zoom, setZoom] = createSignal(1)
	const [find, setFind] = createSignal('')
	const [calling, setCalling] = createSignal<string>()
	const [tag, setTag] = createSignal<string>()
	const [hover, setHover] = createSignal<string>()
	/** The line the pointer is on, by its ends: its × shown */
	const [line, setLine] = createSignal<string>()
	const [picked, setPicked] = createSignal<string[]>([])
	const [said, setSaid] = createSignal('')
	const [tagging, setTagging] = createSignal('')
	/** An item being dragged onto another, and where the pointer is in the drawing */
	const [dragging, setDragging] = createSignal<{ id: string; x: number; y: number; over?: string }>()
	/** The items the search and the filters find, with the letters of their names that matched; none while nothing narrows */
	const found = createMemo((): Map<string, MatchRange[]> | undefined => {
		if (!find().trim() && !calling() && !tag()) return undefined
		const hits = searchItems(client().registry, find(), { calling: calling(), tags: tag() ? [tag()!] : undefined })
		return new Map(hits.map((hit) => [hit.item.id, hit.matches.find((match) => match.key === 'name')?.ranges ?? []]))
	})
	const lit = (id: string) => found()?.has(id) ?? true
	/** The items a hovered one is joined to: what it is made of and what it builds */
	const near = createMemo(() => {
		const id = hover()
		const ids = new Set<string>(id ? [id] : [])
		if (id) for (const edge of tree().edges) if (edge.from === id || edge.to === id) ids.add(edge.from).add(edge.to)
		return ids
	})
	const tags = createMemo(() => data().tags().filter((row) => row.uses.items))
	let frame: HTMLDivElement | undefined
	let svg!: SVGSVGElement
	const zoomTo = (to: number, at?: { x: number; y: number }) => {
		const before = zoom()
		const next = Math.min(ZOOM.max, Math.max(ZOOM.min, to))
		if (next === before || !frame) return setZoom(next)
		const point = at ?? { x: frame.clientWidth / 2, y: frame.clientHeight / 2 }
		const drawn = { x: (frame.scrollLeft + point.x) / before, y: (frame.scrollTop + point.y) / before }
		setZoom(next)
		frame.scrollLeft = drawn.x * next - point.x
		frame.scrollTop = drawn.y * next - point.y
	}
	const fit = (whole = false) => {
		if (!frame) return
		const across = (frame.clientWidth - 2) / placed().width
		const down = (frame.clientHeight - 2) / (placed().height + HEAD)
		setZoom(Math.min(1, Math.max(ZOOM.min, whole ? Math.min(across, down) : across)))
	}
	/** Where a point of the page is in the drawing */
	const inDrawing = (event: PointerEvent) => {
		const box = svg.getBoundingClientRect()
		return { x: (event.clientX - box.left) / zoom(), y: (event.clientY - box.top) / zoom() - HEAD }
	}
	const nodeAt = (event: PointerEvent) =>
		(document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-item-node]') as HTMLElement | null)?.dataset.itemNode
	/** A press on an item: a click shows it or picks it; a drag onto another makes it a part of that one */
	const press = (event: PointerEvent, id: string) => {
		if (event.button !== 0) return
		event.stopPropagation()
		const start = { x: event.clientX, y: event.clientY }
		let moved = false
		const move = (at: PointerEvent) => {
			if (!moved && Math.hypot(at.clientX - start.x, at.clientY - start.y) < 5) return
			moved = true
			const over = nodeAt(at)
			setDragging({ id, ...inDrawing(at), over: over !== id ? over : undefined })
		}
		const stop = (at: PointerEvent) => {
			window.removeEventListener('pointermove', move)
			window.removeEventListener('pointerup', stop)
			setDragging(undefined)
			if (!moved) return click(at, id)
			const onto = nodeAt(at)
			if (!onto || onto === id) return
			const result = addPart(data(), items(), onto, id)
			setSaid(result.ok ? `${nameOf(id)} is a part of ${nameOf(onto)} now: Keep writes it into data.json` : result.why)
		}
		window.addEventListener('pointermove', move)
		window.addEventListener('pointerup', stop)
	}
	const nameOf = (id: string) => placed().at.get(id)?.item.name ?? id
	const click = (event: PointerEvent | MouseEvent, id: string) => {
		if (event.shiftKey || event.ctrlKey || event.metaKey) {
			setPicked(picked().includes(id) ? picked().filter((each) => each !== id) : [...picked(), id])
			return
		}
		data().show('items', id)
		props.close()
	}
	const unpart = (from: string, to: string) => {
		const result = removePart(data(), to, from)
		setSaid(result.ok ? `${nameOf(from)} is no part of ${nameOf(to)} now: Keep writes it into data.json` : result.why)
	}
	const tagPicked = (on: boolean) => {
		const word = tagging().trim()
		if (!word || !picked().length) return
		const result = data().tag('items', picked(), word, on)
		setSaid(result.ok ? `${on ? 'Tagged' : 'Untagged'} ${picked().length} with ${word}` : result.why)
		if (result.ok) setTagging('')
	}
	/** A drag on the empty ground moves the picture */
	const pan = (event: PointerEvent) => {
		if (event.button !== 0 || (event.target as Element).closest('[data-item-node], [data-item-unpart]')) return
		const box = frame!
		const start = { x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop }
		const move = (at: PointerEvent) => {
			box.scrollLeft = start.left - (at.clientX - start.x)
			box.scrollTop = start.top - (at.clientY - start.y)
		}
		const stop = () => {
			window.removeEventListener('pointermove', move)
			window.removeEventListener('pointerup', stop)
		}
		window.addEventListener('pointermove', move)
		window.addEventListener('pointerup', stop)
	}
	const save = () => {
		if (!svg) return
		const copy = svg.cloneNode(true) as SVGSVGElement
		copy.setAttribute('width', String(placed().width))
		copy.setAttribute('height', String(placed().height + HEAD))
		for (const button of copy.querySelectorAll('[data-item-unpart]')) button.remove()
		const text = new XMLSerializer().serializeToString(copy)
		const link = document.createElement('a')
		link.href = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }))
		link.download = `${client().registry.game}-item-tree.svg`
		link.click()
		setTimeout(() => URL.revokeObjectURL(link.href), 1000)
	}
	const money = () => client().registry.currency
	return (
		<Dialog
			open={props.open}
			onClose={props.close}
			title='Item tree'
			size='xl'
			footer={
				<>
					<Show when={said()}>
						<span class={`${note} mt-0 mr-auto min-w-0 truncate`} data-item-said>
							{said()}
						</span>
					</Show>
					<Button onClick={save} data-item-save>
						Save as a picture
					</Button>
					<Button variant='primary' onClick={props.close}>
						Close
					</Button>
				</>
			}
		>
			<div class='mb-2 flex flex-wrap items-center gap-2 text-[12px] text-muted-foreground' data-search-scope>
				<span class='min-w-0 flex-1 basis-[260px]'>
					Items by tier, a line from each part to what it builds. Drag an item onto another to make it a part; × on a line takes it out; a
					click shows it in Data, Shift+click picks several to tag. Red: it costs less than its parts.
				</span>
				<SearchField size='sm' class='w-44' placeholder='Find an item, #tag' aria-label='Find an item' value={find()} onValue={setFind} data-item-find />
				<Show when={data().callings().length}>
					<Select
						searchable
						size='sm'
						class='w-36'
						wide={false}
						value={calling() ?? ''}
						none='Any calling'
						options={data()
							.callings()
							.map((each) => ({ value: each.id, label: each.name }))}
						onValue={(value) => setCalling(value || undefined)}
						aria-label='The calling the items suit'
						data-item-calling
					/>
				</Show>
				<Select
					searchable
					size='sm'
					class='w-36'
					wide={false}
					value={tag() ?? ''}
					none='Any tag'
					options={tags().map((row) => ({ value: row.id, label: `${row.def?.name ?? row.id} (${row.uses.items})` }))}
					onValue={(value) => setTag(value || undefined)}
					aria-label='A tag the items have'
					data-item-tag
				/>
				<Show when={found()}>
					{(hits) => (
						<span class='tabular-nums' data-item-found>
							{hits().size} found
						</span>
					)}
				</Show>
				<Button onClick={() => zoomTo(zoom() / 1.25)} aria-label='Zoom out'>
					-
				</Button>
				<span class='w-10 text-center tabular-nums'>{Math.round(zoom() * 100)}%</span>
				<Button onClick={() => zoomTo(zoom() * 1.25)} aria-label='Zoom in'>
					+
				</Button>
				<Button onClick={() => fit(true)}>Whole</Button>
			</div>
			<Show when={picked().length}>
				<div class='mb-2 flex flex-wrap items-center gap-2 text-[12px]' data-item-picked>
					<span class='tabular-nums'>{picked().length} picked</span>
					<TextField
						size='sm'
						class='w-40'
						placeholder='A tag: early, attack…'
						value={tagging()}
						spellcheck={false}
						list='item-tree-tags'
						onInput={(event) => setTagging(event.currentTarget.value)}
						onKeyDown={(event) => event.key === 'Enter' && tagPicked(true)}
						aria-label='The tag to give the items picked'
						data-item-tagging
					/>
					<datalist id='item-tree-tags'>
						<For each={tags()}>{(row) => <option value={row.id} />}</For>
					</datalist>
					<Button size='sm' onClick={() => tagPicked(true)} data-item-tag-add>
						Tag them
					</Button>
					<Button size='sm' onClick={() => tagPicked(false)} data-item-tag-remove>
						Untag them
					</Button>
					<Button size='sm' variant='bare' onClick={() => setPicked([])}>
						Pick none
					</Button>
				</div>
			</Show>
			<div
				ref={(element) => {
					frame = element
					element.addEventListener(
						'wheel',
						(event) => {
							event.preventDefault()
							const box = element.getBoundingClientRect()
							zoomTo(zoom() * Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0015)), { x: event.clientX - box.left, y: event.clientY - box.top })
						},
						{ passive: false }
					)
					requestAnimationFrame(() => fit())
				}}
				class='h-[64vh] cursor-grab touch-none overflow-auto rounded-panel border border-border bg-panel-deep'
				onPointerDown={pan}
				data-item-tree
			>
				<Show when={tree().nodes.length} fallback={<p class={`${note} p-3`}>The game has no items.</p>}>
					<svg
						ref={svg}
						xmlns='http://www.w3.org/2000/svg'
						width={placed().width * zoom()}
						height={(placed().height + HEAD) * zoom()}
						viewBox={`0 0 ${placed().width} ${placed().height + HEAD}`}
						font-family='sans-serif'
						font-size='12'
					>
						<For each={placed().columns}>
							{(column) => (
								<text x={column.x + NODE.width / 2} y={16} text-anchor='middle' fill='var(--vg-muted-foreground)' font-weight='bold' data-item-column={column.tier}>
									{heading(column.tier)}
								</text>
							)}
						</For>
						<g transform={`translate(0 ${HEAD})`}>
							<For each={tree().edges}>
								{(edge) => {
									const from = () => placed().at.get(edge.from)!
									const to = () => placed().at.get(edge.to)!
									const joined = () => !!hover() && near().has(edge.from) && near().has(edge.to) && (edge.from === hover() || edge.to === hover())
									// halfway along the curve, which is as even about its middle as its ends are
									const middle = () => ({ x: (from().x + NODE.width + to().x) / 2, y: (from().y + to().y + NODE.height) / 2 })
									const key = `${edge.from}>${edge.to}`
									return (
										<g data-item-edge={key} onPointerEnter={() => setLine(key)} onPointerLeave={() => setLine(undefined)}>
											{/* wide and unseen: what the pointer finds the line by */}
											<path d={techPath(from(), to())} fill='none' stroke='transparent' stroke-width={10} />
											<path
												d={techPath(from(), to())}
												fill='none'
												stroke='var(--vg-success)'
												stroke-width={joined() ? 2.6 : 1.4}
												opacity={joined() ? 1 : hover() || found() ? 0.12 : 0.6}
											/>
											<Show when={edge.count > 1}>
												<text x={to().x - 4} y={to().y + NODE.height / 2 - 4} text-anchor='end' font-size='10' fill='var(--vg-muted-foreground)'>
													×{edge.count}
												</text>
											</Show>
											{/* the × that takes the part out, shown on the lines of what is hovered */}
											<Show when={joined() || line() === key}>
												<g
													transform={`translate(${middle().x} ${middle().y})`}
													class='cursor-pointer'
													role='button'
													aria-label={`Take ${edge.from} out of ${edge.to}`}
													onPointerDown={(event) => event.stopPropagation()}
													onClick={() => unpart(edge.from, edge.to)}
													data-item-unpart={`${edge.from}>${edge.to}`}
												>
													<circle r='7' fill='var(--vg-panel)' stroke='var(--vg-danger)' />
													<text y='3.5' text-anchor='middle' font-size='11' fill='var(--vg-danger)'>
														×
													</text>
												</g>
											</Show>
										</g>
									)
								}}
							</For>
							<For each={[...placed().at.values()]}>
								{(each) => {
									const item = () => each.item
									const errors = () => item().problems.some((problem) => problem.level === 'error')
									const isPicked = () => picked().includes(item().id)
									const target = () => dragging()?.over === item().id
									return (
										<g
											transform={`translate(${each.x} ${each.y})`}
											class='cursor-pointer'
											onPointerDown={(event) => press(event, item().id)}
											onPointerEnter={() => !dragging() && setHover(item().id)}
											onPointerLeave={() => setHover(undefined)}
											opacity={(hover() && !near().has(item().id)) || !lit(item().id) ? 0.35 : 1}
											data-item-node={item().id}
											data-item-found={found() && lit(item().id) ? '' : undefined}
											data-item-picked={isPicked() ? '' : undefined}
											data-item-below={item().below ? '' : undefined}
											role='button'
											aria-label={item().name}
										>
											<title>
												{[
													`${item().name} (${item().id})`,
													`${item().price} ${money() ?? ''}${item().parts ? `, its parts ${item().parts}` : ''}`,
													item().tags.length ? `#${item().tags.join(' #')}` : '',
													...item().problems.map((problem) => problem.message)
												]
													.filter(Boolean)
													.join('\n')}
											</title>
											<rect
												width={NODE.width}
												height={NODE.height}
												rx={5}
												fill={isPicked() ? 'var(--vg-panel-raised)' : 'var(--vg-panel)'}
												stroke={
													target()
														? 'var(--vg-success)'
														: errors()
															? 'var(--vg-danger)'
															: item().problems.length
																? 'var(--vg-warning)'
																: found() && lit(item().id)
																	? 'var(--vg-accent)'
																	: isPicked()
																		? 'var(--vg-accent)'
																		: 'var(--vg-border-strong)'
												}
												stroke-width={target() || isPicked() || (found() && lit(item().id)) ? 2.5 : 1}
												stroke-dasharray={isPicked() ? '4 2' : undefined}
											/>
											<text x={6} y={13} fill='var(--vg-foreground)'>
												<LitName name={item().name} ranges={found()?.get(item().id)} />
											</text>
											<text x={6} y={25} font-size='10' fill={item().below ? 'var(--vg-danger)' : 'var(--vg-muted-foreground)'} data-item-price>
												{item().price}
												{item().parts ? (item().below ? ` < ${item().parts}` : ` · parts ${item().parts}`) : ''}
											</text>
											<Show when={item().problems.length}>
												<circle cx={NODE.width - 8} cy={8} r={3.5} fill={errors() ? 'var(--vg-danger)' : 'var(--vg-warning)'} data-item-problem />
											</Show>
										</g>
									)
								}}
							</For>
							<Show when={dragging()}>
								{(drag) => {
									const from = () => placed().at.get(drag().id)!
									return (
										<line
											x1={from().x + NODE.width}
											y1={from().y + NODE.height / 2}
											x2={drag().x}
											y2={drag().y}
											stroke='var(--vg-success)'
											stroke-width={2}
											stroke-dasharray='5 3'
											pointer-events='none'
										/>
									)
								}}
							</Show>
						</g>
					</svg>
				</Show>
			</div>
		</Dialog>
	)
}
