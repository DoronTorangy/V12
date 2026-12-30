/**
 * How the folk's blows, shots, deaths and abilities look (docs/fx): the effects by name, and which of them each ability
 * and state is drawn with
 *
 * - `parts.ts`: what an effect is put together from
 * - `elements.ts`: the attacks' (muzzles, orbs, tails, hits) and the blood; `deaths.ts`: what comes off who dies
 * - `bodies.ts`: what comes off the Dreadmarrow all the time
 * - `brinehold.ts`, `coldforge.ts`, `windhollow.ts`, `mothveil.ts`, `dreadmarrow.ts`: each race's abilities and states, hero by hero
 * - `style.ts`: when each of them is played, and where
 */
import type { AbilityLook, FxDef } from '@v12-engine/client'
import { bodies } from './bodies'
import { coldforgeEffects, coldforgeSpells } from './coldforge'
import { deaths } from './deaths'
import { attacks, blood } from './elements'
import { dreadmarrowEffects, dreadmarrowSpells } from './dreadmarrow'
import { mothveilEffects, mothveilSpells } from './mothveil'
import { brineholdEffects, brineholdSpells } from './brinehold'
import { windhollowEffects, windhollowSpells } from './windhollow'

export { wildsSpell } from './style'

export const effects = {
	...attacks,
	...blood,
	...deaths,
	...brineholdEffects,
	...coldforgeEffects,
	...windhollowEffects,
	...mothveilEffects,
	...dreadmarrowEffects,
	...bodies
} satisfies Record<string, FxDef>
export type EffectName = keyof typeof effects

/** How each ability and state looks; the races' own that everyone carries most of the time draw nothing over them */
export const spells: Record<string, AbilityLook> = {
	...brineholdSpells,
	...coldforgeSpells,
	...windhollowSpells,
	...mothveilSpells,
	...dreadmarrowSpells
}

/** How many pictures the effects need at once (`GameView.fx.pictures`): the folk's sheets, frame by frame, and the shared ones */
export const PICTURES = 192
