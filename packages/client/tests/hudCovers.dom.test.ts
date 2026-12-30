/** What the HUD's opaque parts lie over, where the world draws nothing (`GameView.hud.covers`) */
import { afterEach, expect, it } from 'vitest'
import { type HudCover, HudCovers } from '#client/client/hudCovers'

afterEach(() => document.body.replaceChildren())

function made(asked: HudCover[]) {
	const say = { shown: true, scale: 1 }
	const covers = new HudCovers({
		root: document,
		canvas: () => ({ left: 0, top: 0, width: 1000, height: 500 }),
		covers: () => asked,
		scale: () => say.scale,
		shown: () => say.shown
	})
	const board = (left: number, top: number, width: number, height: number) => {
		const element = document.createElement('div')
		element.className = 'board'
		const at = { left, top }
		element.getBoundingClientRect = () => new DOMRect(at.left, at.top, width, height)
		document.body.append(element)
		return { element, at }
	}
	return { covers, say, board }
}

it('covers what stands still, inside its edges and the view, from the second look on', () => {
	const { covers, say, board } = made([{ part: '.board', inset: [10, 0, -100, 0] }])
	say.scale = 2
	board(100, 300, 200, 100)
	expect(covers.frame(0.1)).toEqual([])
	expect(covers.frame(0.1)).toEqual([])
	const now = covers.frame(0.2)
	expect(now).toEqual([{ x: 0.1, y: 0.64, width: 0.2, height: 0.36 }])
	// (the same list while nothing changes)
	expect(covers.frame(1)).toBe(now)
})

it('covers nothing of what moves, and stops at once with what is taken away or hidden', () => {
	const { covers, say, board } = made([{ part: '.board' }])
	const one = board(0, 0, 100, 100)
	const two = board(500, 0, 100, 100)
	covers.frame(1)
	one.at.top = 5
	expect(covers.frame(1).length).toBe(1)
	expect(covers.frame(1).length).toBe(2)
	two.element.remove()
	expect(covers.frame(0.001)).toEqual([{ x: 0, y: 0.01, width: 0.1, height: 0.2 }])
	say.shown = false
	expect(covers.frame(0.001)).toEqual([])
	say.shown = true
	covers.frame(0.001)
	expect(covers.frame(1).length).toBe(1)
	const back = covers.hold()
	expect(covers.frame(0.001)).toEqual([])
	back()
	back()
	covers.frame(1)
	expect(covers.frame(1).length).toBe(1)
})
