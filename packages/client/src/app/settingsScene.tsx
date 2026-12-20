import { createComponent, createEffect, type JSX } from 'solid-js'
import { useWords } from '#client/ui/words'
import type { LoadedGame } from '#client/client/game'
import { browserSettings, type SettingsLike, type SettingsStore, StoredSettings } from '#client/client/settings'
import { SettingsList } from '#client/ui/hud/PauseMenu.tsx'
import { Button, ScrollArea } from '#client/ui/kit/index'
import { menuTitle } from '#client/ui/kit/classes'
import { type Scene, type SceneRef } from './types'

/**
 * What a scene of the settings is made with (`settingsScene`)
 *
 * @beta
 */
export interface SettingsSceneOptions {
	/** The scene's id: `settings` when left out */
	id?: string
	/** What the scene is called in the list of scenes */
	name?: string
	/** What is over the settings: `Settings` when left out */
	title?: string
	/** The game whose settings they are: its own, and what it does to the client's (`GameView.hud.settings`). The client's alone without */
	game?: LoadedGame
	/** Where the values are kept: the browser's when left out (`launch({ settings: { store } })` is the same store) */
	store?: SettingsStore
	/** The button back out: what it says (`Back`), and the scene it goes to (the list of scenes when left out) */
	back?: { label?: string; scene?: SceneRef }
}

/**
 * A scene of the settings, before any game runs: the client's and the game's own (`GameView.hud.settings`), kept where a
 * game reads them as it starts (`StoredSettings`). What a start menu's Settings goes to
 *
 *     settingsScene({ game, back: { scene: home } })
 *
 * @beta
 */
export function settingsScene(options: SettingsSceneOptions = {}): Scene {
	const id = options.id ?? 'settings'
	return {
		id,
		name: options.name ?? 'Settings',
		names: options.back?.scene ? [options.back.scene] : [],
		open(element, { goTo, runtime, render }) {
			// drawn under the app's own, with its words
			return render(element, () =>
				createComponent(SettingsScreen, {
					title: options.title ?? 'ui.menu.settings',
					settings: new StoredSettings(
						options.game?.view.hud?.settings,
						options.store ?? runtime.stores.settings ?? browserSettings(runtime.storage),
						options.game?.view.languages
					),
					back: { label: options.back?.label ?? 'ui.back', run: () => goTo(options.back?.scene) }
				})
			)
		}
	}
}

/**
 * The client's screen of the settings with no game running: a title, the settings, and the way back
 *
 * @beta
 */
export function SettingsScreen(props: { title: string; settings: SettingsLike; back: { label: string; run: () => void } }): JSX.Element {
	// the language chosen here is the one the screen, and the app's, say things in at once
	const words = useWords()
	createEffect(() => {
		const language = props.settings.list().some((def) => def.id === 'language') ? props.settings.get<string>('language') : undefined
		if (language !== undefined) void words.use(language).catch(() => {})
	})
	// more settings than fit on a screen: the page scrolls, and stays in the middle while it is short
	return (
		<ScrollArea class='h-full bg-panel-deep font-text text-foreground'>
			<main class='grid min-h-full place-content-center justify-items-center gap-6 px-6 py-8' data-scene='settings'>
				<h1 class={menuTitle}>{words.text(props.title)}</h1>
				<div class='panel w-[min(560px,calc(100vw-48px))] p-5'>
					<SettingsList settings={props.settings} />
				</div>
				<Button size='lg' onClick={() => props.back.run()}>
					{words.text(props.back.label)}
				</Button>
			</main>
		</ScrollArea>
	)
}
