/**
 * The view cube drawn in the scene's corner (EDF7): the faces in sight, a click on one looks from it, the face the view is
 * square on to marked, the cube following the view as it turns, the perspective button, and the cube gone when the
 * settings say so
 */
import { afterEach, describe, expect, it } from 'vitest'
import { EditorChanges } from '#editor/editor/changes'
import type { EditorClient } from '#editor/editor/EditorClient'
import { ViewCube } from '#editor/ui/ViewCube.tsx'
import { render } from '@v12-engine/client/kit'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

const frame = () => new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)))

function open(viewCube = true) {
	const did: string[] = []
	const changes = new EditorChanges()
	const camera = { yaw: 0, pitch: (56 * Math.PI) / 180, ortho: false }
	const client = {
		changes,
		prefs: { viewCube },
		camera,
		framing: {
			lookFrom: (face: string) => did.push(`from ${face}`),
			topView: (on = true) => did.push(on ? 'down' : 'slant'),
			orthoView: () => ((camera.ortho = !camera.ortho), did.push('ortho'))
		}
	} as unknown as EditorClient
	const host = document.createElement('div')
	document.body.append(host)
	undo.push(render(host, () => <ViewCube client={client} />, {}))
	return { host, did, camera, changes }
}

const faces = (host: HTMLElement) => [...host.querySelectorAll('[data-view-face]')].map((face) => face.getAttribute('data-view-face'))

describe('the view cube', () => {
	it('draws the faces in sight, the south as current at the view at rest', () => {
		const { host } = open()
		expect(faces(host)).toEqual(['top', 'south'])
		expect(host.querySelector('[data-view-face="south"]')!.hasAttribute('data-current')).toBe(true)
		expect(host.querySelector('[data-view-face="top"]')!.hasAttribute('data-current')).toBe(false)
		expect(host.querySelector<HTMLElement>('[data-view-face="south"]')!.style.transform).toContain('matrix(')
	})

	it('looks from the face clicked, from above for the top', () => {
		const { host, did } = open()
		host.querySelector<HTMLElement>('[data-view-face="south"]')!.click()
		host.querySelector<HTMLElement>('[data-view-face="top"]')!.click()
		expect(did).toEqual(['from south', 'from top'])
	})

	it('goes back to the slant on a click on the top when the view is straight down already', async () => {
		const { host, did, camera } = open()
		camera.pitch = Math.PI / 2
		await frame()
		await frame()
		expect(faces(host)).toEqual(['top'])
		host.querySelector<HTMLElement>('[data-view-face="top"]')!.click()
		expect(did).toEqual(['slant'])
	})

	it('turns with the view', async () => {
		const { host, camera } = open()
		camera.yaw = Math.PI / 2
		await frame()
		await frame()
		expect(faces(host)).toEqual(['top', 'west'])
	})

	it('switches the perspective, saying which it is', async () => {
		const { host, did } = open()
		const button = host.querySelector<HTMLElement>('[data-view-ortho]')!
		expect(button.textContent).toBe('Persp')
		button.click()
		await frame()
		await frame()
		expect(did).toEqual(['ortho'])
		expect(host.querySelector('[data-view-ortho]')!.textContent).toBe('Ortho')
	})

	it('is not drawn when the settings say not', () => {
		const { host } = open(false)
		expect(host.querySelector('[data-view-cube]')).toBeNull()
	})
})
