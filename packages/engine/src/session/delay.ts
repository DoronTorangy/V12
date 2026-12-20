/**
 * A watcher shown the game some seconds behind it (RV86): what the host sends goes on after the delay, so that who
 * watches a game being played cannot tell a side where the other is now. The host is answered at once on the
 * watcher's behalf (`ack`), as one who missed nothing: it goes on making each frame against the one before, and keeps
 * nothing more for the delay; the watcher's own answers are not passed on, as they come late. The rest of what the
 * watcher says (a line, a ping) goes as it is said
 */
import type { Transport } from './remote'

/** The tick a message to a player says it brings: of a delta from the head of its text, of the welcome from the frame it carries */
const tickOf = (message: string): number | undefined => {
	const found =
		/^\{"type":"delta","tick":(\d+)/.exec(message) ?? (message.startsWith('{"type":"welcome"') ? /"first":\{"tick":(\d+)/.exec(message) : null)
	return found ? Number(found[1]) : undefined
}

/** How often what is held is looked at, to send on what is due: a second's tenth is near enough for a delay of seconds */
const LOOK_EVERY = 100

/**
 * The host's end of a watcher's transport, with what goes to the watcher held for `seconds` (see the top of this
 * file). Closing it closes the watcher's, and what is held goes with it
 *
 * @beta
 */
export function delayed(transport: Transport, seconds: number): Transport {
	const held: { at: number; text: string }[] = []
	let hostHears: (text: string) => void = () => {}
	let hostClosed: () => void = () => {}
	const timer = setInterval(() => {
		const now = performance.now()
		let due = 0
		while (due < held.length && held[due].at <= now) due++
		for (const { text } of held.splice(0, due)) transport.send(text)
	}, LOOK_EVERY)
	transport.onMessage((text) => {
		// the watcher's own answers come late: the host had them at once
		if (text.startsWith('{"type":"ack"')) return
		hostHears(text)
	})
	// one handler on the watcher's end (a server's keeps one): told on to the host's
	transport.onClose(() => {
		clearInterval(timer)
		held.length = 0
		hostClosed()
	})
	return {
		send(text) {
			held.push({ at: performance.now() + seconds * 1000, text })
			const tick = tickOf(text)
			// answered as one who missed nothing, once what the host does now is done
			if (tick !== undefined) queueMicrotask(() => hostHears(JSON.stringify({ type: 'ack', tick })))
		},
		onMessage(handler) {
			hostHears = handler
		},
		onClose(handler) {
			hostClosed = handler
		},
		close() {
			clearInterval(timer)
			held.length = 0
			transport.close()
		}
	}
}
