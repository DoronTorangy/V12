import {
	type AbilityDef,
	type BuffDef,
	defineComponent,
	defineEffect,
	defineHook,
	defineListener,
	dist,
	type Entity,
	entityDied,
	fallenHeroes,
	formOf,
	type GamePack,
	heroState,
	leaveForm,
	takeForm,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * The trial hero: MOBA-style abilities written on the engine's ability API, one at a time, to measure what each takes.
 * A hero of its own, in no mission: `tests/trial.test.ts` seats it. Nothing here is the campaign's
 */

/** The Steam Golem: a hero of iron and steam, Tomas's numbers, who learns what is being tried */
export const trialSteam: UnitTypeDef = {
	id: UNIT.trialSteam,
	name: 'Steam Golem',
	kind: 'unit',
	radius: 0.6,
	inventory: 2,
	level: 1,
	stats: { health: 420, healthRegen: 0.8, mana: 200, manaRegen: 1, attackDamage: 18, attackSpeed: 1.2, attackRange: 0.6, armor: 18, moveSpeed: 3.6 },
	sight: 12,
	attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }],
	// The passive: the soul of an enemy hero fallen near it taken over (`possess`), kept in every form
	abilities: ['possess'],
	hero: {
		growth: { stats: { health: 45, mana: 20, attackDamage: 2, armor: 2 } },
		learns: ['chainfist', 'gloomSwarm', 'aspectOfTheLynx', 'crownfall'],
		maxLevel: 10,
		// as a lynx: Rend at Chainfist's level, Pounce at Gloom Swarm's, Swipe learned as a lynx; Crownfall and
		// the passive kept as they are, and the aspect (it made the form)
		forms: {
			trialLynx: { learns: ['rend', 'pounce', 'swipe'], levels: { rend: 'chainfist', pounce: 'gloomSwarm' }, keeps: ['crownfall', 'possess'] }
		}
	}
}

/**
 * Chainfist: the fist fired along a line; the first enemy it meets is dragged back to the golem in
 * 0.6 s, hurt as it arrives, and held while it is (`grabbed`); the fist comes back
 */
export const chainfist: AbilityDef = {
	id: 'chainfist',
	name: 'Chainfist',
	description: 'Fires the fist along a line: the first enemy it meets is dragged to the golem, held, and hurt as it arrives (70, 120, 170)',
	hotkey: 'Q',
	target: 'direction',
	range: 9,
	manaCost: 100,
	cooldown: [20, 18, 16],
	castTime: 0.25,
	effects: [
		{
			type: 'missile',
			speed: 28,
			distance: 9,
			radius: 0.7,
			pierce: false,
			returns: true,
			layers: ['ground']
		},
		{ type: 'pull', seconds: 0.6, when: 'hit' },
		{ type: 'damage', amount: [70, 120, 170], damageType: 'magic', when: 'arrived' },
		{ type: 'buff', buff: 'grabbed', when: 'hit' }
	]
}

/** Held by the fist while it is dragged in: nothing of its own, no blink, no item */
export const grabbed: BuffDef = { id: 'grabbed', name: 'Grabbed', description: 'Dragged in by the fist', harmful: true, duration: 0.6, stun: true }

/**
 * Gloom Swarm: four gloomlings for 8 s that walk with the golem, go for the nearest enemy, and for whoever hits
 * the golem first (the summon's default aggro)
 */
export const gloomSwarm: AbilityDef = {
	id: 'gloomSwarm',
	name: 'Gloom Swarm',
	description: 'Calls four gloomlings for 8 seconds: they follow the golem and go for whoever hits it',
	hotkey: 'W',
	target: 'none',
	manaCost: 90,
	cooldown: 16,
	castTime: 0.2,
	effects: [{ type: 'summon', unit: UNIT.trialGloomling, count: 4, lifetime: 8, spread: 1.5 }]
}

/** A gloomling: small, quick and weak, a bite each; it counts for nothing (no xp, no gold) */
export const trialGloomling: UnitTypeDef = {
	id: UNIT.trialGloomling,
	name: 'Gloomling',
	kind: 'unit',
	radius: 0.3,
	stats: { health: 60, attackDamage: 9, attackSpeed: 1.4, attackRange: 0.6, armor: 0, moveSpeed: 5 },
	sight: 7,
	attacks: [{ damagePoint: 0.25, acquisitionRange: 7 }],
	level: 1
}

/** Aspect of the Lynx: the golem is a lynx until it is cast again, and a golem again */
export const aspectOfTheLynx: AbilityDef = {
	id: 'aspectOfTheLynx',
	name: 'Aspect of the Lynx',
	description: 'Becomes a lynx, quick and close, with abilities of its own; cast again, a golem again',
	hotkey: 'R',
	target: 'none',
	cooldown: 3,
	effects: [{ type: 'morph', into: UNIT.trialLynx, toggle: true }]
}

/** The lynx: the golem's form (`trialSteam.hero.forms`), quicker and harder hitting, close up; its abilities cost no mana */
export const trialLynx: UnitTypeDef = {
	...trialSteam,
	id: UNIT.trialLynx,
	name: 'Lynx',
	stats: { ...trialSteam.stats, health: 480, attackDamage: 26, attackSpeed: 1.4, armor: 22, moveSpeed: 4.6 },
	attacks: [{ damagePoint: 0.25, acquisitionRange: 8 }],
	// what it learns is the golem's to say (`forms`)
	hero: { growth: { stats: { health: 50, mana: 20, attackDamage: 3, armor: 2 } }, learns: [], maxLevel: 10 }
}

/** The lynx's Q, Rend: a bite that hurts the more the less is left of what it bites */
export const rend: AbilityDef = {
	id: 'rend',
	name: 'Rend',
	description: 'Bites an enemy close by: 40, 70, 100, and a fifth of the health it has lost',
	hotkey: 'Q',
	target: 'unit',
	targets: { enemies: true },
	range: 1.5,
	cooldown: 5,
	castTime: 0.15,
	effects: [{ type: 'damage', amount: [40, 70, 100], damageType: 'physical', byMissingHealth: 0.2 }]
}

/** The lynx's W, Pounce: a leap of 4 cells, hurting what is around where it lands */
export const pounce: AbilityDef = {
	id: 'pounce',
	name: 'Pounce',
	description: 'Leaps 4 cells ahead and hurts what is around where it lands: 60, 100, 140',
	hotkey: 'W',
	target: 'direction',
	range: 4,
	cooldown: 5,
	effects: [
		{ type: 'dash', distance: 4, speed: 16, leap: 0.8 },
		{ type: 'damage', amount: [60, 100, 140], radius: 1.5, when: 'landed' }
	]
}

/** The lynx's E, Swipe: claws in a cone before it, three short slashes in a fan standing in for one */
export const swipe: AbilityDef = {
	id: 'swipe',
	name: 'Swipe',
	description: 'Claws at what is in front: 70, 130, 190 to each in a cone',
	hotkey: 'E',
	target: 'direction',
	range: 3,
	cooldown: 5,
	effects: [
		{
			type: 'missile',
			count: 3,
			spread: 0.9,
			speed: 24,
			distance: 3,
			radius: 0.6,
			pierce: true,
			effects: [{ type: 'damage', amount: [70, 130, 190] }]
		}
	]
}

/** Crownfall, the ultimate: a leap to a point within 7 cells, and a blow where it lands that hurts the more the less is left of each */
export const crownfall: AbilityDef = {
	id: 'crownfall',
	name: 'Crownfall',
	description: 'Leaps to a point within 7 cells and strikes all around where it lands: 120, 190, 260, and a fifth of the health each has lost',
	hotkey: 'R',
	target: 'point',
	range: 7,
	ultimate: true,
	manaCost: 100,
	cooldown: [100, 85, 70],
	effects: [
		{ type: 'dash', distance: 7, speed: 18, leap: 1.6 },
		{ type: 'damage', amount: [120, 190, 260], radius: 2.5, byMissingHealth: 0.2, when: 'landed' }
	]
}

/** The passive, Soulclaim: a click on the soul of an enemy hero fallen near the golem, and the golem is that hero for 10 s */
export const possess: AbilityDef = {
	id: 'possess',
	name: 'Soulclaim',
	description: 'Takes over the soul of an enemy hero fallen nearby: its form and its abilities for 10 seconds, or until the next kill',
	hotkey: 'D',
	target: 'unit',
	targets: { enemies: true, allies: true },
	range: 2,
	maxLevel: 1,
	effects: [{ type: 'warden.possess' }]
}

/** What an enemy hero leaves where it falls near the golem: a soul for 8 s that nothing hurts or bumps into, and only `possess` takes */
export const trialSoul: UnitTypeDef = {
	id: UNIT.trialSoul,
	name: 'Soul',
	kind: 'unit',
	radius: 0.4,
	// no speed: no agent, nothing bumps into it
	stats: { health: 1 },
	sight: 0,
	targetableBy: ['possess'],
	lifetime: 8,
	xp: 0
}

declare module '@v12-engine/engine' {
	interface EffectTypes {
		'warden.possess': object
	}
}

/** Whose soul it is: the fallen hero, and when it fell (`fallenHeroes`) */
export const soulOf = defineComponent<{ hero: number; at: number }>({ id: 'warden.soulOf' })

/** An ultimate (`AbilityDef.ultimate`): what the golem keeps of its own when it takes over another hero */
const ultimate = (world: World, ability: string) => world.registry.ability(ability).ultimate === true

/** The golem as itself, in a form or not */
const isGolem = (entity: Entity) => (formOf(entity)?.from ?? entity.def.id) === UNIT.trialSteam

/**
 * The passive's two halves and the soul's place: an enemy hero fallen within 8 cells of a golem leaves a soul (one,
 * however many golems), a possessed golem that kills is itself again, and `possess` alone takes a soul
 */
export const trialPack: GamePack = {
	id: 'warden.trial',
	components: [soulOf],
	effects: [
		defineEffect({ type: 'warden.possess', run: ({ world, caster, target }) => {
			const soul = target?.get(soulOf)
			const fallen = soul && fallenHeroes(world).find((each) => each.id === soul.hero && each.at === soul.at)
			if (!target || !fallen) return
			const own = world.registry.unit(formOf(caster)?.from ?? caster.def.id).hero?.learns ?? []
			// the fallen's abilities but its ultimate, at the levels it had them; the golem keeps its own ultimate (Crownfall)
			const learns = (world.registry.unit(fallen.type).hero?.learns ?? []).filter((id) => !ultimate(world, id))
			const keeps = own.filter((id) => ultimate(world, id))
			takeForm(world, caster, fallen.type, { learns, levels: fallen.levels, keeps, duration: 10, by: possess.id })
			world.kill(target, undefined, false, 'removed')
		} })
	],
	hooks: [
		defineHook({
			hook: 'canTarget',
			id: 'warden.soulsPossessed',
			run(_world, event) {
				// the soul's side is its `targetableBy`; this is `possess`'s: it takes souls only
				if (event.ability.id === possess.id && !event.target.has(soulOf)) event.cancel('cannotTargetThat')
			}
		})
	],
	listeners: [
		defineListener({
			id: 'warden.souls',
			event: entityDied,
			run(world, { entity, killer }) {
				if (killer && formOf(killer)?.by === possess.id) leaveForm(world, killer, 'kill')
				const fallen = fallenHeroes(world)
					.filter((each) => each.id === entity.id)
					.pop()
				if (!fallen) return
				const near = (golem: Entity) =>
					golem.alive && isGolem(golem) && world.areEnemies(golem.owner, fallen.owner) && dist(golem.pos, fallen.pos) <= 8
				if (![...world.index.with(heroState)].some(near)) return
				// the soul in the fallen's shape, in its colour and size (`entity` is still whole while `entityDied` runs)
				world.spawn(UNIT.trialSoul, world.neutral, fallen.pos, { looksLike: entity, data: { [soulOf.id]: { hero: fallen.id, at: fallen.at } } })
			}
		})
	]
}

export const trialUnits = [trialSteam, trialGloomling, trialLynx, trialSoul]
export const trialAbilities = [chainfist, gloomSwarm, aspectOfTheLynx, rend, pounce, swipe, crownfall, possess]
export const trialBuffs = [grabbed]
