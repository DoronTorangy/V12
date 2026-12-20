/**
 * The player's pings as defs (indicators-plan P1): the ready-made set taken whole or in part with the game's fields
 * over it, the kinds for the engine's rules, the wheel's slots, and a ping sent in code with its audience and its
 * cooldown, refused for a kind there is not or the rules do not let go
 */
import { describe, expect, it } from 'vitest'
import { type PingDef, pingKindsOf, PlayerPings, presetPings, wheelOf } from '@v12-engine/client'

/** Pings sent through a stand-in client, its clock moved by hand */
function stand(allowed: string[] = ['look', 'danger', 'missing']) {
	const sent: { point: { x: number; z: number }; kind: string; to: string }[] = []
	const warnings: string[] = []
	let time = 0
	const pings = new PlayerPings(
		{ send: (point, kind, to) => sent.push({ point, kind, to }), allowed: () => allowed, warn: (m) => warnings.push(m), now: () => time },
		presetPings(['look', 'danger', 'missing'], { danger: { cooldown: 3 }, missing: { audience: 'all' } })
	)
	return { pings, sent, warnings, tick: (seconds: number) => (time += seconds) }
}

describe('the ready-made pings', () => {
	it('are taken whole in their order, or the kinds named in the order named, with the game’s fields over them', () => {
		expect(presetPings().map((def) => def.id)).toEqual(['look', 'danger', 'assist', 'onMyWay', 'hold', 'push', 'missing', 'retreat', 'question'])
		const some = presetPings(['missing', 'look'], { missing: { color: '#fff', label: 'Gone' } })
		expect(some.map((def) => [def.id, def.label, def.color])).toEqual([
			['missing', 'Gone', '#fff'],
			['look', 'Look', undefined]
		])
		expect(pingKindsOf(some)).toEqual(['missing', 'look'])
	})
})

describe('the wheel', () => {
	it('puts each at its slot where it says one, the rest in the free slots in order, none hidden', () => {
		const defs: PingDef[] = [
			{ id: 'a', label: 'A' },
			{ id: 'b', label: 'B', wheel: { slot: 0 } },
			{ id: 'c', label: 'C', wheel: { hidden: true } },
			{ id: 'd', label: 'D', wheel: { slot: 4 } },
			{ id: 'e', label: 'E' }
		]
		expect(wheelOf(defs).map((item) => `${item.def.id}${item.slot}`)).toEqual(['b0', 'a1', 'e2', 'd4'])
		// more than the ring has: as many slots as there are
		const many = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, label: '' }))
		expect(wheelOf(many, 8).map((item) => item.slot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
	})
})

describe('a ping sent in code', () => {
	it('goes to its kind’s audience, or to who the call says', () => {
		const { pings, sent } = stand()
		expect(pings.send('look', { x: 1, z: 2 })).toBe(true)
		expect(pings.send('missing', { x: 3, z: 4 })).toBe(true)
		expect(pings.send('look', { x: 1, z: 2 }, 'all')).toBe(true)
		expect(sent.map((ping) => `${ping.kind}:${ping.to}`)).toEqual(['look:allies', 'missing:all', 'look:all'])
	})

	it('waits out its kind’s cooldown, the others not', () => {
		const { pings, sent, tick } = stand()
		expect(pings.send('danger', { x: 0, z: 0 })).toBe(true)
		expect(pings.canSend('danger')).toBe(false)
		expect(pings.cooldownLeft('danger')).toBeCloseTo(3)
		expect(pings.send('danger', { x: 0, z: 0 })).toBe(false)
		expect(pings.send('look', { x: 0, z: 0 })).toBe(true)
		tick(3.1)
		expect(pings.send('danger', { x: 0, z: 0 })).toBe(true)
		expect(sent.map((ping) => ping.kind)).toEqual(['danger', 'look', 'danger'])
	})

	it('is not sent of a kind there is not, nor of one the rules do not let go, which is said once', () => {
		const { pings, sent, warnings } = stand(['look'])
		expect(pings.send('retreat', { x: 0, z: 0 })).toBe(false)
		expect(pings.send('danger', { x: 0, z: 0 })).toBe(false)
		expect(sent).toEqual([])
		expect(warnings).toHaveLength(2)
		expect(warnings[0]).toContain('"danger"')
	})

	it('of kinds defined and taken away while the game plays, the wheel told', () => {
		const { pings } = stand(['look', 'danger', 'missing', 'gold'])
		let changes = 0
		pings.onChange(() => changes++)
		pings.define({ id: 'gold', label: 'Gold here', color: '#fc0' })
		pings.define({ id: 'look', label: 'Over here' })
		pings.remove('danger')
		expect(pings.defs.map((def) => `${def.id}:${def.label}`)).toEqual(['look:Over here', 'missing:Enemy missing', 'gold:Gold here'])
		expect(changes).toBe(3)
	})
	it('is told to what hears pings, as each is shown, until it stops', () => {
		const { pings } = stand()
		const heard: string[] = []
		const stop = pings.onPing((ping) => heard.push(`${ping.def.id} from ${ping.name} to ${ping.to}`))
		const shown = { def: pings.def('missing')!, player: 2, name: 'Ally', color: '#ffe066', x: 1, z: 2, to: 'all' as const }
		pings.heard(shown)
		stop()
		pings.heard(shown)
		expect(heard).toEqual(['missing from Ally to all'])
	})
})
