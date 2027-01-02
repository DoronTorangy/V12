/**
 * What is drawn because something happened, whoever's ability it was: the ground of a blow that is coming and of what lies there, hits, a critical one,
 * a hero falling, rising a level, going home and coming back, gold for a last hit
 */
import { aimOf, anyEffect, declaredAt, type AbilityDef, type AimShape, type AreaState, effectAt, type SessionEvent } from '@v12-engine/engine'
import type { AbilityLook, EntityView, FxHandle, LiteRendererFactory } from '@v12-engine/client'
import { isHeroId } from '../../heroes/index'
import { landsAt } from './aim'
import { BLOWS } from './blows'
import { GroundMark } from './ground'
import { optionsOf, putBy, sizeOf } from './style'

/** A blow that is coming from the other side, and one of one's own side */
const DANGER = '#ff5638'
const OURS = '#a6e4ff'
/** One's own side's is a breath of light, with no edge: what the ability looks like says the rest, and nobody has to get out of it */
const OWN = { line: 0, fill: 0.05, filling: 0.07 }
/** The same one is not struck twice by the same ability in so many seconds, to look at: what burns hurts many times over */
const AGAIN = 0.3

const shapeOf = (area: AreaState): AimShape => {
	const { shape, radius, length = 0, width = 1, angle = 0 } = area
	if (shape === 'circle') return { shape, radius }
	if (shape === 'ring') return { shape, radius, width }
	if (shape === 'cone') return { shape, length, angle }
	if (shape === 'arc') return { shape, radius, angle, width }
	return { shape, length, width }
}
/** The ground a cast covers: its aim, or the widest circle of anything in it */
function covers(ability: AbilityDef, level: number): AimShape | undefined {
	const aim = aimOf(ability, level)
	if (aim) return aim
	let radius = 0
	for (let i = 0, effect = effectAt(ability, 0); effect; effect = effectAt(ability, ++i))
		if (effect.type !== 'aura') radius = Math.max(radius, declaredAt(anyEffect(effect).radius, level))
	return radius > 0 ? { shape: 'circle', radius } : undefined
}

export const happens =
	(looks: () => Readonly<Record<string, AbilityLook | undefined>>): LiteRendererFactory =>
	(kit) => {
		const { state, terrain, fx } = kit
		if (!fx) return { frame() {}, dispose() {} }
		const coming = new Map<number, { mark: GroundMark; left: number }>()
		const lying = new Map<string, { mark: GroundMark; told: boolean }>()
		const going = new Map<number, FxHandle>()
		const struck = new Map<string, number>()
		/** How many blows each who strikes by hand has struck since their last heavy one */
		const blows = new Map<number, number>()
		/** How many swings each has begun whose weapon leaves something on its way (`Blow.trails`) */
		const swung = new Map<number, number>()
		let time = 0

		const held = (entity: EntityView) =>
			!!entity.state.buffs?.some((id) => {
				if (!state.registry.buffs.has(id)) return false
				const def = state.registry.buff(id)
				return !!def.airborne || !!def.suppress || def.stun === true
			})
		const drop = (caster: number) => {
			coming.get(caster)?.mark.stop()
			coming.delete(caster)
		}
		const windup = (event: Extract<SessionEvent, { type: 'windup' }>) => {
			const caster = state.get(event.id)
			if (!caster || event.duration <= 0 || !state.registry.abilities.has(event.ability)) return
			const def = state.registry.ability(event.ability)
			drop(event.id)
			if (def.target === 'unit' || optionsOf(looks()[event.ability]).quiet) return
			// (who cast it knows where: only who has to get out of it is told)
			if (!state.isEnemy(caster)) return
			const area = covers(def, event.level)
			if (!area) return
			const mark = new GroundMark(fx, terrain, area, {
				color: DANGER,
				line: 1,
				fill: 0.45,
				filling: 0.6,
				time: event.duration
			})
			// (around the caster itself where it is aimed at nothing)
			const from = { x: caster.pos.x, z: caster.pos.z }
			if (def.target === 'none') mark.place(from, caster.facing)
			else mark.aim(from, landsAt(event.ability, from, event))
			coming.set(event.id, { mark, left: event.duration + 0.25 })
		}
		const areas = () => {
			for (const one of lying.values()) one.told = false
			for (const area of state.areas) {
				const look = looks()[area.ability]
				const { quiet, ownGround } = optionsOf(look)
				if (quiet || (ownGround && area.ours)) continue
				const key = `${area.kind} ${area.id ?? ''} ${area.ability} ${area.follows === undefined ? `${area.x} ${area.z}` : area.follows}`
				let one = lying.get(key)
				if (!one) {
					const ours = area.ours ?? false
					const waits = area.kind === 'delayed'
					const color = ours ? OURS : DANGER
					const look = waits
						? { color, line: ours ? OWN.line : 1, fill: ours ? OWN.fill : 0.45, filling: ours ? OWN.filling : 0.6, time: area.left }
						: { color, line: ours ? OWN.line : 0.8, fill: ownGround ? 0 : ours ? OWN.fill : 0.22 }
					lying.set(key, (one = { mark: new GroundMark(fx, terrain, shapeOf(area), look), told: true }))
				}
				one.told = true
				one.mark.place(area, area.heading)
			}
			for (const [key, { mark, told }] of lying)
				if (!told) {
					mark.stop()
					lying.delete(key)
				}
		}
		/** The way a blow came, from who dealt it */
		const way = (target: EntityView, source?: number) => {
			const from = source === undefined ? undefined : state.get(source)
			return from ? Math.atan2(target.pos.x - from.pos.x, target.pos.z - from.pos.z) : 0
		}
		/** A plain blow of a hero who strikes by hand: the weapon's way through the air before them, and what it does to whoever is struck */
		const blow = (source: EntityView, target: EntityView, crit: boolean) => {
			const own = BLOWS[source.def.id]
			if (!own) return
			const count = (blows.get(source.id) ?? 0) + 1
			const heavy = own.trails ? (swung.get(source.id) ?? 0) % own.trails.length === 0 : own.when ? own.when(source, target) : count >= 3
			blows.set(source.id, heavy ? 0 : count)
			const rotation = way(target, source.id)
			const grown = own.grows?.(source) ?? 1
			const swings = heavy ? own.swingsHard : own.swings[count % own.swings.length]
			if (swings && kit.drawn(source.id)?.visible) fx.play(swings, { on: source.id, rotation, scale: sizeOf(kit, source.id) * grown, follow: false })
			fx.play(heavy || crit ? own.hitsHard : own.hits, { on: target.id, rotation, scale: sizeOf(kit, target.id) })
		}
		/** A swing begins: what the weapon leaves behind itself, told when the blow lands */
		const swings = (event: Extract<SessionEvent, { type: 'attack' }>) => {
			const source = state.get(event.id)
			const trails = source && BLOWS[source.def.id]?.trails
			if (!trails) return
			const count = (swung.get(source.id) ?? 0) + 1
			swung.set(source.id, count)
			if (!kit.drawn(source.id)?.visible) return
			const hit = source.attackTiming(event.weapon ?? 0)?.swing ?? 0.3
			const aim = event.target === undefined ? undefined : state.get(event.target)
			const rotation = aim ? way(aim, source.id) : source.facing
			fx.play(trails[(count - 1) % trails.length], { on: source.id, rotation, scale: sizeOf(kit, source.id), marks: { hit } })
		}
		const hurt = (event: Extract<SessionEvent, { type: 'damage' }>) => {
			const target = state.get(event.id)
			if (!target) return
			const striker = event.attack && event.source !== undefined ? state.get(event.source) : undefined
			if (striker) blow(striker, target, !!event.crit)
			const hits = event.ability && !event.attack ? optionsOf(looks()[event.ability]).hits : undefined
			if (hits) {
				const key = `${event.id} ${event.ability}`
				if (time - (struck.get(key) ?? -1) < AGAIN) return
				if (struck.size > 400) struck.clear()
				struck.set(key, time)
				fx.play(hits, { on: event.id, rotation: way(target, event.source), scale: sizeOf(kit, event.id) })
			} else if (event.attack && event.crit) fx.play('rc:crit', { on: event.id, rotation: way(target, event.source), scale: sizeOf(kit, event.id) })
		}
		const said = (event: SessionEvent, removed: readonly EntityView[]) => {
			switch (event.type) {
				case 'windup':
					return windup(event)
				case 'cast':
					return event.id !== undefined && drop(event.id)
				case 'castCancelled':
					return drop(event.id)
				case 'attack':
					return swings(event)
				case 'damage':
					return hurt(event)
				case 'buff': {
					const key = `${event.id} ${event.buff}`
					if (!event.on) putBy.delete(key)
					else if (event.source !== undefined && optionsOf(looks()[event.buff]).bond) putBy.set(key, event.source)
					return
				}
				case 'death': {
					drop(event.id)
					const who = state.get(event.id) ?? removed.find(({ id }) => id === event.id)
					if (who && isHeroId(who.def.id)) fx.play(state.isEnemy(who) ? 'rc:falls.enemy' : 'rc:falls', { at: { x: who.pos.x, z: who.pos.z } })
					return
				}
				case 'levelUp':
					return isHeroId(state.get(event.id)?.def.id) && fx.play('rc:levelup', { on: event.id, scale: sizeOf(kit, event.id) })
				case 'revived':
					return fx.play('rc:returns', { on: event.id, scale: sizeOf(kit, event.id) })
				case 'bounty':
					return fx.play('rc:gold', { at: { x: event.x, z: event.z } })
				case 'channel': {
					// (the vow that fetches is a shorter way home)
					if (event.ability !== 'recall' && event.ability !== 'rc.fetch') return
					going.get(event.id)?.stop()
					going.delete(event.id)
					if (event.on)
						going.set(event.id, fx.play('rc:recall', { on: event.id, scale: sizeOf(kit, event.id), params: { time: event.duration ?? 6 } }))
					else if (!event.interrupted) fx.play('rc:returns', { on: event.id, scale: sizeOf(kit, event.id) })
				}
			}
		}
		return {
			sync({ events, removed }) {
				for (const event of events) said(event, removed)
				areas()
			},
			frame(_alpha, dt) {
				time += dt
				for (const [caster, one] of coming) {
					const entity = state.get(caster)
					const waits = !!entity && held(entity)
					one.mark.hold(waits)
					if (!waits) one.left -= dt
					if (!entity || one.left <= 0) drop(caster)
				}
			},
			dispose() {
				for (const { mark } of [...coming.values(), ...lying.values()]) mark.stop()
				for (const handle of going.values()) handle.stop({ mode: 'at-once' })
			}
		}
	}
