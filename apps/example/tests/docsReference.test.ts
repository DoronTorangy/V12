/**
 * The docs' reference pages made from the engine's data (`docs/reference/*.md`: the default items, the hero spells, the
 * callings, the melee game's heroes, every buff field, every effect type) are as the data makes them now:
 * `node scripts/docsReference.mjs` writes them again where not. Checked here from the sources, so that the pages
 * cannot fall behind a change of the items, the spells, the heroes or the doc comments without a test saying so.
 *
 * The heroes are the melee game's own (`src/games/melee/heroes.ts`, the source the melee starter is synced from): the
 * two pages made from them are checked once the file is there
 */
import * as engine from '@v12-engine/engine'
import type { AbilityDef, UnitTypeDef } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { BUFF_EXAMPLES, dataOf, HERO_PAGES, PAGES, renderReference, staleReference } from '../../../scripts/docsReference.mjs'

/** The melee game's heroes, where the file is (a glob, so that a game without it still type-checks and runs this) */
const heroFiles = import.meta.glob<{ heroes: UnitTypeDef[]; heroAbilities: AbilityDef[] }>('../src/games/melee/heroes.ts')
const melee = await heroFiles['../src/games/melee/heroes.ts']?.()

describe('the docs’ reference pages', () => {
	const made = renderReference(dataOf(engine, melee ?? { heroes: [], heroAbilities: [] }))
	const checked = melee ? PAGES : PAGES.filter((page) => !HERO_PAGES.includes(page))

	it('are as the engine’s data makes them (node scripts/docsReference.mjs writes them again)', () => {
		expect(Object.keys(made).sort()).toEqual([...PAGES].sort())
		expect(staleReference(made).filter((page) => checked.includes(page))).toEqual([])
	})

	it('name every default item, hero spell and calling', () => {
		// ids are shown as a game writes them, in code: `'healingDraught'`
		for (const item of engine.defaultItems) expect(made['default-items.md']).toContain(`\`'${item.id}'\``)
		for (const spell of engine.defaultHeroSpells()) expect(made['hero-spells.md']).toContain(`\`'${spell.id}'\``)
		for (const calling of engine.defaultCallings()) expect(made['callings.md']).toContain(`\`'${calling.id}'\``)
	})

	it.skipIf(!melee)('name every hero of the melee game', () => {
		for (const hero of melee!.heroes) expect(made['heroes.md']).toContain(`## ${hero.name}`)
	})

	it('have a MOBA-style and an RTS-style example for every buff field, and every effect type with its words', () => {
		// a field of BuffDef with no example fails the render itself; what is there is in the page
		for (const field of Object.keys(BUFF_EXAMPLES)) expect(made['buffs.md']).toContain(`| \`${field}\``)
		for (const type of ['damage', 'heal', 'buff', 'missile', 'onHit', 'dash', 'zone', 'morph', 'allyWard']) expect(made['effects.md']).toContain(`| \`${type}\` |`)
		// no comment left with its stars, no field without words
		expect(made['effects.md']).not.toMatch(/\*\/|\| {2}\|/)
		expect(made['buffs.md']).not.toMatch(/\*\//)
	})
})
