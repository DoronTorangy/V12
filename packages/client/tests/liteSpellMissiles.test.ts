/**
 * The rest of the lite twin of `abilityScreen.test.ts` (`liteAbilityScreen`): a style is handed the look of the
 * missile's effect (`LiteSpells`: every frame each style told of the missiles drawn in it, each with its effect's own
 * look over its ability's, `effectLookOf`). On lite the styles are the client's own (`LITE_SPELL_STYLES`), so the one
 * told is the `missile` style, as the look names it.
 */
import { createRegistry, type AbilityDef, type Rules, type UnitTypeDef } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import type { AbilityLook } from '#client/client/looks'
import type { MissileSight } from '#client/client/spells/types'
import { createKitDraw } from '#client/lite/kit/draw'
import type { LiteRenderKit } from '#client/lite/kit/kit'
import { LiteSpells } from '#client/lite/spells/index'
import { flatTerrain } from './helpers'
import { system } from './liteFxFixture'

const hero: UnitTypeDef = {
	id: 'hero',
	name: 'hero',
	kind: 'unit',
	radius: 0.5,
	stats: { health: 1000, mana: 500, attackDamage: 20, attackSpeed: 1, attackRange: 0.6, moveSpeed: 4 },
	sight: 16,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 0 }],
	abilities: []
}
const hit = { type: 'damage' as const, amount: 1, damageType: 'true' as const }
const fission: AbilityDef = {
	id: 'fission',
	name: 'Plasma Fission',
	target: 'point',
	effects: [{ type: 'missile', effects: [hit], split: [{ type: 'missile', look: 'halves', effects: [hit] }] }]
}

describe('the styles told of the missiles (abilityScreen.test.ts)', () => {
	/** What the `missile` style is told of these in a frame, so far between the last two ticks */
	function told(flying: { id: number; [field: string]: unknown }[], alpha: number): MissileSight[] {
		const registry = createRegistry({ id: 'screen', name: 'screen', units: [hero], abilities: [fission] } as Rules)
		const missiles = new Map(
			flying.map((each) => [each.id, { ability: 'fission', effect: 0, x: 0, z: 0, prevX: 0, prevZ: 0, radius: 0.5, heading: 0, ...each }])
		)
		const state = { registry, missiles, entities: new Map(), get: () => undefined, areas: [], reveals: [] }
		const { fx, renderer } = system()
		const kit = {
			state,
			terrain: flatTerrain(16),
			draw: createKitDraw(renderer),
			fx,
			drawn: () => undefined,
			ring() {},
			log: { warn() {}, info() {} }
		}
		const look: AbilityLook = { color: [1, 1, 1], style: 'missile', effects: { halves: { color: [1, 0, 1] } } }
		const spells = new LiteSpells(kit as unknown as LiteRenderKit, { looks: { fission: look } })
		const seen: MissileSight[] = []
		const style = (spells as unknown as { styles: Map<string, { missiles?: (list: readonly MissileSight[]) => void }> }).styles.get('missile')!
		style.missiles = (list) => void seen.push(...list.map((each) => ({ ...each })))
		spells.frame(alpha, 1 / 30)
		spells.dispose()
		return seen
	}

	it('a style is handed the look of the missile’s effect', () => {
		expect(told([{ id: 1 }, { id: 2, effect: 2 }], 1).map((missile) => missile.visual.color)).toEqual([
			[1, 1, 1],
			[1, 0, 1]
		])
	})

	it('where a missile is, and how much of its way it has come, go on between two ticks alike', () => {
		const flying = { x: 4, prevX: 2, progress: 0.4, prevProgress: 0.2 }
		const [half] = told([{ id: 1, ...flying }], 0.5)
		expect([half.x, half.progress]).toEqual([3, expect.closeTo(0.3)])
		// told once only so far: where it is
		expect(told([{ id: 1, progress: 0.1 }], 0.5)[0].progress).toBe(0.1)
		// of one that goes no known way: nothing
		expect(told([{ id: 1 }], 0.5)[0].progress).toBeUndefined()
	})
})
