/**
 * The app's mixer (CA4) on a real Web Audio: music that a file really plays, heard through the music bus by an analyser;
 * it does not stop as a scene's sound goes, it goes over to other music with a crossfade, and a low-pass on pause takes
 * the top off what is heard. What this cannot say is how it sounds: that is a listen.
 */
import { resolve } from 'node:path'
import { expect, test } from './fixture'

const source = `/@fs/${resolve(process.cwd(), '../../packages/client/src/client').replace(/^\//, '')}`

test('music is heard across a scene’s end, crosses over, and a pause takes its top off', async ({ page }) => {
	test.setTimeout(120_000)
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto('/launch.html')
	await page.mouse.click(5, 5)
	const result = await page.evaluate(async (from) => {
		const { AppMixer } = await import(`${from}/AppMixer.ts`)
		const { SoundPlayer } = await import(`${from}/SoundPlayer.ts`)
		const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
		const mixer = new AppMixer({ onPause: { lowpass: 200, over: 0.05 } })
		mixer.setLevel('music', 1)
		const context: AudioContext = mixer.context
		await context.resume()
		// what comes out of the bus, and out of the whole mix
		const listen = (node: AudioNode) => {
			const analyser = context.createAnalyser()
			analyser.fftSize = 2048
			node.connect(analyser)
			const data = new Float32Array(analyser.fftSize)
			return () => {
				analyser.getFloatTimeDomainData(data)
				return Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length)
			}
		}
		/** The loudest a bit of time, not one moment of a quiet stretch of the track */
		const loudest = async (level: () => number, ms = 1500) => {
			let most = 0
			for (let at = 0; at < ms; at += 50) {
				most = Math.max(most, level())
				await wait(50)
			}
			return most
		}
		const music = listen(mixer.node('music'))
		const listener = () => ({ x: 0, z: 0, yaw: 0 })
		const assets = { ready: Promise.resolve(), musicUrl: (track: string) => `/sounds/music/${track}.mp3`, soundCount: () => 0 }
		const scene = new SoundPlayer(listener, {}, assets, undefined, undefined, mixer)
		scene.setMusic(['intro-theme'])
		const element = mixer.playingMusic().element as HTMLAudioElement
		const first = await loudest(music)
		// a scene that takes it over, and the one before going: the same element, still playing
		const next = new SoundPlayer(listener, {}, assets, undefined, undefined, mixer)
		next.setMusic(['intro-theme'])
		scene.dispose()
		await wait(500)
		const carried = { same: mixer.playingMusic()?.element === element, paused: element.paused, time: element.currentTime, loud: await loudest(music) }
		// other music: the one before goes out only after the crossfade
		mixer.setMusic(['/sounds/music/intro-theme.mp3?again'], { crossfade: 0.4 })
		const during = element.paused
		await wait(700)
		const crossed = { during, after: element.paused, other: mixer.playingMusic()?.element !== element }
		// the pause: a low-pass made as it is first needed, down, and open again
		const before = (mixer as unknown as { filter?: AudioNode }).filter
		mixer.pause(true)
		const filter = (mixer as unknown as { filter: BiquadFilterNode }).filter
		await wait(500)
		const frequency = filter.frequency.value
		mixer.pause(false)
		await wait(500)
		const opened = filter.frequency.value
		next.dispose()
		await wait(400)
		const closed = context.state
		mixer.dispose()
		return { first, carried, crossed, before: before === undefined, frequency, opened, closed, played: element.src === '' }
	}, source)
	expect(errors).toEqual([])
	// a real signal, through the bus
	expect(result.first).toBeGreaterThan(0.001)
	expect(result.carried.same).toBe(true)
	expect(result.carried.paused).toBe(false)
	expect(result.carried.time).toBeGreaterThan(1)
	expect(result.carried.loud).toBeGreaterThan(0.001)
	expect(result.crossed).toEqual({ during: false, after: true, other: true })
	expect(result.before).toBe(true)
	expect(result.frequency).toBeLessThan(300)
	expect(result.opened).toBeGreaterThan(15000)
	// the app's context stands after every scene has gone
	expect(result.closed).toBe('running')
})
