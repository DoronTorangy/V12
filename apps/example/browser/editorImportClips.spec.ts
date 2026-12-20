/**
 * Model Setup's Import clips (E2E plan AN1), in the real dialog on the real stage: KayKit's rig made a Mixamo file (its
 * bones by Mixamo's names, lying otherwise at rest, its one clip called mixamo.com), brought in; its bones matched by the
 * preset in the table; the clip played on the model before anything is written (the stage moves), written (the example's
 * melee has no folder of its own: into the files the map brings, beside the model; a game's folder through the dev
 * server's route: assetFiles.test) and named by the look; read back with its keys
 */
import { readFileSync } from 'node:fs'
import { Document, type Node, NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { MeshoptDecoder } from 'meshoptimizer'
import { expect, test } from './fixture'
import { openEditor } from './editorPage'

test.use({ viewport: { width: 1400, height: 1000 } })

const RIG = new URL('../../../packages/assets/groups/characters/models/characters/rig_medium_clips.glb', import.meta.url)
const NAMES: Record<string, string> = {
	hips: 'Hips',
	spine: 'Spine',
	chest: 'Spine2',
	head: 'Head',
	'upperarm.l': 'LeftArm',
	'lowerarm.l': 'LeftForeArm',
	'wrist.l': 'LeftHand',
	'upperarm.r': 'RightArm',
	'lowerarm.r': 'RightForeArm',
	'wrist.r': 'RightHand',
	'upperleg.l': 'LeftUpLeg',
	'lowerleg.l': 'LeftLeg',
	'foot.l': 'LeftFoot',
	'toes.l': 'LeftToeBase',
	'upperleg.r': 'RightUpLeg',
	'lowerleg.r': 'RightLeg',
	'foot.r': 'RightFoot',
	'toes.r': 'RightToeBase'
}

const mul = (a: number[], b: number[]) => [
	a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
	a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
	a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
	a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
]
const inv = (a: number[]) => [-a[0], -a[1], -a[2], a[3]]

async function io() {
	await MeshoptDecoder.ready
	return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder })
}

/** The rig as a Mixamo file of its clip that swings the most: other names, other rests, the same turns in the world */
async function mixamoFile(): Promise<Uint8Array> {
	const reader = await io()
	const document: Document = await reader.readBinary(readFileSync(RIG))
	const root = document.getRoot()
	const [keep] = root.listAnimations().filter((clip) => /attack|slash|chop/i.test(clip.getName()))
	for (const clip of root.listAnimations()) if (clip !== keep) clip.dispose()
	keep.setName('mixamo.com')
	const nodes = root.listNodes()
	const extra = new Map<Node, number[]>(nodes.map((node, i) => [node, [0, Math.sin(0.15 + i * 0.05), 0, Math.cos(0.15 + i * 0.05)]]))
	const twist = (node: Node | null) => (node ? extra.get(node)! : [0, 0, 0, 1])
	const rests = new Map(nodes.map((node) => [node, node.getRotation() as number[]]))
	for (const node of nodes) {
		const parent = node.getParentNode()
		node.setRotation(mul(mul(inv(twist(parent)), rests.get(node)!), twist(node)) as [number, number, number, number])
		const [x, y, z] = mul(mul(inv(twist(parent)), [...node.getTranslation(), 0]), twist(parent))
		node.setTranslation([x, y, z])
	}
	for (const channel of keep.listChannels()) {
		if (channel.getTargetPath() !== 'rotation') continue
		const node = channel.getTargetNode()!
		const output = channel.getSampler()!.getOutput()!
		const copy = document
			.createAccessor()
			.setType('VEC4')
			.setArray(new Float32Array(output.getCount() * 4))
			.setBuffer(root.listBuffers()[0])
		for (let i = 0; i < output.getCount(); i++)
			copy.setElement(i, mul(mul(inv(twist(node.getParentNode())), output.getElement(i, [0, 0, 0, 0])), twist(node)))
		channel.getSampler()!.setOutput(copy)
	}
	for (const node of nodes) if (NAMES[node.getName()]) node.setName(`mixamorig:${NAMES[node.getName()]}`)
	for (const extension of root.listExtensionsUsed()) extension.dispose()
	return reader.writeBinary(document)
}

test('Import clips brings a Mixamo file onto the model, previews it and writes it beside it', async ({ page }) => {
	test.setTimeout(180_000)
	const looks: { url: string; body: unknown }[] = []
	await page.route('**/__editor/looks?**', async (route) => {
		if (route.request().method() !== 'PUT') return route.fallback()
		looks.push({ url: route.request().url(), body: JSON.parse(route.request().postData() ?? 'null') })
		await route.fulfill({ json: { ok: true } })
	})
	await openEditor(page)
	const src = await page.evaluate(() => window.__v12.editor.view.units.looks.footman.model!.src)
	const clipsPath = src.replace(/\.glb$/, '.clips.glb')
	const hasClips = () =>
		page.evaluate(
			(path) =>
				window.__v12.editor.modelBytes(path).then(
					(bytes) => new Uint8Array(bytes)[0] === 0x67,
					() => false
				),
			clipsPath
		)
	await page.evaluate((file) => window.__v12.editor.openAssets(`models/${file}`), src)
	await page.locator('[data-assets-panel]').getByRole('button', { name: 'Set up as a unit…' }).click()
	const setup = page.locator('[data-model-setup]')
	await expect(setup).toBeVisible()
	await expect(setup.locator('[data-setup-attack-bars]')).toBeAttached({ timeout: 30_000 })

	// a file of clips, by the button
	const clips = setup.locator('[data-setup-clips]')
	await clips.scrollIntoViewIfNeeded()
	const chooser = page.waitForEvent('filechooser')
	await setup.locator('[data-setup-clips-import]').click()
	await (await chooser).setFiles({ name: 'Sword Swing.glb', mimeType: 'model/gltf-binary', buffer: Buffer.from(await mixamoFile()) })

	// its bones matched by the preset, each to the bone it should be
	await expect(clips.getByText(/Sword Swing\.glb: \d+ of its \d+ bones on bones of the model/)).toBeVisible({ timeout: 30_000 })
	await expect(setup.locator('[data-setup-clips-bone="mixamorig:LeftArm"] input')).toHaveValue('upperarm.l')
	await expect(setup.locator('[data-setup-clips-bone="mixamorig:RightToeBase"] input')).toHaveValue('toes.r')
	// the same name, the rest of the rig
	await expect(
		setup.locator('[data-setup-clips-clip="mixamo.com"] input[type="text"], [data-setup-clips-clip="mixamo.com"] input:not([type])').first()
	).toHaveValue('Sword Swing')
	await setup.screenshot({ path: '../../docs/screenshots/an1/table.png' })

	// previewed: nothing written, the clip offered by name for the animations, and the model moves
	const canvas = setup.locator('canvas')
	await setup.locator('[data-setup-clips-preview]').click()
	await expect(setup.locator('[data-setup-clips-clip="mixamo.com"]').getByRole('button')).toBeVisible({ timeout: 30_000 })
	expect(await hasClips()).toBe(false)
	const frames: Buffer[] = []
	for (let i = 0; i < 4; i++) {
		frames.push(await canvas.screenshot())
		await page.waitForTimeout(250)
	}
	expect(new Set(frames.map((frame) => frame.toString('base64'))).size).toBeGreaterThan(1)
	await canvas.screenshot({ path: '../../docs/screenshots/an1/preview-a.png' })
	await page.waitForTimeout(300)
	await canvas.screenshot({ path: '../../docs/screenshots/an1/preview-b.png' })

	// written beside the model, read back with the clip on the model's bones and nothing it draws
	await setup.locator('[data-setup-clips-write]').click()
	await expect(setup.getByText(/1 clips in .*\.clips\.glb/)).toBeVisible({ timeout: 30_000 })
	const bytes = await page.evaluate(async (path) => [...new Uint8Array(await window.__v12.editor.modelBytes(path))], clipsPath)
	const file = await (await io()).readBinary(new Uint8Array(bytes))
	expect(file.getRoot().listMeshes()).toEqual([])
	const [clip] = file.getRoot().listAnimations()
	expect(clip.getName()).toBe('Sword Swing')
	const bones = new Set(clip.listChannels().map((channel) => channel.getTargetNode()?.getName()))
	for (const bone of Object.keys(NAMES)) expect(bones.has(bone)).toBe(true)

	// from the file now: on offer to be an animation, and the look names it as it is written
	await setup.getByText('Attacking', { exact: true }).scrollIntoViewIfNeeded()
	await setup.getByRole('button', { name: /^Write it for/ }).click()
	await expect.poll(() => looks.length, { timeout: 15_000 }).toBeGreaterThan(0)
	expect(JSON.stringify(looks.at(-1)!.body)).toContain(`"clipsFile":"${clipsPath}"`)
	await canvas.screenshot({ path: '../../docs/screenshots/an1/written.png' })
})
