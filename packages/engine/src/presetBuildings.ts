import type { AbilityDef, UnitTypeDef } from './defs'

/*
 * Ready-made places a game takes or leaves, beside its own (campaign plan GP4): a fountain, a building whose aura is
 * the game's, and a marketplace's abilities, one resource traded for another at a rate (`exchange` in `trade.ts`).
 * They say only what there is; the looks, the numbers and who stands where are the game's
 */

/**
 * A fountain: a building that keeps the game's aura on who is around it (`aura`, the id of a passive ability with an
 * `aura` effect: a fountain of health's regeneration, a fountain of mana's). It cannot be hurt; a map puts it down
 * for the neutral player, so the aura says `affects: 'all'` to reach everyone (the neutral player is nobody's ally).
 * What is given over the fountain's own goes over it: `presetFountain('healingWaters', { id: 'fountainOfHealth' })`
 *
 * @beta
 */
export function presetFountain(aura: string, over: Partial<UnitTypeDef> = {}): UnitTypeDef {
	return {
		id: 'fountain',
		name: 'Fountain',
		kind: 'building',
		radius: 1.5,
		footprint: { w: 3, d: 3 },
		stats: { health: 1000 },
		sight: 6,
		invulnerable: true,
		abilities: [aura],
		...over
	}
}

/**
 * One trade of a marketplace (`presetMarket`): `amount` of `sell` for `rate` of `buy` for each one sold
 *
 * @beta
 */
export interface MarketRate {
	/** The resource traded away, by id */
	sell: string
	/** The resource traded for, by id */
	buy: string
	/** How much of `buy` comes for each one of `sell`: 0.5 is 100 lumber for 50 gold */
	rate: number
	/** How much is sold at a time: 100 when left out */
	amount?: number
	/** The ability's id: `sell-<sell>-for-<buy>` when left out */
	id?: string
	/** The ability's name: `Sell <sell> for <buy>` when left out */
	name?: string
	/** The key the ability's button is pressed with */
	hotkey?: string
}

/**
 * What `presetMarket` is given: the trades, and the seconds between two of each (none when left out)
 *
 * @beta
 */
export interface PresetMarketOptions {
	/** The trades, an ability each, in the order of the buttons */
	rates: readonly MarketRate[]
	/** Seconds between two trades of each: none when left out */
	cooldown?: number
}

/**
 * A marketplace's abilities: one for each trade (`MarketRate`), cast at once (`target: 'none'`), with an `exchange`
 * effect that trades the caster's owner's resources at its rate. A building of the game's lists their ids in its
 * `abilities` (`abilities: market.map((ability) => ability.id)`), the abilities go in the rules' `abilities`. With
 * less than the amount to sell, the player is told and nothing goes. The computer player does not cast them in a
 * fight (their `ai` says not now); its brain's `spells` may
 *
 * @beta
 */
export function presetMarket(options: PresetMarketOptions): AbilityDef[] {
	return options.rates.map(({ sell, buy, rate, amount = 100, id, name, hotkey }) => ({
		id: id ?? `sell-${sell}-for-${buy}`,
		name: name ?? `Sell ${sell} for ${buy}`,
		description: `Trades ${amount} ${sell} for ${Math.floor(amount * rate + 1e-9)} ${buy}`,
		target: 'none',
		maxLevel: 1,
		...(hotkey !== undefined && { hotkey }),
		...(options.cooldown !== undefined && { cooldown: options.cooldown }),
		effects: [{ type: 'exchange', sell, buy, rate, amount }],
		// not a spell for a fight: the computer player trades as its brain says, not as the engine works out of effects
		ai: () => null
	}))
}
