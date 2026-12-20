/**
 * The stance buttons of the command card (master plan FI1): an opener on the root and one button a stance on its
 * menu, for a selection of the player's fighting units, the stance they are in marked, each sending the engine's
 * command with the selected; the four on the root when asked; nothing for a selection that does not fight; the badge
 * for a plate
 */
import { describe, expect, it } from 'vitest'
import { stance, STANCES } from '@v12-engine/engine'
import type { EntityView } from '#client/client/GameState'
import { stanceBadge, stanceButtons, stanceOfView } from '#client/client/stances'
import type { CardContext, GameButton } from '#client/client/view'

/** As much of a unit on the screen as the buttons read */
function unit(id: number, own: boolean, attack: boolean, stanceId?: string): EntityView {
	return {
		id,
		own: own ? {} : undefined,
		def: { id: 'footman', kind: 'unit', ...(attack && { attacks: [{ damagePoint: 0.4, acquisitionRange: 8 }] }) },
		state: { components: stanceId ? { [stance.id]: stanceId } : undefined }
	} as EntityView
}

const context = (selected: EntityView[], primary = selected[0]): CardContext =>
	({ selected, primary, menu: 'root', mode: 'normal', state: {} }) as unknown as CardContext

describe('the stance buttons', () => {
	it('are an opener on the root and one a stance on its menu, each sending the command with the player’s fighters', () => {
		const buttons = stanceButtons()(context([unit(1, true, true), unit(2, true, true), unit(3, true, false), unit(4, false, true)]))
		expect(buttons.map((button) => button.id)).toEqual(['stances', 'stance.aggressive', 'stance.defensive', 'stance.holdFire', 'stance.noAttack'])
		const [opener, ...four] = buttons
		expect(opener).toMatchObject({ label: 'Stance', hotkey: 'K', opens: 'stances' })
		expect(opener.slot).toBeUndefined()
		expect(four.map((button) => button.menu)).toEqual(['stances', 'stances', 'stances', 'stances'])
		expect(four.map((button) => button.slot)).toEqual([0, 1, 2, 3])
		expect(four.map((button) => button.hotkey)).toEqual(['G', 'V', 'X', 'Z'])
		// the fighters of the player's alone: not the one that cannot fight, nor another's
		for (const button of four) expect(button.command).toEqual({ type: 'stance', entities: [1, 2], stance: button.id.slice('stance.'.length) })
		// the stance the first is in, marked, and said on the opener
		expect(four[0].label).toBe('• Aggressive')
		expect(four[1].label).toBe('Defensive')
		expect(opener.description).toContain('Aggressive')
	})

	it('mark the stance of the primary, take the game’s own list and words, and sit on the root without an opener', () => {
		const held = unit(5, true, true, 'holdFire')
		const marked = stanceButtons()(context([unit(1, true, true), held], held))
		expect(marked.find((button) => button.id === 'stance.holdFire')?.label).toBe('• Hold fire')
		const own = stanceButtons({
			stances: [STANCES[0], { ...STANCES[1], id: 'guard', name: 'Guard', hotkey: 'U' }],
			opener: { label: 'Orders', hotkey: 'O', slot: 5 },
			menu: 'orders',
			from: 4,
			mark: (def) => `[${def.name}]`
		})
		const three: GameButton[] = own(context([unit(1, true, true)]))
		expect(three.map((button) => [button.id, button.slot, button.menu ?? 'root', button.hotkey])).toEqual([
			['stances', 5, 'root', 'O'],
			['stance.aggressive', 4, 'orders', 'G'],
			['stance.guard', 5, 'orders', 'U']
		])
		expect(three[0].opens).toBe('orders')
		expect(three[1].label).toBe('[Aggressive]')
		// on the root, in free slots, when there is to be no opener
		const flat = stanceButtons({ opener: false })(context([unit(1, true, true)]))
		expect(flat.map((button) => button.id)).toEqual(['stance.aggressive', 'stance.defensive', 'stance.holdFire', 'stance.noAttack'])
		expect(flat.every((button) => button.menu === undefined && button.slot === undefined && button.opens === undefined)).toBe(true)
		const rooted = stanceButtons({ opener: false, from: 8 })(context([unit(1, true, true)]))
		expect(rooted.map((button) => button.slot)).toEqual([8, 9, 10, 11])
		expect(stanceButtons()(context([unit(3, true, false)]))).toEqual([])
		expect(stanceButtons()(context([]))).toEqual([])
	})

	it('read a unit’s stance off what the rules told its owner, and badge any but the default', () => {
		expect(stanceOfView(unit(1, true, true)).id).toBe('aggressive')
		expect(stanceOfView(unit(1, true, true, 'defensive')).id).toBe('defensive')
		// a stance the game has not got: the default
		expect(stanceOfView(unit(1, true, true, 'berserk')).id).toBe('aggressive')
		expect(stanceBadge(unit(1, true, true))).toBeUndefined()
		expect(stanceBadge(unit(1, true, true, 'noAttack'))).toMatchObject({ badge: 'N', shape: 'circle' })
	})
})
