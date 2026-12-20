/**
 * A market's: the caster's owner trades one resource for another at a rate (`EffectTypes.exchange`, `exchange` in
 * `trade.ts`)
 */
import { at } from '#engine/defs'
import { exchange } from '#engine/trade'
import { defineEffect } from '../effects'

export const exchangeEffect = defineEffect({ type: 'exchange', run: (context, effect) => {
		const { world, caster, level } = context
		exchange(world, caster.owner, effect.sell, effect.buy, at(effect.amount, level), effect.rate)
	}, fields: ['sell', 'buy', 'amount', 'rate'] })
