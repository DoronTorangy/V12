/**
 * The mode's page until its own screens are there. By the address:
 *
 * - `/centuries.html`: the whole map with nine computers, in the page
 * - `?map=lane`: the one lane, one against one
 * - `?hero=skyquiver&vow=rc.mend`: as whom, without being asked
 * - `?delay=80`: the same through a connection that takes so many milliseconds there and back, to feel what online is like
 * - `?server=ws://localhost:8787`: online (`npm run centuries`)
 */
import { launch } from '@v12-engine/client'
import '@v12-engine/client/styles.css'
import '@v12-engine/client/fonts.css'
import { connect, createWorldFromMap, type GameSession, loopback, openSocket, SessionHost, type World } from '@v12-engine/engine'
import { askWho, placeOf } from './look/pick'
import { laneMap } from './maps/lane'
import { tithefield } from './maps/tithefield'
import { begin, SEATS } from './match'
import { LINE, SIDES } from './numbers'
import { rules } from './rules'

const asked = new URLSearchParams(location.search)
const server = asked.get('server')
const delay = asked.get('delay')
const named = { hero: asked.get('hero') ?? undefined, vow: asked.get('vow') ?? undefined }
// (online the seat and who sits in it are the server's to say)
const pick = named.hero || server ? named : await askWho(document.querySelector<HTMLElement>('#game')!)
/** One's own seat is that of the place one's hero is made for: the others take the lanes that are left. On the one lane, the first */
const me = SIDES.sworn.seats[asked.get('map') === 'lane' ? 0 : placeOf(pick.hero)]
const game = rules.view(() => import('./look/view').then((module) => module.view))

async function against(): Promise<World> {
	const world = await createWorldFromMap({
		map: asked.get('map') === 'lane' ? laneMap() : tithefield(),
		rules: game.toRules(),
		seed: 1 + Math.floor(Math.random() * 1e6)
	})
	begin(world, { [me]: pick, [SIDES.forsworn.seats[0]]: { hero: asked.get('against') ?? undefined } })
	if (!asked.has('alone')) for (const seat of SEATS) if (seat !== me && world.players.has(seat)) world.computers.seat(seat)
	return world
}

/** Through a connection as slow as asked: everything goes as it does online, in one page */
async function delayed(milliseconds: number): Promise<GameSession> {
	const world = await against()
	const [page, server] = loopback({ latency: milliseconds / 2, jitter: Number(asked.get('jitter') ?? 0), loss: Number(asked.get('loss') ?? 0) })
	const host = new SessionHost(world, { sendRate: Number(asked.get('rate') ?? LINE.sendRate), ownsWorld: true })
	const joining = connect(page, { rules: game.toRules(), limits: LINE.player })
	host.connect(me, server)
	host.start()
	return joining
}

async function online(url: string): Promise<GameSession> {
	const transport = await openSocket(url)
	const joining = connect(transport, { rules: game.toRules(), limits: LINE.player })
	transport.send(JSON.stringify({ type: 'join', name: asked.get('name') ?? 'Player' }))
	return joining
}

const launched = launch({
	target: '#game',
	game,
	player: me,
	...(server ? { session: () => online(server) } : delay !== null ? { session: () => delayed(Number(delay)) } : { world: against })
})
const QUICK = 'centuries:quick-cast'
void launched.ready.then((client) => {
	// a key casts at the pointer at once, until the player says otherwise
	if (!localStorage.getItem(QUICK)) {
		localStorage.setItem(QUICK, '1')
		client.controller.setQuickCast(true)
	}
})
Object.assign(window, { launched })
