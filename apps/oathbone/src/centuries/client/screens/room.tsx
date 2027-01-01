/** A room on a server one of the players runs (`npm run centuries`): its address, who sits where as whom, and the match once everybody is ready */
import { createLobby } from '@v12-engine/client'
import type { SceneOpenContext } from '@v12-engine/client/app'
import type { ServerSeat } from '@v12-engine/engine'
import { createEffect, createSignal, For, type JSX, on, onCleanup, onMount, Show } from 'solid-js'
import { HEROES } from '../../heroes/index'
import { SIDE_IDS, SIDES } from '../../numbers'
import { DRAWN } from '../../match'
import { vows } from '../../vows'
import { face, keep, kept } from '../kit'
import { game, setUp } from '../playing'

const KEPT = 'centuries:server'
export const SIDE_NAMES = { sworn: 'The Sworn', forsworn: 'The Forsworn' } as const

const lastServer = () => {
	try {
		return localStorage.getItem(KEPT) ?? `ws://${location.hostname || 'localhost'}:8787`
	} catch {
		return 'ws://localhost:8787'
	}
}

export function Room(props: { goTo: SceneOpenContext['goTo']; back: () => void; sound: (name: string, volume?: number) => void }): JSX.Element {
	const lobby = createLobby()
	const [address, setAddress] = createSignal(lastServer())
	const [trying, setTrying] = createSignal(false)
	const [wrong, setWrong] = createSignal('')
	let field: HTMLInputElement | undefined
	let gone = false
	const inside = () => lobby.state() === 'lobby' && lobby.you() !== undefined
	onMount(() => field?.select())
	onCleanup(() => {
		gone = true
		if (lobby.state() !== 'playing') lobby.leave()
	})
	/** Seconds after which a server that says nothing is given up */
	const WAITS = 10
	const giveUp = (why: string) => {
		lobby.leave()
		setTrying(false)
		setWrong(why)
	}
	createEffect(() => lobby.state() === 'watching' && giveUp('A match is being played there. Come back when it is over'))
	const enter = async () => {
		const typed = address().trim()
		if (!typed || trying()) return
		const url = /^wss?:\/\//.test(typed) ? typed : `ws://${typed}`
		setWrong('')
		setTrying(true)
		const waited = setTimeout(() => !inside() && giveUp('The server has no room to offer now'), WAITS * 1000)
		props.sound('press-iron')
		try {
			localStorage.setItem(KEPT, url)
		} catch {
			// (typed again the next time)
		}
		try {
			const session = await lobby.join({ url, rules: game.toRules() })
			if (gone) return
			setUp({
				map: 'tithefield',
				me: lobby.you() ?? session.playerId,
				picks: {},
				online: { session: () => Promise.resolve(session), reconnect: (dropped) => lobby.reconnect(dropped) }
			})
			props.goTo({ id: 'match' })
		} catch (error) {
			if (!gone)
				setWrong(
					lobby.state() === 'refused'
						? lobby.said()
						: error instanceof URIError || error instanceof SyntaxError
							? 'That is no address'
							: `No server answers at ${url}`
				)
		} finally {
			clearTimeout(waited)
			setTrying(false)
		}
	}
	const mine = () => lobby.seats().find(({ player }) => player === lobby.you())
	/** When one last asked for another seat, until one sits there: what is chosen meanwhile is for that one */
	let moving = -Infinity
	/** What one plays goes along to whatever seat one takes, from the first on */
	createEffect(
		on(
			() => inside() && lobby.you(),
			(seat) => {
				if (!seat) return
				moving = -Infinity
				const { hero, vow } = kept()
				lobby.setSeat(seat, 'hero', hero)
				lobby.setSeat(seat, 'vow', vow)
			}
		)
	)
	/** Who of one's side has a hero already */
	const taken = (hero: string) => {
		const ours = SIDE_IDS.map((side) => SIDES[side].seats as readonly number[]).find((seats) => seats.includes(lobby.you()!)) ?? []
		return lobby
			.seats()
			.some(({ player, connected, settings }) => player !== lobby.you() && connected && ours.includes(player) && settings?.hero === hero)
	}
	const choose = (setting: 'hero' | 'vow', value: string) => {
		keep({ ...kept(), [setting]: value })
		if (performance.now() - moving > 1000) lobby.setSeat(lobby.you()!, setting, value)
	}
	/** To another seat; the one left draws for itself again */
	const sit = (to: number) => {
		moving = performance.now()
		lobby.setSeat(lobby.you()!, 'hero', DRAWN)
		lobby.sit(to)
	}
	const Seat = (seat: { of: ServerSeat | undefined; at: number }) => {
		const you = () => seat.at === lobby.you()
		const free = () => !seat.of?.connected && !seat.of?.ai
		return (
			<li classList={{ 'rcc-you': you() }}>
				<Show
					when={!free()}
					fallback={
						<button type='button' class='rcc-sit' onClick={() => sit(seat.at)}>
							Sit here
						</button>
					}
				>
					<Show when={HEROES.find(({ unit }) => unit.id === seat.of?.settings?.hero)}>
						{(part) => <img src={face(part().unit.id)} alt={part().unit.name} />}
					</Show>
					<b>{you() ? lobby.name() : seat.of?.ai ? 'Computer' : seat.of?.name}</b>
					<span>{seat.of?.ready && !seat.of.ai ? 'Ready' : ''}</span>
				</Show>
			</li>
		)
	}
	return (
		<main class='rcc-sheet rcc-room'>
			<header>
				<h1>A room of your own</h1>
				<button type='button' class='rcc-back' onClick={() => props.back()}>
					Back
				</button>
			</header>
			<Show
				when={inside()}
				fallback={
					<form
						onSubmit={(event) => {
							event.preventDefault()
							void enter()
						}}
					>
						<p>One of you runs the server; everybody else needs its address.</p>
						<label>
							<span>Address</span>
							<input
								ref={field}
								name='server'
								value={address()}
								spellcheck={false}
								autocomplete='off'
								onInput={(event) => setAddress(event.currentTarget.value)}
							/>
						</label>
						<button type='submit' class='rcc-key' disabled={trying()}>
							{trying() ? 'Knocking…' : 'Go in'}
						</button>
						<Show when={wrong()}>
							<p class='rcc-wrong' role='alert'>
								{wrong()}
							</p>
						</Show>
					</form>
				}
			>
				<div class='rcc-sides'>
					<For each={SIDE_IDS}>
						{(side) => (
							<section class={`rcc-${side}`}>
								<h2>{SIDE_NAMES[side]}</h2>
								<ul>
									<For each={SIDES[side].seats.filter((at) => lobby.seats().some(({ player }) => player === at))}>
										{(at) => <Seat at={at} of={lobby.seats().find(({ player }) => player === at)} />}
									</For>
								</ul>
							</section>
						)}
					</For>
				</div>
				<footer>
					<label>
						<span>Hero</span>
						<select value={mine()?.settings?.hero} onChange={(event) => choose('hero', event.currentTarget.value)}>
							<For each={HEROES}>
								{({ unit }) => (
									<option value={unit.id} disabled={taken(unit.id)}>
										{unit.name}
									</option>
								)}
							</For>
						</select>
					</label>
					<label>
						<span>Vow</span>
						<select value={mine()?.settings?.vow} onChange={(event) => choose('vow', event.currentTarget.value)}>
							<For each={vows}>{({ id, name }) => <option value={id}>{name}</option>}</For>
						</select>
					</label>
					<button type='button' class='rcc-key' aria-pressed={lobby.ready()} onClick={() => lobby.setReady(!lobby.ready())}>
						{lobby.ready() ? 'Not ready after all' : 'Ready'}
					</button>
					<button type='button' class='rcc-plain' onClick={() => lobby.start()}>
						Start now, computers in the free seats
					</button>
				</footer>
			</Show>
		</main>
	)
}
