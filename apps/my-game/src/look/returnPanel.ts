import type { StatusLine, ViewAction } from '@v12-engine/client'
import { type ReturnKind, type ReturnSplit, returnSplit } from '../game/systems/return'

/*
 * The Return on the HUD (`book-two.md` §6, `systems/return.ts`): what the rules report of it as the HUD's status lines
 * (when the next ship comes, how many aboard, a blockade, the split), and three buttons of the HUD's own, each a tenth
 * more of the arrivals to farmers, wardens or dredgers, taken from the kind that has most. Only in a mission the Return
 * runs in: elsewhere the report has nothing of it and the lines and the buttons are not there
 */

interface ReturnReport {
	next: number | null
	people: number
	blockaded: boolean
	split: ReturnSplit
	landed: number
}

const reported = (report: Record<string, unknown>) => report.return as ReturnReport | undefined

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

const NAMES: Record<ReturnKind, string> = { farmers: 'Farmers', wardens: 'Wardens', dredgers: 'Dredgers' }

/** The Return's lines on the HUD */
export function returnStatus(report: Record<string, unknown>): StatusLine[] {
	const it = reported(report)
	if (!it) return []
	const { farmers, wardens, dredgers } = it.split
	return [
		it.blockaded
			? { text: 'The Return: the sea is blockaded', title: 'No ship comes while the galleys hold the sea', alarm: true }
			: it.next === null
				? { text: `The Return: ${it.landed} home`, title: 'The ships that were to come have come' }
				: { text: `Next ship ${clock(it.next)} · ${it.people} aboard`, title: 'The Return: a ship of the Reach’s people coming home to the quay' },
		{
			text: `Farmers ${farmers * 10}% · Wardens ${wardens * 10}% · Dredgers ${dredgers * 10}%`,
			title: 'How the people of the next ship are put to work'
		}
	]
}

/** The Return's buttons on the HUD: a tenth more to a kind */
export const returnActions: ViewAction[] = (['farmers', 'wardens', 'dredgers'] as const).map((kind) => ({
	id: `return.${kind}`,
	label: `+ ${NAMES[kind]}`,
	description: `A tenth more of the next ship’s people as ${NAMES[kind].toLowerCase()}, taken from the kind that has most`,
	command: returnSplit.make({ more: kind }),
	visible: (report) => !!reported(report),
	enabled: (report) => (reported(report)?.split[kind] ?? 10) < 10
}))
