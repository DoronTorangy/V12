/** A mission's save opened from the campaign's menu, where there is no world to check it against, only the game's rules */
import { describe, expect, it, vi } from 'vitest'
import { createGame, type Rules, saveWorld } from '@v12-engine/engine'
import { testWorld } from '@v12-engine/engine/testing'
import { type SavedGame, saveGame, type Store } from '@v12-engine/client'
import { type CampaignMenuProps, createScenes, defineCampaign } from '@v12-engine/client/app'
import { APP_COMPONENTS } from '#client/client/prepare'
import { ClientRuntime } from '#client/client/runtime'

const rules: Rules = { id: 'road', name: 'The Long Road', units: [] }

/** Saves kept in memory, as a page's own store of them */
function savesInMemory(): Store<SavedGame> {
	const kept = new Map<string, SavedGame>()
	return {
		list: async () => [...kept.values()],
		read: async (id) => kept.get(id),
		write: async (record) => void kept.set(record.id, record),
		remove: async (id) => void kept.delete(id)
	}
}

describe('a mission’s save, from the campaign’s menu', () => {
	it('is loaded with what the app itself keeps in a mission’s world', async () => {
		const world = await testWorld(rules)
		// the app's own components (the seat the player has), as `prepareGame` lays them in every world it makes
		world.registry.defineParts([...APP_COMPONENTS], [])
		for (const component of APP_COMPONENTS) world.setState(component, { player: 1 })
		const store = savesInMemory()
		const { id } = await saveGame(saveWorld(world), 'road-mission', { mission: 'crossing' }, 'At the bridge', store)

		let campaign: CampaignMenuProps['campaign'] | undefined
		const goTo = vi.fn()
		const { menu } = defineCampaign({
			id: 'road',
			name: 'The Long Road',
			game: createGame(rules).view({ units: { looks: {} } }),
			missions: [{ id: 'crossing', name: 'The crossing', map: () => ({}) as never }],
			menu: { mount: (_element, props) => ((campaign = props.campaign), () => {}) }
		})
		const close = menu.open(document.createElement('div'), {
			args: {},
			goTo,
			scenes: createScenes(),
			runtime: new ClientRuntime({ stores: { saves: store } }),
			render: () => () => {},
			hold: () => () => {}
		})

		expect(await campaign!.saves.load(id)).toBeUndefined()
		expect(goTo).toHaveBeenCalledWith('road-mission', expect.objectContaining({ mission: 'crossing', from: expect.anything() }))
		;(close as (() => void) | undefined)?.()
	})
})
