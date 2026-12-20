/**
 * The view cube (EDF7), with no page: where each face of the cube stands on the screen for a view turned and steep, which
 * are in sight and written the right way (never mirrored), the face the view is square on to, and the editor looking from a
 * face
 */
import { describe, expect, it } from 'vitest'
import type { CameraPose } from '@v12-engine/client'
import { cubeFaces, faceLookedFrom, VIEW_FACE_YAW, VIEW_FACES } from '#editor/editor/viewCube'
import { EditorFraming, type FramingHost } from '#editor/editor/parts/look'

const visible = (yaw: number, pitch: number) => cubeFaces(yaw, pitch).filter((face) => face.visible)

describe('the view cube’s faces', () => {
	it('shows the top and the south at the view at rest (from the south, 56 degrees): the sides edge-on, the north behind', () => {
		const faces = visible(0, (56 * Math.PI) / 180).map((face) => face.face)
		expect(faces).toEqual(['top', 'south'])
		// the top is above the south on the screen, and both are in the middle
		const [top, south] = visible(0, (56 * Math.PI) / 180)
		expect(top.y).toBeLessThan(south.y)
		expect(top.x).toBeCloseTo(0)
	})

	it('shows only the top from straight down, and each side face from its side', () => {
		expect(visible(0.7, Math.PI / 2).map((face) => face.face)).toEqual(['top'])
		for (const [side, yaw] of Object.entries(VIEW_FACE_YAW)) expect(visible(yaw, 0.6).map((face) => face.face)).toContain(side)
		// the south face is behind the cube when the view looks from the north
		expect(visible(Math.PI, 0.6).map((face) => face.face)).not.toContain('south')
	})

	it('turns with the view: from the east, the north is on the right and the south on the left', () => {
		// the camera at the east looks west: north of the map is on its right
		const towardsNorth = visible(VIEW_FACE_YAW.east - 0.4, 0.6)
		expect(towardsNorth.map((face) => face.face)).toEqual(expect.arrayContaining(['east', 'north']))
		expect(towardsNorth.find((face) => face.face === 'north')!.x).toBeGreaterThan(towardsNorth.find((face) => face.face === 'east')!.x)
		const towardsSouth = visible(VIEW_FACE_YAW.east + 0.4, 0.6)
		expect(towardsSouth.map((face) => face.face)).toEqual(expect.arrayContaining(['east', 'south']))
		expect(towardsSouth.find((face) => face.face === 'south')!.x).toBeLessThan(towardsSouth.find((face) => face.face === 'east')!.x)
	})

	it('writes every face in sight the right way round, never mirrored, at any turn and steepness', () => {
		for (let yaw = -Math.PI; yaw < Math.PI; yaw += 0.17)
			for (let pitch = 0.2; pitch <= Math.PI / 2; pitch += 0.13)
				for (const face of visible(yaw, pitch)) {
					const [a, b, c, d] = face.matrix
					expect(a * d - b * c, `${face.face} at ${yaw.toFixed(2)}, ${pitch.toFixed(2)}`).toBeGreaterThan(0)
				}
	})

	it('puts the label of the sides upright from their own side, and the top’s with the south at its foot', () => {
		const [a, b, c, d] = visible(0, 0.5).find((face) => face.face === 'south')!.matrix
		// across is the screen's right, down the screen's down
		expect(a).toBeCloseTo(1)
		expect(b).toBeCloseTo(0)
		expect(c).toBeCloseTo(0)
		expect(d).toBeGreaterThan(0.5)
		const top = visible(0, 0.5).find((face) => face.face === 'top')!.matrix
		// the south edge of the top is the edge nearest the viewer: down on the screen
		expect(top[3]).toBeGreaterThan(0)
	})

	it('names the face the view is square on to, within a tolerance', () => {
		expect(faceLookedFrom(0, 0.9)).toBe('south')
		expect(faceLookedFrom(Math.PI + 0.01, 0.9)).toBe('north')
		expect(faceLookedFrom(-Math.PI / 2, 0.5)).toBe('east')
		expect(faceLookedFrom(0.5, 0.9)).toBeUndefined()
		expect(faceLookedFrom(0.5, (89 * Math.PI) / 180)).toBe('top')
	})

	it('has five faces, as the view never goes under the ground', () => {
		expect(VIEW_FACES).toHaveLength(5)
	})
})

/** The look part over a camera that is where it is told, and says what was done to it */
function lookOver(pose: CameraPose) {
	const did: string[] = []
	let at = { ...pose }
	const camera = {
		pose: () => ({ ...at }),
		setPose: (next: CameraPose) => ((at = { ...next }), did.push(`pose ${next.yaw.toFixed(2)}`)),
		topDown: (on = true) => did.push(on ? 'down' : 'slant')
	}
	return { look: new EditorFraming({ camera } as unknown as FramingHost), did, at: () => at }
}

describe('looking from a face', () => {
	it('turns to the side at the slant it has, where it is where it was', () => {
		const { look, did, at } = lookOver({ x: 5, z: 6, distance: 30, yaw: 0.3, pitch: 0.9 })
		look.lookFrom('east')
		expect(did).toEqual([`pose ${VIEW_FACE_YAW.east.toFixed(2)}`])
		expect(at()).toMatchObject({ x: 5, z: 6, distance: 30, pitch: 0.9 })
	})

	it('eases back to the usual slant from straight down', () => {
		const { look, did } = lookOver({ x: 5, z: 6, distance: 30, yaw: 0, pitch: Math.PI / 2 - 0.02 })
		look.lookFrom('north')
		expect(did).toEqual([`pose ${Math.PI.toFixed(2)}`, 'slant'])
	})

	it('looks straight down from the top', () => {
		const { look, did } = lookOver({ x: 0, z: 0, distance: 30, yaw: 1, pitch: 0.9 })
		look.lookFrom('top')
		expect(did).toEqual(['down'])
	})
})
