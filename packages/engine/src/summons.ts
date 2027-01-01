import { at } from './defs'
import { defineComponent } from './components'
import type { Entity, PlayerId } from './entity'
import { defineHook, type HookDef } from './hooks'
import type { Vec2 } from './math'
import { refreshVitals } from './stats'
import { defineEffect, type EffectType, mayReach } from './abilities/effects'
import { valueOf } from './abilities/amounts'
import type { World } from './world'
import { cos, hypot, sin } from './exactMath'
import { heroOf } from './hero'
import { snapshotField } from './replication'
import { summoned } from './summoned'

export { summoned }

/*
 * Corpses, and what is brought into the world by a spell: units raised from the dead, and illusions. What dies of flesh
 * leaves a corpse for a while, which spells use up (`raiseDead`); what a spell brings is `summoned`, which dispelling
 * hurts; an illusion is a copy of a unit that deals a part of its damage and takes more, that its side can tell from
 * the real one and nobody else can
 */

/**
 * What is left of a unit that died, for a while (see `corpses`)
 *
 * @beta
 */
export interface Corpse {
	/** The id the unit had: the screen keeps its body lying for as long as the corpse is there */
	id: number
	/** The unit type the dead unit was */
	type: string
	/** The player who owned the dead unit */
	owner: PlayerId
	/** Where the corpse lies, east-west */
	x: number
	/** Where the corpse lies, north-south */
	z: number
	/** When it is gone, in seconds of the game */
	until: number
}

/**
 * The corpses of a world. Saved with it
 *
 * @beta
 */
export const corpses = defineComponent<Corpse[]>({ id: 'core.corpses', default: () => [] })

/**
 * On an illusion: whose copy it is, the part of its damage it deals, and how much more it takes. Told to its side
 * only: to everyone else it is the real one
 *
 * @beta
 */
export const illusion = defineComponent<{ of: number; dealt: number; taken: number }>({ id: 'core.illusion', replicate: 'allies' })

/**
 * Whose face a unit wears before its enemies: they see that type in that player's colour (`EntityView.likeness`) and are
 * told of no mask, while its own side and who only watches see who it is. Set by a game's rules, and taken off by them. For
 * a likeness everybody sees there is `Entity.likeness`
 *
 * @beta
 */
export const disguise = defineComponent<{ type: string; owner: PlayerId }, { type: string; owner: PlayerId }>({
	id: 'core.disguise',
	replicate: 'everyone',
	snapshot: (face, _entity, view) => (view.ally || view.observer ? undefined : face),
	refs: (face) => ({ units: [(face as { type: string }).type] })
})

/** Whether a unit leaves a corpse: one of flesh (`UnitTypeDef.corpse`), and not one a spell brought */
/**
 * How long a unit's corpse lies, in seconds, or nothing for none: a unit of flesh does, for the game's time, unless a
 * spell brought it; its type may say no, or decide for this death (`UnitTypeDef.corpse`)
 */
function corpseTime(world: World, entity: Entity): number | undefined {
	if (!entity.isUnit || entity.has(summoned) || entity.has(illusion)) return undefined
	const declared = entity.def.corpse
	const decided = typeof declared === 'function' ? declared(world, entity) : (declared ?? true)
	if (decided === false) return undefined
	const seconds = decided === true ? world.settings.combat.corpseTime : decided
	return seconds > 0 ? seconds : undefined
}

/**
 * Takes up to `most` corpses nearest a point, within `radius`, out of the world, and gives them; `which`, those of them
 * it may take (the caster's allies', for a resurrection)
 *
 * @beta
 */
export function takeCorpses(world: World, point: Vec2, radius: number, most: number, which?: (corpse: Corpse) => boolean): Corpse[] {
	const all = world.state(corpses)
	const near = all
		.filter((corpse) => hypot(corpse.x - point.x, corpse.z - point.z) <= radius && (!which || which(corpse)))
		.sort((a, b) => hypot(a.x - point.x, a.z - point.z) - hypot(b.x - point.x, b.z - point.z))
		.slice(0, most)
	world.setState(
		corpses,
		all.filter((corpse) => !near.includes(corpse))
	)
	return near
}

/**
 * Corpses rot away in their time. Once a second
 *
 * @internal
 */
export const corpseSystem = {
	name: 'corpses',
	phase: 'cleanup' as const,
	every: 30,
	update(world: World): void {
		const all = world.state(corpses)
		if (all.some((corpse) => corpse.until <= world.time))
			world.setState(
				corpses,
				all.filter((corpse) => corpse.until > world.time)
			)
	}
}

/**
 * What happens around the dead, and what illusions do: a corpse where a unit of flesh fell; nothing to gain for killing
 * an illusion (see the core hooks of `features.ts`); and an illusion's blows and the blows it takes, changed
 *
 * @internal
 */
export const summonHooks: HookDef[] = [
	defineHook({
		hook: 'death',
		id: 'corpse',
		run(world, { entity }) {
			const seconds = corpseTime(world, entity)
			if (seconds === undefined) return
			world
				.state(corpses)
				.push({ id: entity.id, type: entity.def.id, owner: entity.owner, x: entity.pos.x, z: entity.pos.z, until: world.time + seconds })
		}
	}),
	defineHook({
		hook: 'beforeDamage',
		id: 'illusions',
		run(_world, event) {
			const dealt = event.source?.get(illusion)?.dealt
			const taken = event.target.get(illusion)?.taken
			if (dealt !== undefined) event.amount *= dealt
			if (taken !== undefined) event.amount *= taken
		}
	})
]

/**
 * Whether killing an entity gains its killer nothing: an illusion
 *
 * @beta
 */
export const worthless = (entity: Entity) => entity.has(illusion)

/**
 * The effect types that bring units in: `summon`, `raiseDead` and `illusion`, registered with the engine's effects
 *
 * @internal
 */
export const summonEffects: EffectType[] = [
	/**
	 * Brings `count` (1) units of `unit` into the world around where it landed, `spread` cells from it (1.5), for
	 * `lifetime` seconds (for good when left out), the caster's owner's, its summons (`summoned`): with nothing to do
	 * they walk with the caster when `follow` (true), they go for what an idle unit finds, and with `aggro` (default
	 * `mastersAttacker`) for whoever hits the caster first; they die with the caster unless `diesWithMaster` is false
	 *
	 * @beta
	 */
	defineEffect({
		type: 'summon',
		run: (context, effect) => {
			const { world, caster, point, level } = context
			if (!effect.unit) return
			const count = Math.max(Math.round(at(effect.count, level, 1)), 1)
			const lifetime = effect.lifetime === undefined ? undefined : at(effect.lifetime, level)
			const around = count > 1 ? (effect.spread ?? 1.5) : 0
			for (let i = 0; i < count; i++) {
				const angle = (i / count) * Math.PI * 2
				const where = { x: point.x + sin(angle) * around, z: point.z + cos(angle) * around }
				const brought = world.spawn(effect.unit, caster.owner, where, { facing: caster.facing, lifetime })
				brought.set(summoned, {
					by: caster.id,
					follow: effect.follow ?? true,
					aggro: effect.aggro ?? 'mastersAttacker',
					diesWithMaster: effect.diesWithMaster ?? true,
					at: world.time
				})
			}
		},
		fields: [
			'unit',
			'count',
			{ path: 'lifetime', kind: 'number', min: 0, hint: 'Seconds they stay: for good when left out' },
			{ path: 'spread', kind: 'number', min: 0, hint: 'How many cells around where it landed they appear' },
			{ path: 'follow', kind: 'boolean', hint: 'Walk with the caster when there is nothing to attack: yes when left out' },
			{ path: 'aggro', options: ['nearest', 'mastersAttacker', 'none'], hint: 'Whom they go for: whoever hits the caster first when left out' },
			{ path: 'diesWithMaster', kind: 'boolean', hint: 'Die when the caster does: yes when left out' }
		]
	}),
	/**
	 * Corpses near where it landed rise as `unit`s of the caster's, or as what they were (`as: 'themselves'`: Animate
	 * Dead), for `duration` seconds: `count` of them at most (2 when left out), within `radius` (6)
	 */
	defineEffect({
		type: 'raiseDead',
		run: (context, effect) => {
			const { world, caster, point, level } = context
			const themselves = effect.as === 'themselves'
			if (!effect.unit && !themselves) return
			const lifetime = effect.duration === undefined ? undefined : valueOf(context, effect.duration)
			const which = themselves ? (corpse: Corpse) => world.registry.units.has(corpse.type) : undefined
			for (const corpse of takeCorpses(world, point, valueOf(context, effect.radius, undefined, 6), Math.round(at(effect.count, level, 2)), which)) {
				const risen = world.spawn(themselves ? corpse.type : effect.unit!, caster.owner, corpse, { facing: caster.facing, lifetime })
				risen.set(summoned, { by: caster.id })
			}
		},
		fields: ['unit', 'as', 'duration', 'count']
	}),

	/**
	 * The corpses of the caster's side near where it landed (within `radius`, 6) come back as what they were, their own
	 * owners' again, whole: `count` of them at most, all when left out (Resurrection). Not summoned: they stay
	 *
	 * @beta
	 */
	defineEffect({
		type: 'revive',
		run: (context, effect) => {
			const { world, caster, point, level } = context
			const most = effect.count === undefined ? Infinity : Math.round(at(effect.count, level))
			const which = (corpse: Corpse) =>
				world.registry.units.has(corpse.type) && world.areAllies(caster.owner, corpse.owner) && world.players.has(corpse.owner)
			for (const corpse of takeCorpses(world, point, valueOf(context, effect.radius, undefined, 6), most, which))
				world.spawn(corpse.type, corpse.owner, corpse, { facing: caster.facing })
		},
		fields: ['count']
	}),

	/**
	 * Copies of the unit it was cast on (the caster, when none) appear around it, `count` of them (1), for `duration`
	 * seconds (30): they deal `dealt` of its damage (a third) and take `taken` times as much (twice). A hero's
	 * copies are of its level, with its health and mana as they are
	 */
	defineEffect({
		type: 'illusion',
		run: (context, effect) => {
			const { world, caster, level } = context
			const original = context.target ?? caster
			// the game's say, as for any effect that reaches a unit (`beforeEffect`)
			if (original !== caster && !mayReach(context, effect, original)) return
			const count = Math.round(at(effect.count, level, 1))
			const lifetime = valueOf(context, effect.duration, original, 30)
			for (let i = 0; i < count; i++) {
				const angle = (i / count) * Math.PI * 2 + world.rng.next()
				const at2 = { x: original.pos.x + sin(angle) * 1.5, z: original.pos.z + cos(angle) * 1.5 }
				const copy = world.spawn(original.def.id, caster.owner, at2, { facing: original.facing, lifetime })
				copy.set(illusion, { of: original.id, dealt: effect.dealt ?? 1 / 3, taken: effect.taken ?? 2 })
				const was = heroOf(original)
				const hero = heroOf(copy)
				if (was && hero) {
					hero.level = was.level
					hero.xp = was.xp
					refreshVitals(world, copy)
				}
				copy.health = copy.maxHealth * (original.health / original.maxHealth)
				copy.mana = Math.min(original.mana, copy.maxMana)
			}
		},
		fields: [
			'count',
			'duration',
			{ path: 'dealt', kind: 'number', min: 0, hint: 'What of its damage the copies deal: a third when left out' },
			{ path: 'taken', kind: 'number', min: 0, hint: 'Times what they are dealt the copies take: twice when left out' }
		]
	})
]

/** The corpses where the player sees (`Snapshot.corpses`): none to a computer, and left out where there are none */
export const corpsesPart = snapshotField('corpses', (view) => {
	if (view.forComputer) return undefined
	const seen = view.world
		.state(corpses)
		.filter((corpse) => view.sees(corpse.x, corpse.z))
		.map(({ id, type, x, z }) => ({ id, type, x, z }))
	return seen.length ? seen : undefined
})
