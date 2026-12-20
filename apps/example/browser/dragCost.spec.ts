/**
 * What a drag costs in the editor: a unit dragged is moved, its model kept (not made again at every move), and the
 * panels read the editor again a few times a second while it goes, not at every move; at once as it ends
 */
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test('a unit dragged keeps its model, and the panels are not read again at every move', async ({ page }) => {
	await openEditor(page)
	const result = await page.evaluate(async () => {
		const host = window.__v12?.editor
		const at = host.camera.focus
		const object = host.doc.objects.place('footman', 1, { x: Math.round(at.x), z: Math.round(at.z) })
		host.changed()
		host.selection.replace({ objects: [object!.id] })
		await new Promise((done) => setTimeout(done, 1000))
		// the unit as the units' view draws it (its record, and its model's body once read): the same, kept as it moves
		const units = (host.drawing.world as unknown as { units: { records: Map<number, { body?: object; matrix: Float32Array }> } }).units
		const drawnAs = () => {
			const record = units.records.get(object!.id)
			return record && [record, record.body]
		}
		const model = drawnAs()
		// (the map's own object, changed in place as it moves)
		const start = { x: object!.x, z: object!.z }
		let touches = 0
		const stop = host.changes.on(['map'], () => touches++)
		// as the select tool drags: one operation, a move and a change at each step
		host.doc.begin('Move')
		const began = performance.now()
		for (let i = 1; i <= 30; i++) {
			host.doc.objects.moveObjects([{ id: object!.id, x: start.x + i * 0.1, z: start.z }])
			host.changed()
			// as a pointer moves, every 10 ms or so: not a frame apart, which in software is longer than the panels' 100 ms
			await new Promise((done) => setTimeout(done, 10))
		}
		const during = touches
		const took = performance.now() - began
		host.doc.commit('Move')
		host.changed()
		stop()
		await new Promise((done) => requestAnimationFrame(() => done(undefined)))
		const after = drawnAs()
		return {
			same: !!model && !!after && after[0] === model[0] && after[1] === model[1],
			at: (host.drawing.world as unknown as { units: { drawn(id: number): { x: number } | undefined } }).units.drawn(object!.id)!.x,
			x: host.doc.objects.object(object!.id)!.x,
			moved: host.doc.objects.object(object!.id)!.x - start.x,
			during,
			took,
			ended: touches - during
		}
	})
	expect(result.same).toBe(true)
	// resized as the handles do: drawn bigger, the same model
	const resized = await page.evaluate(async () => {
		const host = window.__v12?.editor
		const [id] = [...host.selection.ids('objects')]
		const units = (host.drawing.world as unknown as { units: { records: Map<number, { body?: object; matrix: Float32Array }> } }).units
		const record = () => units.records.get(id)!
		const sizeOf = (m: Float32Array) => Math.hypot(m[0], m[1], m[2])
		const [model, body] = [record(), record().body]
		const before = sizeOf(record().matrix)
		host.transformSelection({ scale: 1.5 })
		await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(undefined))))
		return { same: record() === model && record().body === body, scaling: Math.round((sizeOf(record().matrix) / before) * 100) / 100 }
	})
	expect(resized).toEqual({ same: true, scaling: 1.5 })
	expect(result.moved).toBeGreaterThan(2)
	expect(result.at).toBeCloseTo(result.x)
	// a reading every 100 ms or so, however many moves (30 of them here): not one a move
	expect(result.during).toBeLessThanOrEqual(Math.ceil(result.took / 100) + 1)
	expect(result.during).toBeLessThan(30)
	expect(result.ended).toBeGreaterThanOrEqual(1)
})
