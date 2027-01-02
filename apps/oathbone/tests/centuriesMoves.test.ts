/** Every hero strikes and casts with clips of their own: that they are there, and that they strike when the rules do */
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { looks, moves } from 'folk/view'
import { describe, expect, it } from 'vitest'
import { HEROES } from '../src/centuries/heroes/index'
import { castsOf, chainOf, withMoves } from '../src/centuries/look/moves'

const models = fileURLToPath(new URL('../../../packages/folk/public/models/', import.meta.url))
const seen = withMoves(looks as Record<string, (typeof looks)[keyof typeof looks]>)

describe('how the heroes of the Red Centuries move', () => {
	it.each(HEROES.map((hero) => [hero.unit.id, hero] as const))(
		'%s has a chain of blows and a gesture for every ability',
		(id, { unit, abilities }) => {
			const own = moves[id]!
			const look = seen[id]
			expect(existsSync(`${models}${look.model?.clipsFile}`)).toBe(true)
			const chain = chainOf(id)
			expect(new Set(chain).size).toBeGreaterThan(1)
			expect(look.attacks?.[0].clip).toEqual(chain)
			for (const clip of [...chain, 'Strike_3']) {
				// (at the speed it was made for, the blow falls when the rules say)
				expect(own[clip].hit, clip).toBeCloseTo(unit.attacks![0].damagePoint!, 1)
				expect(look.model?.clips?.[clip].marks?.[0].at).toBeCloseTo(own[clip].hit! / own[clip].seconds)
			}
			const casts = castsOf(id)
			expect(Object.keys(casts)).toEqual(unit.hero!.learns.slice(0, 4))
			expect(new Set(Object.values(casts)).size).toBe(4)
			for (const [ability, clip] of Object.entries(casts)) {
				expect(own[clip], `${ability}: ${clip}`).toBeDefined()
				const { castTime = 0 } = abilities.find((one) => one.id === ability)!
				if (!castTime || look.model?.castTimes?.[ability]) continue
				// how much faster or slower than it was made it is played
				const ratio = (own[clip].hit ?? own[clip].seconds * 0.4) / castTime
				expect(ratio, `${ability}: ${clip}`).toBeGreaterThan(0.6)
				expect(ratio, `${ability}: ${clip}`).toBeLessThan(1.6)
			}
		}
	)

	it('leaves the folk’s own looks, which the campaign plays with, as they are', () => {
		for (const { unit } of HEROES) expect(JSON.stringify(looks[unit.id as keyof typeof looks])).not.toContain('.moves.glb')
	})
})
