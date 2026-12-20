import type { Transport } from './remote'

/**
 * The player's end of a connection to a server, over a WebSocket: what `connect` and a server's lobby talk through.
 * Resolves once the connection is open; fails when it cannot be made
 *
 * @public
 */
export function openSocket(url: string): Promise<Transport> {
	return new Promise((resolve, reject) => {
		const socket = new WebSocket(url)
		let handler: (message: string) => void = () => {}
		let closed: () => void = () => {}
		socket.onmessage = (event) => handler(String(event.data))
		socket.onclose = () => closed()
		socket.onerror = () => reject(new Error(`Could not connect to ${url}`))
		socket.onopen = () =>
			resolve({
				send: (message) => {
					if (socket.readyState === WebSocket.OPEN) socket.send(message)
				},
				onMessage: (next) => (handler = next),
				onClose: (next) => (closed = next),
				close: () => socket.close()
			})
	})
}
