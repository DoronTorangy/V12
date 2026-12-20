/**
 * The folds of the panels remembered (EDF7): a fold opened or folded stays so the next time the panel is drawn, in a later
 * session too (kept in this browser per game, `editor-folds:<game>`); one never touched starts as it is declared
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { KeptStorage } from '@v12-engine/client'
import { foldMemory } from '#editor/editor/foldMemory'
import { Fold, FoldMemoryContext } from '#editor/ui/rows.tsx'
import { render } from '@v12-engine/client/kit'

afterEach(() => document.body.replaceChildren())

/** A storage over a table of its own: a later session is a new storage over the same table */
const storageOver = (table: Map<string, string>): KeptStorage =>
	({
		read: (name: string) => table.get(name) ?? null,
		keep: (name: string, text: string | null) => void (text === null ? table.delete(name) : table.set(name, text))
	}) as unknown as KeptStorage

function draw(storage: KeptStorage, game = 'game') {
	const memory = foldMemory({ game, runtime: { storage } } as Parameters<typeof foldMemory>[0])
	const host = document.createElement('div')
	document.body.append(host)
	const dispose = render(
		host,
		() => (
			<FoldMemoryContext.Provider value={memory}>
				<Fold title='Light'>
					<p>the light</p>
				</Fold>
				<Fold title='Shadows'>
					<p>the shadows</p>
				</Fold>
			</FoldMemoryContext.Provider>
		),
		{}
	)
	const fold = (title: string) => host.querySelector<HTMLElement>(`[data-fold="${title}"]`)!
	const open = (title: string) => fold(title).querySelector('[data-part="trigger"]')!.getAttribute('aria-expanded') === 'true'
	const toggle = async (title: string) => {
		fold(title).querySelector<HTMLElement>('[data-part="trigger"]')!.click()
		await new Promise((resolve) => setTimeout(resolve, 30))
	}
	return { memory, open, toggle, dispose, html: () => host.innerHTML }
}

describe('the folds remembered', () => {
	it('start folded as declared, open once the user opened them, and stay so when drawn again', async () => {
		const storage = storageOver(new Map())
		const first = draw(storage)
		expect(first.open('Light')).toBe(false)
		await first.toggle('Light')
		expect(first.open('Light')).toBe(true)
		expect(first.memory.get('Light')).toBe(true)
		expect(first.memory.get('Shadows')).toBeUndefined()
		first.dispose()
		document.body.replaceChildren()
		const again = draw(storage)
		expect(again.open('Light')).toBe(true)
		expect(again.open('Shadows')).toBe(false)
	})

	it('remember a fold folded again, and are written down a moment after, per game', async () => {
		const table = new Map<string, string>()
		const first = draw(storageOver(table))
		await first.toggle('Light')
		await first.toggle('Light')
		expect(first.memory.get('Light')).toBe(false)
		await new Promise((resolve) => setTimeout(resolve, 400))
		expect(JSON.parse(table.get('editor-folds:game')!)).toEqual({ Light: false })
		expect(table.has('editor-folds:another')).toBe(false)
		// a later session over the same table
		first.dispose()
		document.body.replaceChildren()
		const later = foldMemory({ game: 'game', runtime: { storage: storageOver(table) } } as Parameters<typeof foldMemory>[0])
		expect(later.get('Light')).toBe(false)
		expect(later.get('Shadows')).toBeUndefined()
		expect(foldMemory({ game: 'another', runtime: { storage: storageOver(table) } } as Parameters<typeof foldMemory>[0]).get('Light')).toBeUndefined()
	})
})
