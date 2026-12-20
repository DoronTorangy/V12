/**
 * The HUD's switches (quick cast, the formation, the sound off) show what the client has, written where it is set
 * (design review U11, bug 9): the controller's `setQuickCast` and `setFormation`, the sounds' `setMuted` and
 * `setLevel` (`ui.quickCast`, `ui.formation`, `ui.muted`, `ui.levels`). A key, a cinematic or a game's code that
 * sets one shows on the button at once, with no update of the HUD's in between
 */
import { fake } from '#client/api/testing'
import { afterEach, describe, expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import type { HudClient } from '#client/client/hudClient'
import { Hands } from '#client/client/hands/hands'
import { createUi, type SoundLevels } from '#client/client/ui'
import { Mute, QuickCast } from '#client/ui/hud/CornerButtons.tsx'
import { render } from '#client/ui/kit/index'
import { PLAYER, testWorld } from './helpers'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

/** The player's hands of a world of a test, with a real HUD state */
async function handsClient() {
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const ui = createUi()
	const controller = new Hands(session, state, ui, {
		units: { looks: {} }
	})
	undo.push(() => session.dispose())
	return { ui, controller, client: fake<HudClient>({ ui, controller }) }
}

/** Sounds as the client has them: the mix reported to the HUD's state as it is set (`SoundPlayer.onMix`) */
function soundsClient() {
	const ui = createUi()
	const levels: Record<string, number> = { master: 1, music: 1, effects: 1, voice: 1, ambience: 1, interface: 1 }
	let muted = false
	const report = () => (ui.setMuted(muted), ui.setLevels({ ...levels } as SoundLevels))
	const sounds = {
		get isMuted() {
			return muted
		},
		setMuted: (on: boolean) => ((muted = on), report()),
		level: (bus: string) => levels[bus],
		setLevel: (bus: string, level: number) => ((levels[bus] = level), report())
	}
	return { ui, sounds, client: fake<HudClient>({ ui, sounds }) }
}

function show(component: () => unknown): HTMLElement {
	const page = document.createElement('div')
	document.body.append(page)
	undo.push(render(page, component as never, {}))
	return page
}

describe("the HUD's switches", () => {
	it('the mixer has a slider for each of a game’s own buses too, by what the game calls it, and it sets it', async () => {
		const { ui, sounds, client } = soundsClient()
		;(sounds as unknown as { mixer: { label: (bus: string) => string } }).mixer = { label: () => 'Radio' }
		const page = show(() => <Mute client={client} />)
		await wait()
		page.querySelector<HTMLButtonElement>('button')!.click()
		await wait()
		sounds.setLevel('radio', 0.5)
		await wait()
		expect(ui.levels()['radio']).toBe(0.5)
		expect(document.body.textContent).toContain('Radio')
	})

	it('quick cast shows what the controller has as soon as it is set, and its click sets it', async () => {
		const { controller, client } = await handsClient()
		controller.setQuickCast(false)
		const page = show(() => <QuickCast client={client} />)
		await wait()
		const button = page.querySelector<HTMLButtonElement>('[aria-label="Quick cast"]')!
		expect(button.getAttribute('aria-pressed')).toBe('false')
		// a key or a game's code turned it on: no update of the HUD's in between
		controller.setQuickCast(true)
		await wait()
		expect(button.getAttribute('aria-pressed')).toBe('true')
		button.click()
		await wait()
		expect(controller.quickCast).toBe(false)
		expect(button.getAttribute('aria-pressed')).toBe('false')
	})

	it('the formation and the button the pointer is over are the HUD state’s, as set', async () => {
		const { ui, controller } = await handsClient()
		controller.setFormation('circle')
		expect([controller.formation, ui.formation()]).toEqual(['circle', 'circle'])
		controller.hover('attack')
		expect([controller.hovered, ui.hovered()]).toEqual(['attack', 'attack'])
		controller.hover(undefined)
		expect(ui.hovered()).toBeUndefined()
	})

	it('the sound off and the volumes show as the sounds are set', async () => {
		const { ui, sounds, client } = soundsClient()
		const page = show(() => <Mute client={client} />)
		await wait()
		const glyph = () => page.querySelector('[aria-label="Sound"]')!.innerHTML
		const sounding = glyph()
		// a cinematic took the sound off
		sounds.setMuted(true)
		await wait()
		expect(glyph()).not.toBe(sounding)
		sounds.setMuted(false)
		await wait()
		expect(glyph()).toBe(sounding)
		sounds.setLevel('music', 0.25)
		expect(ui.levels().music).toBe(0.25)
	})
})
