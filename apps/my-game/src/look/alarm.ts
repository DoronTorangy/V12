import { disc, type KitCopy, type LiteRendererFactory } from '@v12-engine/client'
import type { Cone } from '../game/systems/alarm'

/*
 * What the hunt looks like on the renderer of the library's own (`alarm.ts`, shape for shape): each patrol's cone
 * of sight as a pale wedge on the ground before it, turning as it turns (`warden.cone`); the alarm as a bar at the
 * top of the screen while it is up (`warden.alarmLevel`). The reeds and the tracks are the layers' looks
 * (`viewLite.ts`: `lite.layers`)
 */

const coneOf = (components: Record<string, unknown> | undefined) => components?.['warden.cone'] as Cone | undefined

export const patrolCones: LiteRendererFactory = (kit) => {
	const wedges = new Map<number, KitCopy>()

	const drop = (id: number) => {
		wedges.get(id)?.remove()
		wedges.delete(id)
	}

	return {
		sync(changes) {
			for (const entity of changes.removed) drop(entity.id)
			for (const entity of kit.state.entities.values()) {
				const view = coneOf(entity.state.components)
				if (!view || !entity.inSight) {
					drop(entity.id)
					continue
				}
				if (wedges.has(entity.id)) continue
				// every patrol of one range and angle is a copy of one wedge
				const wedge = kit.draw
					.shape(`alarm-cone ${view.range} ${view.angle}`, () => disc({ radius: view.range, arc: view.angle / (Math.PI * 2), tessellation: 24 }), {
						unlit: true,
						seenThrough: true,
						bothSides: true
					})
					.add(undefined, { colour: [1, 0.85, 0.5], alpha: 0.18 })
				wedges.set(entity.id, wedge)
			}
		},
		frame() {
			for (const [id, wedge] of wedges) {
				const entity = kit.state.entities.get(id)
				if (!entity) continue
				const view = coneOf(entity.state.components)
				wedge.set({
					x: entity.pos.x,
					y: kit.terrain.heightAt(entity.pos.x, entity.pos.z) + 0.12,
					z: entity.pos.z,
					pitch: Math.PI / 2,
					// the disc's arc opens from its x axis: turned so its middle points where the unit faces
					yaw: -entity.facing + Math.PI / 2 - (view ? view.angle / 2 : 0)
				})
			}
		},
		dispose() {
			for (const id of [...wedges.keys()]) drop(id)
		}
	}
}

/** The alarm as a bar at the top of the screen, while it is up */
export const alarmBar: LiteRendererFactory = (kit) => {
	let bar: HTMLDivElement | undefined
	let fill: HTMLDivElement | undefined
	const show = (level: number) => {
		if (typeof document === 'undefined') return
		if (!bar) {
			bar = document.createElement('div')
			bar.style.cssText =
				'position:absolute;top:64px;left:50%;transform:translateX(-50%);width:240px;height:8px;border:1px solid #c9a86a;background:#1b1712cc;pointer-events:none;z-index:5'
			fill = document.createElement('div')
			fill.style.cssText = 'height:100%;width:0;background:linear-gradient(90deg,#c9a86a,#d0402e);transition:width .4s'
			bar.append(fill)
			kit.root.append(bar)
		}
		bar.style.display = level > 0 ? 'block' : 'none'
		fill!.style.width = `${Math.min(100, level)}%`
	}
	return {
		sync(changes) {
			for (const event of changes.events)
				if (event.type === 'game' && event.event === 'warden.alarmLevel') show((event.payload as { level: number }).level)
		},
		frame() {},
		dispose() {
			bar?.remove()
		}
	}
}
