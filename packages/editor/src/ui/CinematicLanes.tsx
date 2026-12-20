import { createSignal, For, Show } from 'solid-js'
import { groupLanes, moveLane, removeLane, selectAll, setLane } from '#editor/editor/cinematic'
import { type CinematicModel, FOLDED, RULER } from '#editor/editor/cinematicModel'
import { Button, ContextMenu, MenuButton, Splitter } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { iconButton } from './shared'

/*
 * The Cinematic panel's list of lanes (design review D18): a row a lane, beside its row of the timeline, with what it
 * is, added at the playhead, solo, muted, locked, folded, renamed and deleted, dragged by its grip into another order
 */

/**
 * The lanes of the cinematic open, as a panel of the splitter
 *
 * @internal
 */
export function CinematicLanes(props: { model: CinematicModel }) {
	const { def, total, view, shownRows, rows, ask, laneName, editDef, addOn, playhead, setSelection, colourOf, laneHint, has, setFlag, addLaneItems } =
		props.model
	// ---- reordered by dragging a lane's grip
	const [moving, setMoving] = createSignal<{ lane: string; to: number }>()
	const startLaneDrag = (event: PointerEvent, lane: string) => {
		const grip = event.currentTarget as HTMLElement
		grip.setPointerCapture(event.pointerId)
		const startY = event.clientY
		const from = rows().findIndex((row) => row.lane.id === lane)
		// to the row the lane's middle is over now, by the rows as high as they are (folded short, a lane of its own taller)
		const onMove = (move: PointerEvent) => {
			const all = rows()
			const start = all[from]
			if (!start) return
			const y = start.top + start.height / 2 + (move.clientY - startY)
			const over = all.findIndex((row) => y >= row.top && y < row.top + row.height)
			setMoving({ lane, to: over >= 0 ? over : y < all[0].top ? 0 : all.length - 1 })
		}
		const done = (keep: boolean) => {
			grip.removeEventListener('pointermove', onMove)
			grip.removeEventListener('pointerup', up)
			grip.removeEventListener('pointercancel', cancel)
			const to = moving()?.to
			setMoving(undefined)
			if (keep && to !== undefined && to !== from) editDef('Move a lane', (current) => moveLane(current, lane, to))
		}
		const up = () => done(true)
		const cancel = () => done(false)
		grip.addEventListener('pointermove', onMove)
		grip.addEventListener('pointerup', up)
		grip.addEventListener('pointercancel', cancel)
	}
	return (
		<Splitter.Panel id='lanes' class='flex flex-col overflow-hidden!'>
			<div class='flex flex-none items-center gap-1 border-b border-border px-2' style={{ height: `${RULER}px` }}>
				<span
					class='flex-1 text-[11px] font-bold tracking-[0.08em] text-faint-foreground uppercase'
					data-tip-rich
					data-tip='A lane holds one kind of thing on the clock: keys (a value at a moment, eased between, as the camera’s) or clips (something that starts and lasts, as a line). A cinematic may have two lanes of a kind. Right-click a lane for more'
				>
					Lanes
				</span>
				<MenuButton
					size='sm'
					variant='ghost'
					items={addLaneItems}
					data-cinematic-add-lane
					aria-label='Add a lane'
					data-tip='Add a lane of any kind there is: the client’s, and the game’s own'
				>
					<Icon name='add' size={14} />
					Lane
				</MenuButton>
			</div>
			<div class='relative min-h-0 flex-1 overflow-hidden' onWheel={(event) => props.model.scrollRows(event.deltaY)}>
				<div class='absolute inset-x-0 top-0' style={{ height: `${total()}px`, transform: `translateY(${-view().top}px)` }}>
					<For each={shownRows()}>
						{(row) => (
							<div
								class={cn(
									'absolute inset-x-0 border-b border-border pr-1 pl-0.5',
									{ 'opacity-50': row.lane.muted },
									{ 'bg-accent-soft': moving()?.lane === row.lane.id }
								)}
								style={{ top: `${row.top}px`, height: `${row.height}px` }}
							>
								<ContextMenu
									class='h-full'
									items={() => [
										{
											label: 'Rename the lane…',
											hint: 'What the panel calls it; its id and kind stay',
											run: () => ask('Lane', laneName(row), (name) => editDef('Rename a lane', (current) => setLane(current, row.lane.id, { name })))
										},
										{
											label: 'Add an item at the playhead',
											hint: 'As a double-click on its row does',
											run: () => addOn(row, playhead())
										},
										{
											label: 'Select everything on it',
											run: () => setSelection(selectAll(def()!, row.lane.id))
										},
										{
											label: row.lane.group ? 'Move to another group…' : 'Put in a group…',
											hint: 'Lanes of a group are side by side, and fold away together into one row (saved in the file)',
											separator: true,
											run: () =>
												ask('Group', row.lane.group ?? def()!.lanes.find((lane) => lane.group)?.group ?? 'Group', (name) =>
													editDef('Group lanes', (current) => groupLanes(current, [row.lane.id], name))
												)
										},
										...(row.lane.group
											? [
													{
														label: 'Take out of its group',
														run: () => editDef('Ungroup a lane', (current) => groupLanes(current, [row.lane.id], undefined))
													},
													{
														label: row.group?.collapsed ? `Unfold the group ${row.lane.group}` : `Fold the group ${row.lane.group} into one row`,
														run: () => setFlag('collapsed', row.lane.group!, !row.group?.collapsed)
													}
												]
											: []),
										...(def()!.lanes[def()!.lanes.findIndex((lane) => lane.id === row.lane.id) + 1] && !row.group?.collapsed
											? [
													{
														label: 'Group with the lane below',
														run: () => {
															const all = def()!.lanes
															const below = all[all.findIndex((lane) => lane.id === row.lane.id) + 1]
															const name = row.lane.group ?? below.group ?? 'Group'
															editDef('Group lanes', (current) => groupLanes(current, [row.lane.id, below.id], name))
														}
													}
												]
											: []),
										{
											label: 'Delete the lane',
											hint: 'With everything on it (Ctrl+Z brings it back)',
											danger: true,
											separator: true,
											run: () => editDef('Delete a lane', (current) => removeLane(current, row.lane.id))
										}
									]}
								>
									<div class='flex h-full w-full items-center gap-0.5' data-lane-name={row.lane.id}>
										{/* a group's lanes: a bracket along them, its first with what folds it away */}
										<Show when={row.group}>
											{(group) => (
												<Button
													variant='bare'
													class={cn(
														'grid h-full w-3 flex-none place-content-center border-l-2 border-accent-line text-faint-foreground hover:text-foreground',
														group().first && 'rounded-tl-sm',
														group().last && 'rounded-bl-sm'
													)}
													aria-label={group().collapsed ? `Unfold the group ${group().name}` : `Fold the group ${group().name}`}
													tip={
														group().collapsed
															? `The group ${group().name}: ${group().lanes.length} lanes folded into this row. Click to unfold it`
															: `In the group ${group().name}. Click to fold its lanes into one row`
													}
													onClick={() => setFlag('collapsed', group().name, !group().collapsed)}
													data-lane-group={group().name}
												>
													<Show when={group().first}>
														<Icon name='fold' size={10} class={group().collapsed ? '-rotate-90' : ''} />
													</Show>
												</Button>
											)}
										</Show>
										<span
											class='grid h-full w-4 flex-none cursor-grab place-content-center text-faint-foreground hover:text-foreground'
											data-tip='Drag up or down to put the lane in another place'
											onPointerDown={(event) => startLaneDrag(event, row.lane.id)}
										>
											<Icon name='grip' size={12} />
										</span>
										<span class='h-3 w-1 flex-none rounded-full' style={{ background: colourOf(row) }} />
										<Show when={row.height > FOLDED}>
											<Icon name={row.def?.editor?.icon ?? 'panel'} size={14} class='flex-none text-muted-foreground' />
										</Show>
										<span
											class='min-w-0 flex-1 truncate'
											data-tip={`${laneName(row)}: a ${row.def?.name ?? row.lane.kind} lane. Right-click to rename, select all on it, or delete it`}
										>
											{row.group?.collapsed ? `${row.group.name} (${row.group.lanes.length} lanes)` : laneName(row)}
										</span>
										<Show when={row.height > FOLDED}>
											<span
												class='grid size-5 flex-none cursor-help place-content-center text-faint-foreground hover:text-foreground'
												tabindex='0'
												aria-label={`What a ${row.def?.name ?? row.lane.kind} lane does`}
												data-tip-rich
												data-tip={`${row.def?.name ?? row.lane.kind}${row.def && row.def.name.toLowerCase() !== row.lane.kind ? ` (${row.lane.kind})` : ''}: ${laneHint(row.def, row.lane.kind)}`}
												data-lane-info={row.lane.id}
											>
												<Icon name='info' size={12} />
											</span>
										</Show>
										<Show when={row.height > FOLDED}>
											<Button
												variant='bare'
												class={cn(iconButton, 'size-5')}
												aria-label='Add at the playhead'
												tip='Add an item on this lane at the playhead (or double-click its row where it goes)'
												disabled={has('locked', row.lane.id)}
												onClick={() => addOn(row, playhead())}
											>
												<Icon name='add' size={12} />
											</Button>
											<Button
												variant='bare'
												class={cn(iconButton, 'size-5', { 'text-accent': has('solo', row.lane.id) })}
												aria-label='Solo'
												aria-pressed={has('solo', row.lane.id)}
												tip={
													has('solo', row.lane.id)
														? 'Soloed: only the soloed lanes play here. Click to play every lane again'
														: 'Solo: play this lane alone here (with any others soloed), to try it without the rest. Not in the file'
												}
												onClick={() => setFlag('solo', row.lane.id, !has('solo', row.lane.id))}
											>
												<span class='text-[11px] font-bold'>S</span>
											</Button>
											<Button
												variant='bare'
												class={cn(iconButton, 'size-5')}
												aria-label={row.lane.muted ? 'Unmute' : 'Mute'}
												aria-pressed={!!row.lane.muted}
												tip={
													row.lane.muted
														? 'Muted: kept, and not played, in the game too. Click to play it again'
														: 'Mute: keep it, but do not play it, in the game too (saved in the file)'
												}
												onClick={() =>
													editDef(row.lane.muted ? 'Unmute a lane' : 'Mute a lane', (current) =>
														setLane(current, row.lane.id, { muted: !row.lane.muted })
													)
												}
											>
												<Icon name={row.lane.muted ? 'hidden' : 'shown'} size={12} />
											</Button>
											<Button
												variant='bare'
												class={cn(iconButton, 'size-5', { 'text-accent': has('locked', row.lane.id) })}
												aria-label={has('locked', row.lane.id) ? 'Unlock' : 'Lock'}
												aria-pressed={has('locked', row.lane.id)}
												tip={
													has('locked', row.lane.id)
														? 'Locked: nothing on it is selected, moved, pasted over or deleted. Click to unlock'
														: 'Lock: keep what is on it from being selected, moved or deleted by accident. Not in the file'
												}
												onClick={() => setFlag('locked', row.lane.id, !has('locked', row.lane.id))}
											>
												<Icon name={has('locked', row.lane.id) ? 'locked' : 'unlocked'} size={12} />
											</Button>
										</Show>
										<Button
											variant='bare'
											class={cn(iconButton, 'size-5')}
											aria-label={has('folded', row.lane.id) ? 'Unfold' : 'Fold'}
											tip={has('folded', row.lane.id) ? 'Unfold: draw it full height again' : 'Fold: draw it thin, to make room for the others'}
											onClick={() => setFlag('folded', row.lane.id, !has('folded', row.lane.id))}
										>
											<Icon name='fold' size={12} class={has('folded', row.lane.id) ? '-rotate-90' : ''} />
										</Button>
									</div>
								</ContextMenu>
							</div>
						)}
					</For>
				</div>
			</div>
		</Splitter.Panel>
	)
}
