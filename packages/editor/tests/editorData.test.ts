/**
 * The game's data in the editor (S61), as far as it is not drawn: the kinds and definitions there is something to
 * change of, their fields, a change made to fit and tried at once in a game played here, what is changed and not kept,
 * and taking it back
 */
import { Project } from '#editor/editor/project'
import { describe, expect, it } from 'vitest'
import { createRegistry, type Rules, type Registry } from '@v12-engine/engine'
import type { GameClient } from '@v12-engine/client'
import { type DataHost, EditorData } from '#editor/editor/data'

const game: Rules = {
	id: 'test',
	name: 'Test',
	units: [
		{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 420 }, sight: 8, cost: { gold: 135 } },
		{ id: 'tree', name: 'Tree', kind: 'resource', radius: 0.5, footprint: { w: 1, d: 1 }, stats: { health: 1 }, sight: 0 }
	],
	resources: [{ id: 'gold', name: 'Gold' }],
	abilities: [{ id: 'slam', name: 'Slam', target: 'none', cooldown: 8, effects: [] }],
	editable: {
		units: (def) => (def.kind === 'unit' ? [{ path: 'stats.health', min: 1, max: 1000 }, { path: 'cost.gold', kind: 'integer' }, 'name'] : null),
		abilities: ['cooldown']
	}
}

function editorData(played?: { registry: Registry; redefined: unknown[] }) {
	const registry = createRegistry(game)
	const said: string[] = []
	const opened: string[] = []
	const playedClient =
		played &&
		({ debug: { world: { registry: played.registry, redefine: (...args: unknown[]) => played.redefined.push(args) } } } as unknown as GameClient)
	// no project: what is changed is not written into the game's data.json
	const host: DataHost = {
		registry,
		game: 'test',
		project: new Project(),
		played: playedClient,
		say: (text) => said.push(text),
		dock: { open: (id) => opened.push(id) }
	}
	let told = 0
	const data = new EditorData(host, () => told++)
	return { data, registry, said, opened, told: () => told }
}

describe('the game’s data in the editor', () => {
	it('lists what the game lets be changed: kinds, definitions, fields', () => {
		const { data } = editorData()
		expect(data.kinds()).toEqual([
			{ kind: 'units', name: 'Units', count: 1 },
			{ kind: 'abilities', name: 'Abilities', count: 1 }
		])
		expect(data.defs('units')).toEqual([{ id: 'footman', name: 'Footman' }])
		expect(data.fields('units', 'footman').map((field) => field.path)).toEqual(['stats.health', 'cost.gold', 'name'])
		expect(data.fields('units', 'tree')).toEqual([])
		expect(data.value('units', 'footman', 'stats.health')).toBe(420)
	})

	it('changes a field, made to fit, in the editor and in the game played here at once', () => {
		const played = { registry: createRegistry(game), redefined: [] as unknown[] }
		const { data, registry, told } = editorData(played)
		expect(data.set('units', 'footman', 'stats.health', 5000)).toEqual({ ok: true, value: undefined })
		expect(registry.unit('footman').stats.health).toBe(1000)
		expect(played.redefined).toEqual([['units', 'footman', { stats: { health: 1000 } }]])
		expect(data.set('units', 'footman', 'cost.gold', 99.7).ok).toBe(true)
		expect(data.value('units', 'footman', 'cost.gold')).toBe(100)
		expect(data.set('units', 'footman', 'radius', 3)).toMatchObject({ ok: false, why: expect.stringMatching(/cannot be changed/) })
		expect(data.set('units', 'footman', 'name', 4)).toMatchObject({ ok: false, why: expect.stringMatching(/words/) })
		expect(told()).toBe(2)
		expect(data.list({ unkept: true }).map((change) => [change.path, change.value, change.was])).toEqual([
			['stats.health', 1000, 420],
			['cost.gold', 100, 135]
		])
		expect(data.isChanged('units', 'footman', 'stats.health')).toBe(true)
		// back to what it was is no change at all
		data.set('units', 'footman', 'cost.gold', 135)
		expect(data.isChanged('units', 'footman', 'cost.gold')).toBe(false)
		expect(data.list()).toHaveLength(1)
	})

	it('takes changes back, gives a game started here every one, and keeps nothing without a project', async () => {
		const { data, registry, said, opened } = editorData()
		data.set('units', 'footman', 'stats.health', 300)
		data.set('abilities', 'slam', 'cooldown', 2)
		data.reset('units', 'footman', 'stats.health')
		expect(registry.unit('footman').stats.health).toBe(420)
		expect(data.list().map((change) => change.id)).toEqual(['slam'])
		const redefined: unknown[] = []
		data.played({
			debug: { world: { registry: createRegistry(game), redefine: (...args: unknown[]) => redefined.push(args) } }
		} as unknown as GameClient)
		expect(redefined).toEqual([['abilities', 'slam', { cooldown: 2 }]])
		expect(await data.keep()).toBe('No project')
		expect(said[0]).toMatch(/no project/)
		data.reset()
		expect(registry.ability('slam').cooldown).toBe(8)
		expect(await data.keep()).toBe('Nothing changed to keep')
		data.show('units', 'footman')
		expect(data.showing()).toEqual({ kind: 'units', id: 'footman' })
		expect(opened).toEqual(['data'])
	})
})

describe('a list of things changed whole in the editor (campaign plan RC2)', () => {
	const bolts: Rules = {
		...game,
		abilities: [{ id: 'bolt', name: 'Bolt', target: 'unit', effects: [{ type: 'damage', amount: 40 }] }],
		editable: { abilities: ['effects'] }
	}
	function rowsData() {
		const registry = createRegistry(bolts)
		const host: DataHost = { registry, game: 'test', project: new Project(), say: () => {} }
		return { data: new EditorData(host), registry }
	}

	it('adds, changes, moves, retypes and takes out its things, each tried at once, and takes it all back', () => {
		const { data, registry } = rowsData()
		expect(data.fields('abilities', 'bolt').find((field) => field.path === 'effects')).toMatchObject({ kind: 'rows' })
		expect(data.set('abilities', 'bolt', 'effects.0.amount', 55).ok).toBe(true)
		expect(data.addRow('abilities', 'bolt', 'effects', 'heal').ok).toBe(true)
		expect(registry.ability('bolt').effects).toEqual([{ type: 'damage', amount: 55 }, { type: 'heal' }])
		// the change in it is the list's now, and what the list was is as it was before it
		expect(data.list().map((change) => [change.path, change.was])).toEqual([['effects', [{ type: 'damage', amount: 40 }]]])
		expect(data.set('abilities', 'bolt', 'effects.1.amount', 12).ok).toBe(true)
		data.moveRow('abilities', 'bolt', 'effects', 1, 0)
		expect(registry.ability('bolt').effects!.map((effect) => effect.type)).toEqual(['heal', 'damage'])
		// another type keeps what both read: a buff's shield reads an amount too (AB3)
		data.retypeRow('abilities', 'bolt', 'effects', 0, 'buff')
		expect(registry.ability('bolt').effects![0]).toEqual({ type: 'buff', amount: 12 })
		data.retypeRow('abilities', 'bolt', 'effects', 1, 'heal')
		expect(registry.ability('bolt').effects![1]).toEqual({ type: 'heal', amount: 55 })
		data.removeRow('abilities', 'bolt', 'effects', 0)
		expect(data.asData()).toEqual({ abilities: { bolt: { effects: [{ type: 'heal', amount: 55 }] } } })
		expect(data.removeRow('abilities', 'bolt', 'effects', 4).ok).toBe(false)
		expect(data.set('abilities', 'bolt', 'effects', [{ amount: 1 }]).ok).toBe(false)
		data.reset()
		expect(registry.ability('bolt').effects).toEqual([{ type: 'damage', amount: 40 }])
		expect(data.list()).toEqual([])
	})
})

describe('definitions made and taken out in the editor (campaign plan RC3)', () => {
	const town: Rules = {
		...game,
		units: [
			...game.units,
			{
				id: 'barracks',
				name: 'Barracks',
				kind: 'building',
				radius: 1,
				footprint: { w: 2, d: 2 },
				stats: { health: 500 },
				sight: 5,
				trains: ['footman']
			}
		],
		editable: 'all'
	}
	function townData() {
		const registry = createRegistry(town)
		const kept: unknown[] = []
		const project = {
			has: () => true,
			saveData: async (...args: unknown[]) => (kept.push(['save', ...args.slice(1)]), { file: 'data.json', values: {} }),
			removeData: async (...args: unknown[]) => (kept.push(['remove', ...args.slice(1)]), { file: 'data.json' }),
			saveRaceAi: async (...args: unknown[]) => (kept.push(['ai', ...args.slice(1)]), { file: 'data.json' }),
			saveRules: async (...args: unknown[]) => (kept.push(['rules', ...args.slice(1)]), { file: 'data.json' })
		}
		const host: DataHost = { registry, game: 'test', project, say: () => {} }
		return { data: new EditorData(host), registry, kept }
	}

	it('makes one of nothing, with what its kind must have, or of a template; and refuses an id there is', async () => {
		const { data, registry, kept } = townData()
		expect(data.make('units', 'footman').ok).toBe(false)
		expect(data.make('units', 'peon', 'Peon')).toEqual({ ok: true, value: 'peon' })
		expect(registry.unit('peon')).toMatchObject({ name: 'Peon', kind: 'unit', radius: 0.5, stats: { health: 100 }, sight: 8 })
		expect(data.showing()).toEqual({ kind: 'units', id: 'peon' })
		expect(data.make('units', 'grunt', 'Grunt', 'footman').ok).toBe(true)
		expect(registry.unit('grunt')).toMatchObject({ basedOn: 'footman', stats: { health: 420 } })
		expect(data.smallest('units')).toBe('peon')
		expect(data.asData().units).toEqual({ peon: { new: true, name: 'Peon' }, grunt: { copyOf: 'footman', name: 'Grunt' } })
		await data.keep()
		expect(kept).toEqual([
			['save', 'units', 'peon', { new: true, name: 'Peon' }],
			['save', 'units', 'grunt', { copyOf: 'footman', name: 'Grunt' }]
		])
	})

	it('takes one out of the game and the lists that name it, keeps it as removed, and has it back on Undo', async () => {
		const { data, registry, kept } = townData()
		expect(data.remove('units', 'footman').ok).toBe(true)
		expect(registry.units.has('footman')).toBe(false)
		expect(registry.unit('barracks').trains).toEqual([])
		expect(data.isRemoved('units', 'footman')).toBe(true)
		expect(data.asData()).toEqual({ units: { barracks: { trains: [] } }, removed: { units: ['footman'] } })
		data.reset()
		expect(registry.unit('footman').name).toBe('Footman')
		expect(registry.unit('barracks').trains).toEqual(['footman'])
		data.remove('units', 'footman')
		await data.keep()
		expect(kept).toContainEqual(['remove', 'units', 'footman'])
		// one made here and not kept is only gone
		data.make('units', 'peon')
		data.remove('units', 'peon')
		expect(data.list({ unkept: true })).toEqual([])
	})

	it('says what does not fit together as it is now, where', () => {
		const { data } = townData()
		expect(data.problems().filter((each) => each.level === 'error')).toEqual([])
		data.set('units', 'barracks', 'trains', ['footman'])
		data.make('abilities', 'stun')
		data.addRow('abilities', 'stun', 'effects', 'buff')
		expect(data.set('abilities', 'stun', 'effects.0.buff', 'dazed').ok).toBe(false)
		data.make('buffs', 'dazed')
		expect(data.set('abilities', 'stun', 'effects.0.buff', 'dazed').ok).toBe(true)
		// taken out while an effect names it
		data.remove('buffs', 'dazed')
		expect(data.problems()[0]).toMatchObject({ level: 'error', id: 'dazed', at: { kind: 'abilities', id: 'stun', path: 'effects.0.buff' } })
	})
})

describe('what a building upgrades into, one or several (campaign plan GP6)', () => {
	const building = (id: string, more: Record<string, unknown> = {}) => ({
		id,
		name: id,
		kind: 'building' as const,
		radius: 1,
		footprint: { w: 2, d: 2 },
		stats: { health: 500 },
		sight: 5,
		...more
	})
	const forked: Rules = { ...game, units: [building('hall', { upgradesTo: 'keep' }), building('keep'), building('tower')], editable: 'all' }
	const host = (registry: Registry): DataHost => ({ registry, game: 'test', project: new Project(), say: () => {} })

	it('is a list in the panel, of what the game has, a list of one kept as the one id', () => {
		const registry = createRegistry(forked)
		const data = new EditorData(host(registry))
		expect(data.fields('units', 'hall').find((field) => field.path === 'upgradesTo')).toMatchObject({ kind: 'list', of: 'units', one: true })
		expect(data.set('units', 'hall', 'upgradesTo', ['keep', 'tower']).ok).toBe(true)
		expect(registry.unit('hall').upgradesTo).toEqual(['keep', 'tower'])
		expect(data.set('units', 'hall', 'upgradesTo', ['keep', 'castle'])).toMatchObject({ ok: false })
		expect(data.set('units', 'hall', 'upgradesTo', ['keep']).ok).toBe(true)
		expect(registry.unit('hall').upgradesTo).toBe('keep')
		// back as it was: no change
		expect(data.list()).toEqual([])
	})

	it('loses what is taken out of the game, the one id too', () => {
		const registry = createRegistry(forked)
		const data = new EditorData(host(registry))
		data.remove('units', 'keep')
		expect(registry.unit('hall').upgradesTo).toEqual([])
	})
})
