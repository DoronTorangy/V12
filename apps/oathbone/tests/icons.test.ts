/** Whatever the player of this game can see has a painted picture: the folk's own (`packages/folk/tests/icons.test.ts`), and what the campaign adds to them */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { createRegistry } from '@v12-engine/engine'
import { expect, it } from 'vitest'
import { rules } from '../src/game/rules'
import { signs } from '../src/look/hudGlyphs'
import { icons } from '../src/look/icons'

const folders = ['../public', '../../../packages/folk/public'].map((folder) => join(import.meta.dirname, folder))
const there = (path?: string) => !!path && folders.some((folder) => existsSync(join(folder, path)))
const registry = createRegistry(rules.toRules())

/** What is never shown: packs' own marks on a unit, without a name to read */
const shown = (all: Iterable<{ id: string; name?: string; hidden?: boolean }>) =>
	[...all].filter(({ name, hidden }) => name && !hidden).map(({ id }) => id)

for (const kind of ['abilities', 'buffs', 'items', 'units'] as const)
	it(`has a picture for all of its ${kind}`, () => {
		const all = shown(registry[kind].all() as Iterable<{ id: string; name?: string }>)
		expect(all.filter((id) => !there(icons[kind]?.[id]))).toEqual([])
	})

it('has a picture for all there is to find out', () => {
	expect(shown(registry.upgrades.all()).filter((id) => !there(icons.commands?.[id]))).toEqual([])
})

it('keeps no picture that nothing shows', () => {
	const used = new Set(
		[...Object.values(icons).flatMap((of) => Object.values(of as Record<string, string>)), ...Object.values(signs)].map((path) =>
			path.replace(/^\//, '')
		)
	)
	const root = join(folders[1], 'images/icons')
	const files = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((name) => name.endsWith('.webp') && !name.startsWith('lands'))
	expect(files.filter((name) => !used.has(`images/icons/${name}`))).toEqual([])
})
