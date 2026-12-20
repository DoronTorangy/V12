import { type Accessor, createSignal, onCleanup, onMount } from 'solid-js'
import type { ViewFile } from '@v12-engine/client'
import type { PanelClient } from '#editor/editor/panels'

/**
 * A file of the game's laid over its view's code (`ViewFile`), as a panel edits it: read as the panel opens and again as
 * it changes on disk, laid at once over the view here and in a game played here (`client.takeFile`), written as a step
 * of the history. What every panel of such a file shares (the FX panel, the Unit HUD panel, the Words panel, the Look
 * panel's Pings and Quality folds, a layer's Look) and a game's own panel of a file of its own
 *
 * @beta
 */
export interface PanelFile<T> {
	/** The file as it is now: what the panel last wrote, or what was read */
	file: Accessor<T>
	/** What is wrong with the file on disk, where it could not be read */
	error: Accessor<string | undefined>
	/**
	 * Writes the file as a step of the history: Ctrl+Z puts it back. Writes with the same `merge` key one after another
	 * (a knob turned again and again) are one step
	 */
	write(next: T, name: string, merge?: string): void
}

/**
 * A file of the game's as a panel edits it (`PanelFile`); `empty` is the file where there is none
 *
 * @beta
 */
export function usePanelFile<T>(client: PanelClient, def: ViewFile<T>, empty: T): PanelFile<T> {
	const [file, setFile] = createSignal<T>(empty)
	const [error, setError] = createSignal<string>()
	/** The text the panel wrote last: heard back from the disk, it is nothing new */
	let written: string | undefined
	const load = (text: string | undefined) => {
		try {
			setFile(() => (text ? def.read(JSON.parse(text)) : empty))
			setError(undefined)
		} catch (problem) {
			setError(problem instanceof Error ? problem.message : String(problem))
		}
	}
	onMount(() => {
		void client.files.read(def.name).then(load, () => load(undefined))
		const stop = client.files.watch(def.name, (text) => {
			if (text === written) return
			load(text)
			client.takeFile(def, file())
		})
		onCleanup(stop)
	})
	/** The file as it is: a change until the map is saved, laid at once here and in a game played here */
	const put = (value: T) => {
		setFile(() => value)
		client.takeFile(def, value)
		written = def.text(value)
		void client.files.write(def.name, written)
	}
	return {
		file,
		error,
		write(next, name, merge) {
			const prev = file()
			client.history.step({ name, do: () => put(next), undo: () => put(prev), merge })
		}
	}
}
