/** The vows: one more button (D) each player picks before the match, long in coming back */
import type { AbilityDef, BuffDef } from '@v12-engine/engine'

const vow = (def: AbilityDef): AbilityDef => ({ hotkey: 'D', maxLevel: 1, tags: ['heroSpell'], ...def })

export const vows: AbilityDef[] = [
	vow({
		id: 'rc.slip',
		name: 'Slip',
		description: 'A short jump the way you point, over thin walls',
		target: 'direction',
		cooldown: 240,
		effects: [{ type: 'blink', distance: 4.5 }]
	}),
	vow({
		id: 'rc.mend',
		name: 'Mend',
		description: 'Heals you and the allied hero near you who is worst off',
		target: 'none',
		cooldown: 200,
		effects: [
			{ type: 'heal', amount: 90, scaling: { level: 16 }, on: 'caster' },
			{
				type: 'heal',
				amount: 90,
				scaling: { level: 16 },
				radius: 8,
				affects: 'allies',
				only: 'heroes',
				where: { hero: true },
				sort: 'lowestHealthShare',
				limit: 2
			}
		]
	}),
	vow({
		id: 'rc.claim',
		name: 'Claim',
		description: 'Heavy damage to a monster or a minion. While you have it, jungle monsters hurt you less, fall faster and heal you as they die',
		target: 'unit',
		targets: { enemies: true, heroes: false, kinds: ['unit'] },
		range: 5,
		cooldown: 60,
		effects: [{ type: 'damage', amount: 420, scaling: { level: 40 }, damageType: 'true' }]
	}),
	vow({
		id: 'rc.fetch',
		name: 'Fetch',
		description: 'After 3 seconds standing still, you are at the tower of yours you picked',
		target: 'unit',
		targets: { allies: true, kinds: ['building'] },
		range: 1000,
		cooldown: 270,
		effects: [],
		channel: { duration: 3, leash: 10000, finished: [{ type: 'teleport', to: 'target' }] }
	}),
	vow({
		id: 'rc.hobble',
		name: 'Hobble',
		description: 'One enemy hero is a third slower and hits softer for 3 seconds',
		target: 'unit',
		targets: { enemies: true, kinds: ['unit'] },
		range: 6.5,
		cooldown: 180,
		effects: [{ type: 'buff', buff: 'rc.hobbled' }]
	}),
	vow({
		id: 'rc.unbind',
		name: 'Unbind',
		description: 'Takes off everything that holds or slows you',
		target: 'none',
		cooldown: 180,
		effects: [{ type: 'cleanse', on: 'caster' }]
	})
]
export const VOW_IDS = vows.map(({ id }) => id)

export const vowBuffs: BuffDef[] = [
	{
		id: 'rc.hobbled',
		name: 'Hobbled',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		percent: { moveSpeed: -0.33 },
		stats: { outgoingDamage: -0.35 }
	}
]
