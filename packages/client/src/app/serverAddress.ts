/**
 * The server's address where none is given: `/?server=ws://host:port` in the page's address, else port 8787 of the
 * machine the page came from (`npm run server`)
 *
 * @internal
 */
export function serverAddress(url?: string): string {
	const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('server')
	return url ?? (asked || `ws://${typeof location === 'undefined' ? 'localhost' : location.hostname}:8787`)
}
