import type { CinematicDef, LaneDef, LaneItem } from '@v12-engine/client'
import { BUILT_IN_LANES } from '@v12-engine/client/common'
import { addItem, addLane, type CinematicEdit, deleteSelection, type EditOptions, type ItemRef, itemEnd, setItem } from './cinematic'

/*
 * The script of a cinematic (CN41): every line of its dialog lanes in the order they are said, as a writer reads a
 * script, with the speaker and the words to change where they are, a line put in after another, one taken out. Plain
 * functions of the def, as the panel's other edits are; the panel's Script view lists them (`CinematicScript`).
 */

/**
 * A line of a cinematic's script: where it is (its lane and place), when it is said and until when, who says it, what
 *
 * @beta
 */
export interface ScriptLine {
	/** The line's item, in its lane */
	ref: ItemRef
	/** The time the line begins to be said, in seconds */
	at: number
	/** The time the line stops being said, in seconds */
	end: number
	/** Who says the line */
	speaker: string
	/** The words said */
	text: string
	/** The message of the game's it is said by (`DialogClip.key`), where it has one */
	key?: string
}

/** A dialog clip that is a line said (a choice is not: it asks) */
const isLine = (item: LaneItem): item is LaneItem & { speaker: string; text: string; key?: string } =>
	typeof (item as { text?: unknown }).text === 'string' && !(item as { options?: unknown }).options

const dialogDef = (options: EditOptions): LaneDef | undefined => (options.lanes ?? BUILT_IN_LANES).find((lane) => lane.kind === 'dialog')

/**
 * Every line of a cinematic's dialog lanes in the order they are said (by time; at one time, by the lanes' order).
 * Choices are left out
 *
 * @beta
 */
export function scriptLines(def: CinematicDef, options: EditOptions = {}): ScriptLine[] {
	const measure = dialogDef(options)
	const out: ScriptLine[] = []
	for (const lane of def.lanes) {
		if (lane.kind !== 'dialog') continue
		lane.items.forEach((item, index) => {
			if (isLine(item))
				out.push({
					ref: { lane: lane.id, index },
					at: item.at,
					end: itemEnd(item, measure),
					speaker: item.speaker,
					text: item.text,
					...(typeof item.key === 'string' && { key: item.key })
				})
		})
	}
	// (stable: lines of one time keep their lanes' order)
	return out.sort((a, b) => a.at - b.at)
}

/**
 * Changes a line's words or who says it, selected
 *
 * @beta
 */
export function setLine(def: CinematicDef, ref: ItemRef, fields: { text?: string; speaker?: string }): CinematicEdit {
	return setItem(def, ref, fields)
}

/** Seconds a new line is shown for */
const NEW_LINE = 2

/**
 * A new line on a lane at a time, of a speaker, with no words yet, selected: where the lane is free from then (as
 * `addItem` puts one)
 *
 * @beta
 */
export function addLine(def: CinematicDef, lane: string, at: number, speaker: string, options: EditOptions = {}): CinematicEdit {
	return addItem(def, lane, { at, for: NEW_LINE, speaker, text: '' } as LaneItem, options)
}

/**
 * A new line just after one, on its lane, selected: said by whoever spoke before it (a talk goes back and forth), or
 * by the same speaker
 *
 * @beta
 */
export function addLineAfter(def: CinematicDef, ref: ItemRef, options: EditOptions = {}): CinematicEdit {
	const lines = scriptLines(def, options)
	const i = lines.findIndex((line) => line.ref.lane === ref.lane && line.ref.index === ref.index)
	const line = lines[i]
	if (!line) return { def, selection: { items: [], markers: [] } }
	const before = lines
		.slice(0, i)
		.reverse()
		.find((each) => each.speaker !== line.speaker)
	return addLine(def, ref.lane, line.end, before?.speaker ?? line.speaker, options)
}

/**
 * A new line at a time on the first dialog lane (not locked), a dialog lane made where there is none
 *
 * @beta
 */
export function addLineAt(def: CinematicDef, at: number, speaker: string, options: EditOptions = {}): CinematicEdit {
	let base = def
	let lane = def.lanes.find((each) => each.kind === 'dialog' && !options.locked?.has(each.id))?.id
	if (!lane) ({ def: base, lane } = addLane(def, 'dialog'))
	return addLine(base, lane, at, speaker, options)
}

/**
 * Takes a line out
 *
 * @beta
 */
export function deleteLine(def: CinematicDef, ref: ItemRef, options: EditOptions = {}): CinematicEdit {
	return deleteSelection(def, { items: [ref], markers: [] }, options)
}
