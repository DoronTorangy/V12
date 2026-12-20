/**
 * An FBX made a GLB by the dev server (E2E plan AN1): with a stand-in for `fbx2gltf` on the path (the real tool is not on
 * this machine): the file's bytes go in, the GLB comes back as base64, nothing is left behind; said when there is no
 * tool, or it fails; only a POST
 */
import { chmod, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { answerFbx, isFbxRequest } from '../plugin/fbxFiles'

const PATH = process.env.PATH
const made: string[] = []

/** A folder with a script by the tool's name on the path alone */
async function tool(script: string, name = 'fbx2gltf') {
	const folder = await mkdtemp(join(tmpdir(), 'v12-fbx-tool-'))
	made.push(folder)
	const file = join(folder, name)
	await writeFile(file, `#!/bin/sh\n${script}\n`)
	await chmod(file, 0o755)
	process.env.PATH = [folder, '/bin', '/usr/bin'].join(delimiter)
}
const left = async () => (await readdir(tmpdir())).filter((name) => name.startsWith('v12-fbx-') && !name.startsWith('v12-fbx-tool-'))

afterEach(async () => {
	process.env.PATH = PATH
	for (const folder of made.splice(0)) await rm(folder, { recursive: true, force: true })
})

describe.skipIf(process.platform === 'win32')('POST fbx', () => {
	it('gives the tool the file, and its GLB back', async () => {
		// the input as the output, "<output>.glb": what the tool was asked is proven by what comes out
		await tool('[ "$1" = "--binary" ] && [ "$2" = "--input" ] && [ "$4" = "--output" ] && cat "$3" > "$5.glb"')
		const before = await left()
		const answer = await answerFbx('POST', new TextEncoder().encode('an fbx'))
		expect(answer.status).toBe(200)
		expect(Buffer.from((answer.body as { glb: string }).glb, 'base64').toString()).toBe('an fbx')
		expect(await left()).toEqual(before)
	})
	it('finds it by its makers’ name, and in a folder of its own', async () => {
		await tool('mkdir "$5_out" && cat "$3" > "$5_out/out.glb"', 'FBX2glTF')
		const answer = await answerFbx('POST', new Uint8Array([1]))
		expect(answer.status).toBe(200)
	})
	it('says what to do where there is none on the path', async () => {
		process.env.PATH = '/nowhere'
		const answer = await answerFbx('POST', new Uint8Array([1]))
		expect(answer.status).toBe(501)
		expect((answer.body as { error: string }).error).toContain('npm i -g fbx2gltf')
	})
	it('says what the tool said where it fails, and where it writes nothing', async () => {
		await tool('echo "not an fbx" >&2; exit 3')
		const failed = await answerFbx('POST', new Uint8Array([1]))
		expect(failed.status).toBe(400)
		expect((failed.body as { error: string }).error).toContain('not an fbx')
		await tool('exit 0')
		expect((await answerFbx('POST', new Uint8Array([1]))).status).toBe(400)
	})
	it('takes only a POST with a body', async () => {
		expect((await answerFbx('GET', new Uint8Array())).status).toBe(405)
		expect((await answerFbx('POST', new Uint8Array())).status).toBe(400)
		expect(isFbxRequest('fbx')).toBe(true)
		expect(isFbxRequest('fbx?a=1')).toBe(true)
		expect(isFbxRequest('fbxes')).toBe(false)
	})
})
