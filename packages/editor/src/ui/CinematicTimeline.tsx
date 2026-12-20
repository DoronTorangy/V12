import { createSignal, For, Show } from 'solid-js'
import { Portal } from 'solid-js/web'
import { itemLength, itemsInView, type ItemRef } from '#editor/editor/cinematic'
import { type CinematicModel, FOLDED, GUTTER, ROW, RULER } from '#editor/editor/cinematicModel'
import { cinematicItems } from '#editor/editor/timelineDrag'
import { THUMB_HEIGHT, THUMB_WIDTH } from '#editor/editor/stageValues'
import { pinOf } from '#editor/editor/cinematicPins'
import { ClipWaveform, heardLength } from './ClipWaveform'
import { formatTime, isKey } from '@v12-engine/client/common'
import { cn, createTimelineDrag, Splitter, Timeline, TimelineClip, TimelineEdge, TimelineKeyframe, TimelineRow } from '@v12-engine/client/kit'
import { note } from './shared'
import { Icon } from './icons'

/*
 * The Cinematic panel's timeline (design review D18), the kit's: a row a lane with what is on it in view, and what is
 * the cinematic's own on them (what an item says of itself, what is wrong with it, what the camera sees over a key of its
 * lane). What the pointer does in it is the kit's, each change the model's edit, made a step of the history as it goes up
 */

/**
 * The timeline of the cinematic open, as a panel of the splitter. `focus` gives the panel the keyboard
 *
 * @internal
 */
export function CinematicTimeline(props: { model: CinematicModel; focus: () => void }) {
	const {
		def,
		isPicked,
		selection,
		playhead,
		pps,
		fps,
		span,
		total,
		rows,
		shownRows,
		shownFrom,
		shownTo,
		view,
		setView,
		has,
		laneDefs,
		inspect,
		zoomTo,
		renameMarker,
		colourOf,
		laneName,
		labelOf,
		fxLengthOf,
		problemsOf,
		cameraThumb,
		loopOf,
		loopFrom,
		loopTo,
		keyTip
	} = props.model
	/** What is grabbed as the pointer goes down, until it goes up: the kit's machine, over the model */
	const drag = createTimelineDrag(cinematicItems(props.model))
	const inOut = () =>
		loopOf().on || loopOf().from !== undefined || loopOf().to !== undefined ? { from: loopFrom(), to: loopTo(), on: !!loopOf().on } : undefined

	// ---- what the camera sees, over a key or a clip of a camera lane the pointer is on

	const refOf = (element: Element | null): ItemRef | undefined => {
		const found = element?.closest<HTMLElement>('[data-item]')
		return found ? { lane: found.dataset.lane!, index: Number(found.dataset.index) } : undefined
	}
	const [hovered, setHovered] = createSignal<{ ref: ItemRef; x: number; y: number }>()
	const onPointerOver = (event: PointerEvent) => {
		const ref = drag.grabbed() ? undefined : refOf(event.target as Element)
		const lane = ref && def()?.lanes.find((each) => each.id === ref.lane)
		if (!ref || lane?.kind !== 'camera') return void setHovered(undefined)
		const box = (event.target as Element).closest('[data-item]')!.getBoundingClientRect()
		setHovered({ ref, x: box.left, y: box.top })
	}
	const hoveredThumb = () => {
		const now = hovered()
		return now && cameraThumb(now.ref)
	}

	return (
		<Splitter.Panel id='time' class='overflow-hidden!'>
			<Timeline
				lanes={shownRows()}
				span={span()}
				pps={pps()}
				height={total()}
				gutter={GUTTER}
				rulerHeight={RULER}
				rowHeight={ROW}
				fps={fps}
				markers={def()?.markers ?? []}
				playhead={playhead()}
				inOut={inOut()}
				selection={selection()}
				view={view()}
				onView={setView}
				onScroller={(box) => props.model.attach(box)}
				drag={drag}
				onPress={() => {
					if (!def()) return false
					props.focus()
					inspect()
					return true
				}}
				onZoom={zoomTo}
				onMarkerOpen={renameMarker}
				rulerTip='Click or drag to move the playhead (it lands on markers; Ctrl/⌘ held, anywhere). The wheel here zooms. A marker is dragged to move it, double-clicked to rename it'
				markerTip={(marker) => `${marker.name}, at ${formatTime(marker.at, fps)}: double-click to rename`}
				inOutTip={() =>
					`In ${formatTime(loopFrom(), fps)}, out ${formatTime(loopTo(), fps)}${loopOf().on ? ': played over and over' : ''}. I and O set them; ${keyTip('clear-loop') ?? 'Ctrl+Shift+X'} clears them`
				}
				contentProps={{ onPointerOver, onPointerLeave: () => setHovered(undefined) }}
				data-cinematic-timeline
				lane={(row) => (
					<TimelineRow
						lane={row.lane.id}
						top={row.top}
						height={row.height}
						class={cn({
							'opacity-50': row.lane.muted,
							'bg-[repeating-linear-gradient(45deg,transparent_0_6px,var(--color-panel-deep)_6px_8px)]': has('locked', row.lane.id)
						})}
					>
						{/* a group folded away: the items of every lane of it, each still its lane's */}
						<For each={row.group?.collapsed ? row.group.lanes : [row.lane]}>
							{(lane) => {
								const sub = lane === row.lane ? row : { ...row, lane, def: laneDefs().find((each) => each.kind === lane.kind) }
								return (
									<For each={itemsInView(sub.lane.items, shownFrom(), shownTo(), sub.def)}>
										{({ item, index }) => {
											const ref = { lane: sub.lane.id, index }
											const picked = () => isPicked(ref)
											const folded = () => row.height <= FOLDED
											// a clip that does not say how long it lasts is drawn as long as the file it plays, once known (a line as
											// long as its voice), else as its lane measures it
											const drawnLength = () =>
												('for' in item && item.for !== undefined ? item.for : heardLength(props.model.editor, sub.def, item)) ??
												itemLength(item, sub.def)
											/** What is wrong with it (a name the map or the game has not), marked on it */
											const wrong = () => problemsOf(sub.lane.id, index)
											const wrongTip = () => (wrong() ? `\n⚠ ${wrong()!.join('\n⚠ ')} (F8: the next problem)` : '')
											/** How long its effect plays by itself (an effects lane's), when it ends by itself */
											const natural = () => {
												const length = fxLengthOf(sub, item)
												return length !== undefined && Number.isFinite(length) ? length : undefined
											}
											/** Where an effect that lasts longer than it plays starts again, a mark each */
											const again = () => {
												const length = itemLength(item, sub.def)
												const once = natural()
												if (!length || !once || once >= length) return []
												return Array.from({ length: Math.min(Math.floor(length / once), 40) }, (_, i) => (i + 1) * once).filter((t) => t < length)
											}
											return isKey(item) ? (
												<TimelineKeyframe
													at={item.at}
													item={ref}
													picked={picked()}
													color={colourOf(sub)}
													class={cn(wrong() && 'outline-2 outline-offset-1 outline-warning')}
													data-problem={wrong() ? '' : undefined}
													data-tip={`A key of ${laneName(sub)} at ${formatTime(item.at, fps)}: ${labelOf(sub, item)}. Drag to move it; Delete takes it away${wrongTip()}`}
												/>
											) : (
												<TimelineClip
													at={item.at}
													item={ref}
													picked={picked()}
													width={Math.max(drawnLength() * pps(), drawnLength() ? 4 : natural() ? natural()! * pps() : 28)}
													color={colourOf(sub)}
													class={cn(
														'top-[3px] bottom-[3px] leading-[22px]',
														{ 'border-dashed': !itemLength(item, sub.def), 'top-0.5! bottom-0.5! leading-[8px]': folded() },
														wrong() && 'border-warning! border-2'
													)}
													data-tip={`${labelOf(sub, item)}: from ${formatTime(item.at, fps)}${
														itemLength(item, sub.def)
															? ` for ${formatTime(itemLength(item, sub.def), fps)}. Drag to move it, its edges to trim it`
															: natural()
																? `, for as long as its effect plays (${formatTime(natural()!, fps)}). Drag to move it`
																: ', for as long as it takes (its end is not known here). Drag to move it'
													}${pinOf(item) ? `. Pinned to ${pinOf(item)!.replace(':', ' ')}: moves with it` : ''}${again().length ? `. Its effect plays ${formatTime(natural()!, fps)}, again as it ends (the marks)` : ''}${wrongTip()}`}
													data-problem={wrong() ? '' : undefined}
												>
													<For each={again()}>
														{(t) => <span class='pointer-events-none absolute inset-y-0 w-px bg-black/35' style={{ left: `${t * pps()}px` }} />}
													</For>
													<Show when={!folded() && sub.def?.editor?.media}>
														<ClipWaveform editor={props.model.editor} lane={sub.def} item={item} pps={pps()} />
													</Show>
													<Show when={!folded()}>
														<span class='relative'>
															<Show when={wrong()}>
																<span class='mr-1 font-bold text-warning'>⚠</span>
															</Show>
															<Show when={pinOf(item)}>
																{/* `Icon` passes no attribute on, so the mark is on the span a test finds a pinned clip by */}
																<span data-pinned>
																	<Icon name='pin' size={10} class='mr-1 inline align-[-1px] opacity-70' />
																</span>
															</Show>
															{labelOf(sub, item)}
														</span>
													</Show>
													<Show when={itemLength(item, sub.def)}>
														<TimelineEdge edge='start' />
														<TimelineEdge edge='end' />
													</Show>
												</TimelineClip>
											)
										}}
									</For>
								)
							}}
						</For>
					</TimelineRow>
				)}
			>
				<Show when={!rows().length}>
					<p class={cn(note, 'absolute left-3')} style={{ top: `${RULER + 8}px` }}>
						No lanes yet: add one (Lane, on the left), or key the camera where the view looks (K).
					</p>
				</Show>
				<Show when={hovered()}>
					{(at) => (
						// on the page itself: the drawer the timeline is in is moved by a transform, which a fixed box goes by
						<Portal>
							<div
								class='pointer-events-none fixed z-50 overflow-hidden rounded-[3px] border border-border bg-panel-deep shadow-lg'
								style={{
									left: `${at().x}px`,
									top: `${Math.max(4, at().y - THUMB_HEIGHT - 52)}px`,
									width: `${THUMB_WIDTH}px`,
									height: `${THUMB_HEIGHT}px`
								}}
								data-camera-thumb
							>
								<Show when={hoveredThumb()} fallback={<p class={cn(note, 'p-2')}>Drawing what the camera sees…</p>}>
									{(src) => <img src={src()} alt='What the camera sees there' class='block size-full' />}
								</Show>
							</div>
						</Portal>
					)}
				</Show>
			</Timeline>
		</Splitter.Panel>
	)
}
