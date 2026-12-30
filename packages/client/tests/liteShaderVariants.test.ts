/**
 * The WGSL of every material kind's every variant checked with no card (`wgslCheck.ts`: `wgsl_reflect`'s parser,
 * then what it lets by and a card would refuse: a name read or called that nothing declares, a field a binding's
 * struct has not, a call with the wrong count, a name declared twice, two bindings at one place, the entry points):
 * the renderer's standard kind and the client's lite kinds (scenery, impostors, units' parts and models, the ground and
 * its water, foliage, the sky and its clouds, the waterfall, the kit's shapes), each flag of a kind's alone, every two
 * together, none and all, in the view's pass, a cascade's and the layers'; the picture's passes in each of their
 * shapes (the finish occluded, bloomed, glowing: the untoned share), the game passes' frame, the cascades' still
 * layer put back, the wireframe's sides. Among them what no card has run yet: the see-through's holes (the units' and
 * the scenery's `hole`), the debug views (`debugView` in the frame: the cascades, the wireframe, the overdraw), the
 * finish's untoned share, the shards (the standard kind)
 */
import { debugDrawOf, debugPipeline, FRAME, type MaterialKind, sidesOf, STANDARD } from '@v12-engine/render'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { IMPOSTOR, SCENERY_PLAIN, SCENERY_SURFACED, SCENERY_SWAYING, SCENERY_TEXTURED } from '#client/lite/scenery/shaders'
import { UNIT_MODEL, UNIT_MODEL_SURFACED, UNIT_PARTS } from '#client/lite/units/shaders'
import { GROUND, WATER } from '#client/lite/ground/shaders'
import { FOLIAGE_GRASS, FOLIAGE_MODEL, FOLIAGE_MODEL_PLAIN } from '#client/lite/foliage/shaders'
import { SKY } from '#client/lite/sky/SkyView'
import { CLOUD_PLANE } from '#client/lite/sky/CloudLayerView'
import { WATERFALL } from '#client/lite/water/WaterfallView'
import { KIT_PICTURED, KIT_SHAPES } from '#client/lite/kit/draw'
import { rendererSources } from '@v12-engine/render/testing'
import { checkWgsl } from './wgslCheck'

/** Each kind, the file its flags are read in, and the flags it takes (`cutout:` a cutoff after it) */
const KINDS: { kind: MaterialKind; file: string; flags: string[] }[] = [
	{ kind: STANDARD, file: '../../render/src/shaders.ts', flags: ['cutout', 'tinted'] },
	{ kind: SCENERY_TEXTURED, file: '../src/lite/scenery/shaders.ts', flags: ['cutout', 'fade', 'hole', 'shine'] },
	{ kind: SCENERY_SWAYING, file: '../src/lite/scenery/shaders.ts', flags: ['cutout', 'fade', 'hole', 'shine'] },
	{ kind: SCENERY_SURFACED, file: '../src/lite/scenery/shaders.ts', flags: ['cutout', 'fade', 'hole', 'shine'] },
	{ kind: SCENERY_PLAIN, file: '../src/lite/scenery/shaders.ts', flags: ['cutout', 'fade', 'hole', 'shine', 'plain'] },
	{ kind: IMPOSTOR, file: '../src/lite/scenery/shaders.ts', flags: ['cutout', 'fade'] },
	{
		kind: UNIT_PARTS,
		file: '../src/lite/units/shaders.ts',
		flags: ['baked', 'blend', 'cutout', 'dither', 'hole', 'normal', 'reveal', 'rim', 'shine', 'soft', 'team', 'unlit', 'veil']
	},
	{
		kind: UNIT_MODEL,
		file: '../src/lite/units/shaders.ts',
		flags: ['baked', 'blend', 'cutout', 'dither', 'hole', 'normal', 'reveal', 'rim', 'shine', 'soft', 'team', 'unlit', 'veil']
	},
	{
		kind: UNIT_MODEL_SURFACED,
		file: '../src/lite/units/shaders.ts',
		flags: ['baked', 'blend', 'cutout', 'dither', 'hole', 'normal', 'reveal', 'rim', 'shine', 'soft', 'team', 'unlit', 'veil']
	},
	{ kind: GROUND, file: '../src/lite/ground/shaders.ts', flags: ['cliff', 'rock'] },
	{ kind: WATER, file: '../src/lite/ground/shaders.ts', flags: ['waves'] },
	{ kind: FOLIAGE_GRASS, file: '../src/lite/foliage/shaders.ts', flags: ['solid', 'picture', 'cutout:0.4', 'twosided', 'shadows'] },
	{ kind: FOLIAGE_MODEL, file: '../src/lite/foliage/shaders.ts', flags: ['solid', 'cutout:0.4', 'twosided', 'shadows'] },
	{ kind: FOLIAGE_MODEL_PLAIN, file: '../src/lite/foliage/shaders.ts', flags: ['solid', 'twosided', 'shadows'] },
	{ kind: SKY, file: '../src/lite/sky/SkyView.ts', flags: ['clouds'] },
	{ kind: CLOUD_PLANE, file: '../src/lite/sky/CloudLayerView.ts', flags: [] },
	{ kind: WATERFALL, file: '../src/lite/water/WaterfallView.ts', flags: [] },
	{ kind: KIT_SHAPES, file: '../src/lite/kit/draw.ts', flags: ['both', 'casts', 'over', 'unlit'] },
	{ kind: KIT_PICTURED, file: '../src/lite/kit/draw.ts', flags: ['both', 'casts', 'over', 'unlit', 'through'] }
]

/** The flags' sets a kind is checked in: none, each alone, every two, all */
function variantsOf(flags: readonly string[]): string[] {
	const sets = new Set<string>([''])
	for (const one of flags) sets.add(one)
	for (let a = 0; a < flags.length; a++) for (let b = a + 1; b < flags.length; b++) sets.add(`${flags[a]} ${flags[b]}`)
	sets.add(flags.join(' '))
	return [...sets]
}

const LAYERS = ['velocity', 'outline', 'glow'] as const

/** What a kind's variant is made of: its view's, its cascade's and its layers' WGSL, each with its entry points */
function sourcesOf(kind: MaterialKind, flags: string): { pass: string; source: string; entries: string[] }[] {
	const out: { pass: string; source: string; entries: string[] }[] = [
		{ pass: 'view', source: kind.view(flags), entries: ['vertexMain', 'fragmentMain'] }
	]
	const cascade = kind.cascade(flags)
	if (cascade) out.push({ pass: 'cascade', source: cascade, entries: ['vertexMain'] })
	for (const layer of LAYERS) {
		const made = kind.layer?.(flags, layer)
		const source = typeof made === 'string' ? made : made?.source
		if (source) out.push({ pass: layer, source, entries: ['vertexMain', 'fragmentMain'] })
	}
	return out
}

describe('the WGSL checked with no card (wgslCheck.ts)', () => {
	it('finds what a card would refuse that the parser lets by, and nothing in what is right', () => {
		const right = `struct S { a: vec4f, }
@group(0) @binding(0) var<uniform> s: S;
fn twice(x: f32) -> f32 { return x * 2.0; }
@fragment fn fragmentMain() -> @location(0) vec4f { let y = twice(s.a.x); var z = vec3f(y); for (var i = 0; i < 2; i++) { z += vec3f(f32(i)); } return vec4f(z, 1.0); }`
		expect(checkWgsl(right, ['fragmentMain'])).toEqual([])
		const wrong = (body: string, head = '') =>
			checkWgsl(
				`struct S { a: vec4f, }\n@group(0) @binding(0) var<uniform> s: S;\nfn twice(x: f32) -> f32 { return x * 2.0; }\n${head}\n@fragment fn fragmentMain() -> @location(0) vec4f { ${body} }`
			).join('; ')
		expect(wrong('return vec4f(thrice(1.0));')).toMatch(/"thrice" called .* declared nowhere/)
		expect(wrong('return vec4f(holeShare);')).toMatch(/"holeShare" read .* declared nowhere/)
		expect(wrong('return s.b;')).toMatch(/S has no "b"/)
		expect(wrong('return vec4f(twice(1.0, 2.0));')).toMatch(/twice called .* with 2 arguments: it takes 1/)
		expect(wrong('return vec4f(1.0);', 'fn twice(x: f32) -> f32 { return x; }')).toMatch(/"twice" declared twice/)
		expect(wrong('return vec4f(1.0);', '@group(0) @binding(0) var<uniform> t: S;')).toMatch(/both at @group\(0\) @binding\(0\)/)
		expect(wrong('let q: Missing = 1.0; return vec4f(1.0);')).toMatch(/no type "Missing"/)
		expect(wrong('let q = 1.0 return vec4f(q);')).toMatch(/does not parse/)
		expect(checkWgsl(right, ['vertexMain'])).toEqual(['no entry point "vertexMain"'])
	})
})

describe('every kind’s every variant, with no card', () => {
	it('takes every flag a kind’s file reads (none left out of the check)', () => {
		for (const { kind, file } of KINDS) {
			const text = readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8')
			const read = new Set([...text.matchAll(/flags\.includes\('([a-z-]+)'\)|has\('([a-z-]+)'\)/g)].map((match) => match[1] ?? match[2]))
			const taken = new Set(KINDS.filter((each) => each.file === file).flatMap((each) => each.flags.map((flag) => flag.split(':')[0])))
			expect(
				[...read].filter((flag) => !taken.has(flag)),
				`${kind.name}: ${file}`
			).toEqual([])
		}
	})

	for (const { kind, flags } of KINDS)
		it(`${kind.name}: every variant's view, cascade and layers`, () => {
			const problems: string[] = []
			for (const variant of variantsOf(flags))
				for (const { pass, source, entries } of sourcesOf(kind, variant))
					for (const problem of checkWgsl(source, entries)) problems.push(`${kind.name} "${variant}" ${pass}: ${problem}`)
			expect(problems).toEqual([])
		})

	it('the see-through’s holes, the debug views and the levels’ turn are in what is checked', () => {
		expect(SCENERY_TEXTURED.view('fade hole')).toContain('holeShare(')
		expect(UNIT_PARTS.view('hole')).toContain('holeShare(')
		expect(FRAME).toContain('fn debugView(')
		expect(FRAME).toContain('fn frameTurn()')
		expect(SCENERY_PLAIN.view('fade')).toContain('frameTurn()')
	})
})

describe('the picture’s passes, the renderer’s own, with no card', () => {
	it('every pass in each of its shapes, the still layer put back, the wireframe’s sides (rendererSources)', () => {
		const sources = rendererSources()
		const problems: string[] = []
		for (const { name, source, entries } of sources) for (const problem of checkWgsl(source, entries)) problems.push(`${name}: ${problem}`)
		expect(problems).toEqual([])
		// the finish in its eight shapes, its untoned share among them; the sides made on the card
		expect(sources.filter((each) => each.name.startsWith('finish'))).toHaveLength(8)
		expect(sources.find((each) => each.name === 'finish')?.source).toContain('untoned')
		expect(sources.map((each) => each.name)).toEqual(
			expect.arrayContaining(['occlusion', 'blend moving', 'cascade restore', 'glow depth 2', 'glow depth 4', 'wireframe sides'])
		)
	})

	it('the wireframe’s sides and the debug views’ pipelines', () => {
		// a triangle's three sides, two indices each, as the card makes them
		expect([...sidesOf(new Uint32Array([0, 1, 2, 2, 1, 3]))]).toEqual([0, 1, 1, 2, 2, 0, 2, 1, 1, 3, 3, 2])
		// the debug views' pipelines: lines; adding with no depth written, through everything
		expect([debugDrawOf(0), debugDrawOf(2), debugDrawOf(3), debugDrawOf(4)]).toEqual(['', '', 'lines', 'count'])
		expect(debugPipeline('lines').primitive?.topology).toBe('line-list')
		expect(debugPipeline('count')).toMatchObject({
			depth: { depthWriteEnabled: false, depthCompare: 'always' },
			target: { blend: { color: { srcFactor: 'one', dstFactor: 'one' } } }
		})
	})
})
