/**
 * Attack looks as data and the player's say over the feel (items-and-spells plan, Phase 8): a type's attacks in
 * `looks.json` (what the editor's Attack tab writes), checked and laid over the code's field by field; the settings that
 * turn hit-stop and shake down or off
 */
import { describe, expect, it } from 'vitest'
import { layLooks, readLooksEntry } from '#client/client/looksFile'
import { CLIENT_SETTINGS } from '#client/client/settings'
import { RtsCamera } from '#client/lite/camera/RtsCamera'
import type { GameClientApi } from '#client/client/clientApi'
import type { UnitLooks } from '#client/client/looks'

describe('attacks in looks.json', () => {
	it('are read as data: clips, order, speed, shot, effects, sounds, trail, and how a buff changes them', () => {
		const entry = readLooksEntry({
			attacks: [
				{ clip: ['Chop', 'Slice'], order: 'random', crit: 'Spin', speed: 1.2, trail: { color: [1, 1, 1] }, sound: 'swing' },
				{
					clip: 'Shoot',
					speed: 'fixed',
					shot: { model: 'props/arrow.glb', whileBuff: { burning: { fx: 'fireball' } } },
					whileBuff: { burning: { impact: 'boom' } }
				}
			]
		})
		expect(entry.attacks?.[0]).toMatchObject({ clip: ['Chop', 'Slice'], order: 'random', speed: 1.2 })
		expect(entry.attacks?.[1].shot?.whileBuff?.burning).toEqual({ fx: 'fireball' })
		expect(entry.attacks?.[1].whileBuff?.burning).toEqual({ impact: 'boom' })
	})

	it('say what is wrong', () => {
		expect(() => readLooksEntry({ attacks: [{ order: 'sideways' }] })).toThrow(/order is turn or random/)
		expect(() => readLooksEntry({ attacks: [{ speed: -1 }] })).toThrow(/speed/)
		expect(() => readLooksEntry({ attacks: [{ clip: 3 }] })).toThrow(/clip/)
		expect(() => readLooksEntry({ attacks: [{ shot: { draw: 'x' } }] })).toThrow(/draw: there is no such field/)
		expect(() => readLooksEntry({ attacks: [{ whileBuff: { a: { whileBuff: {} } } }] })).toThrow(/no such field/)
		expect(() => readLooksEntry({ attacks: {} })).toThrow(/list/)
	})

	it('are laid over the code’s of the same place, field by field', () => {
		const code: UnitLooks = {
			archer: { height: 2, shapes: [], attacks: [{ clip: 'Shoot', shot: { color: [1, 0, 0], size: 0.3 }, sound: 'twang' }, { clip: 'Stab' }] }
		}
		const laid = layLooks(code, { archer: { attacks: [{ clip: ['Shoot', 'Shoot_2'], shot: { size: 0.5 } }] } })
		expect(laid.archer.attacks).toEqual([{ clip: ['Shoot', 'Shoot_2'], shot: { color: [1, 0, 0], size: 0.5 }, sound: 'twang' }, { clip: 'Stab' }])
	})
})

describe('casts in looks.json', () => {
	it('are read by ability, checked, and laid over the code’s of the same ability field by field', () => {
		const entry = readLooksEntry({ casts: { fireball: { clip: ['Cast', 'Cast_2'], order: 'random', fx: 'glow', at: ['handslot.r'], sound: 'whoosh' } } })
		expect(entry.casts?.fireball).toMatchObject({ clip: ['Cast', 'Cast_2'], fx: 'glow', sound: 'whoosh' })
		expect(() => readLooksEntry({ casts: { fireball: { order: 'sideways' } } })).toThrow(/order is turn or random/)
		expect(() => readLooksEntry({ casts: { fireball: { clips: 'x' } } })).toThrow(/no such field/)
		expect(() => readLooksEntry({ casts: [] })).toThrow(/by ability/)
		const code: UnitLooks = { mage: { height: 2, shapes: [], casts: { fireball: { clip: 'Cast', sound: 'whoosh' }, blink: { clip: 'Blink' } } } }
		const laid = layLooks(code, { mage: { casts: { fireball: { speed: 1.5 }, frost: { clip: 'Freeze' } } } })
		expect(laid.mage.casts).toEqual({ fireball: { clip: 'Cast', sound: 'whoosh', speed: 1.5 }, blink: { clip: 'Blink' }, frost: { clip: 'Freeze' } })
	})
})

describe('the player’s settings', () => {
	const setting = (id: string) => CLIENT_SETTINGS.find((each) => each.id === id)!

	it('turn hit-stop down or off', () => {
		const client = { hitStop: 1 } as unknown as GameClientApi
		const hitStop = setting('hitStop')
		expect(hitStop.default).toBe('full')
		;(hitStop.apply as (client: GameClientApi, value: string) => void)(client, 'less')
		expect(client.hitStop).toBe(0.5)
		;(hitStop.apply as (client: GameClientApi, value: string) => void)(client, 'off')
		expect(client.hitStop).toBe(0)
	})

	it('turn shake down: the view shakes that much less', () => {
		const camera = { shakeScale: 1 }
		;(setting('shakeStrength').apply as (client: GameClientApi, value: number) => void)({ camera } as unknown as GameClientApi, 0.25)
		expect(camera.shakeScale).toBe(0.25)
		// as the camera shakes: a part of what is asked, none at 0
		const shake = RtsCamera.prototype.shake
		const view = { shakes: true, shakeScale: 0.5, focus: { x: 0, z: 0 }, distance: 10, trembling: 0 }
		shake.call(view as unknown as RtsCamera, 0, 0, 1)
		expect(view.trembling).toBe(0.5)
		const still = { ...view, shakeScale: 0, trembling: 0 }
		shake.call(still as unknown as RtsCamera, 0, 0, 1)
		expect(still.trembling).toBe(0)
	})
})
