import type { StatusLine } from '@v12-engine/client'
import { en } from '../words/en'
import { returnStatus } from './returnPanel'

/*
 * The HUD's status lines (`GameView.hud.status`), from what the rules report: the phase a mission of two halves is in
 * (`systems/phases.ts`, II.7) over the Return's (`look/returnPanel.ts`)
 */

/** The phase's line: its name, as the words say it */
export function phaseStatus(report: Record<string, unknown>): StatusLine[] {
	const it = report.phase as { phase: number; name: string | null } | undefined
	if (!it) return []
	const name = it.name ? (en as Record<string, string>)[it.name] : undefined
	return [{ text: name ? `Phase ${it.phase}: ${name}` : `Phase ${it.phase}`, title: 'The part of the mission you are in' }]
}

/** The hall's line (`systems/triage.ts`, II.8): the wounded by how bad, the saved and lost, the willow left */
export function triageStatus(report: Record<string, unknown>): StatusLine[] {
	const it = report.triage as { grave: number; serious: number; light: number; saved: number; lost: number; willow: number } | undefined
	if (!it) return []
	return [
		{ text: `Grave ${it.grave} · Serious ${it.serious} · Light ${it.light}`, title: 'The wounded still to treat, by how bad', alarm: it.grave > 0 },
		{
			text: `Saved ${it.saved} · Lost ${it.lost} · Willow ${it.willow}`,
			title: 'Field Dressing costs one willow, Triage two; a Surgeon’s hands none'
		}
	]
}

/** Every line of the game's own on the HUD */
export const status = (report: Record<string, unknown>): StatusLine[] => [...phaseStatus(report), ...triageStatus(report), ...returnStatus(report)]
