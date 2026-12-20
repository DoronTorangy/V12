import { type Accessor, createSignal } from 'solid-js'
import { type PlayerId, type SharedGame, shareGame, type World } from '@v12-engine/engine'
import { type KeptStorage, pageStorage } from '#client/client/storage'

/*
 * Games played in this page, watched from others: through a relay (`npm run server -- --relay`), which the page shares
 * its game with (`shareGame`). `GameShare` is the side that plays: it shares the game and says how many watch.
 * `WatchingController` is the side that watches, while the game it waits for has not come.
 */

/**
 * The relay's address: `?relay=` in the page's address, else port 8788 of the machine the page came from
 *
 * @internal
 */
export function relayUrl(): string {
	return new URLSearchParams(location.search).get('relay') ?? `ws://${location.hostname || 'localhost'}:8788`
}

/** Whether the page shares what it plays under a key, from one game to the next: kept for the page's tab */
const sharingKey = (key: string) => `sharing:${key}`

function sharing(storage: KeptStorage, key: string): boolean {
	return storage.read(sharingKey(key), { where: 'session' }) === 'yes'
}

function setSharing(storage: KeptStorage, key: string, on: boolean): void {
	storage.keep(sharingKey(key), on ? 'yes' : null, { where: 'session' })
}

/**
 * Sharing a game played in the page for others to watch (`shareGame`), for as long as the game lasts: started and
 * stopped from its panel (`sharePanel`), which only shows it, so that a cinematic hiding the HUD does not stop it.
 * Once shared, the next game under the same key is shared at once too, until it is stopped: a campaign watched from
 * mission to mission
 *
 * @beta
 */
export class GameShare {
	private shared?: SharedGame
	private over = false
	private readonly state = createSignal<number | undefined>(undefined)
	private readonly words = createSignal('')
	/** How many watch it, while it is shared: nothing while it is not */
	readonly watchers: Accessor<number | undefined> = this.state[0]
	/** What it is doing, or what went wrong: "Connecting…", "Another page shares it already". Empty when there is nothing to say */
	readonly note: Accessor<string> = this.words[0]

	constructor(
		private readonly options: {
			world: World
			player: PlayerId
			key: string
			name: string
			/** Where it is kept that the tab shares under the key: the app's (`ClientRuntime.storage`), the page's when left out */
			storage?: KeptStorage
		}
	) {
		window.addEventListener('pagehide', this.leave)
		if (sharing(options.storage ?? pageStorage, options.key)) void this.start()
	}

	/**
	 * A page left may be kept frozen by the browser (its back and forward cache), with its connections open: the relay
	 * is told it is over as it goes, or watchers would wait on a game that never comes
	 */
	private readonly leave = () => this.shared?.close()

	/** What the game is called, for who watches */
	get name(): string {
		return this.options.name
	}

	/** Where it is shared through: the relay's address */
	get relay(): string {
		return relayUrl()
	}

	private say(note: string): void {
		this.words[1](note)
	}

	private changed(): void {
		this.state[1](this.shared?.state === 'shared' ? this.shared.watchers : undefined)
	}

	/** Shares the game, and the ones after it under the same key */
	async start(): Promise<void> {
		if (this.shared || this.over) return
		const { world, key, name, player } = this.options
		this.say('Connecting…')
		try {
			const game = await shareGame(world, { url: relayUrl(), key, name, player })
			if (this.over) return game.close()
			this.shared = game
			this.say('')
			setSharing(this.options.storage ?? pageStorage, key, true)
			game.onChange(() => {
				if (game.state === 'taken') this.say('Another page shares it already')
				else if (game.state === 'closed' && !this.over) this.say('The relay went away')
				if (game.state !== 'shared') this.shared = undefined
				this.changed()
			})
		} catch {
			this.say(`No relay at ${relayUrl()}: npm run server -- --relay`)
		}
		this.changed()
	}

	/** Stops sharing, and the games after it are not shared either */
	stop(): void {
		setSharing(this.options.storage ?? pageStorage, this.options.key, false)
		this.shared?.close()
		this.shared = undefined
		this.changed()
	}

	/** The game is over: watchers are told, and they wait for the next one */
	dispose(): void {
		this.over = true
		window.removeEventListener('pagehide', this.leave)
		this.shared?.close()
	}
}

/**
 * A game watched from another page, while it has not come: what it is, and what is waited for
 *
 * @beta
 */
export interface WatchingController {
	/** What is watched: the game's name */
	readonly name: string
	/** What it is waiting for, in words: "Connecting to …", "Waiting for the game to be shared" */
	readonly note: Accessor<string>
	/** Says what it is waiting for: the scene that watches does */
	say(note: string): void
}

/**
 * What a page that watches a game shows while it waits (see `WatchingController`)
 *
 * @beta
 */
export function createWatching(name: string): WatchingController {
	const [note, setNote] = createSignal('')
	return { name, note, say: setNote }
}
