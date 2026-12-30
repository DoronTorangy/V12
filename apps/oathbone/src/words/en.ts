/** Every word the game shows, by key, a file each mission */
import { causeway } from './causeway'
import { coldmountain } from './coldmountain'
import { drowned } from './drowned'
import { gallowmere } from './gallowmere'
import { harbor } from './harbor'
import { mothwood } from './mothwood'
import { prologue } from './prologue'
import { stones } from './stones'
import { windsteads } from './windsteads'
import { wood } from './wood'

/** What stands on the screen as a mission is over (`look/ends.ts` has these two cut as pictures), and why, where the mission has no reason of its own */
const ends = {
	'ui.outcome.defeat': 'Fallen',
	'ui.outcome.victory': 'Still standing',
	'ui.outcome.victory.text': 'The ground is held. For now.',
	'ui.outcome.defeat.text': 'The road ends here. It need not.'
}

export const en = {
	...ends,
	...prologue,
	...causeway,
	...wood,
	...stones,
	...gallowmere,
	...drowned,
	...harbor,
	...windsteads,
	...mothwood,
	...coldmountain
}
export type Word = keyof typeof en
