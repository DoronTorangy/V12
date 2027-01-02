/**
 * The 40 items (`design/red-centuries/items.md`): parts, boots, what is used up, and the great ones, each made of exactly two parts. Hangman's Boots are two here,
 * one for each of what they give, since that is chosen as they are bought
 */
import {
	type AbilityDef,
	buffApplied,
	type BuffDef,
	defineComponent,
	defineHook,
	defineListener,
	edgeDistance,
	type EffectDef,
	type Entity,
	exactMath,
	type GamePack,
	hasBuff,
	healed,
	heroOf,
	heroState,
	inventorySlots,
	type ItemDef,
	landEffects,
	type PlayerId,
	removeBuff,
	applyBuff,
	type SystemDef,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { HEROES } from './heroes/index'
import { heroesNear } from './kit'
import { type Share, shareFor, tradeField } from './trades'

const wares: ItemDef[] = [
	// ---- parts
	{
		id: 'rc.rustblade',
		name: 'Rust Blade',
		description: '{attack 12} attack',
		tier: 'basic',
		cost: { gold: 400 },
		bonus: { stats: { attackDamage: 12 } },
		tags: ['attack']
	},
	{
		id: 'rc.quickstring',
		name: 'Quickstring',
		description: '{attack 15}% attack speed',
		tier: 'basic',
		cost: { gold: 400 },
		bonus: { percent: { attackSpeed: 0.15 } },
		tags: ['attack']
	},
	{
		id: 'rc.barbedpoint',
		name: 'Barbed Point',
		description: '{attack 12}% chance to hit twice as hard',
		tier: 'basic',
		cost: { gold: 600 },
		bonus: { stats: { critChance: 0.12 } },
		tags: ['attack']
	},
	{
		id: 'rc.leechtooth',
		name: 'Leech Tooth',
		description: '{attack 8}% of your attacks heals you',
		tier: 'basic',
		cost: { gold: 700 },
		bonus: { stats: { lifeSteal: 0.08 } },
		tags: ['attack']
	},
	{
		id: 'rc.cinderrod',
		name: 'Cinder Rod',
		description: '{magic 25} magic power',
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
		description: 'Fast, {attack 20}% attack speed',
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
		description: 'For 40 seconds you hurt heroes under half their health a fifth more',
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
		description: 'Let out at an enemy hero: it circles over them for 15 seconds, and your side sees them wherever they go',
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
		description:
			'{attack 50} attack, {attack 20}% chance to hit twice as hard. Those hits hurt a third more, and go on through: half of them lands on everybody in a line behind',
		tier: 'legendary',
		cost: { gold: 3000 },
		from: ['rc.rustblade', 'rc.barbedpoint'],
		bonus: { stats: { attackDamage: 50, critChance: 0.2, critDamage: 0.33 } },
		passive: 'rc.splitting',
		unique: 'splitting',
		tags: ['attack']
	},
	{
		id: 'rc.gallowsrope',
		name: 'Gallows Rope',
		description:
			'{attack 40} attack, {attack 12}% of your attacks heals you. Under 30% health the rope pulls tight, once a minute: a shield for you, and whoever is near trips over it and is slow',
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
		description: '{attack 35}% attack speed, {attack 20}% chance to hit twice as hard. Every third attack strikes two more enemies near for half',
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
		description: '{attack 25} attack, {attack 30}% attack speed. Every attack takes {attack 5}% of the health its target has right now',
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
		description:
			'{attack 45} attack, abilities ready 15% sooner. After an ability the next attack is harder, and that enemy heals 40% less for 3 seconds',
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
		description:
			'{attack 35} attack, abilities ready 15% sooner. Bring a hero down and it is ready again. Use: unseen and faster for 2 seconds; the first strike out of it is harder',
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
		description:
			'{attack 30}% attack speed, 30 armor. Each attack drives a nail in that takes armor off; the fifth pins them to the spot, once every 10 seconds. A quarter more against towers',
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
		description:
			'{magic 90} magic power, and {magic 25}% more of all you have. Whoever you bring down goes up in a wave that hurts every enemy round them, once every 6 seconds',
		tier: 'legendary',
		cost: { gold: 3200 },
		from: ['rc.cinderrod', 'rc.cinderrod'],
		bonus: { stats: { abilityPower: 90 }, percent: { abilityPower: 0.25 } },
		passive: 'rc.crownwave',
		unique: 'drowning',
		tags: ['magic']
	},
	{
		id: 'rc.pyrelens',
		name: 'Pyre Lens',
		description: '{magic 60} magic power, 250 health. Whom your abilities hit burns for 3 seconds',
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
		description: '{magic 60} magic power, abilities ready 15% sooner. Every 10 seconds, the first ability that hits hits a second time, half as hard',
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
		description:
			'{magic 65} magic power, 300 mana. Whom your abilities hit drips with black water for 4 seconds: a third of their magic resist is gone, for your whole side',
		tier: 'legendary',
		cost: { gold: 2600 },
		from: ['rc.cinderrod', 'rc.gravecandle'],
		bonus: { stats: { abilityPower: 65, mana: 300 } },
		passive: 'rc.soaking',
		unique: 'soaking',
		tags: ['magic']
	},
	{
		id: 'rc.stoppedhourglass',
		name: 'Stopped Hourglass',
		description: '{magic 55} magic power, 35 armor. Use: for 2 seconds nothing can touch you, and you can do nothing',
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
		description:
			'350 health, 40 armor. When a hero hurts you it tolls, every 6 seconds at most: enemies near attack a third slower and walk slower for 2.5 seconds',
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
		description:
			'40 armor, abilities ready 15% sooner. Use: a chain to an enemy hero for 3 seconds: no dash, no jump, no going home. Who is still within 7 cells of you as it ends is dragged to you',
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
		description:
			'{magic 40} magic power, abilities ready 15% sooner. Your heals and shields are a fifth stronger, and every 3 seconds one of them pulls a thread on: whoever else near is worst off heals for half as much',
		tier: 'legendary',
		cost: { gold: 2200 },
		from: ['rc.gravecandle', 'rc.blacksand'],
		bonus: { stats: { abilityPower: 40, abilityHaste: 17.6, healShieldPower: 0.2 } },
		tags: ['team']
	},
	{
		id: 'rc.herdhorn',
		name: 'Horn of the Herd',
		description:
			'250 health, abilities ready 10% sooner. Use: all allies near are much faster for 3 seconds, and the next attack of each rams: hard, and it slows',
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
		description: '30 armor, 200 health. Use: you swing to an ally’s side, and for 6 seconds a third of what hurts them goes to you',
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

/** What an item says to a hero: `{attack 50}` is 50 for who makes all of it, and 25 for who makes half (`trades.ts`) */
const sayTo = (words: string, hero?: string): string =>
	words.replace(/\{(attack|magic) ([\d.]+)\}/g, (_, of: Share, much: string) => String(Math.round(Number(much) * shareFor(hero, of) * 10) / 10))
const words = new Map(wares.map(({ id, description }) => [id, description!]))
/** An item in words, with the numbers it has for a hero, or for nobody in particular */
export const wordsOf = (item: string, hero?: string): string => sayTo(words.get(item) ?? '', hero)
export const items: ItemDef[] = wares.map((item) => ({ ...item, description: wordsOf(item.id) }))
/** What each hero makes of what they carry */
export const itemPack: GamePack = { id: 'rc.items', statFields: [tradeField(items)] }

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
/**
 * What an ability of the hero's own does to whom it hits, and no item's: a burn would light itself again with every second of it. `unless`: not while they
 * have this on them (a rest of its own, for a trigger's would be spent on an item's prick as well)
 */
const byAbility = (effects: EffectDef[], unless?: string): EffectDef[] => [
	{
		type: 'onAbilityHit',
		effects: [{ type: 'if', caster: (_, hero) => !ofItems.has(hero.get(lastHit)?.ability ?? '') && !(unless && hasBuff(hero, unless)), effects }]
	}
]
const ally: Partial<AbilityDef> = { target: 'unit', targets: { allies: true, enemies: false, self: false, kinds: ['unit'] }, range: 8 }

const written: AbilityDef[] = [
	// ---- worn
	passive('herding', 'Herder’s Boots', [{ type: 'outOfFights', buff: 'rc.roaming', after: 5 }]),
	passive('rope', 'Gallows Rope', [
		{
			type: 'onLowHealth',
			below: 0.3,
			cooldown: 60,
			effects: [
				{ type: 'buff', buff: 'rc.noosed', on: 'caster' },
				{ type: 'buff', buff: 'rc.tripped', radius: 3.5, affects: 'enemies' }
			]
		}
	]),
	// (both in code: a passive cannot ask whether a blow was a hard one, nor whose it was)
	passive('splitting', 'Kingsplitter', []),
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
					otherwise: [{ type: 'buff', buff: 'rc.nailed', stack: true }]
				}
			]
		}
	]),
	passive('crownwave', 'Drowned Crown', [
		{
			type: 'onKill',
			cooldown: 6,
			effects: [
				{ type: 'after', delay: 0.35, effects: [{ type: 'damage', amount: 70, scaling: { abilityPower: 0.2 }, radius: 3, affects: 'enemies' }] }
			]
		}
	]),
	passive('pyre', 'Pyre Lens', byAbility([{ type: 'buff', buff: 'rc.pyre.burn' }])),
	passive(
		'echo',
		'Echo Skull',
		byAbility(
			[
				{ type: 'damage', amount: 0, byDamage: 0.5 },
				{ type: 'buff', buff: 'rc.echoed', on: 'caster' }
			],
			'rc.echoed'
		)
	),
	passive('soaking', 'Blackwater Phial', byAbility([{ type: 'buff', buff: 'rc.soaked' }])),
	passive('tolling', 'Gravebell', []),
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
	used('horn', 'Horn of the Herd', 60, [
		{ type: 'buff', buff: 'rc.herded', radius: 8, affects: 'allies' },
		{ type: 'buff', buff: 'rc.ramming', radius: 8, affects: 'allies', only: 'heroes' }
	]),
	used(
		'tie',
		'Oathlink',
		40,
		[
			{ type: 'buff', buff: 'rc.linked' },
			{ type: 'dash', to: 'target', speed: 22, leap: 1 }
		],
		ally
	),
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
	used('crow', 'Caged Crow', 10, [{ type: 'buff', buff: 'rc.crowed' }], {
		target: 'unit',
		targets: { enemies: true, kinds: ['unit'], tags: ['hero'] },
		range: 11
	})
]
/** What a button or a passive says of itself is what its item says */
export const itemAbilities: AbilityDef[] = written.map((one) => ({
	...one,
	description: one.description || (items.find(({ ability, passive }) => ability === one.id || passive === one.id)?.description ?? '')
}))

/** What an item does, by the ability it goes by */
const ofItems = new Set(['', ...written.map(({ id }) => id)])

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
		description: 'Hurts heroes under half their health a fifth more',
		duration: 40,
		stacking: 'refresh'
	},
	{ id: 'rc.bitten', name: 'Whet Oil', description: 'Hurt a fifth more', harmful: true, duration: 0.6, stacking: 'refresh' },
	{
		id: 'rc.crowed',
		name: 'Caged Crow',
		description: 'Seen by the other side, wherever you go',
		harmful: true,
		duration: 15,
		stacking: 'refresh',
		revealed: true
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
	{
		id: 'rc.tripped',
		name: 'Gallows Rope',
		description: 'Slowed',
		harmful: true,
		duration: 1.5,
		stacking: 'refresh',
		percent: { moveSpeed: -0.35 }
	},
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
	{
		id: 'rc.nailed',
		name: 'Nailed',
		description: 'Less armor. The fifth nail pins you to the spot',
		harmful: true,
		duration: 4,
		stacking: 'refresh',
		maxStacks: 5,
		perStack: true,
		percent: { armor: -0.03 },
		onMaxStacks: [
			{
				type: 'if',
				target: { noBuff: 'rc.pinned.spent' },
				effects: [
					{ type: 'buff', buff: 'rc.pinned' },
					{ type: 'buff', buff: 'rc.pinned.spent' }
				]
			}
		]
	},
	{ id: 'rc.pinned', name: 'Pinned', description: 'Held by five nails', harmful: true, duration: 0.8, root: true },
	{ id: 'rc.pinned.spent', name: 'Pinned a moment ago', description: 'Siege Nail cannot pin you again yet', duration: 10, dispellable: false },
	{
		id: 'rc.pyre.burn',
		name: 'Pyre',
		description: 'Burning',
		harmful: true,
		duration: 3,
		stacking: 'refresh',
		onTick: { every: 1, effects: [{ type: 'damage', amount: 18, scaling: { abilityPower: 0.07 }, damageType: 'magic' }] }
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
	{ id: 'rc.echoed', name: 'Echo Skull spent', description: 'Echoes again when this ends', duration: 10, dispellable: false },
	{
		id: 'rc.soaked',
		name: 'Black water',
		description: 'A third less magic resist',
		harmful: true,
		duration: 4,
		stacking: 'refresh',
		percent: { magicResist: -0.33 }
	},
	{
		id: 'rc.tolled',
		name: 'Gravebell',
		description: 'Attacks a third slower, and walks slower',
		harmful: true,
		duration: 2.5,
		stacking: 'refresh',
		percent: { attackSpeed: -0.33, moveSpeed: -0.2 }
	},
	{ id: 'rc.tolled.spent', name: 'Gravebell still', description: 'Tolls again when this ends', duration: 6, dispellable: false },
	{ id: 'rc.shroud', name: 'Moth Shroud', description: 'Stops the next ability', dispellable: false },
	{ id: 'rc.shroud.spent', name: 'Moth Shroud spent', description: 'Stops another one when this ends', duration: 30, dispellable: false },
	{
		id: 'rc.chained',
		name: 'Chained',
		description: 'No dash, no jump, no going home. Get away from who holds it, or be dragged to them',
		harmful: true,
		duration: 3,
		grounded: true,
		silence: (ability) => ability.id === 'recall',
		onRemove(world, held, { source }, expired) {
			const winder = world.get(source)
			if (!expired || !held.alive || !winder?.alive || edgeDistance(winder, held) > DRAGS_WITHIN) return
			const ability = world.registry.ability('rc.chain')
			landEffects(
				{ world, caster: winder, ability, level: 1, target: held, point: { ...held.pos } },
				[{ type: 'pull', seconds: 0.35 }],
				'rc.chain.drags'
			)
		}
	},
	{ id: 'rc.lanternlit', name: 'Drowned Lantern', description: 'Your candles see farther', dispellable: false },
	{ id: 'rc.threaded', name: 'Mercy Needle', description: 'Mended by a thread', duration: 0.7, stacking: 'refresh' },
	{ id: 'rc.threaded.spent', name: 'Needle threaded', description: 'The next thread is ready when this ends', duration: 3, dispellable: false },
	{ id: 'rc.herded', name: 'Horn of the Herd', description: 'Much faster', duration: 3, percent: { moveSpeed: 0.35 } },
	{
		id: 'rc.ramming',
		name: 'Horn of the Herd',
		description: 'The next attack rams: hard, and it slows',
		duration: 5,
		passive: [
			{
				type: 'onHit',
				whileBuff: 'rc.ramming',
				consumes: true,
				effects: [
					{ type: 'damage', amount: 40, scaling: { level: 5 }, damageType: 'magic' },
					{ type: 'buff', buff: 'rc.rammed' }
				]
			}
		]
	},
	{ id: 'rc.rammed', name: 'Rammed', description: 'Slowed', harmful: true, duration: 1.5, stacking: 'refresh', percent: { moveSpeed: -0.3 } },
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
/** The ability of a hero's that hurt somebody last, asked as what it sets off goes off */
const lastHit = defineComponent<{ ability: string }>({ id: 'rc.lastHit' })
export const itemComponents = [hurtBy, stopping, lastHit]
/** A hard blow of a Kingsplitter goes on so far, so wide to either side, and this much of it */
export const SPLITS = { length: 3.4, width: 0.8, part: 0.5 } as const
/** How far a Gravebell is heard, and from how far a chain still drags */
export const TOLLS = 5
const DRAGS_WITHIN = 7
/** How far a thread goes, and how much of the help goes along it */
export const THREAD = { reach: 7, part: 0.5 } as const
const BITES = { below: 0.5, more: 0.2 } as const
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

/** Help of who carries a needle: a thread of it goes on to whoever else near is worst off, who may be the one that helped */
function threads(world: World, source: Entity | undefined, target: Entity, much: number): void {
	if (!source?.alive || source === target || much < 1 || !source.has(heroState) || !target.has(heroState)) return
	if (!world.areAllies(source.owner, target.owner) || !carries(source, 'rc.mercyneedle') || hasBuff(source, 'rc.threaded.spent')) return
	const share = (one: Entity) => one.health / one.maxHealth
	const [other] = heroesNear(world, target, THREAD.reach, 'allies')
		.filter((one) => one.health < one.maxHealth)
		.sort((a, b) => share(a) - share(b) || a.id - b.id)
	if (!other) return
	// (first, for what the thread mends is help as well)
	applyBuff(world, source, 'rc.threaded.spent', undefined, source)
	applyBuff(world, other, 'rc.threaded', undefined, target)
	world.heal(other, much * THREAD.part, source)
}

export const itemListeners = [
	defineListener({ event: healed, id: 'rc.needle.heals', run: (world, { target, source, amount }) => threads(world, source, target, amount) }),
	defineListener({
		event: buffApplied,
		id: 'rc.needle.shields',
		run(world, { target, buff, source }) {
			if (source && source !== target && world.registry.buff(buff).shield !== undefined)
				threads(world, source, target, target.buffs.find(({ id }) => id === buff)?.shield ?? 0)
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
		// (a saw in a mender's hand takes half as deep, and the oil bites who is nearly down)
		hook: 'beforeDamage',
		id: 'rc.trades',
		run(world, event) {
			const { source, target } = event
			if (event.cancelled || !source) return
			if (event.ability === 'rc.sawing') event.amount *= shareFor(source.def.id, 'attack')
			if (!source.buffs.length || !target.has(heroState) || target.health >= target.maxHealth * BITES.below || !hasBuff(source, 'rc.whetted')) return
			event.amount *= 1 + BITES.more
			applyBuff(world, target, 'rc.bitten', undefined, source)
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
			if (!target.alive || !carries(target, 'rc.gravebell') || hasBuff(target, 'rc.tolled.spent')) return
			applyBuff(world, target, 'rc.tolled.spent', undefined, target)
			landEffects({ world, caster: target, ability: world.registry.ability('rc.tolling'), level: 1, point: { ...target.pos } }, [
				{ type: 'buff', buff: 'rc.tolled', radius: TOLLS, affects: 'enemies' }
			])
		}
	}),
	defineHook({
		// (before what it sets off is asked)
		hook: 'afterDamage',
		id: 'rc.lastHit',
		priority: -10,
		run(_world, { source, ability }) {
			if (!ability || !source?.has(heroState)) return
			const last = source.get(lastHit)
			if (last) last.ability = ability
			else source.set(lastHit, { ability })
		}
	}),
	defineHook({
		hook: 'afterDamage',
		id: 'rc.strikes',
		run(world, { target, source, attack, crit, dealt }) {
			if (!attack || !crit || !source?.has(heroState) || !target.isUnit || !carries(source, 'rc.kingsplitter')) return
			const [dx, dz] = [target.pos.x - source.pos.x, target.pos.z - source.pos.z]
			const far = exactMath.hypot(dx, dz) || 1
			const point = { x: target.pos.x + (dx / far) * SPLITS.length, z: target.pos.z + (dz / far) * SPLITS.length }
			landEffects(
				{ world, caster: source, ability: world.registry.ability('rc.splitting'), level: 1, origin: target, target, point, damage: dealt },
				[
					{
						type: 'damage',
						amount: 0,
						byDamage: SPLITS.part,
						damageType: 'physical',
						shape: 'line',
						length: SPLITS.length,
						width: SPLITS.width,
						affects: 'enemies',
						kinds: ['unit']
					}
				]
			)
		}
	}),
	defineHook({
		hook: 'afterDeath',
		id: 'rc.nightfalls',
		run(_world, { entity, killer }) {
			if (!killer?.alive || !entity.has(heroState)) return
			for (const slot of killer.get(inventorySlots) ?? []) if (slot?.item === 'rc.nightglass' && slot.state) slot.state.cooldown = 0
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
