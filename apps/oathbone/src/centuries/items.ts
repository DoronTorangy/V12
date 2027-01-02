/**
 * The 40 items (`design/red-centuries/items.md`): parts, boots, what is used up, and the great ones, each made of exactly two parts. Hangman's Boots are two here,
 * one for each of what they give, since that is chosen as they are bought
 */
import {
	type AbilityDef,
	type BuffDef,
	defineComponent,
	defineHook,
	defineListener,
	type Entity,
	hasBuff,
	healed,
	heroOf,
	heroState,
	inventorySlots,
	type ItemDef,
	type PlayerId,
	removeBuff,
	applyBuff,
	type SystemDef,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { HEROES } from './heroes/index'

export const items: ItemDef[] = [
	// ---- parts
	{
		id: 'rc.rustblade',
		name: 'Rust Blade',
		description: '12 attack',
		tier: 'basic',
		cost: { gold: 400 },
		bonus: { stats: { attackDamage: 12 } },
		tags: ['attack']
	},
	{
		id: 'rc.quickstring',
		name: 'Quickstring',
		description: '15% attack speed',
		tier: 'basic',
		cost: { gold: 400 },
		bonus: { percent: { attackSpeed: 0.15 } },
		tags: ['attack']
	},
	{
		id: 'rc.barbedpoint',
		name: 'Barbed Point',
		description: '12% chance to hit twice as hard',
		tier: 'basic',
		cost: { gold: 600 },
		bonus: { stats: { critChance: 0.12 } },
		tags: ['attack']
	},
	{
		id: 'rc.leechtooth',
		name: 'Leech Tooth',
		description: '8% of your attacks heals you',
		tier: 'basic',
		cost: { gold: 700 },
		bonus: { stats: { lifeSteal: 0.08 } },
		tags: ['attack']
	},
	{
		id: 'rc.cinderrod',
		name: 'Cinder Rod',
		description: '25 magic power',
		tier: 'basic',
		cost: { gold: 500 },
		bonus: { stats: { abilityPower: 25 } },
		tags: ['magic']
	},
	{
		id: 'rc.gravecandle',
		name: 'Grave Candle',
		description: '200 mana, and it comes back faster',
		tier: 'basic',
		cost: { gold: 400 },
		bonus: { stats: { mana: 200, manaRegen: 1.2 } },
		tags: ['magic']
	},
	{
		id: 'rc.blacksand',
		name: 'Black Sand',
		description: 'Abilities ready 8% sooner',
		tier: 'basic',
		cost: { gold: 500 },
		bonus: { stats: { abilityHaste: 8.7 } },
		tags: ['magic']
	},
	{
		id: 'rc.oxheart',
		name: 'Ox Heart',
		description: '200 health',
		tier: 'basic',
		cost: { gold: 500 },
		bonus: { stats: { health: 200 } },
		tags: ['defence']
	},
	{
		id: 'rc.nailcoat',
		name: 'Nail Coat',
		description: '18 armor',
		tier: 'basic',
		cost: { gold: 400 },
		bonus: { stats: { armor: 18 } },
		tags: ['defence']
	},
	{
		id: 'rc.mothcloak',
		name: 'Moth Cloak',
		description: '20 magic resist',
		tier: 'basic',
		cost: { gold: 400 },
		bonus: { stats: { magicResist: 20 } },
		tags: ['defence']
	},
	// ---- boots
	{
		id: 'rc.wornboots',
		name: 'Worn Boots',
		description: 'A little faster',
		tier: 'basic',
		cost: { gold: 300 },
		group: 'boots',
		bonus: { stats: { moveSpeed: 0.35 } },
		tags: ['boots']
	},
	{
		id: 'rc.herderboots',
		name: 'Herder’s Boots',
		description: 'Fast, and much faster outside of fights',
		tier: 'legendary',
		cost: { gold: 1000 },
		group: 'boots',
		from: ['rc.wornboots'],
		bonus: { stats: { moveSpeed: 0.65 } },
		passive: 'rc.herding',
		unique: 'herding',
		tags: ['boots']
	},
	{
		id: 'rc.shodboots',
		name: 'Shod Boots',
		description: 'Fast, 20 armor, and holds on you last a fifth less',
		tier: 'legendary',
		cost: { gold: 1000 },
		group: 'boots',
		from: ['rc.wornboots'],
		bonus: { stats: { moveSpeed: 0.65, armor: 20, tenacity: 0.2 } },
		tags: ['boots']
	},
	{
		id: 'rc.hangmanstring',
		name: 'Hangman’s Boots, strung',
		description: 'Fast, 20% attack speed',
		tier: 'legendary',
		cost: { gold: 1000 },
		group: 'boots',
		from: ['rc.wornboots'],
		bonus: { stats: { moveSpeed: 0.65 }, percent: { attackSpeed: 0.2 } },
		tags: ['boots']
	},
	{
		id: 'rc.hangmansand',
		name: 'Hangman’s Boots, sanded',
		description: 'Fast, abilities ready 10% sooner',
		tier: 'legendary',
		cost: { gold: 1000 },
		group: 'boots',
		from: ['rc.wornboots'],
		bonus: { stats: { moveSpeed: 0.65, abilityHaste: 11.1 } },
		tags: ['boots']
	},
	// ---- used up
	{
		id: 'rc.bloodbread',
		name: 'Blood Bread',
		description: 'Heals 120 over 10 seconds, until a hero hits you',
		tier: 'consumable',
		cost: { gold: 50 },
		charges: 1,
		stack: 5,
		ability: 'rc.eat',
		tags: ['used']
	},
	{
		id: 'rc.watchcandle',
		name: 'Watch Candle',
		description: 'Sees around it for 2 minutes. Two of yours stand at a time',
		tier: 'consumable',
		cost: { gold: 50 },
		charges: 1,
		stack: 3,
		ability: 'rc.candle',
		tags: ['used']
	},
	{
		id: 'rc.blinddust',
		name: 'Blind Dust',
		description: 'Shows what is hidden near you for 8 seconds, and puts out enemy candles',
		tier: 'consumable',
		cost: { gold: 75 },
		charges: 1,
		stack: 2,
		ability: 'rc.dust',
		tags: ['used']
	},
	{
		id: 'rc.oathwine',
		name: 'Oathwine',
		description: 'From level 10: for 3 minutes a tenth stronger, larger, and mended when you kill',
		tier: 'consumable',
		cost: { gold: 500 },
		charges: 1,
		stack: 1,
		ability: 'rc.drink',
		tags: ['used']
	},
	// ---- what only the traders in the jungle have (`traders.ts`)
	{
		id: 'rc.redphial',
		name: 'Red Phial',
		description: 'Heals 300 over 6 seconds, in a fight as well',
		tier: 'consumable',
		cost: { gold: 100 },
		charges: 1,
		stack: 3,
		ability: 'rc.drinkred',
		tags: ['trader']
	},
	{
		id: 'rc.deepphial',
		name: 'Deep Phial',
		description: 'Gives back 250 mana over 6 seconds',
		tier: 'consumable',
		cost: { gold: 75 },
		charges: 1,
		stack: 3,
		ability: 'rc.drinkdeep',
		tags: ['trader']
	},
	{
		id: 'rc.harefootoil',
		name: 'Harefoot Oil',
		description: '30% faster for 8 seconds',
		tier: 'consumable',
		cost: { gold: 100 },
		charges: 1,
		stack: 2,
		ability: 'rc.oilfeet',
		tags: ['trader']
	},
	{
		id: 'rc.barkdraught',
		name: 'Bark Draught',
		description: 'A shield of 12% of your health for 8 seconds, and 20 armor and magic resist while it is drunk',
		tier: 'consumable',
		cost: { gold: 125 },
		charges: 1,
		stack: 2,
		ability: 'rc.drinkbark',
		tags: ['trader']
	},
	{
		id: 'rc.whetoil',
		name: 'Whet Oil',
		description: 'For 40 seconds 12% more attack and magic power',
		tier: 'consumable',
		cost: { gold: 200 },
		charges: 1,
		stack: 1,
		ability: 'rc.oilblade',
		tags: ['trader']
	},
	{
		id: 'rc.nightsalve',
		name: 'Nightsalve',
		description: 'Unseen for 6 seconds, until you attack or use an ability',
		tier: 'consumable',
		cost: { gold: 200 },
		charges: 1,
		stack: 1,
		ability: 'rc.salve',
		tags: ['trader']
	},
	{
		id: 'rc.cagedcrow',
		name: 'Caged Crow',
		description: 'Let out, it shows a wide place anywhere on the map for 8 seconds',
		tier: 'consumable',
		cost: { gold: 100 },
		charges: 1,
		stack: 2,
		ability: 'rc.crow',
		tags: ['trader']
	},
	// ---- great ones, for those who attack
	{
		id: 'rc.kingsplitter',
		name: 'Kingsplitter',
		description: '50 attack, 20% chance to hit twice as hard. Those hits hurt a third more',
		tier: 'legendary',
		cost: { gold: 3000 },
		from: ['rc.rustblade', 'rc.barbedpoint'],
		bonus: { stats: { attackDamage: 50, critChance: 0.2, critDamage: 0.33 } },
		tags: ['attack']
	},
	{
		id: 'rc.gallowsrope',
		name: 'Gallows Rope',
		description: '40 attack, 12% of your attacks heals you. Under 30% health: a shield, once a minute',
		tier: 'legendary',
		cost: { gold: 2800 },
		from: ['rc.rustblade', 'rc.leechtooth'],
		bonus: { stats: { attackDamage: 40, lifeSteal: 0.12 } },
		passive: 'rc.rope',
		unique: 'rope',
		tags: ['attack']
	},
	{
		id: 'rc.ninefoldstring',
		name: 'Ninefold String',
		description: '35% attack speed, 20% chance to hit twice as hard. Every third attack strikes two more enemies near for half',
		tier: 'legendary',
		cost: { gold: 2700 },
		from: ['rc.quickstring', 'rc.barbedpoint'],
		bonus: { stats: { critChance: 0.2 }, percent: { attackSpeed: 0.35 } },
		passive: 'rc.ninefold',
		unique: 'ninefold',
		tags: ['attack']
	},
	{
		id: 'rc.marrowsaw',
		name: 'Marrow Saw',
		description: '25 attack, 30% attack speed. Every attack takes 5% of the health its target has right now',
		tier: 'legendary',
		cost: { gold: 2700 },
		from: ['rc.quickstring', 'rc.rustblade'],
		bonus: { stats: { attackDamage: 25 }, percent: { attackSpeed: 0.3 } },
		passive: 'rc.sawing',
		unique: 'sawing',
		tags: ['attack']
	},
	{
		id: 'rc.throatcutter',
		name: 'Throatcutter',
		description: '45 attack, abilities ready 15% sooner. After an ability the next attack is harder, and that enemy heals 40% less for 3 seconds',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['rc.rustblade', 'rc.blacksand'],
		bonus: { stats: { attackDamage: 45, abilityHaste: 17.6 } },
		passive: 'rc.cutting',
		unique: 'cutting',
		tags: ['attack']
	},
	{
		id: 'rc.nightglass',
		name: 'Nightglass',
		description: '35 attack, abilities ready 15% sooner. Use: unseen and faster for 2 seconds; the first strike out of it is harder',
		tier: 'legendary',
		cost: { gold: 2700 },
		from: ['rc.barbedpoint', 'rc.blacksand'],
		bonus: { stats: { attackDamage: 35, abilityHaste: 17.6 } },
		ability: 'rc.unseen',
		passive: 'rc.fromdark',
		unique: 'fromdark',
		tags: ['attack']
	},
	{
		id: 'rc.siegenail',
		name: 'Siege Nail',
		description: '30% attack speed, 30 armor. Attacks take armor off, up to five times. A quarter more against towers',
		tier: 'legendary',
		cost: { gold: 2500 },
		from: ['rc.quickstring', 'rc.nailcoat'],
		bonus: { stats: { armor: 30 }, percent: { attackSpeed: 0.3 } },
		passive: 'rc.nailing',
		unique: 'nailing',
		tags: ['attack']
	},
	// ---- for magic
	{
		id: 'rc.drownedcrown',
		name: 'Drowned Crown',
		description: '90 magic power, and a quarter more of all you have',
		tier: 'legendary',
		cost: { gold: 3200 },
		from: ['rc.cinderrod', 'rc.cinderrod'],
		bonus: { stats: { abilityPower: 90 }, percent: { abilityPower: 0.25 } },
		tags: ['magic']
	},
	{
		id: 'rc.pyrelens',
		name: 'Pyre Lens',
		description: '60 magic power, 250 health. Abilities burn for 3 seconds',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['rc.cinderrod', 'rc.oxheart'],
		bonus: { stats: { abilityPower: 60, health: 250 } },
		passive: 'rc.pyre',
		unique: 'pyre',
		tags: ['magic']
	},
	{
		id: 'rc.echoskull',
		name: 'Echo Skull',
		description: '60 magic power, abilities ready 15% sooner. Every 10 seconds, the first ability that hits hits a second time, half as hard',
		tier: 'legendary',
		cost: { gold: 2700 },
		from: ['rc.cinderrod', 'rc.blacksand'],
		bonus: { stats: { abilityPower: 60, abilityHaste: 17.6 } },
		passive: 'rc.echo',
		unique: 'echo',
		tags: ['magic']
	},
	{
		id: 'rc.blackwaterphial',
		name: 'Blackwater Phial',
		description: '65 magic power, 300 mana. Goes through a third of magic resist',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['rc.cinderrod', 'rc.gravecandle'],
		bonus: { stats: { abilityPower: 65, mana: 300, magicPenetrationPercent: 0.33 } },
		tags: ['magic']
	},
	{
		id: 'rc.stoppedhourglass',
		name: 'Stopped Hourglass',
		description: '55 magic power, 35 armor. Use: for 2 seconds nothing can touch you, and you can do nothing',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['rc.cinderrod', 'rc.nailcoat'],
		bonus: { stats: { abilityPower: 55, armor: 35 } },
		ability: 'rc.stop',
		tags: ['magic']
	},
	// ---- for those in front
	{
		id: 'rc.gravebell',
		name: 'Gravebell',
		description: '350 health, 40 armor. Enemies near attack a fifth slower',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['rc.oxheart', 'rc.nailcoat'],
		bonus: { stats: { health: 350, armor: 40 } },
		passive: 'rc.tolling',
		unique: 'tolling',
		tags: ['defence']
	},
	{
		id: 'rc.thornhide',
		name: 'Thornhide',
		description: '75 armor. Who attacks you is hurt, and heals 40% less for 3 seconds',
		tier: 'legendary',
		cost: { gold: 2300 },
		from: ['rc.nailcoat', 'rc.nailcoat'],
		bonus: { stats: { armor: 75 } },
		passive: 'rc.thorns',
		unique: 'thorns',
		tags: ['defence']
	},
	{
		id: 'rc.mothshroud',
		name: 'Moth Shroud',
		description: '350 health, 45 magic resist. Stops one ability, every 30 seconds',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['rc.mothcloak', 'rc.oxheart'],
		bonus: { stats: { health: 350, magicResist: 45 } },
		passive: 'rc.shrouding',
		unique: 'shrouding',
		tags: ['defence']
	},
	{
		id: 'rc.skipstone',
		name: 'Skipstone',
		description: '300 health, abilities ready 10% sooner. Use: you are over there. Not within 3 seconds of being hurt by a hero',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['rc.oxheart', 'rc.blacksand'],
		bonus: { stats: { health: 300, abilityHaste: 11.1 } },
		ability: 'rc.skip',
		tags: ['defence']
	},
	{
		id: 'rc.chainwinder',
		name: 'Chainwinder',
		description: '40 armor, abilities ready 15% sooner. Use: a chain to an enemy hero: no dash, no jump, no going home for 3 seconds',
		tier: 'legendary',
		cost: { gold: 2500 },
		from: ['rc.nailcoat', 'rc.blacksand'],
		bonus: { stats: { armor: 40, abilityHaste: 17.6 } },
		ability: 'rc.chain',
		tags: ['defence']
	},
	// ---- for the team
	{
		id: 'rc.drownedlantern',
		name: 'Drowned Lantern',
		description: '250 health, 250 mana. Your candles see farther. Use: lights up a far place for 5 seconds, hidden enemies too',
		tier: 'legendary',
		cost: { gold: 2000 },
		from: ['rc.gravecandle', 'rc.oxheart'],
		bonus: { stats: { health: 250, mana: 250 } },
		ability: 'rc.light',
		tags: ['team']
	},
	{
		id: 'rc.mercyneedle',
		name: 'Mercy Needle',
		description: '40 magic power, abilities ready 15% sooner. Your heals and shields are a fifth stronger, and make the one you help faster',
		tier: 'legendary',
		cost: { gold: 2200 },
		from: ['rc.gravecandle', 'rc.blacksand'],
		bonus: { stats: { abilityPower: 40, abilityHaste: 17.6, healShieldPower: 0.2 } },
		tags: ['team']
	},
	{
		id: 'rc.herdhorn',
		name: 'Horn of the Herd',
		description: '250 health, abilities ready 10% sooner. Use: all allies near are much faster for 3 seconds',
		tier: 'legendary',
		cost: { gold: 2200 },
		from: ['rc.oxheart', 'rc.quickstring'],
		bonus: { stats: { health: 250, abilityHaste: 11.1 } },
		ability: 'rc.horn',
		tags: ['team']
	},
	{
		id: 'rc.oathlink',
		name: 'Oathlink',
		description: '30 armor, 200 health. Use: ties you to an ally for 6 seconds: a third of what hurts them goes to you',
		tier: 'legendary',
		cost: { gold: 2200 },
		from: ['rc.nailcoat', 'rc.gravecandle'],
		bonus: { stats: { armor: 30, health: 200 } },
		ability: 'rc.tie',
		tags: ['team']
	},
	{
		id: 'rc.stitchedshroud',
		name: 'Stitched Shroud',
		description: '40 magic resist, 200 health. Use: takes everything bad off an ally, and shields them',
		tier: 'legendary',
		cost: { gold: 2200 },
		from: ['rc.mothcloak', 'rc.gravecandle'],
		bonus: { stats: { magicResist: 40, health: 200 } },
		ability: 'rc.stitch',
		tags: ['team']
	}
]

const passive = (id: string, name: string, effects: AbilityDef['effects']): AbilityDef => ({
	id: `rc.${id}`,
	name,
	description: '',
	target: 'passive',
	effects
})
const used = (id: string, name: string, cooldown: number, effects: AbilityDef['effects'], more: Partial<AbilityDef> = {}): AbilityDef => ({
	id: `rc.${id}`,
	name,
	description: '',
	target: 'none',
	cooldown,
	effects,
	...more
})
const ally: Partial<AbilityDef> = { target: 'unit', targets: { allies: true, enemies: false, self: false, kinds: ['unit'] }, range: 8 }

const written: AbilityDef[] = [
	// ---- worn
	passive('herding', 'Herder’s Boots', [{ type: 'outOfFights', buff: 'rc.roaming', after: 5 }]),
	passive('rope', 'Gallows Rope', [{ type: 'onLowHealth', below: 0.3, cooldown: 60, effects: [{ type: 'buff', buff: 'rc.noosed', on: 'caster' }] }]),
	passive('ninefold', 'Ninefold String', [
		{
			type: 'onHit',
			every: 3,
			effects: [{ type: 'damage', amount: 0, scaling: { attackDamage: 0.5 }, damageType: 'physical', radius: 3.5, affects: 'enemies', limit: 3 }]
		}
	]),
	passive('sawing', 'Marrow Saw', [
		{
			type: 'onHit',
			effects: [
				// (what walks the river and sleeps in the pits has too much of it to be sawn through)
				{
					type: 'if',
					target: { structure: false, notTags: ['guardian', 'gaol', 'host'] },
					effects: [{ type: 'damage', amount: 0, byCurrentHealth: 0.05, damageType: 'physical' }]
				}
			]
		}
	]),
	passive('cutting', 'Throatcutter', [
		{ type: 'onCast', effects: [{ type: 'buff', buff: 'rc.honed', on: 'caster' }] },
		{
			type: 'onHit',
			whileBuff: 'rc.honed',
			consumes: true,
			effects: [
				{ type: 'damage', amount: 30, scaling: { attackDamage: 0.35 }, damageType: 'physical' },
				{ type: 'buff', buff: 'rc.wounded' }
			]
		}
	]),
	passive('fromdark', 'Nightglass', [
		{ type: 'onHit', whileBuff: 'rc.unseen', effects: [{ type: 'damage', amount: 60, scaling: { attackDamage: 0.5 }, damageType: 'physical' }] }
	]),
	passive('nailing', 'Siege Nail', [
		{
			type: 'onHit',
			effects: [
				{
					type: 'if',
					target: { structure: true },
					effects: [{ type: 'damage', amount: 0, scaling: { attackDamage: 0.25 }, damageType: 'physical' }],
					otherwise: [{ type: 'buff', buff: 'rc.nailed' }]
				}
			]
		}
	]),
	passive('pyre', 'Pyre Lens', [{ type: 'onAbilityHit', effects: [{ type: 'buff', buff: 'rc.pyre.burn' }] }]),
	passive('echo', 'Echo Skull', [{ type: 'onAbilityHit', cooldown: 10, effects: [{ type: 'damage', amount: 0, byDamage: 0.5 }] }]),
	passive('tolling', 'Gravebell', [{ type: 'aura', buff: 'rc.tolled', radius: 5, affects: 'enemies' }]),
	passive('thorns', 'Thornhide', [
		{
			type: 'onDamaged',
			attack: true,
			effects: [
				{ type: 'damage', amount: 20, scaling: { armor: 0.15 }, damageType: 'magic' },
				{ type: 'buff', buff: 'rc.wounded' }
			]
		}
	]),
	passive('shrouding', 'Moth Shroud', [
		{ type: 'if', caster: { noBuff: 'rc.shroud.spent' }, effects: [{ type: 'buff', buff: 'rc.shroud', duration: 1.5, on: 'caster' }] }
	]),
	// ---- with a button of their own
	used('unseen', 'Nightglass', 60, [{ type: 'buff', buff: 'rc.unseen', on: 'caster' }]),
	used('stop', 'Stopped Hourglass', 90, [{ type: 'buff', buff: 'rc.stopped', on: 'caster' }]),
	used('skip', 'Skipstone', 16, [{ type: 'blink', distance: 5.5 }], {
		target: 'direction',
		description: 'At once {distance} cells away. Not within 3 seconds of being hurt by a hero'
	}),
	used('chain', 'Chainwinder', 45, [{ type: 'buff', buff: 'rc.chained' }], {
		target: 'unit',
		targets: { enemies: true, kinds: ['unit'], tags: ['hero'] },
		range: 6.5
	}),
	used(
		'light',
		'Drowned Lantern',
		60,
		[
			{ type: 'reveal', radius: 7, duration: 5 },
			{ type: 'detect', radius: 7, duration: 5 }
		],
		{ target: 'point', range: 45 }
	),
	used('horn', 'Horn of the Herd', 60, [{ type: 'buff', buff: 'rc.herded', radius: 8, affects: 'allies' }]),
	used('tie', 'Oathlink', 40, [{ type: 'buff', buff: 'rc.linked' }], ally),
	used('stitch', 'Stitched Shroud', 90, [{ type: 'cleanse' }, { type: 'dispel', affects: 'allies' }, { type: 'buff', buff: 'rc.stitched' }], ally),
	// ---- used up
	used('eat', 'Blood Bread', 1, [{ type: 'buff', buff: 'rc.fed', on: 'caster' }]),
	used(
		'candle',
		'Watch Candle',
		1,
		[
			{
				type: 'if',
				caster: { buff: 'rc.lanternlit' },
				effects: [{ type: 'spawn', unit: 'rc.candle.far' }],
				otherwise: [{ type: 'spawn', unit: 'rc.candle' }]
			}
		],
		{ target: 'point', range: 6 }
	),
	used('dust', 'Blind Dust', 4, [
		{ type: 'detect', radius: 9, duration: 8 },
		{ type: 'damage', amount: 99, damageType: 'true', radius: 9, affects: 'enemies', tags: ['candle'] }
	]),
	used('drink', 'Oathwine', 1, [{ type: 'buff', buff: 'rc.oathwine', on: 'caster' }]),
	used('drinkred', 'Red Phial', 10, [{ type: 'buff', buff: 'rc.redphial', on: 'caster' }]),
	used('drinkdeep', 'Deep Phial', 10, [{ type: 'buff', buff: 'rc.deepphial', on: 'caster' }]),
	used('oilfeet', 'Harefoot Oil', 20, [{ type: 'buff', buff: 'rc.harefoot', on: 'caster' }]),
	used('drinkbark', 'Bark Draught', 20, [{ type: 'buff', buff: 'rc.barked', on: 'caster' }]),
	used('oilblade', 'Whet Oil', 20, [{ type: 'buff', buff: 'rc.whetted', on: 'caster' }]),
	used('salve', 'Nightsalve', 20, [{ type: 'buff', buff: 'rc.salved', on: 'caster' }]),
	used('crow', 'Caged Crow', 10, [{ type: 'reveal', radius: 11, duration: 8 }], { target: 'point', range: 250 })
]
/** What a button or a passive says of itself is what its item says */
export const itemAbilities: AbilityDef[] = written.map((one) => ({
	...one,
	description: one.description || (items.find(({ ability, passive }) => ability === one.id || passive === one.id)?.description ?? '')
}))

export const itemBuffs: BuffDef[] = [
	{
		id: 'rc.redphial',
		name: 'Red Phial',
		description: 'Healing',
		duration: 6,
		stacking: 'refresh',
		onTick: { every: 1, effects: [{ type: 'heal', amount: 50 }] }
	},
	{ id: 'rc.deepphial', name: 'Deep Phial', description: 'Mana comes back', duration: 6, stacking: 'refresh', stats: { manaRegen: 42 } },
	{ id: 'rc.harefoot', name: 'Harefoot Oil', description: '30% faster', duration: 8, stacking: 'refresh', percent: { moveSpeed: 0.3 } },
	{
		id: 'rc.barked',
		name: 'Bark Draught',
		description: 'A shield, and harder to hurt',
		duration: 8,
		shield: 0,
		shieldScaling: { health: 0.12 },
		stats: { armor: 20, magicResist: 20 }
	},
	{
		id: 'rc.whetted',
		name: 'Whet Oil',
		description: '12% more attack and magic power',
		duration: 40,
		stacking: 'refresh',
		percent: { attackDamage: 0.12, abilityPower: 0.12 }
	},
	{
		id: 'rc.salved',
		name: 'Nightsalve',
		description: 'Unseen, until you attack or use an ability',
		duration: 6,
		invisible: true,
		breaksOn: ['attack', 'cast']
	},
	{ id: 'rc.roaming', name: 'Out of fights', description: 'A fifth faster', percent: { moveSpeed: 0.2 } },
	{ id: 'rc.noosed', name: 'Gallows Rope', description: 'A shield', duration: 5, shield: 200, shieldScaling: { attackDamage: 1 } },
	{ id: 'rc.honed', name: 'Throatcutter', description: 'The next attack is harder', duration: 5, stacking: 'refresh' },
	{
		id: 'rc.wounded',
		name: 'Wounded',
		description: 'Heals 40% less',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		stats: { incomingHealing: -0.4 }
	},
	{
		id: 'rc.unseen',
		name: 'Nightglass',
		description: 'Unseen and faster. The first strike out of it is harder',
		duration: 2,
		invisible: true,
		phasing: true,
		percent: { moveSpeed: 0.2 },
		breaksOn: ['attack', 'cast']
	},
	{ id: 'rc.nailed', name: 'Nailed', description: 'Less armor', harmful: true, duration: 4, maxStacks: 5, perStack: true, percent: { armor: -0.06 } },
	{
		id: 'rc.pyre.burn',
		name: 'Pyre',
		description: 'Burning',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		onTick: { every: 1, effects: [{ type: 'damage', amount: 12, scaling: { abilityPower: 0.05 }, damageType: 'magic' }] }
	},
	{
		id: 'rc.stopped',
		name: 'Stopped',
		description: 'Nothing can touch you, and you can do nothing',
		duration: 2,
		stun: true,
		invulnerable: true,
		untargetable: true,
		dispellable: false
	},
	{ id: 'rc.tolled', name: 'Gravebell', description: 'Attacks a fifth slower', harmful: true, percent: { attackSpeed: -0.2 } },
	{ id: 'rc.shroud', name: 'Moth Shroud', description: 'Stops the next ability', dispellable: false },
	{ id: 'rc.shroud.spent', name: 'Moth Shroud spent', description: 'Stops another one when this ends', duration: 30, dispellable: false },
	{
		id: 'rc.chained',
		name: 'Chained',
		description: 'No dash, no jump, no going home',
		harmful: true,
		duration: 3,
		grounded: true,
		silence: (ability) => ability.id === 'recall'
	},
	{ id: 'rc.lanternlit', name: 'Drowned Lantern', description: 'Your candles see farther', dispellable: false },
	{ id: 'rc.eased', name: 'Mercy', description: 'Faster', duration: 1.5, stacking: 'refresh', percent: { moveSpeed: 0.15 } },
	{ id: 'rc.herded', name: 'Horn of the Herd', description: 'Much faster', duration: 3, percent: { moveSpeed: 0.35 } },
	{ id: 'rc.linked', name: 'Oathlink', description: 'A third of what hurts you goes to who tied you', duration: 6, dispellable: false },
	{ id: 'rc.stitched', name: 'Stitched Shroud', description: 'A shield', duration: 4, shield: 160, shieldScaling: { health: 0.06 } },
	{
		id: 'rc.fed',
		name: 'Blood Bread',
		description: 'Healing, until a hero hits you',
		duration: 10,
		onTick: { every: 1, effects: [{ type: 'heal', amount: 12 }] }
	},
	{
		id: 'rc.oathwine',
		name: 'Oathwine',
		description: 'A tenth stronger, and mended when you kill',
		duration: 180,
		dispellable: false,
		percent: { attackDamage: 0.1, abilityPower: 0.1 },
		passive: [{ type: 'onKill', only: 'heroes', effects: [{ type: 'heal', amount: 0, byMaxHealth: 0.15, on: 'caster' }] }]
	}
]

const CANDLE = 'candle'
const candle = (id: string, sight: number): UnitTypeDef => ({
	id,
	name: 'Watch Candle',
	kind: 'unit',
	tags: [CANDLE],
	radius: 0.25,
	stats: { health: 3 },
	sight,
	sightNight: sight,
	lifetime: 120,
	invisible: { after: 1.5 },
	supply: 0,
	corpse: false,
	bounty: [20, 20]
})
export const itemUnits: UnitTypeDef[] = [candle('rc.candle', 9), candle('rc.candle.far', 12)]

const carries = (hero: Entity, item: string) => !!hero.get(inventorySlots)?.some((slot) => slot?.item === item)
/** When a hero was hurt by a hero last, and which ability its shroud is stopping just now */
const hurtBy = defineComponent<{ at: number }>({ id: 'rc.hurtByHero' })
const stopping = defineComponent<{ caster: number; ability: string; until: number }>({ id: 'rc.stopping' })
export const itemComponents = [hurtBy, stopping]
const SKIPS_AFTER = 3
const WINE_FROM = 10
const STAND = 2

export const itemSystems: SystemDef[] = [
	{
		// (whose candles see farther is asked of a buff: an effect cannot look into a bag)
		name: 'rc.lanterns',
		every: 15,
		update(world) {
			for (const hero of world.index.with(heroState)) {
				const lit = carries(hero, 'rc.drownedlantern')
				if (lit === hasBuff(hero, 'rc.lanternlit') || !hero.alive) continue
				if (lit) applyBuff(world, hero, 'rc.lanternlit', Infinity, hero)
				else removeBuff(world, hero, 'rc.lanternlit')
			}
		}
	}
]

/** The older candles of a player go out as a third one is lit */
function keepTwo(world: World, owner: PlayerId): void {
	const lit = [...world.units.values()]
		.filter((one) => one.alive && one.owner === owner && one.def.tags?.includes(CANDLE))
		.sort((a, b) => a.id - b.id)
	for (const old of lit.slice(0, -STAND)) world.kill(old, undefined, false, 'removed')
}

export const itemListeners = [
	defineListener({
		event: healed,
		id: 'rc.mercy',
		run(world, { target, source }) {
			if (source && source !== target && source.has(heroState) && target.has(heroState) && carries(source, 'rc.mercyneedle'))
				applyBuff(world, target, 'rc.eased', undefined, source)
		}
	})
]

export const itemHooks = [
	defineHook({
		hook: 'canCast',
		id: 'rc.uses',
		run(world, event) {
			if (event.cancelled) return
			const { caster, ability } = event
			if (ability.id === 'rc.skip' && world.time - (caster.get(hurtBy)?.at ?? -Infinity) < SKIPS_AFTER) event.cancel('A hero hurt you a moment ago')
			if (ability.id === 'rc.drink' && (heroOf(caster)?.level ?? 0) < WINE_FROM) event.cancel('From level 10')
		}
	}),
	defineHook({
		hook: 'spawn',
		id: 'rc.candles',
		run(world, one) {
			if (one.def.tags?.includes(CANDLE)) keepTwo(world, one.owner)
		}
	}),
	defineHook({
		hook: 'beforeBuff',
		id: 'rc.mercy',
		run(world, { buff, target, source, cancelled }) {
			if (cancelled || !buff.shield || !source || source === target || !source.has(heroState) || !target.has(heroState)) return
			if (world.areAllies(source.owner, target.owner) && carries(source, 'rc.mercyneedle')) applyBuff(world, target, 'rc.eased', undefined, source)
		}
	}),
	defineHook({
		hook: 'beforeDamage',
		id: 'rc.linked',
		run(world, event) {
			const { target, source } = event
			if (event.cancelled || !target.buffs.length || event.tags?.includes('linked')) return
			const link = target.buffs.find(({ id }) => id === 'rc.linked')
			const friend = link && world.get(link.source)
			if (!friend?.alive || friend === target) return
			const third = event.amount / 3
			event.amount -= third
			world.damage(friend, third, source, { damageType: event.type, tags: ['linked'] })
		}
	}),
	defineHook({
		hook: 'afterDamage',
		id: 'rc.hurtByHero',
		run(world, { target, source }) {
			if (!target.has(heroState) || source === target || !source?.has(heroState)) return
			target.set(hurtBy, { at: world.time })
			if (hasBuff(target, 'rc.fed')) removeBuff(world, target, 'rc.fed')
		}
	}),
	defineHook({
		hook: 'beforeEffect',
		id: 'rc.shroud',
		run(world, event) {
			const { target, caster, ability } = event
			if (event.cancelled || !target.buffs.length || !world.areEnemies(target.owner, caster.owner)) return
			const now = target.get(stopping)
			// all that the one ability does at this moment is one ability
			if (now && now.caster === caster.id && now.ability === ability.id && world.time < now.until) return event.cancel()
			if (!ofHero.has(ability.id) || !hasBuff(target, 'rc.shroud')) return
			removeBuff(world, target, 'rc.shroud')
			applyBuff(world, target, 'rc.shroud.spent', undefined, target)
			target.set(stopping, { caster: caster.id, ability: ability.id, until: world.time + 0.5 })
			event.cancel()
		}
	})
]
/** What a shroud is for: the abilities of heroes, not every prick of an item */
const ofHero = new Set(HEROES.flatMap(({ unit }) => unit.hero!.learns))
