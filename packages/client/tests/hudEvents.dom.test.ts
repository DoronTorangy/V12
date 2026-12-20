/**
 * The HUD's events (HUD plan H4): what happens, worked out from the model as it changes, told to whoever listens
 * (`client.hud.on`), and followed only while someone does
 */
import { describe, expect, it } from 'vitest'
import { createRoot } from 'solid-js'
import { createHudEvents } from '#client/client/hudEvents'
import { testHudClient } from '#client/api/testing'
import { onHudEvent, useHud } from '#client/ui/hud/use'
import { createUi, type HeroPanelInfo, type HeroPortrait, type ResourceInfo, type SelectionItem } from '#client/client/ui'

const hero = (over: Partial<HeroPortrait> = {}): HeroPortrait => ({
	id: 7,
	name: 'Aldric',
	level: 3,
	alive: true,
	health: 1,
	mana: 1,
	points: 0,
	selected: false,
	key: 'F1',
	...over
})

const unit = (id: number, typeId = 'footman', health = 100): SelectionItem => ({
	id,
	active: true,
	typeId,
	name: typeId,
	ownerName: 'Me',
	color: '#fff',
	own: true,
	health,
	maxHealth: 100,
	stats: [],
	activity: ''
})

const resources = (gold: number, used = 1, cap = 10): ResourceInfo => ({
	amounts: [{ id: 'gold', name: 'Gold', amount: gold }],
	upkept: [],
	supply: true,
	supplyUsed: used,
	supplyCap: cap,
	supplies: [],
	upkeep: { tier: 0, name: 'No upkeep', income: 1 }
})

describe("the HUD's events", () => {
	it("tell a hero's level, its fall, its return and its points, from the row of heroes", () => {
		const ui = createUi()
		const events = createHudEvents(ui)
		const heard: unknown[] = []
		ui.setSlot('heroes', [hero()])
		events.on('heroLevel', (event) => heard.push(['level', event]))
		events.on('heroDied', (event) => heard.push(['died', event]))
		events.on('heroRevived', (event) => heard.push(['revived', event]))
		events.on('points', (event) => heard.push(['points', event.points]))
		ui.setSlot('heroes', [hero({ level: 4, points: 1 })])
		ui.setSlot('heroes', [hero({ level: 4, points: 1, alive: false })])
		ui.setSlot('heroes', [hero({ level: 4, points: 1, alive: true })])
		expect(heard).toEqual([
			['level', { hero: 7, name: 'Aldric', level: 4 }],
			['points', 1],
			['died', { hero: 7, name: 'Aldric' }],
			['revived', { hero: 7, name: 'Aldric' }]
		])
	})

	it('tell who is selected only when that changes, not when one of them is hurt, and the subgroup the card is about', () => {
		const ui = createUi()
		const events = createHudEvents(ui)
		const selections: (readonly number[])[] = []
		const types: (string | undefined)[] = []
		events.on('selection', (event) => selections.push(event.ids))
		events.on('subgroup', (event) => types.push(event.type))
		ui.setSelection([unit(1), unit(2, 'rifleman')])
		ui.setSubgroups([
			{ id: 'footman', name: 'Footman', count: 1, active: true, first: 1 },
			{ id: 'rifleman', name: 'Rifleman', count: 1, active: false, first: 2 }
		])
		ui.setSelection([unit(1, 'footman', 50), unit(2, 'rifleman')])
		ui.setSubgroups([
			{ id: 'footman', name: 'Footman', count: 1, active: false, first: 1 },
			{ id: 'rifleman', name: 'Rifleman', count: 1, active: true, first: 2 }
		])
		ui.setSelection([])
		ui.setSubgroups([])
		expect(selections).toEqual([[1, 2], []])
		expect(types).toEqual(['footman', 'rifleman', undefined])
	})

	it("tell an ability of the hero's panel that came off its cooldown", () => {
		const ui = createUi()
		const events = createHudEvents(ui)
		const ready: string[] = []
		const panel = (cooldown: number) =>
			({
				id: 7,
				abilities: [{ id: 'holy-light', name: 'Holy Light', cooldown }],
				spells: []
			}) as unknown as HeroPanelInfo
		ui.setSlot('hero', panel(0))
		events.on('abilityReady', (event) => ready.push(event.name))
		ui.setSlot('hero', panel(0.5))
		ui.setSlot('hero', panel(0.2))
		ui.setSlot('hero', panel(0))
		expect(ready).toEqual(['Holy Light'])
	})

	it('tell supply running out once, what the player has as it changes, the idle workers and night falling', () => {
		const ui = createUi()
		const events = createHudEvents(ui)
		const heard: unknown[] = []
		ui.setResources(resources(100))
		ui.setClock({ time: '17:00', night: false, progress: 0.9 })
		events.on('supplyCapped', (event) => heard.push(['capped', event.used, event.cap]))
		events.on('resources', (event) => heard.push(['gold', event.amounts[0].amount]))
		events.on('idleWorkers', (event) => heard.push(['idle', event.count]))
		events.on('dayPhase', (event) => heard.push(['night', event.night]))
		ui.setResources(resources(100, 10, 10))
		ui.setResources(resources(120, 10, 10))
		ui.setIdleWorkers(2)
		ui.setClock({ time: '18:00', night: true, progress: 0 })
		ui.setClock({ time: '18:30', night: true, progress: 0.1 })
		expect(heard).toEqual([
			['capped', 10, 10],
			['gold', 120],
			['idle', 2],
			['night', true]
		])
	})

	it('follow nothing for an event no one listens to any more, and stop once', () => {
		const ui = createUi()
		const events = createHudEvents(ui)
		const heard: number[] = []
		const stop = events.on('idleWorkers', (event) => heard.push(event.count))
		const other = events.on('idleWorkers', (event) => heard.push(-event.count))
		ui.setIdleWorkers(1)
		stop()
		stop()
		ui.setIdleWorkers(2)
		other()
		ui.setIdleWorkers(3)
		expect(heard).toEqual([1, -1, -2])
		// told from code, as if it happened
		events.on('idleWorkers', (event) => heard.push(event.count * 100))
		events.emit('idleWorkers', { count: 5 })
		expect(heard.at(-1)).toBe(500)
	})
})

describe('the Solid helpers', () => {
	/** A client as far as the helpers need one */
	const fake = () => {
		const client = testHudClient()
		const activated = () => client.done.filter((call) => call.what === 'activateSubgroup').map((call) => call.args[0])
		return { ui: client.ui, client, activated }
	}

	it('listen for as long as the component lives, and work out what the bottom of the HUD is about', () => {
		const { ui, client, activated } = fake()
		const heard: number[] = []
		let hud!: ReturnType<typeof useHud>
		const dispose = createRoot((dispose) => {
			onHudEvent(client, 'idleWorkers', (event) => heard.push(event.count))
			hud = useHud(client)
			return dispose
		})
		expect(hud.focus()).toBe('none')
		ui.setSelection([unit(1), unit(2, 'rifleman')])
		ui.setSubgroups([
			{ id: 'footman', name: 'Footman', count: 1, active: true, first: 1 },
			{ id: 'rifleman', name: 'Rifleman', count: 1, active: false, first: 2 }
		])
		expect(hud.focus()).toBe('group')
		expect(hud.activeSubgroup()?.id).toBe('footman')
		hud.pickSubgroup('rifleman')
		expect(activated()).toEqual([2])
		ui.setSelection([unit(1)])
		expect(hud.focus()).toBe('unit')
		ui.setIdleWorkers(4)
		dispose()
		ui.setIdleWorkers(5)
		expect(heard).toEqual([4])
	})
})
