/**
 * The script of a cinematic (CN41): every line of its dialog lanes in the order said (choices left out), its words and
 * speaker changed where they are, a line put in after another (said by whoever spoke before) or at a time (a dialog
 * lane made where there is none), one taken out
 */
import { describe, expect, it } from 'vitest'
import { BUILT_IN_LANES, readCinematic } from '@v12-engine/client'
import { newCinematic } from '#editor/editor/cinematic'
import { addLineAfter, addLineAt, deleteLine, scriptLines, setLine } from '#editor/editor/cinematicScript'

const lanes = BUILT_IN_LANES

function talk() {
	return readCinematic(
		{
			id: 'td.talk',
			lanes: [
				{
					id: 'dialog',
					kind: 'dialog',
					items: [
						{ at: 0, for: 2, speaker: 'king', text: 'Who goes?' },
						{ at: 5, for: 2, speaker: 'king', text: 'Speak.' },
						{ at: 9, options: [{ id: 'yes', label: 'Yes' }], speaker: '', text: '' }
					]
				},
				{ id: 'camera', kind: 'camera', items: [{ at: 1, value: { view: 'gate' } }] },
				{ id: 'dialog-2', kind: 'dialog', items: [{ at: 2, for: 3, speaker: 'hero', text: 'A friend.' }] }
			]
		},
		{ lanes: [...lanes] }
	)
}

describe('the script of a cinematic', () => {
	it('lists every line in the order said, across its dialog lanes, choices left out', () => {
		const lines = scriptLines(talk(), { lanes })
		expect(lines.map((line) => `${line.at} ${line.speaker}: ${line.text}`)).toEqual(['0 king: Who goes?', '2 hero: A friend.', '5 king: Speak.'])
		expect(lines[1]).toMatchObject({ ref: { lane: 'dialog-2', index: 0 }, end: 5 })
	})

	it('changes a line’s words and who says it, selected', () => {
		const { def, selection } = setLine(talk(), { lane: 'dialog-2', index: 0 }, { text: 'A foe.', speaker: 'villain' })
		expect(scriptLines(def, { lanes })[1]).toMatchObject({ speaker: 'villain', text: 'A foe.' })
		expect(selection.items).toEqual([{ lane: 'dialog-2', index: 0 }])
	})

	it('puts a line in after another, said by whoever spoke before it (the talk goes back and forth), where its lane is free', () => {
		const { def, selection } = addLineAfter(talk(), { lane: 'dialog-2', index: 0 }, { lanes })
		const lines = scriptLines(def, { lanes })
		expect(lines.map((line) => `${line.at} ${line.speaker}: ${line.text}`)).toEqual([
			'0 king: Who goes?',
			'2 hero: A friend.',
			'5 king: Speak.',
			'5 king: '
		])
		expect(selection.items).toEqual([{ lane: 'dialog-2', index: 1 }])
		// after the first, the next of its lane is at 5: cut short to the gap
		const first = addLineAfter(talk(), { lane: 'dialog', index: 0 }, { lanes }).def
		expect(first.lanes[0].items.slice(0, 3).map((item) => [item.at, (item as { for?: number }).for])).toEqual([
			[0, 2],
			[2, 2],
			[5, 2]
		])
	})

	it('puts a line in at a time, a dialog lane made where there is none, and takes one out', () => {
		const made = addLineAt(newCinematic('td.new'), 3, 'king', { lanes })
		expect(made.def.lanes.map((lane) => lane.kind)).toEqual(['dialog'])
		expect(scriptLines(made.def, { lanes })).toMatchObject([{ at: 3, speaker: 'king', text: '' }])
		// a locked dialog lane is not put on
		const locked = addLineAt(talk(), 20, 'king', { lanes, locked: new Set(['dialog']) })
		expect(locked.selection.items[0].lane).toBe('dialog-2')
		const gone = deleteLine(talk(), { lane: 'dialog', index: 1 }, { lanes }).def
		expect(scriptLines(gone, { lanes }).map((line) => line.text)).toEqual(['Who goes?', 'A friend.'])
	})
})
