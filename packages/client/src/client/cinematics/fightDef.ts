import type { Rgb } from '#client/client/render/kit'
import { isObject, number, oneOf, rgb, text } from '@v12-engine/engine'

/**
 * How a staged fight ends (`UnitFight.outcome`): the target is killed on a blow, runs away, or both stop with neither
 * hurt
 *
 * @beta
 */
export type FightOutcome = 'kill' | 'flee' | 'draw'

/** The outcomes, in the order a picker lists them */
export const FIGHT_OUTCOMES: readonly FightOutcome[] = ['kill', 'flee', 'draw']

/**
 * A fight with a fixed outcome (CN4, `UnitDoing.fight`): the item's unit attacks `target` for about `seconds`, and it
 * ends the way `outcome` says whatever the dice and the rules would have made of it. Both are invulnerable
 * (`director`) while it lasts, so the numbers of the units do not decide it; what a player sees is the real fight, the
 * units' own swings and clips. `kill`: the target dies on the attacker's first `hit` mark (the blow of its clip) from
 * `seconds` less the swing's length on, the target's own death played as it falls; `flee`: at `seconds` the target
 * runs away and the attacker stands down; `draw`: the two fight each other until `seconds`, then both stand down. On
 * each blow, the one hit flashes. A stage that knows no marks (no model drawn) takes `seconds` for the blow
 *
 * @beta
 */
export interface UnitFight {
	/** The unit it fights, by its name */
	target: string
	/** How the fight ends: which of the two falls, flees or stands down (`FightOutcome`) */
	outcome: FightOutcome
	/** About how long the fight lasts: the blow that decides it is the first from this much less the swing's length on */
	seconds: number
	/** The colour a unit hit flashes (`stage.flash`): a hurt red where left out */
	flash?: Rgb
}

/** A fight of the file, checked */
export function readFight(raw: unknown, what: string): UnitFight {
	if (!isObject(raw)) throw new Error(`${what} is a fight`)
	const out: UnitFight = {
		target: text(raw.target, `${what}.target`),
		outcome: oneOf(...FIGHT_OUTCOMES)(raw.outcome, `${what}.outcome`),
		seconds: number(raw.seconds, `${what}.seconds`)
	}
	if (out.seconds < 0) throw new Error(`${what}.seconds is under 0`)
	if (raw.flash !== undefined) out.flash = rgb(raw.flash, `${what}.flash`)
	return out
}
