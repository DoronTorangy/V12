import {
	type AbilityDef,
	applyBuff,
	type BuffDef,
	canPlaceStructure,
	defineEffect,
	defineComponent,
	defineEvent,
	defineListener,
	entityDied,
	defineHook,
	type EffectType,
	type Entity,
	hasBuff,
	type Scaled,
	underConstruction,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { MSG, UNIT } from '../../ids'
import { arm } from '../systems/arming'
import { FIRE, ignite } from '../systems/fire'

/*
 * The heroes of Book I and what they can do (`campaign.md` Part 4, "Heroes of Book I"): Edrin the Surgeon, who never
 * attacks; Anneth the Tidecaller, who reads and moves the sea; Tomas the Captain; Sera the Engineer, who builds the
 * dyke. Each learns Q, W and E a level at a time and R at level 6. What the engine's effects do not do is an effect of
 * the game's own (`effects`); what the sea does is the tide's (`systems/tide.ts`), asked by an event (`tideAsked`)
 */

// the game's own effects, each with the fields it reads (`EffectTypes`)
declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.dressing': object
		'warden.triage': object
		'warden.tide': { how: string }
		'warden.rally': object
		'warden.raiseDyke': object
		'warden.works': object
		'warden.torch': object
		'warden.noQuarter': object
	}
}

/** Until when No Quarter runs, in the world's seconds: the Ledger does not count while it does (`systems/ledger.ts`) */
export const noQuarterUntil = defineComponent<number>({ id: 'warden.noQuarterUntil', default: () => 0 })
/** How long No Quarter runs */
const NO_QUARTER = 15

/** A number a level (`Scaled`): the level's, or the last for a level past the list */
const atLevel = (amount: Scaled | undefined, level: number): number =>
	Array.isArray(amount) ? amount[Math.min(level, amount.length) - 1] : (amount ?? 0)

/**
 * Something done to the sea, which the tide does (`systems/tide.ts`): Read the Tide's look ahead, Ebb's drained
 * stretch, Flood-Call's early tide, the Pump's ring, Survey's next land. Said by the ability's effect, heard by the tide
 */
export const tideAsked = defineEvent<{
	how: 'read' | 'ebb' | 'flood' | 'pump' | 'survey'
	caster: number
	player: number
	x: number
	z: number
	radius: number
	seconds: number
}>({ id: 'warden.tideAsked' })

/** Edrin treated someone: a friend, a stranger or an enemy. The Ledger counts the enemies (`systems/ledger.ts`) */
export const treated = defineEvent<{ healer: number; patient: number; hostile: boolean }>({ id: 'warden.treated' })

/** An ally's death written by The Ledger, while Edrin holds it open: the Hearth's warmth (`systems/ledger.ts`) */
export const ledgerNamed = defineEvent<{ edrin: number; dead: number }>({ id: 'warden.ledgerNamed' })

// ---- the heroes

const hero = (def: Omit<UnitTypeDef, 'kind' | 'inventory' | 'level'>): UnitTypeDef => ({ kind: 'unit', inventory: 2, level: 1, ...def })

/** Edrin Vale, the physician: no attack, and he never gains one. Heals, triages, and makes a ring nobody fights in */
export const edrin = hero({
	id: UNIT.edrin,
	name: 'Edrin Vale',
	radius: 0.45,
	stats: { health: 320, healthRegen: 0.5, mana: 180, manaRegen: 1.2, armor: 5, moveSpeed: 3.8 },
	sight: 12,
	hero: {
		growth: { stats: { health: 35, mana: 25 } },
		// what he is good at (the engine's callings): he heals, and nothing else; he never fights
		callings: { keeper: 3 },
		learns: ['fieldDressing', 'triage', 'noHarm', 'theLedger'],
		maxLevel: 10
	},
	// looks close at a thing: what there is to find (`systems/leads.ts`, II.2); writes a name of the dead (II.8)
	abilities: ['inspect', 'nameTheDead'],
	hotkey: 'E'
})

/** Anneth Vale, the Tidecaller: reads the Ebb, hides in sea-fog, drains a stretch, calls the flood */
export const anneth = hero({
	id: UNIT.anneth,
	name: 'Anneth Vale',
	radius: 0.45,
	stats: { health: 280, healthRegen: 0.5, mana: 220, manaRegen: 1.4, attackDamage: 8, attackSpeed: 1.6, attackRange: 5, armor: 3, moveSpeed: 3.8 },
	sight: 13,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 6, projectileSpeed: 18 }],
	hero: {
		growth: { stats: { health: 30, mana: 30, attackDamage: 1 } },
		// the tide is her weapon: Flood-Call strands and drowns, her spells cover ground
		callings: { binder: 2, arcanist: 1 },
		learns: ['readTide', 'seaFog', 'ebb', 'floodCall'],
		maxLevel: 10
	},
	abilities: ['inspect'],
	hotkey: 'A'
})

/** Tomas Reyne, the first ship's mate: arms the Kinsmen, holds the line, charges through it */
export const tomas = hero({
	id: UNIT.tomas,
	name: 'Tomas Reyne',
	radius: 0.5,
	stats: {
		health: 420,
		healthRegen: 0.8,
		mana: 140,
		manaRegen: 0.9,
		attackDamage: 18,
		attackSpeed: 1.2,
		attackRange: 0.6,
		armor: 18,
		moveSpeed: 3.8
	},
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }],
	hero: {
		growth: { stats: { health: 45, mana: 15, attackDamage: 2, armor: 2 } },
		// in front with the Kinsmen: the charge and the armour, the knock-down of his charge
		callings: { vanguard: 3, keeper: 1, binder: 1 },
		learns: ['rally', 'shieldwall', 'holdTheLine', 'boardingCharge'],
		maxLevel: 10
	},
	hotkey: 'T'
})

/** Sera Marchant, the engineer: raises the dyke, pumps, surveys, and makes the works go faster */
export const sera = hero({
	id: UNIT.sera,
	name: 'Sera Marchant',
	radius: 0.45,
	stats: { health: 340, healthRegen: 0.6, mana: 160, manaRegen: 1, attackDamage: 10, attackSpeed: 1.3, attackRange: 0.5, armor: 8, moveSpeed: 3.8 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 6 }],
	harvester: { capacity: 5, gatherTime: 2.5 },
	builds: [UNIT.dyke, UNIT.sluice, UNIT.pump, UNIT.poleBridge, UNIT.house, UNIT.granary, UNIT.watchPost],
	hero: { growth: { stats: { health: 35, mana: 20, attackDamage: 1 } }, learns: ['raiseDyke', 'pump', 'survey', 'theWorks'], maxLevel: 10 },
	// she knows the sluices' wheels: one shut at once (I.6)
	abilities: ['shutSluiceAtOnce'],
	hotkey: 'S'
})

/** Halvan Brae, the elder of the first ship, seventy, with the Hearth-pot in his hands: not a fighter, not to be lost */
export const halvan: UnitTypeDef = {
	id: UNIT.halvan,
	name: 'Halvan Brae',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 120, moveSpeed: 2.8 },
	sight: 9,
	inventory: 1
}

/**
 * Caddoc Fen, the captain (Book II from II.3; `campaign.md` 2.11): a man from Vellmark in a long coat over mail, who
 * lost everyone there. Discipline (his own stand: armour, no breaking), Torch (a building fired fast), Thornwald Line (a
 * wall of men), and No Quarter: his side's blows doubled while it runs, and the Ledger does not count them, which the
 * ability says to the player: it tells what Caddoc is
 */
export const caddoc = hero({
	id: UNIT.caddoc,
	name: 'Caddoc Fen',
	radius: 0.5,
	stats: {
		health: 460,
		healthRegen: 0.8,
		mana: 160,
		manaRegen: 0.9,
		attackDamage: 20,
		attackSpeed: 1.15,
		attackRange: 0.6,
		armor: 20,
		moveSpeed: 3.8
	},
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }],
	hero: {
		growth: { stats: { health: 48, mana: 15, attackDamage: 2.4, armor: 2 } },
		// the Watch's captain: the line in front, and No Quarter
		callings: { vanguard: 3, reaver: 1 },
		learns: ['discipline', 'torch', 'thornwaldLine', 'noQuarter'],
		maxLevel: 10
	},
	// the kraal burned on the chase (`systems/chase.ts`, II.9): a stain on the Watch
	abilities: ['burnKraal'],
	hotkey: 'C'
})

export const heroes = [edrin, anneth, tomas, sera, halvan, caddoc]

// ---- the buffs

export const buffs: BuffDef[] = [
	{
		id: 'fieldDressing',
		name: 'Field Dressing',
		description: 'Being healed; more while standing still',
		duration: 6,
		onTick: { every: 1, run: dressingTick }
	},
	{ id: 'noHarm', name: 'No Harm', description: 'Cannot attack or be attacked', duration: 5 },
	{ id: 'theLedger', name: 'The Ledger', description: 'Every ally’s death in sight is named: the Hearth warms, allies near it heal', duration: 20 },
	{ id: 'seaFog', name: 'Sea-Fog', description: 'Hidden in a drifting fog', duration: 12, invisible: true },
	{ id: 'shieldwall', name: 'Shieldward', description: 'Shoulder to shoulder: +12 armour', duration: 15, stats: { armor: 12 } },
	{
		id: 'holdTheLine',
		name: 'Hold the Line',
		description: 'Will not break: +15% attack, +4 armour',
		duration: 20,
		stats: { armor: 4 },
		percent: { attackDamage: 0.15 }
	},
	{ id: 'knockedDown', name: 'Knocked down', description: 'On the ground', harmful: true, duration: 3, stun: true, down: true },
	{ id: 'charging', name: 'Charging', description: 'Through the line' },
	{ id: 'theWorks', name: 'The Works', description: 'Building faster', duration: 20 },
	// Caddoc's
	{ id: 'discipline', name: 'Discipline', description: 'Near the captain: will not break, +6 armour', stats: { armor: 6 } },
	{
		id: 'thornwaldLine',
		name: 'Thornwald Line',
		description: 'A wall of men: +20 armour, slower',
		duration: 15,
		stats: { armor: 20 },
		percent: { moveSpeed: -0.4 }
	},
	{ id: 'noQuarter', name: 'No Quarter', description: 'Blows doubled; the Ledger is not counting', duration: 15, percent: { attackDamage: 1 } }
]

/** How much Field Dressing heals over its six seconds, by level */
const DRESSING: Scaled = [120, 200, 280]

/** A second of Field Dressing: a sixth of it, half again for one standing still */
function dressingTick(world: World, carrier: Entity, instance: { level: number; source: number }): void {
	const still = Math.hypot(carrier.pos.x - carrier.prevPos.x, carrier.pos.z - carrier.prevPos.z) < 0.01
	world.heal(carrier, (atLevel(DRESSING, instance.level) / 6) * (still ? 1.5 : 1), world.get(instance.source))
}

// ---- the effects of the game's own

/** Whether a unit is hostile to a player: an enemy's, or nobody's who is not theirs */
const hostileTo = (world: World, player: number, entity: Entity) => entity.owner !== player && !world.areAllies(player, entity.owner)

export const effects: EffectType[] = [
	/** Field Dressing: the healing over time on anyone, friend or foe; a foe treated is said (`treated`) */
	defineEffect({ type: 'warden.dressing', run: ({ world, caster, target, level }) => {
		if (!target?.alive || target.def.kind !== 'unit') return
		applyBuff(world, target, 'fieldDressing', undefined, caster, level, 'fieldDressing')
		world.events.emit(treated, { healer: caster.id, patient: target.id, hostile: hostileTo(world, caster.owner, target) })
	} }),
	/** Triage: the three most hurt of his side near him healed at once, the worst most */
	defineEffect({ type: 'warden.triage', run: ({ world, caster, level }) => {
		const near = world.spatial
			.query(caster.pos.x, caster.pos.z, 8, [])
			.filter((each) => each.alive && each.def.kind === 'unit' && each.health < each.maxHealth && !hostileTo(world, caster.owner, each))
			.sort((a, b) => a.health / a.maxHealth - b.health / b.maxHealth || a.id - b.id)
			.slice(0, 3)
		const amounts = [
			[90, 60, 40],
			[140, 95, 60],
			[200, 130, 85]
		][Math.min(level, 3) - 1]
		near.forEach((each, i) => world.heal(each, amounts[i], caster))
	} }),
	/** What the sea does, asked of the tide: where it is cast, how far, how long */
	defineEffect({ type: 'warden.tide', run: ({ world, caster, point, level }, effect) => {
			const how = effect.how as 'read' | 'ebb' | 'flood' | 'pump' | 'survey'
			const at = how === 'pump' || how === 'survey' ? caster.pos : point
			const radius = { read: 30, ebb: [3, 4, 5][level - 1], flood: 6, pump: [3, 4, 5][level - 1], survey: 40 }[how] ?? 4
			const seconds = { read: 30, ebb: 10, flood: 20, pump: 20, survey: 12 }[how] ?? 10
			world.events.emit(tideAsked, { how, caster: caster.id, player: caster.owner, x: at.x, z: at.z, radius, seconds })
		}, fields: ['how'] }),
	/** Rally: every Kinsman of his side in his sight arms at once (`systems/arming.ts` keeps what each was) */
	defineEffect({ type: 'warden.rally', run: ({ world, caster }) => {
		for (const each of world.spatial.query(caster.pos.x, caster.pos.z, caster.def.sight, [])) if (each.owner === caster.owner) arm(world, each)
	} }),
	/** Raise the Dyke: a finished dyke segment on the cell aimed at, where one may stand */
	defineEffect({ type: 'warden.raiseDyke', run: ({ world, caster, point }) => {
		const x = Math.floor(point.x) + 0.5
		const z = Math.floor(point.z) + 0.5
		const def = world.registry.unit(UNIT.dyke)
		if (!canPlaceStructure(world, def, { x, z }, caster.owner)) return
		world.spawn(UNIT.dyke, caster.owner, { x, z })
	} }),
	/** Torch: the building fired at its fiercest at once (`systems/fire.ts`) */
	defineEffect({ type: 'warden.torch', run: ({ world, target }) => {
		if (target) ignite(world, target, FIRE.most)
	} }),
	/** No Quarter: the Ledger stops counting for as long as it runs, and the player is told so (`systems/ledger.ts`) */
	defineEffect({ type: 'warden.noQuarter', run: ({ world, caster }) => {
		world.setState(noQuarterUntil, world.time + NO_QUARTER)
		world.hint(caster.owner, MSG['b2.noQuarter'], { seconds: 6 })
	} }),
	/** The Works: every structure of her side going up in her sight gets half of what it has left, at once */
	defineEffect({ type: 'warden.works', run: ({ world, caster }) => {
		for (const each of world.spatial.queryStatic(caster.pos.x, caster.pos.z, caster.def.sight, [])) {
			const site = each.alive && each.owner === caster.owner ? underConstruction(each) : undefined
			if (site) site.progress = Math.min(0.999, site.progress + (1 - site.progress) / 2)
		}
	} })
]

/** No Harm: nothing in its ring can attack, or be attacked */
export const noHarmHook = defineHook({
	hook: 'canAttack',
	id: 'warden.noHarm',
	run(_world, event) {
		if (!event.cancelled && (hasBuff(event.attacker, 'noHarm') || hasBuff(event.target, 'noHarm'))) event.cancelled = true
	}
})

// ---- the abilities

export const abilities: AbilityDef[] = [
	// Edrin
	{
		id: 'fieldDressing',
		name: 'Field Dressing',
		description: 'Heals a unit over 6 seconds, more if it stands still: 120, 200 or 280. Friend or foe',
		hotkey: 'Q',
		target: 'unit',
		targets: { allies: true, enemies: true, self: true },
		manaCost: 40,
		cooldown: 5,
		range: 4,
		castTime: 0.4,
		effects: [{ type: 'warden.dressing' }]
	},
	{
		id: 'triage',
		name: 'Triage',
		description: 'The three most hurt nearby healed at once, the worst most',
		hotkey: 'W',
		target: 'none',
		manaCost: 70,
		cooldown: 14,
		effects: [{ type: 'warden.triage' }]
	},
	{
		id: 'noHarm',
		name: 'No Harm',
		description: 'Nothing in a ring round Edrin can attack or be attacked, for 5 seconds',
		hotkey: 'E',
		target: 'none',
		manaCost: 90,
		cooldown: [30, 25, 20],
		effects: [{ type: 'buff', buff: 'noHarm', radius: [4, 5, 6], affects: 'all', duration: 5 }]
	},
	{
		id: 'theLedger',
		name: 'The Ledger',
		description: 'For 20 seconds every ally’s death in sight is named: the Hearth’s warmth grows, and allies near heal',
		hotkey: 'R',
		target: 'none',
		ultimate: true,
		maxLevel: 1,
		manaCost: 120,
		cooldown: 120,
		effects: [{ type: 'buff', buff: 'theLedger', on: 'caster', duration: 20 }]
	},
	// Anneth
	{
		id: 'readTide',
		name: 'Read the Tide',
		description: 'Shows where the water will stand in 30 seconds',
		hotkey: 'Q',
		target: 'none',
		manaCost: 30,
		cooldown: 20,
		effects: [{ type: 'warden.tide', how: 'read' }]
	},
	{
		id: 'seaFog',
		name: 'Sea-Fog',
		description: 'Hides a group in a fog that drifts, for 12 seconds',
		hotkey: 'W',
		target: 'point',
		manaCost: 70,
		cooldown: 25,
		range: 10,
		effects: [{ type: 'buff', buff: 'seaFog', radius: [4, 5, 6], affects: 'allies', duration: 12 }]
	},
	{
		id: 'ebb',
		name: 'Ebb',
		description: 'A shallow stretch drains for 10 seconds: a crossing',
		hotkey: 'E',
		target: 'point',
		manaCost: 80,
		cooldown: 40,
		range: 12,
		effects: [{ type: 'warden.tide', how: 'ebb' }]
	},
	{
		id: 'floodCall',
		name: 'Flood-Call',
		description: 'The tide comes in early over a stretch: units on it drown or are stranded',
		hotkey: 'R',
		target: 'point',
		ultimate: true,
		maxLevel: 1,
		manaCost: 150,
		cooldown: 120,
		range: 14,
		effects: [{ type: 'warden.tide', how: 'flood' }]
	},
	// Tomas
	{
		id: 'rally',
		name: 'Rally',
		description: 'Kinsmen in sight arm at once',
		hotkey: 'Q',
		target: 'none',
		manaCost: 50,
		cooldown: 30,
		effects: [{ type: 'warden.rally' }]
	},
	{
		id: 'shieldwall',
		name: 'Shieldward',
		description: 'Nearby allies stand shoulder to shoulder: +12 armour for 15 seconds',
		hotkey: 'W',
		target: 'none',
		manaCost: 60,
		cooldown: 25,
		effects: [{ type: 'buff', buff: 'shieldwall', radius: 7, affects: 'allies', duration: 15 }]
	},
	{
		id: 'holdTheLine',
		name: 'Hold the Line',
		description: 'Allies near will not break: they hit harder and stand firmer for 20 seconds',
		hotkey: 'E',
		target: 'none',
		manaCost: 70,
		cooldown: 40,
		effects: [{ type: 'buff', buff: 'holdTheLine', radius: 9, affects: 'allies', duration: 20 }]
	},
	{
		id: 'boardingCharge',
		name: 'Boarding Charge',
		description: 'A charge through a line, knocking down whoever stands where it ends',
		hotkey: 'R',
		target: 'point',
		ultimate: true,
		maxLevel: 1,
		manaCost: 100,
		cooldown: 60,
		range: 10,
		effects: [
			{
				type: 'dash',
				distance: 10,
				speed: 16,
				buff: 'charging',
				effects: [
					// down where it ends: to be held, or finished (`systems/downed.ts`)
					{ type: 'buff', buff: 'downed', radius: 2.5, affects: 'enemies', duration: 12 },
					{ type: 'damage', amount: 30, radius: 2.5 }
				]
			}
		]
	},
	// Sera
	{
		id: 'raiseDyke',
		name: 'Raise the Dyke',
		description: 'A dyke segment in 3 seconds, where she points',
		hotkey: 'Q',
		target: 'point',
		manaCost: 25,
		cooldown: [6, 4, 2],
		range: 5,
		castTime: 3,
		effects: [{ type: 'warden.raiseDyke' }]
	},
	{
		id: 'pump',
		name: 'Pump',
		description: 'Drains the ring of cells round her for 20 seconds',
		hotkey: 'W',
		target: 'none',
		manaCost: 60,
		cooldown: 30,
		effects: [{ type: 'warden.tide', how: 'pump' }]
	},
	{
		id: 'survey',
		name: 'Survey',
		description: 'Shows where the Reclaimed will rise next',
		hotkey: 'E',
		target: 'none',
		manaCost: 40,
		cooldown: 45,
		effects: [{ type: 'warden.tide', how: 'survey' }]
	},
	{
		id: 'theWorks',
		name: 'The Works',
		description: 'Every build in sight is half done of what it has left, at once',
		hotkey: 'R',
		target: 'none',
		ultimate: true,
		maxLevel: 1,
		manaCost: 120,
		cooldown: 90,
		effects: [{ type: 'warden.works' }]
	},
	// Caddoc
	{
		id: 'discipline',
		name: 'Discipline',
		description: 'His own stand round him: allies near Caddoc will not break, and wear +6 armour',
		target: 'passive',
		effects: [{ type: 'aura', buff: 'discipline', radius: 9, affects: 'allies' }]
	},
	{
		id: 'torch',
		name: 'Torch',
		description: 'A building fired fast: it burns at once, fiercely',
		hotkey: 'W',
		target: 'unit',
		targets: { enemies: true, kinds: ['building'] },
		manaCost: 50,
		cooldown: 12,
		range: 3,
		castTime: 0.8,
		effects: [{ type: 'warden.torch' }, { type: 'damage', amount: [60, 90, 120], damageType: 'magic' }]
	},
	{
		id: 'thornwaldLine',
		name: 'Thornwald Line',
		description: 'A wall of men: allies near him close up, +20 armour and slower, for 15 seconds',
		hotkey: 'E',
		target: 'none',
		manaCost: 70,
		cooldown: 35,
		effects: [{ type: 'buff', buff: 'thornwaldLine', radius: 6, affects: 'allies', duration: 15 }]
	},
	{
		id: 'noQuarter',
		name: 'No Quarter',
		description: 'His side’s blows doubled for 15 seconds; while it runs, Edrin’s Ledger does not count',
		hotkey: 'R',
		target: 'none',
		ultimate: true,
		maxLevel: 1,
		manaCost: 120,
		cooldown: 90,
		effects: [{ type: 'buff', buff: 'noQuarter', radius: 12, affects: 'allies', duration: 15 }, { type: 'warden.noQuarter' }]
	}
]

/** How much the allies near a death named by The Ledger heal */
const LEDGER_HEAL = 40

/**
 * The Ledger held open: an ally of Edrin's who dies in his sight is named (`ledgerNamed`: the Ledger counts it, the
 * Hearth warms), and the allies near where they fell heal
 */
export const ledgerWrites = defineListener({
	id: 'warden.ledgerWrites',
	event: entityDied,
	run(world, { entity }) {
		if (entity.def.kind !== 'unit') return
		for (const edrin of world.units.values()) {
			if (edrin.def.id !== UNIT.edrin) continue
			if (!edrin.alive || !hasBuff(edrin, 'theLedger') || hostileTo(world, edrin.owner, entity)) continue
			if (Math.hypot(edrin.pos.x - entity.pos.x, edrin.pos.z - entity.pos.z) > edrin.def.sight) continue
			world.events.emit(ledgerNamed, { edrin: edrin.id, dead: entity.id })
			for (const near of world.spatial.query(entity.pos.x, entity.pos.z, 6, []))
				if (near.alive && near.id !== entity.id && !hostileTo(world, edrin.owner, near)) world.heal(near, LEDGER_HEAL, edrin)
		}
	}
})
