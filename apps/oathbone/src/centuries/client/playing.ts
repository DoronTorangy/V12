/** A match of The Red Centuries as the client plays it: against computers in the page, the same through a slow line, or a seat on a server */
import { assembleClient, type GameClient, type GameView, loadGame, prepareGame } from '@v12-engine/client'
import { asGameScene, type GameScene } from '@v12-engine/client/app'
import { connect, createWorldFromMap, type GameSession, loopback, openSocket, type RemoteSession, SessionHost, type World } from '@v12-engine/engine'
import { inTheDark } from '../../menu/stage/curtain'
import { dressed } from '../maps/dressed'
import { laneMap } from '../maps/lane'
import { begin, SEATS } from '../match'
import { LINE } from '../numbers'
import { rules } from '../rules'
import { CORE } from '../units'
import { type Picks, seatOf } from './draft'
import { kept } from './kit'
import { clientView, watched } from './over'

/** A connection played through in one page: how long it takes there and back, and how badly, in milliseconds and shares */
export interface Line {
	delay: number
	jitter?: number
	loss?: number
	rate?: number
}

export interface Setup {
	map: 'tithefield' | 'lane'
	/** The player's own seat, and who sits down with whom */
	me: number
	picks: Picks
	/** Nobody else plays */
	alone?: boolean
	line?: Line
	/** Waited for with everything ready: what is still to be seen before the match comes on (the other side, in the Vigil) */
	gate?: Promise<unknown>
	/** A seat on a server: one taken already, or one to be taken as the match opens */
	online?: { session: () => Promise<GameSession>; reconnect?: (session: RemoteSession) => Promise<void> }
}

export const game = rules.view(() => import('../look/view').then((module) => module.view))

/** The match that is next, or on: what a scene opened by its name alone plays */
let setup: Setup = { map: 'tithefield', me: seatOf(kept().hero), picks: { [seatOf(kept().hero)]: kept() } }
export const setUp = (next: Setup): void => void (setup = next)
export const setupNow = (): Setup => setup

const landOf = async (map: Setup['map']) => (map === 'lane' ? laneMap() : dressed())

async function against({ map, me, picks, alone }: Setup): Promise<World> {
	const world = await createWorldFromMap({
		map: await landOf(map),
		rules: game.toRules(),
		seed: 1 + Math.floor(Math.random() * 1e6)
	})
	begin(world, picks)
	if (!alone) for (const seat of SEATS) if (seat !== me && world.players.has(seat)) world.computers.seat(seat)
	return world
}

/** Through a connection as slow as asked: everything goes as it does online, in one page */
async function delayed(setup: Setup, { delay, jitter = 0, loss = 0, rate = LINE.sendRate }: Line): Promise<GameSession> {
	const world = await against(setup)
	const [page, server] = loopback({ latency: delay / 2, jitter, loss })
	const host = new SessionHost(world, { sendRate: rate, ownsWorld: true })
	const joining = connect(page, { rules: game.toRules(), limits: LINE.player, predict: LINE.predict })
	host.connect(setup.me, server)
	host.start()
	return joining
}

/** The first free seat of a server, without its lobby: what an address with `?server=` asks for */
export async function seatAt(url: string, name: string): Promise<GameSession> {
	const transport = await openSocket(url)
	const joining = connect(transport, { rules: game.toRules(), limits: LINE.player, predict: LINE.predict })
	transport.send(JSON.stringify({ type: 'join', name }))
	return joining
}

const QUICK = 'centuries:quick-cast'

/** The match's scene. What is played is said before it is opened (`setUp`) */
export const matchScene: GameScene = asGameScene({
	id: 'match',
	name: rules.name,
	exit: { label: 'Leave the match', scene: { id: 'home' } },
	replays: false,
	// (from the Vigil the other side is looked at meanwhile; from anywhere else the dark comes down until it is there)
	loading: () => (setup.gate ? undefined : inTheDark),
	async load({ canvas, overlay, client: asked, runtime, navigation, progress, goTo }) {
		const now = setup
		const loaded = await loadGame(game)
		const { online, line } = now
		const prepared = await prepareGame({
			game: loaded,
			...(progress && { progress }),
			...(navigation && { navigation }),
			...(online ? { session: online.session } : line ? { session: () => delayed(now, line) } : { world: () => against(now) }),
			player: now.me,
			onStart: () => {},
			debug: runtime.dev
		})
		const cores = (await landOf(now.map)).objects.filter(({ type }) => type === CORE)
		const view: GameView = clientView(loaded.view, { goTo, me: now.me, cores })
		const client: GameClient = await assembleClient(prepared, {
			...asked,
			canvas,
			overlay,
			view,
			runtime,
			...(online?.reconnect && { reconnect: online.reconnect })
		})
		// a key casts at the pointer at once, until the player says otherwise
		try {
			if (!localStorage.getItem(QUICK)) {
				localStorage.setItem(QUICK, '1')
				client.controller.setQuickCast(true)
			}
		} catch {
			// (a browser that keeps nothing)
		}
		watched(client)
		await now.gate
		return client
	}
})
