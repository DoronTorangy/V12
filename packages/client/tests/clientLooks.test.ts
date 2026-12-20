/**
 * What unit types look like while the game runs (S20, `client.staged`): a type's look changed in code, drawn once
 * its models are loaded, the old look until then; a change asked again while the one before loads is the one shown;
 * taken away, the client's own parts. The view's own looks are not changed
 */
import { describe, expect, it } from 'vitest'
import { ClientLooks } from '#client/client/clientLooks'
import type { ModelDef, UnitLook, UnitLooks } from '#client/client/looks'

const look = (src: string): UnitLook => ({ height: 1, shapes: [], model: { src, scale: 1 } })

function staged(given: UnitLooks) {
	const looks = { ...given }
	const redrawn: string[] = []
	const loading: { models: ModelDef[]; done: () => void }[] = []
	const client = new ClientLooks(looks, {
		modelsOf: (visual) => (visual.model ? [visual.model] : []),
		load: (models) => new Promise<void>((done) => loading.push({ models, done })),
		redraw: (type) => redrawn.push(type)
	})
	return { client, looks, redrawn, loading }
}

describe('what unit types look like while the game runs', () => {
	it('changes a type’s look once its models are loaded, and draws its units again', async () => {
		const view: UnitLooks = { footman: look('footman.glb') }
		const { client, redrawn, loading } = staged(view)
		expect(client.get('footman')?.model?.src).toBe('footman.glb')
		const set = client.set('footman', look('knight.glb'))
		// the old look until the new one is there
		await Promise.resolve()
		expect(loading.map((each) => each.models.map((model) => model.src))).toEqual([['knight.glb']])
		expect(client.get('footman')?.model?.src).toBe('footman.glb')
		expect(redrawn).toEqual([])
		loading[0].done()
		await set
		expect(client.get('footman')?.model?.src).toBe('knight.glb')
		expect(redrawn).toEqual(['footman'])
		// the view's own is as it was
		expect(view.footman.model?.src).toBe('footman.glb')
	})

	it('shows the last change asked, whatever loaded first; taken away, the parts', async () => {
		const { client, redrawn, loading } = staged({ footman: look('footman.glb') })
		const first = client.set('footman', look('slow.glb'))
		const second = client.set('footman', look('quick.glb'))
		await Promise.resolve()
		loading[1].done()
		await second
		loading[0].done()
		await first
		expect(client.get('footman')?.model?.src).toBe('quick.glb')
		expect(redrawn).toEqual(['footman'])
		await client.set('footman', undefined)
		expect(client.get('footman')).toBeUndefined()
		expect(client.types()).toEqual([])
		expect(redrawn).toEqual(['footman', 'footman'])
	})
})
