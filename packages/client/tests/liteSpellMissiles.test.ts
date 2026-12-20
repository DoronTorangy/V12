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
	it('a style is handed the look of the missile’s effect', () => {
		const registry = createRegistry({ id: 'screen', name: 'screen', units: [hero], abilities: [fission] } as Rules)
		const missiles = new Map(
			[
				{ id: 1, ability: 'fission', effect: 0 },
				{ id: 2, ability: 'fission', effect: 2 }
			].map((each) => [each.id, { ...each, x: 0, z: 0, prevX: 0, prevZ: 0, radius: 0.5, heading: 0 }])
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
		spells.frame(1, 1 / 30)
		expect(seen.map((missile) => missile.visual.color)).toEqual([
			[1, 1, 1],
			[1, 0, 1]
		])
		spells.dispose()
	})
})
