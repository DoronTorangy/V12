/**
 * What of the Paladin fight data cannot say, as the game's code: blows blocked by a shield (Shield Wall, Shield Up),
 * the Zeal a block gives, the words floated over the fight (one event, `paladinWord`, that the view floats and plays
 * effects by), the sky changed (`paladinSky`), and the swordsman who keeps facing his foe while his shield is up
 */
import {
	applyBuff,
	buffApplied,
	defineEffect,
	defineEvent,
	type Entity,
	effectTargets,
	exactMath,
	type Game,
	hasBuff,
	moving,
	removeBuff,
	type SystemDef,
	type World
} from '@v12-engine/engine'
import { PALADIN_BUFF, ZEAL_MOST } from './abilities'
import { SKIES } from './sky'
import { PALADIN_ABILITY, PARTY_ABILITY, STANCE } from './units'

const { atan2, cos, hypot, sin } = exactMath

/** The words floated over the fight, each with its look in the view (`./looks.ts`) */
export type PaladinWord =
	| 'blocked'
	| 'stunned'
	| 'slowed'
	| 'taunted'
	| 'burning'
	| 'knockedBack'
	| 'bash'
	| 'zeal'
	| 'zealous'
	| 'cleave'
	| 'guardian'
	| 'risen'
	| 'defensive'
	| 'aggressive'

/** A word floated over a unit, told to every screen: the view floats it and plays what goes with it */
export const paladinWord = defineEvent<{ id: number; word: PaladinWord; stacks?: number }>({ id: 'showcase.paladinWord', replicate: 'everyone' })

declare module '@v12-engine/engine' {
	interface EffectTypes {
		/** A word floated over each it reaches (`paladinWord`): its target, those in its area, or the caster (`on`) */
		paladinWord: { word: PaladinWord }
		/** The sky changed to one of the arena's (`./sky.ts`), eased over `over` seconds */
		paladinSky: { sky: keyof typeof SKIES; over?: number }
	}
}

const say = (world: World, entity: Entity, word: PaladinWord, stacks?: number) =>
	world.events.emit(paladinWord, { id: entity.id, word, ...(stacks !== undefined && { stacks }) })

const wordEffect = defineEffect({
	type: 'paladinWord',
	run(context, effect) {
		const area = effect.radius !== undefined || effect.shape !== undefined
		const reached =
			effect.on === 'caster' ? [context.caster] : area ? effectTargets(context, effect, 'enemies') : context.target ? [context.target] : []
		for (const each of reached) say(context.world, each, effect.word)
	}
})

const skyEffect = defineEffect({
	type: 'paladinSky',
	run(context, effect) {
		context.world.setEnvironment(SKIES[effect.sky], { over: effect.over ?? 2 })
	}
})

/** The shields that block: the ability that gives one, how often a blow at its front is blocked, and how much of it */
const SHIELDS: Record<string, { chance: number; kept: number }> = {
	[PALADIN_ABILITY.paladinShieldWall]: { chance: 0.35, kept: 0.2 },
	[PARTY_ABILITY.swordsmanShieldUp]: { chance: 0.5, kept: 0.3 }
}

/** How far to a side of where a unit faces its shield still covers it */
const SHIELD_ARC = Math.PI / 3

/** The shield a unit has up now: none while it is thrown (Shield Toss), or the unit is down */
function shieldOf(target: Entity): (typeof SHIELDS)[string] | undefined {
	if (hasBuff(target, PALADIN_BUFF.shieldAway) || hasBuff(target, PALADIN_BUFF.fallen)) return undefined
	for (const ability of target.abilities) if (SHIELDS[ability.id]) return SHIELDS[ability.id]
	return undefined
}

/** Whether a blow from `source` comes at `target`'s front: within the shield's arc of where it faces */
function atFront(target: Entity, source: Entity): boolean {
	const to = atan2(source.pos.x - target.pos.x, source.pos.z - target.pos.z)
	return Math.abs(atan2(sin(to - target.facing), cos(to - target.facing))) <= SHIELD_ARC
}

/** A block of the Paladin's: Zeal one higher, and at its most, the next swing a cleave (Oath of Vengeance) */
function gainZeal(world: World, paladin: Entity): void {
	if (!paladin.abilities.some((ability) => ability.id === PALADIN_ABILITY.paladinOath) || hasBuff(paladin, PALADIN_BUFF.zealous)) return
	applyBuff(world, paladin, PALADIN_BUFF.zeal, undefined, paladin)
	const zeal = paladin.buffs.find((buff) => buff.id === PALADIN_BUFF.zeal)
	if (!zeal) return
	zeal.stacks = Math.min((zeal.stacks ?? 0) + 1, ZEAL_MOST)
	if (zeal.stacks < ZEAL_MOST) return say(world, paladin, 'zeal', zeal.stacks)
	removeBuff(world, paladin, PALADIN_BUFF.zeal)
	applyBuff(world, paladin, PALADIN_BUFF.zealous, undefined, paladin)
	say(world, paladin, 'zealous')
}

/** The buffs whose word floats as they land */
const BUFF_WORDS: Partial<Record<string, PaladinWord>> = {
	[PALADIN_BUFF.stunned]: 'stunned',
	[PALADIN_BUFF.slowed]: 'slowed',
	[PALADIN_BUFF.taunted]: 'taunted',
	[PALADIN_BUFF.burning]: 'burning'
}

/** How far the swordsman looks for a foe to keep facing while his shield is up */
const GUARD_SIGHT = 10

/**
 * The swordsman, shield up, keeps facing the nearest foe as he walks, whichever way he goes: backwards, sideways
 * (`MovementState.faces`, which a walk of any order, the player's too, then keeps)
 */
const guardFacesFoe: SystemDef = {
	name: 'showcase.guardFacesFoe',
	every: 6,
	update(world) {
		for (const guard of world.units.values()) {
			if (!guard.alive || guard.def.id !== STANCE.defensive) continue
			const m = guard.get(moving)
			if (!m || m.status !== 'moving') continue
			let nearest: Entity | undefined
			let best = GUARD_SIGHT
			for (const other of world.spatial.query(guard.pos.x, guard.pos.z, GUARD_SIGHT)) {
				if (!other.alive || other.hidden || !other.isUnit || !world.areEnemies(guard.owner, other.owner)) continue
				const away = hypot(other.pos.x - guard.pos.x, other.pos.z - guard.pos.z)
				if (away < best) [nearest, best] = [other, away]
			}
			m.faces = nearest?.id
		}
	}
}

/** What the fight adds to the game in code: its effects, its event, its hooks and its system */
export function paladinFeats(game: Game<any>): void {
	game.effect(wordEffect)
	game.effect(skyEffect)
	game.event(paladinWord)
	game.system(guardFacesFoe)
	// a blow at a shield's front, blocked now and then: most of it kept off, the word floated, the Paladin's Zeal grown
	game.before('beforeDamage', (world, hit) => {
		const { target, source } = hit
		if (!source || hit.cancelled || hit.amount <= 0) return
		const shield = shieldOf(target)
		if (!shield || !atFront(target, source) || world.rng.next() >= shield.chance) return
		hit.amount *= shield.kept
		say(world, target, 'blocked')
		gainZeal(world, target)
	})
	game.on(buffApplied, (world, { target, buff, renewed }) => {
		const word = BUFF_WORDS[buff]
		if (word && !renewed) say(world, target, word)
	})
}
