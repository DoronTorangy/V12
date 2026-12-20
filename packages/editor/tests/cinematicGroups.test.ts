/**
 * Groups of lanes (`LaneData.group`): put side by side as they are made one, taken out of, kept by the file
 */
import { describe, expect, it } from 'vitest'
import { readCinematic, writeCinematic } from '@v12-engine/client'
import { groupLanes } from '#editor/editor/cinematic'

const def = () =>
	readCinematic({
		id: 'td.groups',
		lanes: [
			{ id: 'camera', kind: 'camera', items: [] },
			{ id: 'audio', kind: 'audio', items: [] },
			{ id: 'fx', kind: 'fx', items: [] },
			{ id: 'screen', kind: 'screen', items: [] }
		],
		markers: []
	})

describe('groups of lanes', () => {
	it('puts the lanes of a group side by side, where its first is', () => {
		const grouped = groupLanes(def(), ['camera', 'fx'], 'Battle')
		expect(grouped.lanes.map((lane) => `${lane.id}${lane.group ? `:${lane.group}` : ''}`)).toEqual(['camera:Battle', 'fx:Battle', 'audio', 'screen'])
	})
	it('takes a lane out of its group, and the file keeps the rest', () => {
		const grouped = groupLanes(groupLanes(def(), ['audio', 'fx'], 'Boom'), ['fx'], undefined)
		expect(grouped.lanes.find((lane) => lane.id === 'fx')).not.toHaveProperty('group')
		expect(readCinematic(JSON.parse(writeCinematic(grouped))).lanes.find((lane) => lane.id === 'audio')?.group).toBe('Boom')
	})
})
