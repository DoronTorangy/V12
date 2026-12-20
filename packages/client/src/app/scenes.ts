import { createSignal } from 'solid-js'
import type { Scene, SceneEntry } from './types'

/**
 * The scenes an app has, and the list it starts with: what `App` shows one of at a time. An app makes its own
 * (`createScenes`) and hands it to `startApp`; nothing of it is shared between two apps on a page
 *
 * @beta
 */
export interface Scenes {
	/** Every scene the app can open, by id */
	all(): readonly Scene[]
	/** Returns the scene with that id, or `undefined` when the app has none */
	find(id: string): Scene | undefined
	/** The list the app starts with, to pick from: read where it is shown, so that one added later shows too */
	entries(): readonly SceneEntry[]
	/**
	 * Adds a scene to what the app can open (one with the same id is replaced), and, with `entry`, a line for it on
	 * the list the app starts with: once, however often it is registered
	 */
	register(scene: Scene, entry?: Omit<SceneEntry, 'scene'>): void
	/** Takes a scene away again, and its line on the list. Whether it was there */
	remove(id: string): boolean
}

/**
 * The scenes of an app, from those it starts with: more are added in code (`register`)
 *
 * @beta
 */
export function createScenes(scenes: readonly Scene[] = [], entries: readonly SceneEntry[] = []): Scenes {
	const list: Scene[] = [...scenes]
	const [shown, setShown] = createSignal<SceneEntry[]>([...entries])
	return {
		all: () => list,
		find: (id) => list.find((scene) => scene.id === id),
		entries: shown,
		register(scene, entry) {
			const index = list.findIndex((other) => other.id === scene.id)
			if (index >= 0) list[index] = scene
			else list.push(scene)
			if (entry) setShown((before) => [...before.filter((other) => other.scene.id !== scene.id), { ...entry, scene }])
		},
		remove(id) {
			const index = list.findIndex((scene) => scene.id === id)
			if (index < 0) return false
			list.splice(index, 1)
			setShown((before) => before.filter((entry) => entry.scene.id !== id))
			return true
		}
	}
}

/**
 * Every scene an app's scenes name that is not one of them, said where it is named: the list's lines, what each scene
 * names (`Scene.names`: a game's way out, a menu's buttons, what a scene fetched as it opens was said to name as it was
 * made, before it is fetched), and the scene the app starts with. Empty where every one is there (U2)
 *
 * @beta
 */
export function missingScenes(scenes: Scenes, start?: string): string[] {
	const missing: string[] = []
	const check = (id: string, where: string) => void (!scenes.find(id) && missing.push(`"${id}" (${where})`))
	if (start !== undefined) check(start, 'the scene the app starts with')
	for (const entry of scenes.entries()) check(entry.scene.id, `the line "${entry.label}" of the list`)
	for (const scene of scenes.all()) for (const named of scene.names ?? []) check(named.id, `what "${scene.id}" names`)
	return missing
}
