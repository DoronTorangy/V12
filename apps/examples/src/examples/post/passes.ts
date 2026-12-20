/**
 * Passes of our own over the finished picture (`./shaders.ts`), put on with `client.picture.addPass` as WGSL that
 * writes `fn shade(uv, colour)` (the renderer's game passes): each pass's body given its names (`input.vUV` from the
 * bottom left, `uniforms.screen`, `time`, `amount`, `picture(uv)`, `fragmentOutputs.color`) from what the renderer
 * hands it (`game.size`, `game.time`, the strength in `game.values`, written every frame from what is given back)
 */
import type { GameClientApi, PicturePass } from '@v12-engine/client'
import { SHADERS } from './shaders'

export { SHADERS } from './shaders'

/** A pass's name */
export type ShaderName = keyof typeof SHADERS

/** A pass of our own put on, and how strongly it is drawn (0 to 1) */
export interface OwnPass {
	pass: PicturePass
	amount: number
}

/** What every pass is given */
const HEAD = /* wgsl */ `
struct Inputs { vUV: vec2f }
struct Outputs { color: vec4f }
struct Uniforms { screen: vec2f, time: f32, amount: f32 }
// (a pass's uv is from the bottom left, the renderer's from the top)
fn picture(uv: vec2f) -> vec3f { return textureSampleLevel(source, linear, vec2f(uv.x, 1.0 - uv.y), 0.0).rgb; }
`

/** A pass's WGSL body made the renderer's: its `main` the `shade` the chain calls */
export function liteWgsl(body: string): string {
	const opened = body.replace(
		/@fragment\s*fn main\(input: FragmentInputs\) -> FragmentOutputs \{/,
		`fn shade(uvIn: vec2f, colourIn: vec4f) -> vec4f {
	let input = Inputs(vec2f(uvIn.x, 1.0 - uvIn.y));
	let uniforms = Uniforms(game.size.xy, game.time.x, game.values[0].x);
	var fragmentOutputs: Outputs;`
	)
	const end = opened.lastIndexOf('}')
	return `${HEAD}${opened.slice(0, end)}\treturn fragmentOutputs.color;\n}\n`
}

/** Puts a pass of ours on the picture, after it is finished (`before: 'screen'`): its strength written every frame from what is given back */
export function addShader(client: GameClientApi, name: ShaderName, amount = 1): OwnPass {
	const own: OwnPass = { amount, pass: undefined as unknown as PicturePass }
	const added = client.picture.addPass({ wgsl: liteWgsl(SHADERS[name].wgsl) } as never, { name }) as PicturePass & {
		pass?: { values: Float32Array }
	}
	own.pass = added
	// the strength, read by the shader every frame (`game.values[0].x`)
	const write = () => {
		if (added.pass) added.pass.values[0] = own.amount
		if (!(added as { removed?: boolean }).removed) requestAnimationFrame(write)
	}
	write()
	return own
}
