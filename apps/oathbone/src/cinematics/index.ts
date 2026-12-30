/** Every cinematic by the id the rules and the menus play it by (`opening.…`, `<mission>.…`), a file each */
import { causeway } from './causeway'
import { coldmountain } from './coldmountain'
import { drowned } from './drowned'
import { duel } from './duel'
import { gallowmere } from './gallowmere'
import { harbor } from './harbor'
import { mothwood } from './mothwood'
import { opening } from './opening'
import { prologue } from './prologue'
import { stones } from './stones'
import { windsteads } from './windsteads'
import { wood } from './wood'

export const cinematics = {
	...opening,
	...prologue,
	...duel,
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
