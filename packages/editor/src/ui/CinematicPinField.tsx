import { formatTime } from '@v12-engine/client/common'
import { createMemo } from 'solid-js'
import type { LaneItem } from '@v12-engine/client'
import { isKey } from '@v12-engine/client/common'
import { type ItemRef } from '#editor/editor/cinematic'
import type { CinematicInspection } from '#editor/editor/cinematicModel'
import { idOf, pinOf, pinSelected, pinTarget } from '#editor/editor/cinematicPins'
import { type SearchOption, SearchSelect } from '@v12-engine/client/kit'
import { row, rowName } from './shared'

/*
 * What the items selected are pinned to (`pin`): a marker, or another item, which they move with. The Inspector's,
 * under their time
 */

/** A marker's line, or an item's, by what it is: `m:<name>`, `i:<lane>:<index>` */
const markerValue = (name: string) => `m:${name}`
const itemValue = (ref: ItemRef) => `i:${ref.index}:${ref.lane}`

/**
 * The pin of the items selected: none, a marker of the cinematic, or an item of it (not one of them), found by typing
 *
 * @internal
 */
export function CinematicPinField(props: { inspection: CinematicInspection; items: readonly { lane: string; index: number; item: LaneItem }[] }) {
	const { inspection } = props
	const shared = () => {
		const pins = new Set(props.items.map((each) => pinOf(each.item) ?? ''))
		return pins.size === 1 ? [...pins][0] : undefined
	}
	const value = () => {
		const def = inspection.def()
		const pin = shared()
		const target = def && pin ? pinTarget(def, pin) : undefined
		if (!target) return ''
		return 'marker' in target ? markerValue(target.marker) : itemValue(target.item)
	}
	const options = createMemo((): SearchOption[] => {
		const def = inspection.def()
		if (!def) return []
		const picked = new Set(props.items.map((each) => each.item))
		const out: SearchOption[] = def.markers.map((marker) => ({
			value: markerValue(marker.name),
			label: marker.name,
			detail: `marker, ${formatTime(marker.at)}`
		}))
		for (const lane of def.lanes) {
			const laneDef = inspection.lanes().get(lane.kind)
			lane.items.forEach((item, index) => {
				if (picked.has(item)) return
				let label = laneDef?.name ?? lane.kind
				try {
					label = laneDef?.editor?.label?.(item as never) || label
				} catch {
					// (a lane that cannot label it: by its kind)
				}
				out.push({
					value: itemValue({ lane: lane.id, index }),
					label,
					detail: `${lane.name ?? laneDef?.name ?? lane.kind} ${isKey(item) ? 'key' : 'clip'}, ${formatTime(item.at)}${idOf(item) ? ` (${idOf(item)})` : ''}`
				})
			})
		}
		return out
	})
	const set = (picked: string) => {
		const to = !picked
			? undefined
			: picked.startsWith('m:')
				? { marker: picked.slice(2) }
				: (() => {
						const [, index, ...lane] = picked.split(':')
						return { item: { lane: lane.join(':'), index: Number(index) } }
					})()
		inspection.edit(to ? 'Pin in the cinematic' : 'Unpin in the cinematic', (now, selection) => pinSelected(now, selection, to))
	}
	return (
		<div
			class={row}
			data-field='pin'
			data-tip='A marker or another item this moves with: drag that, or nudge it, and this follows by as much (saved in the file; the game does not read it)'
		>
			<span class={rowName}>Pinned to</span>
			<SearchSelect
				size='sm'
				class='flex-1'
				aria-label='Pinned to'
				none='Nothing'
				placeholder={shared() === undefined ? 'mixed' : 'A marker or an item'}
				value={value()}
				options={options()}
				onValue={set}
			/>
		</div>
	)
}
