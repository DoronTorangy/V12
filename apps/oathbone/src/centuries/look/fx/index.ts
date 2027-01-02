/**
 * How every ability, state, hit and mark on the ground of The Red Centuries looks: what each file says, over the folk's own, over what anything is given
 * that nobody has made yet (`README.md`). Add to the file of the heroes you make; nothing has to be said here
 */
import type { AbilityLook } from '@v12-engine/client'
import type { AbilityDef, BuffDef } from '@v12-engine/engine'
import { effects as folkEffects, spells as folkSpells, wildsSpell } from 'folk/view'
import * as gifts from '../gifts'
import { drawAim } from './aim'
import * as bottom from './bottom'
import { fallbacks } from './fallback'
import { happens } from './happens'
import * as items from './items'
import * as jungle from './jungle'
import * as middle from './middle'
import * as sharedOnes from './shared'
import { centuriesSpell, type Spells } from './style'
import * as support from './support'
import * as top from './top'

/** States of this mode that are the folk's under another name */
const CALLED: Record<string, string> = {
	'rc.steadfast': 'steadfast',
	'rc.dared': 'dared',
	'rc.moonlit': 'moonlit',
	'rc.reskinned': 'reskinned',
	'rc.refired': 'refired',
	'rc.quickened': 'quickened',
	'rc.beckoned': 'beckoned',
	'rc.inked': 'inked',
	'rc.enthralled': 'enthralled',
	'rc.terrified': 'terrified',
	'rc.benighted': 'benighted',
	'rc.bargained': 'bargained',
	'rc.chilled': 'chilled'
}
const FILES = [gifts, sharedOnes, items, top, jungle, middle, bottom, support]

/** One of the folk's: what it covers is marked here as everybody's is, and not by the engine */
const taken = (look: AbilityLook): AbilityLook => ({
	...look,
	ground: false,
	...(look.style && { style: 'centuries' }),
	...(look.aura && { aura: 'centuries' }),
	options: { ...(look.options as object), ...(look.ground === false && { quiet: true }) }
})

/** All that `view.ts` needs of this folder, for what the rules have */
export function fxOf(abilities: readonly AbilityDef[], buffs: readonly BuffDef[]) {
	const there = new Set([...abilities, ...buffs].map(({ id }) => id))
	const folk = folkSpells as Readonly<Record<string, AbilityLook | undefined>>
	const looks: Spells = {}
	for (const [id, look] of Object.entries(folk)) if (look && there.has(id)) looks[id] = taken(look)
	for (const [id, as] of Object.entries(CALLED)) if (folk[as] && there.has(id)) looks[id] = taken(folk[as])
	for (const { spells } of FILES) Object.assign(looks, spells)
	const rest = fallbacks(abilities, buffs, looks)
	Object.assign(looks, rest.spells)
	return {
		defs: Object.assign({}, folkEffects, rest.effects, ...FILES.map(({ effects }) => effects)) as typeof rest.effects,
		abilities: { looks, styles: { centuries: centuriesSpell(() => looks), wilds: wildsSpell } },
		// (what is seen for a while, by a lantern or a crow, is drawn by whoever shows it: `items.ts`)
		marks: { aim: drawAim, levelUp: false, impact: false, reveal: false } as const,
		/** What happens, drawn: one of `liteView`'s `renderers` */
		renderer: happens(() => looks)
	}
}
