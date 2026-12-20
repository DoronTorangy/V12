import type { Cinematic, Cut } from '@v12-engine/client'
import { ALDRIC, BRANN, VARGA } from '../ids'
import { PARLEY_CHOICE } from '../missions/warlord'

/*
 * The campaign's cinematics in code: a script given a cut (`Cinematic`). The intro and the outro are files made in
 * the editor's Cinematic panel (`../cinematics/*.json`) instead; both kinds are played by id, by the rules
 * (`playCinematic`) or the screen (`client.play`)
 */

/**
 * The talk at the hold's gate (mission three): the camera on Varga, then on Aldric, a line each, and the player's
 * choice. The answer goes to the rules as a command of the player's (`cinematicChoice`), which branch the fight on
 * it; here it only picks the last line
 */
export const parley: Cinematic = async (cut, params) => {
	const { hero, warlord } = (params ?? {}) as { hero?: number; warlord?: number }
	if (hero === undefined || warlord === undefined) return
	await cut.camera({ at: { entity: warlord }, distance: 14, pitch: 0.4, yaw: 0.6 }, 1.2)
	await cut.say(VARGA, 'So the knight walks up to my door, with what is left of his village behind him.', 5)
	await cut.camera({ at: { entity: hero }, distance: 10, pitch: 0.3, yaw: -0.8 }, 1)
	await cut.say(ALDRIC, 'Your camp is ash, Varga. Your siege broke on our walls. This ends here.', 5)
	await cut.camera({ at: { entity: warlord }, distance: 12, pitch: 0.35, yaw: 0.4 }, 1)
	await cut.say(VARGA, 'Then come and end it. Alone, if you have the stomach. Or hide behind your men.', 5)
	const answer = await cut.choose(
		[
			{ id: 'duel', label: 'Face him alone' },
			{ id: 'charge', label: 'Charge, all of us' }
		],
		{ name: PARLEY_CHOICE, question: 'How does this end?', seconds: 15, default: 'charge' }
	)
	if (answer === 'duel') await cut.say(ALDRIC, 'Stand back, all of you. He is mine.', 3)
	else await cut.say(BRANN, 'With me! For the village!', 3)
	await roar(cut, warlord)
}

/** The clip Varga roars with, and the moment of it his arms come up */
const ROAR = 'Ranged_Magic_Spellcasting_Long'
const ROAR_PEAK = 0.55

/**
 * Varga roars as the fight starts: a clip of his model played on the cut (`cut.clip`) with a moment in it (`marks`):
 * at the height of it, sparks burst from him (an effect of the game's, `cut.fx`) and the view shakes
 */
async function roar(cut: Cut, warlord: number): Promise<void> {
	await cut.camera({ at: { entity: warlord }, distance: 12, pitch: 0.5 }, 0.6)
	await cut.clip(warlord, ROAR, {
		seconds: 2.2,
		marks: [
			{
				at: ROAR_PEAK,
				run: () => {
					cut.fx('spark-burst', { on: warlord })
					cut.shake(0.8)
				}
			}
		]
	})
}
