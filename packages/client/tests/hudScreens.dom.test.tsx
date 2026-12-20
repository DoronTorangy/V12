/**
 * The two screens of a server, drawn in jsdom on controllers of plain signals: the lobby (seats, who is in each, the
 * settings a player may change, ready and start) and the list of games (join, watch, new game, queue, ratings)
 */
import { fake } from '#client/api/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { render } from 'solid-js/web'
import type { GameKindListing, GameListing, ServerSeat } from '@v12-engine/engine'
import type { GameListController, LobbyController } from '#client/client/screens/index'
import type { RatingsListing } from '#client/client/screens/games'
import { FindGameScreen } from '#client/ui/screens/FindGame.tsx'
import { LobbyScreen } from '#client/ui/screens/Lobby.tsx'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

function show(component: () => unknown): HTMLElement {
	const page = document.createElement('div')
	document.body.append(page)
	undo.push(render(component as never, page))
	return page
}

const seat = (player: number, extra: Partial<ServerSeat> = {}): ServerSeat => ({
	player,
	name: `Seat ${player}`,
	ai: false,
	connected: false,
	...extra
})
const text = (element: Element | null | undefined) => element?.textContent?.replace(/\s+/g, ' ').trim()

/** A lobby of plain signals, with the calls written down */
function fakeLobby(start: { seats?: ServerSeat[]; you?: number; state?: string; ready?: boolean } = {}) {
	const [seats, setSeats] = createSignal<ServerSeat[]>(start.seats ?? [])
	const [you, setYou] = createSignal<number | undefined>(start.you)
	const [state, setState] = createSignal(start.state ?? 'lobby')
	const [ready, setReady] = createSignal(start.ready ?? false)
	const [said, setSaid] = createSignal('Waiting for players')
	const [offered, setOffered] = createSignal<Record<string, unknown>>({})
	const [seatOffered, setSeatOffered] = createSignal<Record<string, unknown>>({})
	const [chatLines, setChatLines] = createSignal<{ player?: number; name: string; text: string }[]>([])
	const calls: { what: string; args: unknown[] }[] = []
	const note =
		(what: string) =>
		(...args: unknown[]) => {
			calls.push({ what, args })
		}
	const lobby = fake<LobbyController>({
		state,
		said,
		url: () => 'ws://host:8787',
		seats,
		you,
		game: () => ({ game: 'td', mode: 'duel' }),
		phase: () => 'lobby',
		settings: () => ({}),
		offered,
		seatOffered,
		name: () => 'Ada',
		ready,
		chatLines,
		chat: note('chat'),
		kick: note('kick'),
		sit: note('sit'),
		rename: note('rename'),
		setReady: note('setReady'),
		set: note('set'),
		setSeat: note('setSeat'),
		start: note('start'),
		leave: note('leave')
	})
	return { lobby, calls, setSeats, setYou, setState, setReady, setSaid, setOffered, setSeatOffered, setChatLines }
}

describe('LobbyScreen', () => {
	it('names the game and the server, lists the seats with who is in each, the teams once there are two, and ratings', async () => {
		const fake = fakeLobby({
			you: 1,
			seats: [
				seat(1, { name: 'West', connected: true, team: 1, ready: true, rating: 1500 }),
				seat(2, { name: 'East', connected: true, team: 2 }),
				seat(3, { name: 'Bot', ai: true, team: 2 }),
				seat(4, { name: 'Free', team: 2 })
			]
		})
		const page = show(() => <LobbyScreen lobby={fake.lobby} />)
		await wait()
		expect(text(page)).toContain('duel · ws://host:8787')
		const rows = [...page.querySelectorAll('[data-seat]')]
		expect(rows.map((row) => text(row.querySelector('span')))).toEqual([
			'Westteam 1you1500ready',
			'Eastteam 2East',
			'Botteam 2the computer',
			'Freeteam 2open'
		])
		expect(rows[0]!.className).toContain('border-accent')
		expect(page.querySelector('[data-rating]')!.textContent).toBe('1500')
		expect(text(page.querySelector('[data-lobby-said]'))).toBe('Waiting for players')
	})

	it('says no team where every seat has the same, or none', async () => {
		const fake = fakeLobby({ you: 1, seats: [seat(1, { connected: true, team: 1 }), seat(2, { team: 1 })] })
		const page = show(() => <LobbyScreen lobby={fake.lobby} />)
		await wait()
		expect(page.textContent).not.toContain('team')
	})

	it('offers a free seat to sit in only to who is seated in the lobby, and sits there on a click', async () => {
		const fake = fakeLobby({ you: 1, seats: [seat(1, { connected: true }), seat(2), seat(3, { ai: true })] })
		const page = show(() => <LobbyScreen lobby={fake.lobby} />)
		await wait()
		const sit = [...page.querySelectorAll('button')].filter((button) => button.textContent === 'Sit here')
		expect(sit).toHaveLength(1)
		sit[0]!.click()
		expect(fake.calls).toEqual([{ what: 'sit', args: [2] }])
		// in a game, or before a seat is held: none
		fake.setState('game')
		await wait()
		expect([...page.querySelectorAll('button')].some((button) => button.textContent === 'Sit here')).toBe(false)
	})

	it('has ready and start now for who is seated, ready turning to Not ready, and neither without a seat', async () => {
		const fake = fakeLobby({ you: 1, seats: [seat(1, { connected: true })] })
		const page = show(() => <LobbyScreen lobby={fake.lobby} />)
		await wait()
		const ready = page.querySelector<HTMLButtonElement>('[data-lobby-ready]')!
		expect(ready.textContent).toBe('Ready')
		ready.click()
		expect(fake.calls.at(-1)).toEqual({ what: 'setReady', args: [true] })
		;[...page.querySelectorAll('button')].find((button) => button.textContent === 'Start now')!.click()
		expect(fake.calls.at(-1)).toEqual({ what: 'start', args: [] })
		fake.setReady(true)
		await wait()
		expect(page.querySelector('[data-lobby-ready]')!.textContent).toBe('Not ready')
		fake.setYou(undefined)
		await wait()
		expect(page.querySelector('[data-lobby-ready]')).toBeNull()
	})

	it('renames on Enter with what was typed, and not on Enter with nothing typed', async () => {
		const fake = fakeLobby({ you: 1, seats: [seat(1, { connected: true })] })
		const page = show(() => <LobbyScreen lobby={fake.lobby} />)
		await wait()
		const name = page.querySelector<HTMLInputElement>('[data-lobby-name]')!
		expect(name.value).toBe('Ada')
		name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		expect(fake.calls).toEqual([])
		name.value = 'Bo'
		name.dispatchEvent(new Event('input', { bubbles: true }))
		name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		expect(fake.calls).toEqual([{ what: 'rename', args: ['Bo'] }])
	})

	it('draws the settings the game offers, for the lobby and for each seat, a seat’s fixed or another player’s locked', async () => {
		const fake = fakeLobby({
			you: 1,
			seats: [
				seat(1, { connected: true, settings: { race: 'orc' } }),
				seat(2, { connected: true, name: 'East' }),
				seat(3, { name: 'Open', fixed: ['race'] })
			]
		})
		fake.setOffered({ map: { label: 'Map', options: ['a', 'b'], default: 'a' } })
		fake.setSeatOffered({ race: { label: 'Race', options: ['orc', 'human'], labels: { orc: 'Orcs' }, default: 'human' } })
		const page = show(() => <LobbyScreen lobby={fake.lobby} />)
		await wait()
		expect(page.querySelector('[data-lobby-settings]')!.textContent).toContain('Map')
		const races = [...page.querySelectorAll('[data-seat-settings]')]
		expect(races).toHaveLength(3)
		const trigger = (label: string) => page.querySelector<HTMLElement>(`[aria-label="${label}"]`)
		expect(text(page.querySelector('[data-seat="1"] [data-seat-settings]'))).toContain('Orcs')
		// one's own seat may be changed; another player's may not, nor one the map fixes
		const disabled = (label: string) => {
			const element = trigger(label)!
			return (element as HTMLButtonElement).disabled || element.hasAttribute('data-disabled') || element.getAttribute('aria-disabled') === 'true'
		}
		expect(disabled('Race of Seat 1')).toBe(false)
		expect(disabled('Race of East')).toBe(true)
		expect(disabled('Race of Open')).toBe(true)
	})

	it('shows what is said in the lobby, and says a line on Enter, not an empty one (RV86)', async () => {
		const fake = fakeLobby({ you: 1, seats: [seat(1, { connected: true })] })
		fake.setChatLines([
			{ player: 2, name: 'East', text: 'gl hf' },
			{ name: 'A watcher', text: 'go west' }
		])
		const page = show(() => <LobbyScreen lobby={fake.lobby} />)
		await wait()
		const chat = page.querySelector('[data-lobby-chat]')!
		expect([...chat.querySelectorAll('li')].map((line) => text(line))).toEqual(['East: gl hf', 'A watcher: go west'])
		const field = chat.querySelector<HTMLInputElement>('input')!
		field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		field.value = 'you too'
		field.dispatchEvent(new InputEvent('input', { bubbles: true }))
		field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		expect(fake.calls.filter((call) => call.what === 'chat')).toEqual([{ what: 'chat', args: ['you too'] }])
		expect(field.value).toBe('')
	})

	it('offers a vote to let another seated player go, with how it stands, and none on one’s own seat or the computer’s (RV86)', async () => {
		const fake = fakeLobby({
			you: 1,
			seats: [
				seat(1, { connected: true }),
				seat(2, { connected: true, name: 'East', kick: { votes: 1, needed: 2 } }),
				seat(3, { ai: true, name: 'Bot' })
			]
		})
		const page = show(() => <LobbyScreen lobby={fake.lobby} />)
		await wait()
		const kicks = [...page.querySelectorAll<HTMLButtonElement>('[data-seat-kick]')]
		expect(kicks.map((button) => text(button))).toEqual(['Kick (1/2)'])
		kicks[0].click()
		expect(fake.calls.filter((call) => call.what === 'kick')).toEqual([{ what: 'kick', args: [2] }])
	})

	it('offers a team and a colour for each seat, a colour another seat holds not to be had (RV86)', async () => {
		const fake = fakeLobby({
			you: 1,
			seats: [
				seat(1, { connected: true, team: 1, settings: { team: '1', color: '1' } }),
				seat(2, { connected: true, name: 'East', team: 2, settings: { team: '2', color: '2' } })
			]
		})
		fake.setSeatOffered({
			team: { label: 'Team', options: ['1', '2'], labels: { 1: 'Team 1', 2: 'Team 2' }, default: '1' },
			color: { label: 'Colour', options: ['1', '2', '3'], labels: { 1: 'Blue', 2: 'Red', 3: 'Teal' }, default: '1', unique: true }
		})
		const page = show(() => <LobbyScreen lobby={fake.lobby} />)
		await wait()
		// the team is chosen, not said beside the name as well
		expect(text(page.querySelector('[data-seat="2"] span'))).not.toContain('team 2')
		const options = [...page.querySelectorAll<HTMLSelectElement>('[data-seat="1"] select')].flatMap((select) => [...select.options])
		const colour = (value: string) => options.find((option) => option.value === value && option.textContent !== `Team ${value}`)!
		expect(colour('2').disabled).toBe(true)
		expect(colour('3').disabled).toBe(false)
	})
})

const game = (room: string, extra: Partial<GameListing> = {}): GameListing => ({
	room,
	game: 'td',
	mode: 'duel',
	phase: 'lobby',
	players: 1,
	free: 1,
	computer: 0,
	watchers: 0,
	settings: {},
	draining: false,
	...extra
})

function fakeGames(start: { games?: GameListing[]; kinds?: GameKindListing[] } = {}) {
	const [games, setGames] = createSignal<GameListing[]>(start.games ?? [])
	const [kinds] = createSignal<GameKindListing[]>(start.kinds ?? [])
	const [said, setSaid] = createSignal('')
	const [draining, setDraining] = createSignal(false)
	const [waiting, setWaiting] = createSignal<{ kind: string; waiting: number; needed: number } | undefined>()
	const [ratings, setRatings] = createSignal<RatingsListing | undefined>()
	const calls: { what: string; args: unknown[] }[] = []
	const note =
		(what: string, result?: unknown) =>
		(...args: unknown[]) => {
			calls.push({ what, args })
			return result
		}
	const controller = fake<GameListController>({
		games,
		said,
		draining,
		kinds,
		server: 'ws://host:8787',
		waiting,
		ratings,
		make: note('make', Promise.resolve('r')),
		refresh: note('refresh', Promise.resolve()),
		refreshRatings: note('refreshRatings', Promise.resolve()),
		start: note('start'),
		stop: note('stop'),
		address: (listing: GameListing) => listing.room,
		queue: note('queue'),
		leaveQueue: note('leaveQueue'),
		join: note('join'),
		watch: note('watch')
	})
	return { controller, calls, setGames, setSaid, setDraining, setWaiting, setRatings }
}

describe('FindGameScreen', () => {
	it('starts reading the list as it shows and stops as it goes, and says there are no games yet', async () => {
		const fake = fakeGames()
		const page = show(() => <FindGameScreen games={fake.controller} leave={() => {}} />)
		await wait()
		expect(fake.calls.map((call) => call.what)).toEqual(['start', 'refreshRatings'])
		expect(text(page)).toContain('No games at ws://host:8787 yet.')
		undo.pop()!()
		expect(fake.calls.at(-1)).toEqual({ what: 'stop', args: [] })
	})

	it('says what went wrong before anything else, and that a stopping server takes no new games (Create off)', async () => {
		const kind: GameKindListing = { id: 'duel', name: 'Duel', settings: {} }
		const fake = fakeGames({ kinds: [kind] })
		const page = show(() => <FindGameScreen games={fake.controller} leave={() => {}} />)
		fake.setDraining(true)
		await wait()
		expect(text(page)).toContain('This server is stopping: it takes no new games.')
		expect(page.querySelector<HTMLButtonElement>('[data-new-game] button:last-of-type')!.disabled).toBe(true)
		fake.setSaid('The server is not there.')
		await wait()
		expect(text(page)).toContain('The server is not there.')
	})

	it('lists each game with where it is at; Join for one waiting for players with a free seat, Watch for one not over', async () => {
		const fake = fakeGames({
			games: [
				game('a', { settings: { map: 'Ford' }, computer: 1, watchers: 2, rating: 1400 }),
				game('b', { phase: 'game', free: 0, players: 2 }),
				game('c', { phase: 'ended' }),
				game('d', { free: 0 }),
				game('e', { draining: true })
			]
		})
		const page = show(() => <FindGameScreen games={fake.controller} leave={() => {}} />)
		await wait()
		const row = (room: string) => page.querySelector(`[data-game="${room}"]`)!
		expect(text(row('a'))).toContain('duel · Ford · a')
		expect(text(row('a'))).toContain('Waiting for players · 1 playing, 1 free · 1 computer · 2 watching · rated 1400')
		const labels = (room: string) => [...row(room).querySelectorAll('button')].map((button) => button.textContent)
		expect(labels('a')).toEqual(['Join', 'Watch'])
		expect(labels('b')).toEqual(['Watch'])
		expect(text(row('b'))).toContain('Playing')
		expect(labels('c')).toEqual([])
		expect(text(row('c'))).toContain('Over')
		expect(labels('d')).toEqual(['Watch'])
		expect(labels('e')).toEqual(['Watch'])
		row('a').querySelectorAll('button')[0]!.click()
		row('a').querySelectorAll('button')[1]!.click()
		expect(fake.calls.slice(-2).map((call) => call.what)).toEqual(['join', 'watch'])
	})

	it('makes a game of a kind with its settings as chosen, and queues for one that matches, waiting and cancelling', async () => {
		const kind: GameKindListing = {
			id: 'duel',
			name: 'Duel',
			queue: 'ws://host/q',
			needed: 2,
			settings: { map: { label: 'Map', options: ['a', 'b'], default: 'b' } }
		}
		const fake = fakeGames({ kinds: [kind] })
		const page = show(() => <FindGameScreen games={fake.controller} leave={() => {}} />)
		await wait()
		const section = page.querySelector('[data-new-game="duel"]')!
		expect(text(section)).toContain('New game: Duel')
		const button = (label: string) => [...section.querySelectorAll('button')].find((each) => each.textContent === label)!
		button('Create').click()
		expect(fake.calls.at(-1)).toEqual({ what: 'make', args: ['duel', {}] })
		button('Play now').click()
		expect(fake.calls.at(-1)).toEqual({ what: 'queue', args: ['duel'] })
		fake.setWaiting({ kind: 'duel', waiting: 1, needed: 0 })
		await wait()
		expect(text(page.querySelector('[data-waiting="duel"]'))).toBe('Waiting for players: 1 of 2')
		button('Cancel').click()
		expect(fake.calls.at(-1)).toEqual({ what: 'leaveQueue', args: [] })
	})

	it('shows the best of the mode with the player’s own place, and Refresh and Back do what they say', async () => {
		const leave = vi.fn()
		const fake = fakeGames()
		const page = show(() => <FindGameScreen games={fake.controller} leave={leave} />)
		fake.setRatings({
			mode: 'duel',
			modes: ['duel'],
			top: [
				{ id: 'x', place: 1, name: 'Ada', rating: 1600, games: 10, wins: 7 },
				{ id: 'me', place: 2, name: 'Me', rating: 1500, games: 4, wins: 2 }
			],
			player: { id: 'me', place: 2, name: 'Me', rating: 1500, games: 4, wins: 2 }
		})
		await wait()
		expect(text(page.querySelector('[data-rated="1"]'))).toBe('1.Ada16007 of 10 won')
		expect(page.querySelector('[data-rated="2"]')!.className).toContain('text-accent')
		expect(page.querySelector('[data-rated="1"]')!.className).not.toContain('text-accent')
		expect(text(page.querySelector('[data-own-rating]'))).toBe('You: 2. with 1500 (2 of 4 won)')
		const button = (label: string) => [...page.querySelectorAll('button')].find((each) => each.textContent === label)!
		button('Refresh').click()
		expect(fake.calls.slice(-2).map((call) => call.what)).toEqual(['refresh', 'refreshRatings'])
		expect(fake.calls.at(-1)!.args).toEqual(['duel'])
		button('Back').click()
		expect(leave).toHaveBeenCalled()
	})
})
