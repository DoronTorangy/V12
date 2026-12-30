/**
 * The sound heard as a mission's line is said, by the line's key: a horn as the scouts call, a whistle before the shells come down. A
 * mission has no other way to a single sound while play goes on. Each mission's maker adds their own
 */
import type { Word } from '../words/en'

export const voices: Partial<Record<Word, string>> = {
	'causeway.first.harrow': 'far-horn',
	'causeway.captain.harrow': 'war-drums',
	'causeway.noon.harrow': 'stampede',
	'causeway.hessa.captain': 'gathers-windhollow',
	'drowned.corner.raider': 'far-horn',
	'drowned.pans.harrow': 'tide-comes',
	'drowned.gate.warden': 'gate-opens',
	'harbor.warn.road': 'far-horn',
	'harbor.warn.sky': 'incoming-whistle',
	'harbor.warn.sea': 'war-drums',
	'mothwood.vesh.heard': 'heartbeat',
	'mothwood.gate': 'gate-opens',
	'mothwood.court.2': 'lamp-lit',
	'stones.orsen.saddles': 'far-horn',
	'stones.moth.ilka': 'gathers-mothveil',
	'stones.quiet.ilka': 'crows-leave',
	'stones.after.ilka.lie': 'gets-up',
	'windsteads.camp.comes': 'gathers-windhollow',
	'windsteads.herd.run': 'stampede',
	'windsteads.oma.home': 'far-horn'
}
