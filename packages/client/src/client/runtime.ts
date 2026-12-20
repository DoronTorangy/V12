/*
 * What one app of the page runs with (C8): made by `launch`, `startApp` and `openEditor`, handed through to the parts
 * that need it, so that two apps (two games, a game and an editor) on one page or one origin each run with their own.
 * What was set for the whole page before (`setStoragePrefix`, …) is its.
 */
import { type Accessor, createSignal, type Setter } from 'solid-js'
import type { AppMixer, MixerOptions } from './AppMixer'
import { isDev, type OpenCode } from './dev'
import { type GroundWorkerLike, GroundWorks } from './groundWorks'
import type { SavedGame } from './saves'
import type { SettingsStore } from './settings'
import { KeptStorage, pageStorage } from './storage'
import type { Store } from './store'
import type { WorldWorkerLike } from '@v12-engine/engine'

/**
 * What a runtime is made with
 *
 * @beta
 */
export interface RuntimeOptions {
	/** The name in front of everything the app keeps in the browser: `v12` when left out */
	storagePrefix?: string
	/**
	 * The worker the ground's textures are made in (`serveGroundTextures` in its file), or what makes it at the first
	 * texture: this thread when left out
	 */
	groundWorker?: GroundWorkerLike | (() => GroundWorkerLike)
	/**
	 * Whether the app is one being developed: the debug tools on, the console's handle on the game. As the bundler says
	 * when left out (`isDev`): a built game that keeps its debug tools says yes
	 */
	dev?: boolean
	/**
	 * What opens the project's code at a place, for the console's lines of a stack: none to offer when left out (the map
	 * editor sets it where its dev server's plugin is there: `openCode`)
	 */
	openCode?: OpenCode
	/**
	 * Where the app keeps what the player saves and sets, in the place of the browser's (`browserSaves`,
	 * `browserSettings` under `storagePrefix`): a store of files in a desktop app's folder, a server's. Each one left
	 * out is the browser's
	 */
	stores?: RuntimeStores
	/** How the app's mix is, as it starts (`ClientRuntime.mixer`): a game's own buses, the duck, a low-pass on pause, snapshots */
	mixer?: MixerOptions
}

/**
 * The stores an app keeps the player's things in, where they are not the browser's (`RuntimeOptions.stores`)
 *
 * @beta
 */
export interface RuntimeStores {
	/** The saved games: of every game the app plays, its campaign's missions among them */
	saves?: Store<SavedGame>
	/** The settings: those of the settings screen, and those a game reads as it starts */
	settings?: SettingsStore
}

/**
 * What one app of the page runs with: where it keeps things in the browser (`storage`), where its ground's textures
 * are made and kept (`ground`), whether it is being developed (`dev`) and what opens its code (`openCode`)
 *
 * @beta
 */
export class ClientRuntime {
	/** What the app keeps in the browser, under its name */
	readonly storage: KeptStorage
	/** Where it keeps the player's saves and settings, where not in the browser (`RuntimeOptions.stores`): none of them when it was given none */
	readonly stores: RuntimeStores
	/** Where the ground's textures made in code are made (its worker, or this thread) and kept, for the app's life */
	readonly ground: GroundWorks
	/** Whether the app is one being developed (`RuntimeOptions.dev`) */
	readonly dev: boolean
	private readonly mixerOptions: MixerOptions | undefined
	private mixerMade?: Promise<AppMixer>
	/**
	 * The worker the app's campaign missions play their simulation in (`StartAppOptions.worker`), made as it is first
	 * asked for and kept for the app's life: none where the app gives none
	 *
	 * @internal
	 */
	simulation?: () => WorldWorkerLike
	private readonly disposing: (() => void)[] = []
	private readonly openCodeNow: [Accessor<OpenCode | undefined>, Setter<OpenCode | undefined>]

	constructor(options: RuntimeOptions = {}) {
		this.storage = options.storagePrefix ? new KeptStorage(options.storagePrefix) : pageStorage
		this.stores = options.stores ?? {}
		this.ground = new GroundWorks(options.groundWorker)
		this.dev = options.dev ?? isDev()
		this.mixerOptions = options.mixer
		this.openCodeNow = createSignal<OpenCode | undefined>(options.openCode)
	}

	/**
	 * What opens the project's code at a place (a line of a stack in the console), where there is something to: a signal,
	 * the console offers to open a place only while it is set. The map editor sets it while its dev server's plugin is there
	 */
	get openCode(): OpenCode | undefined {
		return this.openCodeNow[0]()
	}

	set openCode(open: OpenCode | undefined) {
		this.openCodeNow[1](() => open)
	}

	/**
	 * The sound of the whole app (`AppMixer`), one for as long as it stands: what its scenes attach to, and music goes from
	 * scene to scene through. Fetched as it is first asked for: an app with no sound fetches none of it
	 */
	mixer(): Promise<AppMixer> {
		return (this.mixerMade ??= import('./AppMixer').then((module) => new module.AppMixer({ ...this.mixerOptions, storage: this.storage })))
	}

	/** Told as the app goes: what was kept for its life goes with it */
	onDispose(listener: () => void): void {
		this.disposing.push(listener)
	}

	/** Lets go of what the app made for itself: the ground's worker and the textures kept, its sound, and whatever else was kept for it */
	dispose(): void {
		for (const listener of this.disposing.splice(0)) listener()
		this.ground.dispose()
		void this.mixerMade?.then((mixer) => mixer.dispose())
	}
}

/**
 * What runs where nothing gave a runtime of its own: a test, a tool, a part made on its own
 *
 * @beta
 */
export const pageRuntime = new ClientRuntime()
