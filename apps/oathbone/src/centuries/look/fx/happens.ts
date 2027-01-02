/**
 * What is drawn because something happened, whoever's ability it was: the ground of a blow that is coming and of what lies there, hits, a critical one,
 * a hero falling, rising a level, going home and coming back, gold for a last hit
 */
import { aimOf, anyEffect, declaredAt, type AbilityDef, type AimShape, type AreaState, effectAt, type SessionEvent } from '@v12-engine/engine'
import type { AbilityLook, EntityView, FxHandle, LiteRendererFactory } from '@v12-engine/client'
import { isHeroId } from '../../heroes/index'
import { GroundMark } from './ground'
import { optionsOf, putBy, sizeOf } from './style'

/** A blow that is coming from the other side, and one of one's own side */
const DANGER = '#ff5638'
const OURS = '#a6e4ff'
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
			const area = covers(def, event.level)
			if (!area) return
			const enemy = state.isEnemy(caster)
			const mark = new GroundMark(fx, terrain, area, {
				color: enemy ? DANGER : OURS,
				line: enemy ? 1 : 0.5,
				fill: enemy ? 0.45 : 0.15,
				filling: enemy ? 0.6 : 0.2,
				time: event.duration
			})
			// (around the caster itself where it is aimed at nothing)
			const from = { x: caster.pos.x, z: caster.pos.z }
			if (def.target === 'none') mark.place(from, caster.facing)
			else mark.aim(from, event)
			coming.set(event.id, { mark, left: event.duration + 0.25 })
		}
		const areas = () => {
			for (const one of lying.values()) one.told = false
			for (const area of state.areas) {
				const look = looks()[area.ability]
				if (optionsOf(look).quiet) continue
				const key = `${area.kind} ${area.id ?? ''} ${area.ability} ${area.follows === undefined ? `${area.x} ${area.z}` : area.follows}`
				let one = lying.get(key)
				if (!one) {
					const ours = area.ours ?? false
					const waits = area.kind === 'delayed'
					const color = ours ? OURS : DANGER
					const look = waits
						? { color, line: ours ? 0.6 : 1, fill: ours ? 0.15 : 0.45, filling: ours ? 0.2 : 0.6, time: area.left }
						: { color, line: ours ? 0.4 : 0.8, fill: ours ? 0.1 : 0.22 }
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
		const hurt = (event: Extract<SessionEvent, { type: 'damage' }>) => {
			const target = state.get(event.id)
			if (!target) return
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
