/** Nothing a player can see in The Red Centuries is without a picture: no item, no ability or passive, nothing that is on somebody */
import { existsSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { items } from '../src/centuries/items'
import { centuriesIcons } from '../src/centuries/look/icons'
import { game } from './centuriesMatch'

/** Only the server knows of these, and nobody is told */
const SECRET = new Set<string>([])
const fileOf = (picture: string) =>
	[`public/${picture}`, `../../packages/folk/public/${picture}`].map((path) => path.replace('//', '/')).find(existsSync)
const without = (ids: readonly string[], pictures: Record<string, string>) =>
	ids.filter((id) => !SECRET.has(id) && !(pictures[id] && fileOf(pictures[id])))

describe('the pictures', () => {
	it('has one of every item', () => {
		expect(
			without(
				items.map(({ id }) => id),
				centuriesIcons.items
			)
		).toEqual([])
	})
	it('has one of every ability, passive and vow', () => {
		expect(
			without(
				game.abilities!.map(({ id }) => id),
				centuriesIcons.abilities
			)
		).toEqual([])
	})
	it('has one of everything that is on somebody', () => {
		expect(
			without(
				game.buffs!.map(({ id }) => id),
				centuriesIcons.buffs
			)
		).toEqual([])
	})
	it('keeps them small', () => {
		for (const picture of Object.values({ ...centuriesIcons.items, ...centuriesIcons.abilities, ...centuriesIcons.buffs })) {
			const file = fileOf(picture)
			if (file) expect(statSync(file).size, picture).toBeLessThan(40_000)
		}
	})
})
