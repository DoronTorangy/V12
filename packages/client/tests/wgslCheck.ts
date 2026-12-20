/**
 * A check of a shader's WGSL with no card (`liteShaderVariants.test.ts`): parsed by `wgsl_reflect` (what is not WGSL's
 * grammar: a statement without its `;`, a brace short), then looked over for what the parser lets by and a card
 * would refuse: a name called or read that nothing declares (a function, a variable, a type: a variant that reads
 * what only another variant includes), a struct's field that the struct has not (of a binding's or a function's
 * argument: `frame.turn`), a function called with another count of arguments than it takes, a name declared twice at
 * the module's level (a block included twice), two bindings at one place, and the entry points asked for. Not a
 * type checker: what the card says of the types is the card's alone
 */
// (the package's `main` is a CommonJS build under `type: module`: its module build, by its path)
import { WgslParser } from 'wgsl_reflect/wgsl_reflect.module.js'

/** WGSL's own functions (the spec's built-in functions) */
const BUILTIN_FUNCTIONS = new Set(
	`abs acos acosh all any arrayLength asin asinh atan atan2 atanh ceil clamp cos cosh countLeadingZeros countOneBits
	countTrailingZeros cross degrees determinant distance dot dot4U8Packed dot4I8Packed exp exp2 extractBits faceForward
	firstLeadingBit firstTrailingBit floor fma fract frexp insertBits inverseSqrt ldexp length log log2 max min mix modf
	normalize pow quantizeToF16 radians reflect refract reverseBits round saturate select sign sin sinh smoothstep sqrt
	step tan tanh transpose trunc dpdx dpdxCoarse dpdxFine dpdy dpdyCoarse dpdyFine fwidth fwidthCoarse fwidthFine
	textureDimensions textureGather textureGatherCompare textureLoad textureNumLayers textureNumLevels textureNumSamples
	textureSample textureSampleBias textureSampleCompare textureSampleCompareLevel textureSampleGrad textureSampleLevel
	textureSampleBaseClampToEdge textureStore atomicLoad atomicStore atomicAdd atomicSub atomicMax atomicMin atomicAnd
	atomicOr atomicXor atomicExchange atomicCompareExchangeWeak pack4x8snorm pack4x8unorm pack2x16snorm pack2x16unorm
	pack2x16float unpack4x8snorm unpack4x8unorm unpack2x16snorm unpack2x16unorm unpack2x16float pack4xI8 pack4xU8
	pack4xI8Clamp pack4xU8Clamp unpack4xI8 unpack4xU8 storageBarrier workgroupBarrier textureBarrier workgroupUniformLoad
	bitcast subgroupBallot subgroupBroadcast`.split(/\s+/)
)
/** WGSL's own types, by name (a template's or not) */
const BUILTIN_TYPE = /^(bool|f16|f32|i32|u32|x32|vec[234][fhiu]?|mat[234]x[234][fh]?|array|atomic|ptr|sampler|sampler_comparison|texture_[a-z0-9_]+)$/

interface Node {
	readonly astNodeType?: string
	readonly name?: string
	readonly [key: string]: unknown
}

/** What the check found wrong (none: nothing), each with where */
export function checkWgsl(source: string, entries: readonly string[] = []): string[] {
	let ast: Node[]
	try {
		// (the parser takes `block` for a word of its own, an old draft's: WGSL has none, the card takes it as a name)
		ast = new WgslParser().parse(source.replace(/\bblock\b/g, 'block_')) as unknown as Node[]
	} catch (error) {
		return [`does not parse: ${(error as Error).message}`]
	}
	const problems: string[] = []
	const say = (node: Node, what: string) => problems.push(`${what} (line ${String(node.line ?? '?')})`)
	// the module's own names: functions, structs, aliases, what is declared at its level
	const functions = new Map<string, Node>()
	const structs = new Map<string, Set<string>>()
	const globals = new Map<string, Node>()
	const declared = new Set<string>()
	const bindings = new Map<string, string>()
	for (const node of ast) {
		const type = node.astNodeType
		const name = node.name
		if (!name || !type) continue
		if (['function', 'struct', 'alias', 'var', 'let', 'const', 'override'].includes(type)) {
			if (declared.has(name)) say(node, `"${name}" declared twice`)
			declared.add(name)
		}
		if (type === 'function') functions.set(name, node)
		else if (type === 'struct') structs.set(name, new Set(((node.members as Node[]) ?? []).map((member) => String(member.name))))
		else if (type !== 'alias') globals.set(name, node)
		const attributes = (node.attributes as Node[] | null) ?? []
		const group = attributes.find((each) => each.name === 'group')?.value
		const binding = attributes.find((each) => each.name === 'binding')?.value
		if (group !== undefined && binding !== undefined) {
			const at = `${String(group)} ${String(binding)}`
			if (bindings.has(at)) say(node, `"${name}" and "${bindings.get(at)}" both at @group(${String(group)}) @binding(${String(binding)})`)
			bindings.set(at, name)
		}
	}
	const aliases = new Set(ast.filter((node) => node.astNodeType === 'alias').map((node) => String(node.name)))
	const isType = (name: string) => BUILTIN_TYPE.test(name) || structs.has(name) || aliases.has(name)
	/** The struct a type is, where it is one */
	const structOf = (type: unknown): string | undefined => {
		const name = (type as Node | null)?.name
		return name && structs.has(name) ? name : undefined
	}
	for (const entry of entries) if (!functions.has(entry)) problems.push(`no entry point "${entry}"`)

	/** A type named where it is used: WGSL's, a struct's or an alias's */
	const checkType = (type: unknown): void => {
		if (!type || typeof type !== 'object') return
		const node = type as Node
		if (node.name && !isType(node.name)) say(node, `no type "${node.name}"`)
		checkType(node.format)
	}

	for (const fn of ast.filter((node) => node.astNodeType === 'function')) {
		// (the names a function may read: its arguments and what it declares anywhere in it, the module's)
		const locals = new Map<string, unknown>()
		for (const argument of (fn.args as Node[]) ?? []) {
			locals.set(String(argument.name), argument.type)
			checkType(argument.type)
		}
		checkType(fn.returnType)
		const declare = (node: unknown): void => {
			if (!node || typeof node !== 'object') return
			if (Array.isArray(node)) return node.forEach(declare)
			const each = node as Node
			if (['var', 'let', 'const'].includes(each.astNodeType ?? '') && each.name) locals.set(each.name, each.type)
			for (const [key, value] of Object.entries(each)) if (key !== 'parent' && key !== 'typeInfo' && key !== 'calls') declare(value)
		}
		declare(fn.body)
		const known = (name: string) => locals.has(name) || globals.has(name)
		const walk = (node: unknown): void => {
			if (!node || typeof node !== 'object') return
			if (Array.isArray(node)) return node.forEach(walk)
			const each = node as Node
			switch (each.astNodeType) {
				case 'varExpr': {
					const name = String(each.name)
					if (!known(name)) say(each, `"${name}" read in ${String(fn.name)}, declared nowhere`)
					// a field of a struct the name is (a binding, an argument, what is declared with its type)
					const struct = structOf(locals.has(name) ? locals.get(name) : globals.get(name)?.type)
					const field = (each.postfix as Node | null)?.astNodeType === 'stringExpr' ? String((each.postfix as Node).value) : undefined
					if (struct && field && !structs.get(struct)!.has(field)) say(each, `"${name}.${field}" in ${String(fn.name)}: ${struct} has no "${field}"`)
					break
				}
				case 'callExpr':
				case 'call': {
					const name = String(each.name)
					const own = functions.get(name)
					if (own) {
						const takes = ((own.args as unknown[]) ?? []).length
						const given = ((each.args as unknown[]) ?? []).length
						if (takes !== given) say(each, `${name} called in ${String(fn.name)} with ${given} arguments: it takes ${takes}`)
					} else if (!BUILTIN_FUNCTIONS.has(name) && !isType(name)) say(each, `"${name}" called in ${String(fn.name)}, declared nowhere`)
					break
				}
				case 'createExpr':
				case 'bitcastExpr':
					checkType(each.type)
					break
				case 'var':
				case 'let':
				case 'const':
					checkType(each.type)
					break
			}
			for (const [key, value] of Object.entries(each)) {
				// (a field's or a swizzle's name is not a name read; nor what the parser keeps of its own)
				if (key === 'parent' || key === 'typeInfo' || key === 'calls' || key === 'type' || key === 'returnType' || key === 'attributes' || key === 'cachedReturnValue') continue
				if (key === 'postfix' && (value as Node | null)?.astNodeType === 'stringExpr') {
					walk((value as Node).postfix)
					continue
				}
				walk(value)
			}
		}
		walk(fn.body)
	}
	// the module's own: the types of its structs' fields and its bindings
	for (const node of ast) {
		if (node.astNodeType === 'struct') for (const member of (node.members as Node[]) ?? []) checkType(member.type)
		if (['var', 'const', 'override'].includes(node.astNodeType ?? '')) checkType(node.type)
	}
	return problems
}
