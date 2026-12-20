import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

/**
 * An FBX made a GLB on the way into the editor (E2E plan AN1, Model Setup's Import clips: Mixamo gives FBX), by `fbx2gltf`
 * where the machine has it on its path (`npm i -g fbx2gltf`, or Godot's FBX2glTF). Only the bytes are taken from the
 * request: the file's name here is its own, and nothing of it goes into the command. Asked as the Run panel's scripts
 * are (`refusedRun`): it starts a process
 */

/** What the tool is called, as the package and as its makers have it */
const COMMANDS = ['fbx2gltf', 'FBX2glTF']
/** A file takes a tool this long at the most */
const TIMEOUT = 120_000

/**
 * Whether a request of the plugin's is this
 *
 * @internal
 */
export const isFbxRequest = (request: string): boolean => new URL(request, 'http://editor').pathname === '/fbx'

const run = (command: string, args: string[]) =>
	new Promise<void>((resolve, reject) =>
		execFile(command, args, { timeout: TIMEOUT, windowsHide: true }, (error, _out, err) =>
			error ? reject(Object.assign(error, { said: err })) : resolve()
		)
	)

/**
 * `POST fbx`, with an FBX as the body: `{ glb }`, its GLB as base64. 501 where no tool is on the path, with what to do
 *
 * @internal
 */
export async function answerFbx(method: string, body: Uint8Array): Promise<{ status: number; body: unknown }> {
	if (method !== 'POST') return { status: 405, body: { error: 'An FBX is sent to be converted' } }
	if (!body.length) return { status: 400, body: { error: 'No FBX was sent' } }
	const folder = await mkdtemp(join(tmpdir(), 'v12-fbx-'))
	try {
		const input = join(folder, 'in.fbx')
		const output = join(folder, 'out')
		await writeFile(input, body)
		for (const command of COMMANDS) {
			try {
				await run(command, ['--binary', '--input', input, '--output', output])
			} catch (error) {
				if ((error as NodeJS.ErrnoException).code === 'ENOENT') continue
				const said = String((error as { said?: string }).said ?? '')
					.trim()
					.slice(-400)
				return { status: 400, body: { error: `${command} could not read that FBX${said ? `: ${said}` : ''}` } }
			}
			// (some of its versions put it in a folder of its own)
			for (const file of [`${output}.glb`, join(`${output}_out`, 'out.glb')]) {
				const glb = await readFile(file).catch(() => undefined)
				if (glb) return { status: 200, body: { glb: glb.toString('base64') } }
			}
			return { status: 400, body: { error: `${command} wrote no GLB for that FBX` } }
		}
		return { status: 501, body: { error: 'fbx2gltf is not on this machine’s path: npm i -g fbx2gltf, or convert the FBX to a GLB and bring that' } }
	} finally {
		await rm(folder, { recursive: true, force: true })
	}
}
