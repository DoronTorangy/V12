/**
 * A game's view that throws in the frame (ship-plan S3): a renderer, a status line, a plate, the words that float
 * up. Nothing caught it, and Babylon asks for the next frame only once the last one returned: one throw and the game
 * stood still for good. Now the part that threw is said once in the log and skipped from then on, as if the game had
 * said nothing there, and the rest is drawn
 */
import { type LogEntry, Logger } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { guardView, ViewGuard } from '#client/client/guard'
import type { GameView } from '#client/client/view'
import type { ViewListener } from '#client/client/gameEvents'

function guarded() {
	const said: LogEntry[] = []
	const log = new Logger()
	log.to((entry) => said.push(entry))
	return { guard: new ViewGuard(log), said }
}

describe('a part of the view that throws', () => {
	it('is said once, by its name, and skipped from then on: what it decided is as if the game said nothing', () => {
		const { guard, said } = guarded()
		let asked = 0
		const view = guardView(
			{
				units: {
					looks: {}
				},
				hud: {
					status: () => {
						asked++
						throw new Error('no wave')
					}
				}
			},
			guard
		)
		expect(view.hud?.status!({})).toEqual([])
		expect(view.hud?.status!({})).toEqual([])
		// not tried again every frame: what throws once throws sixty times a second
		expect(asked).toBe(1)
		expect(said).toHaveLength(1)
		expect(said[0]).toMatchObject({ level: 'error', category: 'view', fields: { part: 'hud.status', error: { message: 'no wave' } } })
		expect([...guard.failed]).toEqual(['hud.status'])
	})

	it('leaves the others as they are, and what works passes its answer on', () => {
		const { guard } = guarded()
		const view = guardView(
			{
				units: {
					looks: {}
				},
				input: {
					cursor: () => {
						throw new Error('no cursor')
					}
				},
				hud: {
					editCard: () => {
						throw new Error('no card')
					},
					status: (report) => [{ text: `Wave ${String(report.wave)}` }]
				}
			},
			guard
		)
		expect(view.input?.cursor!({ kind: 'normal' } as never, undefined)).toBeUndefined()
		expect(view.hud?.status!({ wave: 3 })).toEqual([{ text: 'Wave 3' }])
		// the card as the client made it
		const buttons = [{ id: 'stop' }] as never[]
		expect(view.hud?.editCard!(buttons, {} as never)).toBe(buttons)
		expect([...guard.failed].sort()).toEqual(['hud.editCard', 'input.cursor'])
	})

	it('falls back to the client’s own plate, made for the unit', () => {
		const { guard } = guarded()
		const view = guardView(
			{
				units: {
					looks: {},
					hud: {
						def: () => {
							throw new Error('no plate')
						}
					}
				}
			},
			guard
		)
		const plate = { rows: [] }
		const source = view.units.hud?.def as (entity: unknown, context: { default: () => unknown }) => unknown
		expect(source({}, { default: () => plate })).toBe(plate)
	})

	it('is a renderer of the game’s that stops drawing, while the rest draw on; one that cannot be made still fails to start', () => {
		const { guard } = guarded()
		const frames: string[] = []
		const road = () => ({
			frame: () => {
				frames.push('road')
				throw new Error('no road')
			},
			dispose: () => {}
		})
		const flag = () => ({ frame: () => void frames.push('flag'), dispose: () => {} })
		const broken = () => {
			throw new Error('cannot be made')
		}
		const view: GameView = guardView(
			{
				units: { looks: {} },
				renderers: [road, flag, broken]
			},
			guard
		)
		const [first, second] = view.renderers!.slice(0, 2).map((make) => make({} as never))
		for (let i = 0; i < 3; i++) {
			first!.frame(0, 0)
			second!.frame(0, 0)
		}
		expect(frames).toEqual(['road', 'flag', 'flag', 'flag'])
		expect([...guard.failed]).toEqual(['renderers[0] (road)'])
		expect(() => view.renderers![2]({} as never)).toThrow('cannot be made')
	})

	it('is a listener of the view’s own events that hears no more, while another of the same event does', () => {
		const { guard } = guarded()
		const heard: string[] = []
		const event = { id: 'waveStarted' } as never
		const view = guardView(
			{
				units: {
					looks: {}
				},
				on: [
					{
						event,
						run: () => {
							throw new Error('deaf')
						}
					},
					{ event, run: (payload: string) => void heard.push(payload) }
				]
			},
			guard
		)
		for (const payload of ['one', 'two']) for (const listener of view.on as ViewListener[]) listener.run(payload, {} as never)
		expect(heard).toEqual(['one', 'two'])
		expect([...guard.failed]).toEqual(['on[0] (waveStarted)'])
	})

	it('leaves the view the game gave as it was', () => {
		const { guard } = guarded()
		const status = () => []
		const own: GameView = {
			units: { looks: {} },
			hud: {
				status
			}
		}
		guardView(own, guard)
		expect(own.hud?.status).toBe(status)
	})
})
