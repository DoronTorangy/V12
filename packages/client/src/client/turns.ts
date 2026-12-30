/**
 * Loading beside a picture that is looked at: a game put up out of sight while another is played (a menu's next worlds)
 * takes its turns between the frames of the one shown, a few milliseconds of each. Behind a loading screen nothing waits
 */

/** Milliseconds of loading a frame has room for, beside its own work */
const AT_ONCE = 4

let beside = 0
const line: (() => void)[] = []
let going = false

/** The next frame; soon where the page draws none (out of sight) */
const frame = (): Promise<void> =>
	new Promise((done) => {
		const late = setTimeout(done, 100)
		if (typeof requestAnimationFrame === 'function')
			requestAnimationFrame(() => {
				clearTimeout(late)
				done()
			})
	})

let channel: MessageChannel | undefined
const tasks: (() => void)[] = []
/** The next task of the page's thread: whatever goes on at once when a promise settles is over by then */
const task = (): Promise<void> =>
	new Promise((done) => {
		if (!channel) {
			channel = new MessageChannel()
			channel.port1.onmessage = () => tasks.shift()?.()
		}
		tasks.push(done)
		channel.port2.postMessage(0)
	})

async function serve(): Promise<void> {
	going = true
	while (line.length) {
		if (beside) await frame()
		const until = performance.now() + AT_ONCE
		do {
			line.shift()?.()
			await task()
		} while (line.length && performance.now() < until)
	}
	going = false
}

/**
 * From now on what loads takes turns with the frames drawn, until what this gives back is called: for a game put up out
 * of sight while another is looked at, so that its loading is not seen in the other's movement. Loading takes longer so
 *
 * @beta
 */
export function loadBeside(): () => void {
	let on = true
	beside++
	return () => {
		if (on) beside--
		on = false
	}
}

/** Whether what loads takes turns now */
export const besideFrames = (): boolean => beside > 0

/**
 * Waited for before each long step of a load (a file read, a picture painted): at once where nothing is looked at,
 * else when the frames have room for it (`loadBeside`), one step after another
 *
 * @beta
 */
export function loadTurn(): Promise<void> {
	if (!beside && !line.length) return Promise.resolve()
	return new Promise((done) => {
		line.push(done)
		if (!going) void serve()
	})
}
