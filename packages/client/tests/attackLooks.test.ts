/**
 * Attacks and casts, their look as data (items-and-spells plan, Phase 8): a look for each weapon, clips in turn or at
 * random (never the same twice running), a buff swapping an attack's look and a shot's whole, the clips a crowd bakes,
 * and the damage point a clip's `hit` mark says
 */
import { describe, expect, it } from 'vitest'
import {
	attackLookOf,
	attackShotOf,
	ClipTurns,
	clipsOfLook,
	damagePointFromClip,
	nextClip,
	shotWhileBuffed
} from '#client/client/attackLooks'
import type { ModelDef, UnitLook } from '#client/client/looks'

const knight: Pick<UnitLook, 'attacks' | 'shot'> = {
	shot: { color: [1, 1, 1], size: 0.3 },
	attacks: [
		{ clip: ['Chop', 'Slice', 'Stab'], crit: 'Spin', sound: 'swing', hitSound: 'clang' },
		{
			clip: 'Shoot',
			shot: { model: 'props/arrow.glb', size: 0.5 },
			impact: 'sparks',
			whileBuff: { burning: { shot: { fx: 'fireball' }, impact: 'explosion', hitSound: 'boom', clip: 'Shoot_Fire' } }
		}
	]
}

describe('a weapon’s own look', () => {
	it('is its attack’s, by place, and nothing for an attack the look says nothing of', () => {
		expect(attackLookOf(knight, 0)?.crit).toBe('Spin')
		expect(attackLookOf(knight, 1)?.impact).toBe('sparks')
		expect(attackLookOf(knight, 2)).toBeUndefined()
		expect(attackLookOf({}, 0)).toBeUndefined()
	})

	it('shoots its attack’s shot over the unit’s, field by field', () => {
		expect(attackShotOf(knight, 1)).toMatchObject({ color: [1, 1, 1], model: 'props/arrow.glb', size: 0.5 })
		// an attack that says nothing of its shot shoots the unit's
		expect(attackShotOf(knight, 0)).toEqual(knight.shot)
	})
})

describe('a buff swapping an attack’s look', () => {
	it('lays everything it says over the attack’s, its shot field by field', () => {
		const look = attackLookOf(knight, 1, ['slowed', 'burning'])!
		expect(look.clip).toBe('Shoot_Fire')
		expect(look.impact).toBe('explosion')
		expect(look.hitSound).toBe('boom')
		expect(look.shot).toEqual({ model: 'props/arrow.glb', size: 0.5, fx: 'fireball' })
		expect(attackShotOf(knight, 1, ['burning'])).toMatchObject({ model: 'props/arrow.glb', fx: 'fireball', color: [1, 1, 1] })
		// without the buff, its own
		expect(attackLookOf(knight, 1, ['slowed'])?.impact).toBe('sparks')
	})

	it('swaps a shot’s model, colour, trail, effects and landing, not only its size', () => {
		const shot = {
			model: 'props/arrow.glb',
			color: [1, 1, 1] as [number, number, number],
			whileBuff: {
				embercrown: {
					model: 'props/fire_arrow.glb',
					color: [1, 0.4, 0] as [number, number, number],
					trail: { color: [1, 0.5, 0] as [number, number, number], count: 30 },
					fx: 'fireball',
					impact: 'explosion'
				}
			}
		}
		expect(shotWhileBuffed(shot, ['embercrown'])).toMatchObject({
			model: 'props/fire_arrow.glb',
			color: [1, 0.4, 0],
			trail: { count: 30 },
			fx: 'fireball',
			impact: 'explosion'
		})
		expect(shotWhileBuffed(shot, [])).toBe(shot)
		expect(attackShotOf({ shot }, 0, ['embercrown'])?.model).toBe('props/fire_arrow.glb')
	})
})

describe('clips in turn and at random', () => {
	it('in turn: each after the last, round again', () => {
		const turns = new ClipTurns()
		const played = Array.from({ length: 7 }, () => turns.pick('attack:0', ['A', 'B', 'C']))
		expect(played).toEqual(['A', 'B', 'C', 'A', 'B', 'C', 'A'])
	})

	it('at random: never the same twice running, every one of them played', () => {
		const turns = new ClipTurns()
		const played: string[] = []
		for (let i = 0; i < 300; i++) played.push(turns.pick('attack:0', ['A', 'B', 'C'], 'random')!)
		for (let i = 1; i < played.length; i++) expect(played[i]).not.toBe(played[i - 1])
		expect(new Set(played)).toEqual(new Set(['A', 'B', 'C']))
	})

	it('at random of two: they take turns', () => {
		expect(nextClip(2, 'random', 0, 0.99)).toBe(1)
		expect(nextClip(2, 'random', 1, 0)).toBe(0)
		// a draw at the top of the range is still in it
		expect(nextClip(3, 'random', -1, 0.9999)).toBe(2)
	})

	it('one clip: always it', () => {
		const turns = new ClipTurns()
		expect([turns.pick('a', ['A']), turns.pick('a', ['A'], 'random')]).toEqual(['A', 'A'])
		expect(turns.pick('a', [])).toBeUndefined()
	})

	it('keeps each list’s turn apart: an attack’s from a cast’s', () => {
		const turns = new ClipTurns()
		turns.pick('attack:0', ['A', 'B'])
		expect(turns.pick('cast:fireball', ['X', 'Y'])).toBe('X')
		expect(turns.pick('attack:0', ['A', 'B'])).toBe('B')
	})
})

describe('the clips a crowd bakes', () => {
	it('are every attack’s, its crit’s and its buffs’, and the casts’', () => {
		expect(clipsOfLook(knight, [{ clip: ['Cast_A', 'Cast_B'] }, undefined]).sort()).toEqual(
			['Cast_A', 'Cast_B', 'Chop', 'Shoot', 'Shoot_Fire', 'Slice', 'Spin', 'Stab'].sort()
		)
	})
})

describe('damagePoint from a mark', () => {
	const model: ModelDef = { src: 'knight.glb', scale: 1, clips: { Chop: { marks: [{ name: 'hit', at: 0.3 }] } } }

	it('puts the blow where the clip’s hit mark is, the backswing after it', () => {
		expect(damagePointFromClip(model, 'Chop', 1.2)).toEqual({ damagePoint: 0.36, recovery: 0.84, hitAt: 0.3 })
	})

	it('two fifths in, for a clip with no mark', () => {
		expect(damagePointFromClip(model, 'Slice', 1)).toEqual({ damagePoint: 0.4, recovery: 0.6, hitAt: 0.4 })
	})

	it('sooner for a clip played faster', () => {
		expect(damagePointFromClip(model, 'Chop', 1.2, 2).damagePoint).toBe(0.18)
		// a speed that is none is no speed
		expect(damagePointFromClip(model, 'Chop', 1.2, 0).damagePoint).toBe(0.36)
	})
})
