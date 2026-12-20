/**
 * What an ability does around its casting: the passives set off by attacks, kills and casts (`EffectTypes.onHit`,
 * `onKill`, `onCast`, run where those happen), an attack or an ability ready again (`resetAttack`, `refresh`), and what
 * a charged cast does (`charged`)
 */
import { fighting } from '#engine/entity'
import { defineEffect, effectTargets } from '../effects'
import { valueOf } from '../amounts'
import { removeStacks } from '../triggers'
import { run } from '../land'
import { readyAgain } from '../charges'

/** `onHit` is about attacks, not about the moment of casting: an attack landing sets it off (`attackLanded`) */
export const onHitEffect = defineEffect({ type: 'onHit', run: () => {}, fields: ['whileBuff', 'every', 'consumes', 'cooldown', 'slot', 'priority', 'effects'] })

/** For passives: `effects` happen around whoever the carrier kills. The killing sets it off, see `killTriggers` */
export const onKillEffect = defineEffect({ type: 'onKill', run: () => {}, fields: ['attack', 'whileBuff', 'cooldown', 'effects'] })

/** For passives: `effects` happen to the carrier whenever it casts. The casting sets it off, see `castTriggers` */
export const onCastEffect = defineEffect({ type: 'onCast', run: () => {}, fields: ['cooldown', 'effects'] })

/** For passives: `effects` happen to who hurt the carrier. Being hurt sets it off, see `damageTriggers` */
export const onDamagedEffect = defineEffect({ type: 'onDamaged', run: () => {}, fields: ['attack', 'melee', 'cooldown', 'effects'] })

/** For passives: `effects` happen to an enemy an ability of the carrier hurt. The hurt sets it off, see `damageTriggers` */
export const onAbilityHitEffect = defineEffect({ type: 'onAbilityHit', run: () => {}, fields: ['cooldown', 'effects'] })

/** For passives: `effects` happen to the carrier as its health falls below `below`. See `damageTriggers` */
export const onLowHealthEffect = defineEffect({ type: 'onLowHealth', run: () => {}, fields: ['below', 'cooldown', 'effects'] })

/** For passives: instead of dying the carrier is left with `health` of its max, and `effects` happen to it. See `cheatDeath` */
export const onFatalEffect = defineEffect({ type: 'onFatal', run: () => {}, fields: ['health', 'cooldown', 'effects'] })

/** Takes `buff` off what it reaches: `stacks` of it, all of it when left out (`removeStacks`) */
export const removeBuffEffect = defineEffect({ type: 'removeBuff', run: (context, effect) => {
		if (!effect.buff) return
		const count = effect.stacks === undefined ? undefined : Math.max(Math.round(valueOf(context, effect.stacks)), 1)
		const fallback = context.world.registry.buff(effect.buff).harmful ? 'allies' : 'enemies'
		for (const entity of effectTargets(context, effect, fallback)) removeStacks(context.world, entity, effect.buff, count)
	}, fields: ['buff', 'stacks'] })

/** The caster is ready to strike again at once */
export const resetAttackEffect = defineEffect({ type: 'resetAttack', run: ({ caster }) => {
		if (caster.get(fighting)) caster.get(fighting)!.cooldown = 0
	}, fields: [] })

/** An ability of the caster is ready again, with all the charges it holds: the one named, or the one the effect belongs to */
export const refreshEffect = defineEffect({ type: 'refresh', run: (context, effect) => {
		const state = context.caster.abilities.find((known) => known.id === (effect.ability ?? context.ability.id))
		if (state) readyAgain(state)
	}, fields: ['ability'] })

/**
 * `effects` when the ability went off charged, `otherwise` when it did not. With `on: 'caster'` what it does
 * charged happens where the caster stands, wherever it was aimed
 */
export const chargedEffect = defineEffect({ type: 'charged', run: (context, effect) => {
		if (!context.charged) return run(context, effect.otherwise)
		const { caster } = context
		run(effect.on === 'caster' ? { ...context, point: { x: caster.pos.x, z: caster.pos.z } } : context, effect.effects)
	}, fields: ['effects', 'otherwise'] })
