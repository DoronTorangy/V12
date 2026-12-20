import { type TimelineEdit, type TimelineItems, type TimelineRowLayout } from '@v12-engine/client/kit'
import { type CinematicEdit, duplicateSelection, itemLength, moveSelection, selectInBox, snapTargets, trimItem } from '#editor/editor/cinematic'
import type { CinematicModel } from '#editor/editor/cinematicModel'

/*
 * The Cinematic timeline's drag (design review D18): the kit's (`createTimelineDrag`), over the cinematic's model. Each
 * change it asks is shown as it goes and made one step of the history as the pointer goes up; the kit's other edits, the
 * model's
 */

/**
 * What the timeline's drag reaches of the cinematic's model
 *
 * @internal
 */
export type CinematicItemsHost = Pick<
	CinematicModel,
	| 'commit'
	| 'def'
	| 'editOptions'
	| 'fps'
	| 'has'
	| 'laneDefs'
	| 'markerTimes'
	| 'playhead'
	| 'pps'
	| 'put'
	| 'rows'
	| 'selection'
	| 'showEdit'
	| 'timelineEdit'
>

/**
 * The cinematic's model as the kit's timeline reads it, and where its edits go
 *
 * @internal
 */
export function cinematicItems(model: CinematicItemsHost): TimelineItems {
	const { def, selection, playhead, pps, fps, rows, has, laneDefs, editOptions, put, commit, showEdit, markerTimes } = model
	/** The cinematic as the drag began, and the copy of what is dragged it moves (the same with no copy) */
	let before: CinematicEdit | undefined
	let base: CinematicEdit | undefined
	const edit = (asked: TimelineEdit) => {
		if (asked.kind === 'move') {
			if (asked.phase === 'start') {
				const now = def()!
				before = { def: now, selection: asked.selection }
				// Alt held as the drag starts: what is dragged is a copy, the original stays
				base = asked.copy ? duplicateSelection(now, asked.selection, 0, editOptions()) : before
				if (asked.copy) put(base)
			} else if (asked.phase === 'live') showEdit(moveSelection(base!.def, base!.selection, asked.dt, asked.lanes, editOptions()))
			else if (asked.phase === 'done') {
				commit(asked.copy ? 'Duplicate in the cinematic' : 'Move in the cinematic', before!, { def: def()!, selection: selection() })
				base = undefined
			} else {
				put(before!)
				base = undefined
			}
			return
		}
		if (asked.kind === 'trim') {
			if (asked.phase === 'start') {
				before = { def: def()!, selection: { items: [asked.ref], markers: [] } }
			} else if (asked.phase === 'live') showEdit(trimItem(before!.def, asked.ref, asked.edge, asked.to, editOptions()))
			else if (asked.phase === 'done') commit('Trim a clip', before!, { def: def()!, selection: selection() })
			else put(before!)
			return
		}
		void model.timelineEdit(asked)
	}
	const rowOf = (lane: string) => rows().find((row) => row.lane.id === lane)
	return {
		active: () => !!def(),
		pps,
		fps: () => fps,
		rows: () =>
			rows().map((row): TimelineRowLayout => ({
				lane: row.lane.id,
				top: row.top,
				height: row.height,
				...(row.group?.collapsed && { lanes: row.group.lanes.map((lane) => lane.id) })
			})),
		laneIndex: (lane) => def()?.lanes.findIndex((each) => each.id === lane) ?? 0,
		selection,
		span(ref, row) {
			const item = def()?.lanes.find((lane) => lane.id === ref.lane)?.items[ref.index]
			return item && { at: item.at, end: item.at + itemLength(item, rowOf(row.lane)?.def) }
		},
		markerAt: (index) => def()!.markers[index].at,
		locked: (lane) => has('locked', lane),
		targets(except) {
			// (the copy's cinematic, once a copy is dragged: what it lands on is near the copy)
			const on = base ?? { def: def()!, selection: except }
			return snapTargets(on.def, { ...(on.selection && { except: on.selection }), playhead: playhead(), lanes: laneDefs() })
		},
		markerTimes,
		inBox: (box) => selectInBox(def()!, box, editOptions()),
		edit
	}
}
