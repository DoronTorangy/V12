/** A match of The Red Centuries as the client plays it: against computers in the page, the same through a slow line, or a seat on a server */
import { assembleClient, type GameClient, type GameView, loadBeside, loadGame, prepareGame } from '@v12-engine/client'
import { asGameScene, type GameScene } from '@v12-engine/client/app'
import { connect, createWorldFromMap, type GameSession, loopback, openSocket, type RemoteSession, SessionHost, type World } from '@v12-engine/engine'
import { inTheDark } from '../../menu/stage/curtain'
import { dressed } from '../maps/dressed'
import { laneMap } from '../maps/lane'
import { begin, SEATS } from '../match'
import { LINE } from '../numbers'
import { beginPractice } from '../practice'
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
	/** No match: the field with nobody on it but who is asked for (`practice.ts`) */
	practice?: boolean
	line?: Line
	/**
	 * Who sits down with whom, where that is still being picked as the match is put up (the Vigil): the field is made meanwhile, beside the picture looked at,
	 * and everybody is set down on it once they are known. Nothing comes of it where the pick was left
	 */
	sworn?: Promise<Picks | undefined>
	/** The heroes who will most likely be in it: fetched as soon as the field stands */
	likely?: () => readonly string[]
	/** Waited for with everything ready: what is still to be seen before the match comes on (the two sides face to face) */
	gate?: Promise<unknown>
	/** Told how far the match is in being put up, 0 to 1 */
	tells?: (share: number) => void
	/** A seat on a server: one taken already, or one to be taken as the match opens */
	online?: { session: () => Promise<GameSession>; reconnect?: (session: RemoteSession) => Promise<void> }
}

export const game = rules.view(() => import('../look/view').then((module) => module.view))

/** The match that is next, or on: what a scene opened by its name alone plays */
let setup: Setup = { map: 'tithefield', me: seatOf(kept().hero), picks: { [seatOf(kept().hero)]: kept() } }
export const setUp = (next: Setup): void => void (setup = next)
export const setupNow = (): Setup => setup

const landOf = async (map: Setup['map']) => (map === 'lane' ? laneMap() : dressed())

const fieldOf = async ({ map }: Setup): Promise<World> =>
	createWorldFromMap({ map: await landOf(map), rules: game.toRules(), seed: 1 + Math.floor(Math.random() * 1e6) })

/** Everybody set down on the field, and the computers in their seats */
function sitDown(world: World, { me, picks, alone, practice }: Setup): World {
	if (practice) {
		beginPractice(world, me, picks[me])
		return world
	}
	begin(world, picks)
	if (!alone) for (const seat of SEATS) if (seat !== me && world.players.has(seat)) world.computers.seat(seat)
	return world
}

const against = async (setup: Setup): Promise<World> => sitDown(await fieldOf(setup), setup)

/** Through a connection as slow as asked: everything goes as it does online, in one page */
async function delayed(setup: Setup, { delay, jitter = 0, loss = 0, rate = LINE.sendRate }: Line): Promise<GameSession> {
	const world = await against(setup)
	const [page, server] = loopback({ latency: delay / 2, jitter, loss })
	const host = new SessionHost(world, { sendRate: rate, ownsWorld: true })
	const joining = connect(page, { rules: game.toRules(), limits: LINE.player, predict: LINE.predict })
	host.connect(setup.me, server)
	host.start()
	const session = await joining
	// (behind the two sides face to face nothing is played yet: the clock starts as the match is seen)
	if (setup.gate) {
		host.speed = 0
		void setup.gate.then(() => (host.speed = 1))
	}
	return session
}

/** The first free seat of a server, without its lobby: what an address with `?server=` asks for */
export async function seatAt(url: string, name: string): Promise<GameSession> {
	const transport = await openSocket(url)
	const joining = connect(transport, { rules: game.toRules(), limits: LINE.player, predict: LINE.predict })
	transport.send(JSON.stringify({ type: 'join', name }))
	return joining
}

/** A match's files, its models and its first frames, made while something else is looked at: what it then starts with is there already */
async function ready(client: GameClient, from: number, to: number, tells: (share: number) => void): Promise<void> {
	const part = (share: number) => tells(from + (to - from) * share)
	await client.preload(undefined, ({ done, total }) => part(total ? (0.7 * done) / total : 0))
	part(0.7)
	await client.prepare()
	part(1)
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
		let now = setup
		const { online, line, sworn, tells = () => {} } = now
		// (what is looked at meanwhile goes before the loading, a few milliseconds of each frame)
		const hurry = now.gate ? loadBeside() : () => {}
		void now.gate?.then(hurry)
		const loaded = await loadGame(game)
		// (through a line the world is run at its other end from the first: it begins with everybody in it)
		if (sworn && line) now = { ...now, picks: (await sworn) ?? now.picks }
		const waits = sworn && !line
		tells(0.05)
		const prepared = await prepareGame({
			game: loaded,
			...(progress && { progress }),
			...(navigation && { navigation }),
			...(online
				? { session: online.session }
				: line
					? { session: () => delayed(now, line) }
					: { world: () => (waits ? fieldOf(now) : against(now)) }),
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
		if (now.gate) {
			tells(0.3)
			await ready(client, 0.3, waits ? 0.6 : 1, tells)
			if (waits) {
				void client.preload({ models: [...(now.likely?.() ?? [])] })
				const picks = await sworn
				// (the pick was left: whoever asked for the match takes it away again)
				if (!picks || !prepared.local) return client
				sitDown(prepared.local.world, { ...now, picks })
				await ready(client, 0.6, 1, tells)
			}
			tells(1)
		}
		await now.gate
		return client
	}
})
