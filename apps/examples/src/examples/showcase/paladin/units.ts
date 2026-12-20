import { defineIds, type UnitTypeDef } from '@v12-engine/engine'

/** The Paladin fight's unit types: the boss, and the four of the party that hunts him */
export const PALADIN_UNIT = defineIds(
	'showcasePaladin',
	'showcaseVanguard',
	'showcaseRanger',
	'showcaseSorceress',
	'showcasePriestess',
	'showcaseShieldGuard',
	'showcaseFury'
)

/** The boss's abilities: his passives, then what his brain casts, in the order of his card */
export const PALADIN_ABILITY = defineIds(
	'paladinShieldWall',
	'paladinOath',
	'paladinGuardian',
	'paladinShieldCharge',
	'paladinJudgementLeap',
	'paladinShieldToss',
	'paladinBladeStorm',
	'paladinConsecration',
	'paladinBattleCry'
)

/** The party's abilities, two each */
export const PARTY_ABILITY = defineIds(
	'vanguardCleave',
	'vanguardChallenge',
	'rangerPowerShot',
	'rangerTumble',
	'sorceressFireball',
	'sorceressFireWall',
	'priestessMend',
	'priestessBarrier',
	'swordsmanShieldUp',
	'swordsmanShieldBash',
	'swordsmanHoldTheLine',
	'swordsmanBloodlust',
	'swordsmanLunge',
	'swordsmanWhirlwind',
	'swordsmanStance'
)

/**
 * Sir Aldric, the Oathbound: a knight of sword and shield who fights up close. He blocks what comes at his front
 * (Shield Wall), turns each block into Zeal for a cleave (Oath of Vengeance), and once, falls and rises again
 * (Guardian Protector). His brain (`./brain.ts`) faces who he fights and gives ground shield up when surrounded
 */
export const paladin: UnitTypeDef = {
	id: PALADIN_UNIT.showcasePaladin,
	name: 'Sir Aldric, the Oathbound',
	kind: 'unit',
	radius: 1,
	stats: { health: 9000, healthRegen: 3, attackDamage: 95, attackSpeed: 0.8, attackRange: 0.9, armor: 40, magicResist: 30, moveSpeed: 4.1 },
	sight: 16,
	turnRate: 9,
	attacks: [{ damageType: 'physical', damagePoint: 0.45, acquisitionRange: 10 }],
	abilities: Object.values(PALADIN_ABILITY)
}

/** The party's front: a knight of the great sword who holds the boss's eye */
export const vanguard: UnitTypeDef = {
	id: PALADIN_UNIT.showcaseVanguard,
	name: 'Vanguard',
	kind: 'unit',
	radius: 0.62,
	stats: { health: 2600, healthRegen: 2, attackDamage: 70, attackSpeed: 0.75, attackRange: 0.9, armor: 35, magicResist: 20, moveSpeed: 4.2 },
	sight: 14,
	turnRate: 10,
	attacks: [{ damageType: 'physical', damagePoint: 0.5, acquisitionRange: 10 }],
	abilities: [PARTY_ABILITY.vanguardCleave, PARTY_ABILITY.vanguardChallenge]
}

/** The party's archer: quick on her feet, deadly from afar */
export const ranger: UnitTypeDef = {
	id: PALADIN_UNIT.showcaseRanger,
	name: 'Ranger',
	kind: 'unit',
	radius: 0.58,
	stats: { health: 1400, healthRegen: 1, attackDamage: 62, attackSpeed: 0.9, attackRange: 9, armor: 15, magicResist: 15, moveSpeed: 4.6 },
	sight: 15,
	turnRate: 12,
	attacks: [{ damageType: 'physical', damagePoint: 0.55, acquisitionRange: 12, projectileSpeed: 26 }],
	abilities: [PARTY_ABILITY.rangerPowerShot, PARTY_ABILITY.rangerTumble]
}

/** The party's fire: burns what she hits and the ground under it */
export const sorceress: UnitTypeDef = {
	id: PALADIN_UNIT.showcaseSorceress,
	name: 'Sorceress',
	kind: 'unit',
	radius: 0.58,
	stats: {
		health: 1200,
		mana: 600,
		manaRegen: 9,
		attackDamage: 48,
		attackSpeed: 0.8,
		attackRange: 7,
		armor: 10,
		magicResist: 25,
		moveSpeed: 4.3
	},
	sight: 15,
	turnRate: 12,
	attacks: [{ damageType: 'magic', damagePoint: 0.5, acquisitionRange: 10, projectileSpeed: 15 }],
	abilities: [PARTY_ABILITY.sorceressFireball, PARTY_ABILITY.sorceressFireWall]
}

/** The party's healer: mends the hurt and shields who the boss goes for */
export const priestess: UnitTypeDef = {
	id: PALADIN_UNIT.showcasePriestess,
	name: 'Priestess',
	kind: 'unit',
	radius: 0.58,
	stats: {
		health: 1500,
		mana: 800,
		manaRegen: 12,
		attackDamage: 32,
		attackSpeed: 0.8,
		attackRange: 6,
		armor: 20,
		magicResist: 30,
		moveSpeed: 4.3
	},
	sight: 15,
	turnRate: 12,
	attacks: [{ damageType: 'magic', damagePoint: 0.5, acquisitionRange: 9, projectileSpeed: 16 }],
	abilities: [PARTY_ABILITY.priestessMend, PARTY_ABILITY.priestessBarrier]
}

/**
 * The swordsman in his defensive stance: shield up, slow, hard to hurt. He keeps facing his foe whichever way he
 * walks (`./feats.ts`), blocks much of what comes at his front, bashes and holds the line. His stance is a form of his
 * (`morph`): this type and `fury` are the one swordsman, each with its own stats, abilities and look
 */
export const shieldGuard: UnitTypeDef = {
	id: PALADIN_UNIT.showcaseShieldGuard,
	name: 'Swordsman (Defensive)',
	kind: 'unit',
	radius: 0.62,
	stats: { health: 2200, healthRegen: 3, attackDamage: 40, attackSpeed: 0.7, attackRange: 0.9, armor: 70, magicResist: 45, moveSpeed: 3.3 },
	sight: 14,
	turnRate: 10,
	attacks: [{ damageType: 'physical', damagePoint: 0.45, acquisitionRange: 9 }],
	abilities: [PARTY_ABILITY.swordsmanShieldUp, PARTY_ABILITY.swordsmanShieldBash, PARTY_ABILITY.swordsmanHoldTheLine, PARTY_ABILITY.swordsmanStance]
}

/** The swordsman in his aggressive stance: shield down, quick, hitting hard and healing by it */
export const fury: UnitTypeDef = {
	...shieldGuard,
	id: PALADIN_UNIT.showcaseFury,
	name: 'Swordsman (Aggressive)',
	stats: { health: 2200, healthRegen: 1, attackDamage: 88, attackSpeed: 1.15, attackRange: 0.9, armor: 20, magicResist: 15, moveSpeed: 4.7 },
	tags: ['aggressive'],
	// the stance he changes with is the defensive one's, kept as he turns (it made the form): cast again, he is back
	abilities: [PARTY_ABILITY.swordsmanBloodlust, PARTY_ABILITY.swordsmanLunge, PARTY_ABILITY.swordsmanWhirlwind]
}

/** The swordsman's two stances, by the type of each */
export const STANCE = { defensive: PALADIN_UNIT.showcaseShieldGuard, aggressive: PALADIN_UNIT.showcaseFury } as const

/** The party, front to back: the swordsman starts shield up */
export const PARTY = [shieldGuard, vanguard, ranger, sorceress, priestess] as const

export const paladinUnits: UnitTypeDef[] = [paladin, vanguard, ranger, sorceress, priestess, shieldGuard, fury]
