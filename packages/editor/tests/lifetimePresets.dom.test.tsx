/**
 * How long a placed thing lasts, in the Inspector's Starts as (RV104): for good, 10, 30 or 60 seconds at a click, the
 * one it has marked, and another typed in the field
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createRegistry, type MapObject } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { render } from '@v12-engine/client/kit'
import { StartsAs } from '#editor/ui/Inspector.tsx'
import type { EditorClient } from '#editor/editor/EditorClient'

afterEach(() => document.body.replaceChildren())

describe('the lifetime of a placed thing', () => {
	it('is set at a click of a preset, the one it has marked', () => {
		const set: unknown[] = []
		const object = { id: 7, type: 'soldier', owner: 1, x: 4, z: 4, lifetime: 30 } as MapObject
		// the editor with no more than Starts as reads: the game's types, which properties a type has, and the setter
		const client = {
			registry: createRegistry(fixtureGame()),
			doc: { objects: { properties: () => ['lifetime'] } },
			setProperties: (change: unknown) => void set.push(change)
		} as unknown as EditorClient
		const target = document.body.appendChild(document.createElement('div'))
		render(target, StartsAs, { client, objects: [object] })
		const presets = [...target.querySelectorAll<HTMLButtonElement>('[data-lifetime-presets] button')]
		expect(presets.map((button) => button.textContent)).toEqual(['For good', '10 s', '30 s', '60 s'])
		expect(presets.map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true', 'false'])
		presets[0].click()
		presets[3].click()
		expect(set).toEqual([{ lifetime: undefined }, { lifetime: 60 }])
	})
})
