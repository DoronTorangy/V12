/**
 * A full screen that is not the page's, from a shell around it (`StartAppOptions.fullscreenHost`): given `on`, it goes in
 * or out; either way it says whether it is in. In a web view that has no lock of its keys, the page's own full screen
 * leaves on Esc and the system's bars are at its edges: a shell does better with its window
 *
 * @beta
 */
export type FullscreenHost = (on?: boolean) => Promise<boolean>

/** The hosts of the apps that have one, by the app's element (`data-vg-app`) */
const hosts = new WeakMap<Element, FullscreenHost>()

/** @internal */
export const setFullscreenHost = (app: Element, host: FullscreenHost): void => void hosts.set(app, host)

/** The host of the app an element is in: a game's corner button asks the same as the app's. None where the page's own is the one */
export function fullscreenHostOf(element: Element): FullscreenHost | undefined {
	const app = element.closest('[data-vg-app]')
	return app ? hosts.get(app) : undefined
}
