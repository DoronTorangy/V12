/**
 * A cinematic's lines out of the editor and back (CN42): as SubRip and WebVTT subtitles, as rows to translate by their
 * keys (CSV, the game's messages in JSON), a translation read back in the place of their words, every line given a key
 */
import { describe, expect, it } from 'vitest'
import { BUILT_IN_LANES, readCinematic } from '@v12-engine/client'
import {
	applyTranslation,
	keyLines,
	localizationRows,
	readCsv,
	readTranslation,
	subtitleCues,
	toCsv,
	toMessages,
	toSrt,
	toVtt
} from '#editor/editor/cinematicSubtitles'
import { scriptLines } from '#editor/editor/cinematicScript'
import { NO_SELECTION } from '#editor/editor/cinematic'

const lanes = BUILT_IN_LANES

function talk() {
	return readCinematic(
		{
			id: 'td.gate',
			lanes: [
				{
					id: 'dialog',
					kind: 'dialog',
					items: [
						{ at: 1, for: 2.5, speaker: 'giant', text: 'Who crosses <my> ring?' },
						{ at: 65.25, for: 2, speaker: 'hero', text: 'A friend, "they" say,\nwith gold.', key: 'gate.friend' },
						{ at: 70, speaker: 'giant', text: 'Pay.' }
					]
				}
			]
		},
		{ lanes: [...lanes] }
	)
}

const names = (speaker: string) => ({ giant: 'Ogg' })[speaker]

describe('subtitles and translations', () => {
	it('write the lines as SubRip: numbered cues, a name before the words', () => {
		const cues = subtitleCues(talk(), { lanes, names })
		expect(cues[2].end).toBeCloseTo(70 + 1.5 + 0.32, 5)
		expect(toSrt(cues).split('\n').slice(0, 9)).toEqual([
			'1',
			'00:00:01,000 --> 00:00:03,500',
			'Ogg: Who crosses <my> ring?',
			'',
			'2',
			'00:01:05,250 --> 00:01:07,250',
			'hero: A friend, "they" say,',
			'with gold.',
			''
		])
		expect(toSrt(cues, { speakers: false })).toContain('\nWho crosses <my> ring?\n')
	})

	it('write the lines as WebVTT: a header, the speaker as the voice, what would be a tag written as words', () => {
		const vtt = toVtt(subtitleCues(talk(), { lanes, names }))
		expect(vtt.startsWith('WEBVTT\n\n00:00:01.000 --> 00:00:03.500\n<v Ogg>Who crosses &lt;my&gt; ring?\n')).toBe(true)
		expect(vtt).toContain('00:01:05.250 --> 00:01:07.250\n<v hero>A friend, "they" say,\nwith gold.\n')
	})

	it('give the lines to translate by their keys: their own, else their place; as CSV and as the game’s messages', () => {
		const rows = localizationRows(talk(), { lanes })
		expect(rows.map((row) => row.key)).toEqual(['td.gate.1', 'gate.friend', 'td.gate.3'])
		const csv = toCsv(rows)
		expect(csv.split('\n')[0]).toBe('key,speaker,text')
		expect(csv).toContain('gate.friend,hero,"A friend, ""they"" say,\nwith gold."')
		expect(readCsv(csv)[2]).toEqual(['gate.friend', 'hero', 'A friend, "they" say,\nwith gold.'])
		expect(toMessages(rows)).toEqual({
			'td.gate.1': 'Who crosses <my> ring?',
			'gate.friend': 'A friend, "they" say,\nwith gold.',
			'td.gate.3': 'Pay.'
		})
	})

	it('read a translation back as CSV or JSON, its words in the place of the lines’, saying what it lacked and had over', () => {
		const csv = 'key,speaker,text\r\ntd.gate.1,giant,Qui franchit mon cercle ?\r\n"gate.friend",hero,"Un ami, avec de l\'or."\r\nnobody.9,x,y\r\n'
		const words = readTranslation(csv)
		expect(words.get('gate.friend')).toBe("Un ami, avec de l'or.")
		const out = applyTranslation(talk(), words, NO_SELECTION, { lanes })
		expect(scriptLines(out.def, { lanes }).map((line) => line.text)).toEqual(['Qui franchit mon cercle ?', "Un ami, avec de l'or.", 'Pay.'])
		expect(out).toMatchObject({ changed: 2, missing: ['td.gate.3'], unknown: ['nobody.9'] })
		// the game's messages, a list of rows, rows with no header; a locked lane's lines left
		expect(readTranslation('{ "td.gate.3": "Payez." }').get('td.gate.3')).toBe('Payez.')
		expect(readTranslation('[{ "key": "a", "text": "b" }]').get('a')).toBe('b')
		expect(readTranslation('{ "a": { "speaker": "x", "text": "c" } }').get('a')).toBe('c')
		expect(readTranslation('a,x,one\nb,y,two').get('b')).toBe('two')
		expect(readTranslation('a,one').get('a')).toBe('one')
		expect(applyTranslation(talk(), words, NO_SELECTION, { lanes, locked: new Set(['dialog']) }).changed).toBe(0)
		expect(() => readTranslation('{ "a": 3 }')).toThrow(/key/)
		// nothing changed: the very def
		const same = talk()
		expect(applyTranslation(same, new Map([['td.gate.3', 'Pay.']]), NO_SELECTION, { lanes }).def).toBe(same)
	})

	it('give every line without a key the key of its place, one no other line has', () => {
		const def = talk()
		def.lanes[0].items[1] = { ...def.lanes[0].items[1], key: 'td.gate.1' } as never
		const keyed = keyLines(def, NO_SELECTION, { lanes }).def
		expect(scriptLines(keyed, { lanes }).map((line) => line.key)).toEqual(['td.gate.1-2', 'td.gate.1', 'td.gate.3'])
		expect(keyLines(keyed, NO_SELECTION, { lanes }).def).toBe(keyed)
	})
})
