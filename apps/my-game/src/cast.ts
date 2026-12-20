import type { SpeakerLook } from '@v12-engine/client'
import type { WardenSpeaker } from './ids'
import cast from './cast.json'

/**
 * Who speaks in the game, as the dialog box shows them (`GameView.cinematics.speakers`): a name, a colour and a
 * portrait each, from `cast.json` (which `scripts/portraits.mjs` reads too). The portraits are placeholders the script
 * draws (a disc of the speaker's colour with their initial, `public/images/portraits/<name>.svg`) until painted ones
 * come; the Ledger's pages are said by `ledger`, with none
 */

/** Each speaker's name and colour, and whether they have a portrait */
const PEOPLE = cast as Record<WardenSpeaker, { name: string; color: string; portrait?: boolean }>

/** The file of a speaker's portrait: `warden.edrin` → `images/portraits/edrin.svg` */
export const portraitFile = (speaker: WardenSpeaker) => `images/portraits/${speaker.slice('warden.'.length)}.svg`

/** The speakers as the view gives them to the dialog box */
export const speakers: Record<WardenSpeaker, SpeakerLook> = Object.fromEntries(
	Object.entries(PEOPLE).map(([id, { name, color, portrait }]) => [
		id,
		{ name, color, ...(portrait && { portrait: portraitFile(id as WardenSpeaker) }) }
	])
) as Record<WardenSpeaker, SpeakerLook>
