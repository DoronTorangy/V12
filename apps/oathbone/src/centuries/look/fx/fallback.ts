/**
 * What is played for an ability or a state that nobody has made a look for yet: by what it does, in its hero's colours. Plain, and never nothing: a
 * bolt, a burst as wide as it hits, a fan, a stab, a rush, a light on whoever it is for
 */
import type { AbilityLook, FxDef, FxPart } from '@v12-engine/client'
import { type AbilityDef, aimOf, type AimShape, type BuffDef } from '@v12-engine/engine'
import { HEROES } from '../../heroes/index'
import { gold, mending, PALETTES, plain } from './colors'
import {
	after,
	cloud,
	dome,
	fan,
	flare,
	furrowed,
	gather,
	gust,
	impact,
	kindled,
	lit,
	mends,
	mine,
	missile,
	type Palette,
	pooled,
	raised,
	rising,
	ribbon,
	shock,
	sparks,
	stab,
	stronger,
	surge
} from './parts'
import { CHOP, type Effects, RAISE, spell, type Spells, STAB, wears } from './style'

const once = (...parts: FxPart[]): FxDef => ({ parts })

/** Every effect in an ability, those that others hold too */
function within(effects: unknown, found: Record<string, unknown>[] = []): Record<string, unknown>[] {
	if (Array.isArray(effects)) for (const each of effects) within(each, found)
	else if (effects && typeof effects === 'object') {
		const one = effects as Record<string, unknown>
		if (typeof one.type === 'string') found.push(one)
		for (const value of Object.values(one)) if (value && typeof value === 'object') within(value, found)
	}
	return found
}

/** Something goes off on the ground over all it hits */
const over = (of: Palette, area: AimShape): FxPart[] => {
	switch (area.shape) {
		case 'circle':
			return [
				shock(of, area.radius, 0.5),
				...after(0.06, shock(of, area.radius * 0.7, 0.4)),
				...raised(0.6, flare(of, Math.min(3.2, area.radius), 0.16), sparks(of, { count: 18, speed: 3 + area.radius * 2, size: 0.16 })),
				cloud('#8f8272', 6, Math.min(1.5, area.radius * 0.4), area.radius * 1.1, 0.9),
				lit(of.body, 1.4, area.radius + 3, 0.4)
			]
		case 'ring':
			return [shock(of, area.radius, 0.55, { broad: Math.min(0.9, area.width / area.radius) }), ...raised(0.6, flare(of, 2, 0.16))]
		case 'cone':
			return [fan(of, area.length, area.angle, 0.5), ...raised(0.8, flare(of, 1.4, 0.14)), lit(of.body, 1, area.length + 2, 0.35)]
		case 'line':
			return [...stab(of, area.length, area.width, 0.32), surge(of, area.length, area.width, 0.5), furrowed(area.length, area.width, 1.6)]
		case 'arc':
			return [shock(of, area.radius + area.width, 0.5)]
		default:
			return [shock(of, Math.max(area.length, area.width), 0.5)]
	}
}
const ground = (of: Palette, area: AimShape): FxDef => {
	const radius = 'radius' in area ? area.radius : area.shape === 'cone' ? area.length / 2 : Math.max(area.length / 2, area.width)
	return { loop: true, parts: [pooled(`${of.body}90`, radius), { ...rising(of, radius * 0.85, 8, 1.2, 0.2) }] }
}
const onSelf = (of: Palette): FxPart[] => [
	shock(of, 1.5, 0.4),
	gust(of.light, 0.75, 1.9, 0.5, 6),
	...raised(1.1, flare(of, 1.7, 0.18)),
	rising(of, 0.6, 12, 0.9)
]

/** What an ability does, as far as it is to be seen: the effects made for it, and when each is played */
function lookOf(ability: AbilityDef, of: Palette, made: Effects): AbilityLook {
	const name = (what: string, def: FxDef) => {
		made[`auto:${ability.id}:${what}`] = def
		return `auto:${ability.id}:${what}`
	}
	if (ability.target === 'passive') return spell(of.body, undefined, { quiet: true })
	const all = within(ability.effects)
	const has = (type: string) => all.find((effect) => effect.type === type)
	const harms = !!has('damage') || all.some((effect) => effect.affects === 'enemies')
	const area = aimOf(ability, 1)
	const winds = name('winds', { params: { time: 0.3 }, parts: [kindled(of, 0.9), gather(of, 0.9, 40)] })
	const hits = harms ? name('hit', once(...impact(of, 0.9))) : undefined
	const sent = has('missile')
	if (sent) {
		const wide = area && 'width' in area ? area.width : 0.4
		return spell(of.body, RAISE, {
			winds,
			flies: name('flies', missile(of, Math.min(0.9, 0.18 + wide * 0.4))),
			flat: 1,
			hits: hits ?? name('hit', once(...impact(of, 0.9)))
		})
	}
	if (has('dash'))
		return spell(of.body, undefined, {
			hits,
			rushes: name('rushes', { parts: [...raised(0.9, ribbon(of.body, 0.9, 0.3), ribbon(of.heart, 0.3, 0.22)), gust(of.light, 0.7, 1.7, 0.4, 7)] }),
			lands: name('lands', once(cloud('#8f8272', 5, 0.7, 2, 0.7), shock(of, area && 'radius' in area ? area.radius : 1.2, 0.35)))
		})
	if (has('blink')) return spell(of.body, undefined, { cast: 'rc:blink', on: 'caster', hits, quiet: true })
	const zone = has('zone') && area ? name('zone', ground(of, area)) : undefined
	if (ability.target === 'unit')
		return spell(of.body, RAISE, {
			winds,
			cast: name('on', once(...(harms ? impact(of, 1.3) : [...onSelf(of), ...(has('heal') ? mends(mending) : [])]))),
			on: 'target'
		})
	if (area) {
		const late = has('after') && ability.target === 'point'
		const bursts = name('bursts', once(...over(of, area)))
		const clip = area.shape === 'line' ? STAB : area.shape === 'cone' ? CHOP : RAISE
		return spell(of.body, clip, {
			winds,
			...(late ? { strike: bursts } : { cast: bursts }),
			on: ability.target === 'none' ? 'caster' : undefined,
			hits,
			zone,
			quiet: !harms
		})
	}
	return spell(of.body, undefined, { cast: name('on', once(...onSelf(of))), on: 'caster', quiet: true })
}

/** A state by what it does to whoever has it: one of everybody's (`shared.ts`) */
function stateOf(buff: BuffDef, of: Palette, made: Effects): AbilityLook {
	const { body } = of
	const worn = (effect: string | undefined, gone?: string) => wears(body, effect, gone)
	const control = typeof buff.control === 'string' ? buff.control : undefined
	if (buff.airborne) return worn('st:airborne')
	if (control === 'fear') return worn('st:feared')
	if (control === 'charm') return worn('st:charmed')
	if (control === 'taunt') return worn('st:marked')
	if (buff.invulnerable) return worn('st:untouchable')
	if (buff.stun) return worn('st:stunned')
	if (buff.silence) return worn('st:silenced')
	if (buff.root || buff.grounded) return buff.harmful ? worn('st:rooted') : worn(undefined)
	if (buff.invisible) return worn('st:unseen')
	if (buff.shield) {
		const id = `auto:${buff.id}`
		made[id] = { loop: true, parts: [dome(of), dome(of, mine('film'), { spin: -0.18, from: 1, to: 0.2, alpha: 0.5, far: body })] }
		return worn(id, 'st:shield-breaks')
	}
	const first = (value: unknown) => (Array.isArray(value) ? value.at(-1) : value) as number | undefined
	const percent = (buff.percent ?? {}) as Record<string, unknown>
	const stats = (buff.stats ?? {}) as Record<string, unknown>
	const quick = first(percent.moveSpeed) ?? 0
	if (quick < 0 && buff.harmful) return worn('st:slowed')
	const ticks = JSON.stringify(buff.onTick ?? '')
	if (ticks.includes('"damage"')) return worn('st:bleeding')
	if (ticks.includes('"heal"')) return worn('st:mending')
	if ((first(stats.incomingHealing) ?? 0) < 0) return worn('st:wounded')
	if ((first(stats.incomingDamage) ?? 0) > 0 || (first(percent.armor) ?? 0) < 0) return worn('st:exposed')
	// (what lasts for good or piles up is told by the interface, and would be worn all day)
	if (buff.duration === undefined || buff.harmful) return worn(undefined)
	if (quick > 0) return worn('st:hasted')
	if (Object.keys(percent).length || Object.keys(stats).length || buff.passive) {
		const id = `auto:${buff.id}`
		made[id] = { loop: true, parts: stronger(of) }
		return worn(id)
	}
	return worn(undefined)
}

/** Somebody else's, told not to draw here (the field's own lights) */
const LEFT_ALONE = new Set(['rc.lamplight', 'rc.marrow'])

/** Looks for all of these that have none among `looks`, and the effects they play */
export function fallbacks(abilities: readonly AbilityDef[], buffs: readonly BuffDef[], looks: Spells): { effects: Effects; spells: Spells } {
	const whose = new Map(HEROES.flatMap(({ unit, abilities, buffs }) => [...abilities, ...buffs].map(({ id }) => [id, unit.id] as const)))
	const colors = PALETTES as Record<string, Palette | undefined>
	const of = (id: string) => colors[whose.get(id) ?? ''] ?? (id === 'recall' ? plain : gold)
	const effects: Effects = {}
	const spells: Spells = {}
	for (const ability of abilities)
		if (!looks[ability.id])
			spells[ability.id] = ability.id === 'recall' ? spell(plain.body, undefined, { quiet: true }) : lookOf(ability, of(ability.id), effects)
	for (const buff of buffs) if (!looks[buff.id] && !LEFT_ALONE.has(buff.id)) spells[buff.id] = stateOf(buff, of(buff.id), effects)
	return { effects, spells }
}
