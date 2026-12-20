/** Cinematics: a fade to black and back, and a line of dialog that waits until it is moved on */
import { nullCinematicStage } from '#client/client/cinematic'
import { describe, expect, it } from 'vitest'
import { type CameraPose, Cut } from '@v12-engine/client'
import { fakeStage } from '#client/api/testing'

function stage() {
	const fades: [number, number][] = []
	const lines: { text: string; waits?: boolean }[] = []
	let at: CameraPose = { x: 0, z: 0, distance: 20, yaw: 0, pitch: 0.8 }
	const cut = new Cut(
		fakeStage({
			...nullCinematicStage(),
			// a stage with no screen of its own: the cut asks the stage to fade
			screen: undefined,
			camera: { pose: () => at, setPose: (next: CameraPose) => (at = next), shake: () => {} },
			where: () => undefined,
			playClip: () => true,
			say: (_speaker: string, text: string, waits?: boolean) => (lines.push({ text, waits }), () => {}),
			fade: (opacity: number, seconds: number) => void fades.push([opacity, seconds])
		})
	)
	const run = async (seconds: number) => {
		for (let t = 0; t < seconds; t += 1 / 60) cut.frame(1 / 60)
		await new Promise((settled) => setTimeout(settled, 0))
	}
	return { cut, fades, lines, run }
}

describe('a cinematic', () => {
	it('fades the screen out and settles once it is black', async () => {
		const { cut, fades, run } = stage()
		let black = false
		void cut.fade(1, 2).then(() => (black = true))
		expect(fades).toEqual([[1, 2]])
		await run(1)
		expect(black).toBe(false)
		await run(1.1)
		expect(black).toBe(true)
	})

	it('says a line for as long as it takes, until it is moved on', async () => {
		const { cut, lines, run } = stage()
		let said = false
		void cut.say('hero', 'Well met.', Infinity).then(() => (said = true))
		expect(lines).toEqual([{ text: 'Well met.', waits: true }])
		await run(30)
		expect(said).toBe(false)
		cut.nextLine()
		await run(0.1)
		expect(said).toBe(true)
	})
})
