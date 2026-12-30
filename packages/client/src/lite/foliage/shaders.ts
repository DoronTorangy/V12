/**
 * The foliage's kinds of material for `@v12-engine/render`: the grass (`FOLIAGE_GRASS`) and the game's models drawn
 * as bushes (`FOLIAGE_MODEL`, `FOLIAGE_MODEL_PLAIN`), the client's `FoliagePlugin` on its standard material.
 *
 * **The WGSL is the client's, transplanted.** The pieces the client's files give without Babylon are taken as they
 * are (`foliageWind.ts`: the wind and the gusts); those of files that make Babylon's textures are kept as text beside
 * this one (`wgsl.ts`: the ruin, the walked grass); the plugin's own (`foliagePlugin.ts`: the style and the state, the
 * springs, the levels, the look, the clearings and the pattern of pixels left out, a model's ruin) are here, every
 * constant as it is. They are written against Babylon's names, which the shaders here keep (`uniforms`,
 * `vertexInputs`, `vertexOutputs`, `fragmentInputs`, `worldPos`, `finalWorld`, `baseColor`, `color`,
 * `viewDirectionW`), and with its `#ifdef`s, which `resolve` works out for each variant.
 *
 * **The vertex chain**, in the client's order: style, state, ruin, wind, shake and walked, gust, levels; then at the
 * end the look (the colours up a blade, the light handed to the pixels), the wind's sheen, the ruin's tint, and how
 * much of the copy is seen.
 *
 * **The pixels**, as the client's standard material has them: the clearings and the pattern of pixels left out, the
 * copy's colour (a card's or a model's picture, cut), the foot's fade into the ground and what is burnt, the light
 * (the sky's by how the blade faces, the sun's, clamped; the lamps' after), then what comes through the tips, what
 * shines and the fire's glow, then the world's terms (`worldOver`).
 *
 * **A pixel is left out (`discard`) only by the variants that must**: the grass's `solid` variant has neither the
 * clearings nor the pattern (a chunk none of whose copies is partly seen and that no clearing reaches: the client's
 * `FOLIAGE_SOLID`), and no cut where its shape has no picture. On Apple's cards a shader that can discard loses the
 * hidden-surface removal for its draws. A model's `solid` variant, which the client has not, is the same for bushes
 * with no picture to cut while nothing of the layer burns and nobody is seen through to.
 *
 * Grass casts no shadow (the client's does not); a model's cascade pass is depth alone, its picture read where it
 * cuts, its vertices moved as the view's are (the client's shadow shader ran no plugin, and drew the bushes as what
 * moves every frame: `staticShadows.moves`): its shadow sways with it.
 */
import { type Binding, FRAME, type MaterialKind, samplerBinding, textureBinding, uniformBinding } from '@v12-engine/render'
import { SHAKE_SLOTS } from '#client/client/bushShake'
import { slotsUpTo, windWgsl } from '#client/client/foliageWind'
import { GUST_SLOTS } from '#client/client/wind'
import { FOOT_SHADE } from './shapes'
import { FOLIAGE_STYLE_ROW, SWAY_STEP } from './textures'
import { ruinWgsl, walkedWgsl } from './wgsl'

/** The most units that it is see-through around at once: the nearest the camera */
export const CLEARINGS = 8
/** How far around a unit it is see-through, in world units */
export const CLEAR_RADIUS = 1.9
/** How far the tips of the grass go at a push of 1, in world units, and a model's of its height */
const GRASS_REACH = 0.7
const MODEL_REACH = 0.38

/**
 * The 4 by 4 order pixels are left out in, for what is seen through and what is partly seen: the fewest first, spread
 * out. By the pixel on the screen, never by the clock: the same pixels stay left out as the frames go
 */
export const DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5] as const

const range = (count: number) => Array.from({ length: count }, (_, i) => i)
/** A float as a shader writes it: always with its point */
const float = (value: number) => (Number.isInteger(value) ? `${value}.0` : `${value}`)

/**
 * The layer's block of uniforms, a vec4 each, in this order: what `FoliageUniforms` writes and every material of the
 * layer binds
 */
export const FOLIAGE_UNIFORMS = [
	'foliageWind',
	'foliageLean',
	'foliageEye',
	'foliageFar',
	'foliageCull',
	'foliageLevels',
	'foliageSun',
	'foliageCounts',
	'foliageWaves',
	'foliageModelWind',
	'foliageRuin',
	'foliageFire',
	'foliageWalked',
	'foliageModelRuin',
	...range(SHAKE_SLOTS).map((i) => `foliageShake${i}`),
	...range(SHAKE_SLOTS).map((i) => `foliageWobble${i}`),
	...range(CLEARINGS).map((i) => `foliageClear${i}`),
	...range(GUST_SLOTS).map((i) => `foliageGust${i}`),
	...range(GUST_SLOTS).map((i) => `foliageGustWay${i}`)
] as const
/** Floats of the layer's block */
export const FOLIAGE_FLOATS = FOLIAGE_UNIFORMS.length * 4
/** Where a uniform is in the layer's block, in floats */
export const foliageAt = (name: string): number => {
	const at = (FOLIAGE_UNIFORMS as readonly string[]).indexOf(name)
	if (at < 0) throw new Error(`The foliage has no uniform "${name}"`)
	return at * 4
}
/** Floats of a model's own block: its shape (the lowest and the highest of its vertices), its colour and its cut */
export const MODEL_FLOATS = 8

export const GRASS_BINDINGS: readonly Binding[] = [
	uniformBinding('uniforms', 0),
	textureBinding('foliageState', 1),
	textureBinding('foliageStyles', 2),
	textureBinding('foliageWalk', 3)
]
export const GRASS_PICTURE_BINDINGS: readonly Binding[] = [...GRASS_BINDINGS, textureBinding('picture', 4), samplerBinding('pictureSampler', 5)]
export const MODEL_PLAIN_BINDINGS: readonly Binding[] = [uniformBinding('uniforms', 0), textureBinding('foliageState', 1), uniformBinding('model', 2)]
export const MODEL_BINDINGS: readonly Binding[] = [...MODEL_PLAIN_BINDINGS, textureBinding('picture', 3), samplerBinding('pictureSampler', 4)]

/**
 * Babylon's `#ifdef`, `#ifndef`, `#if defined(A) || defined(B) && defined(C)`, `#else` and `#endif` worked out for
 * the names that are defined: the lines that stand
 */
export function resolve(source: string, defines: ReadonlySet<string>): string {
	const out: string[] = []
	const open: { outer: boolean; taken: boolean }[] = []
	let on = true
	const term = (text: string): boolean => {
		const name = /defined\s*\(\s*(\w+)\s*\)/.exec(text)
		if (!name) throw new Error(`The foliage's shader has a condition it cannot read: ${text}`)
		return text.trim().startsWith('!') ? !defines.has(name[1]) : defines.has(name[1])
	}
	for (const line of source.split('\n')) {
		const text = line.trim()
		if (text.startsWith('#if')) {
			const taken = text.startsWith('#ifdef')
				? defines.has(text.slice(6).trim())
				: text.startsWith('#ifndef')
					? !defines.has(text.slice(7).trim())
					: text
							.slice(3)
							.split('||')
							.some((any) => any.split('&&').every(term))
			open.push({ outer: on, taken })
			on = on && taken
		} else if (text.startsWith('#else')) {
			const top = open[open.length - 1]
			on = top.outer && !top.taken
		} else if (text.startsWith('#endif')) on = open.pop()!.outer
		else if (on) out.push(line)
	}
	if (open.length) throw new Error("The foliage's shader has an #if that never ends")
	return out.join('\n')
}

const UNIFORMS = /* wgsl */ `
struct Foliage {
${FOLIAGE_UNIFORMS.map((name) => `\t${name}: vec4f,`).join('\n')}
}
@group(1) @binding(0) var<uniform> uniforms: Foliage;
`

/** The grass's own: its style's row of the wind, and its cell's state (`grassWgsl`) */
const GRASS_STYLE = `let foliageStyle = textureLoad(foliageStyles, vec2i(i32(vertexInputs.foliageTuft.x + 0.5), 0), 0);
				let sway = foliageStyle.x * ${float(255 / SWAY_STEP)};`
const GRASS_STATE = `let cellAt = clamp(vec2i(floor(foot.xz)), vec2i(0), vec2i(textureDimensions(foliageState, 0)) - vec2i(1));
				let cellState = textureLoad(foliageState, cellAt, 0);
				worldPos.y = foot.y + (worldPos.y - foot.y) * (1.0 - 0.85 * cellState.z);`

/** A model's piece of the vertex shader over its cell's state (`MODEL_RUIN_WGSL`) */
const MODEL_RUIN = `#ifdef FOLIAGE_RUIN
						let bushCell = clamp(vec2i(floor(foot.xz)), vec2i(0), vec2i(textureDimensions(foliageState, 0)) - vec2i(1));
						let bushTexel = textureLoad(foliageState, bushCell, 0);
						let bushState = floor(bushTexel.x * 255.0 + 0.5);
						var bushSeen = 1.0;
						#if defined(INSTANCESCOLOR) && defined(INSTANCES)
							bushSeen = vertexInputs.instanceColor.a;
						#endif
						vertexOutputs.vFoliageRuin = vec3f(0.0, 0.0, bushSeen);
						if (bushState == 2.0) { worldPos = vec4f(foot + (worldPos.xyz - foot) * uniforms.foliageModelRuin.x, worldPos.w); }
						if (bushState == 3.0) {
							let bushStep = floor(bushTexel.w * 255.0 + 0.5);
							var bushDone = 1.0;
							if (bushStep > 0.5) {
								let bushUnit = exp2(floor((bushStep + 15.0) / 16.0) - 9.0);
								let back = uniforms.foliageRuin.x - floor(bushTexel.y * 255.0 + 0.5) * bushUnit;
								let round = 256.0 * bushUnit;
								bushDone = clamp((back - round * floor(back / round)) / (0.25 * exp2(bushStep / 16.0)), 0.0, 1.0);
							}
							vertexOutputs.vFoliageRuin = vec3f(mix(0.2, 1.0, bushDone), 0.7 * smoothstep(0.25, 1.0, bushDone), bushSeen);
						}
						if (bushState == 4.0) { vertexOutputs.vFoliageRuin = vec3f(1.0, 0.7, bushSeen); }
					#endif`

/** Where the bytes of a style table's colour make a part of the tip's colour: 127.5 a whole, up to twice */
const RATIO = float(255 / 127.5)

/** The `look` piece at the end of the grass's vertex shader (`grassLookWgsl().vertex`) */
const LOOK_VERTEX = `#ifdef FOLIAGE_GRASS
		{
			let foliageColumn = i32(vertexInputs.foliageTuft.x + 0.5);
			#ifdef VERTEXCOLOR
				let foliageUp = clamp((vertexInputs.color.r - ${float(FOOT_SHADE)}) / ${float(1 - FOOT_SHADE)}, 0.0, 1.0);
			#else
				let foliageUp = clamp(vertexInputs.position.y, 0.0, 1.0);
			#endif
			let foliageClear = textureLoad(foliageStyles, vec2i(foliageColumn, ${FOLIAGE_STYLE_ROW.opacity}), 0);
			var foliageClearUp = mix(foliageClear.r, foliageClear.g, foliageUp);
			foliageWhole = 1.0 - foliageClear.b;
			foliageAnyClear = foliageClear.r + foliageClear.g + foliageClear.b;
			#if defined(VERTEXCOLOR) && defined(INSTANCESCOLOR) && defined(INSTANCES)
				let foliageFoot = textureLoad(foliageStyles, vec2i(foliageColumn, ${FOLIAGE_STYLE_ROW.colors}), 0);
				if (foliageFoot.a > 0.5) {
					let foliageStop = textureLoad(foliageStyles, vec2i(foliageColumn, ${FOLIAGE_STYLE_ROW.stops}), 0);
					let foliageNext = textureLoad(foliageStyles, vec2i(foliageColumn, ${FOLIAGE_STYLE_ROW.stops + 1}), 0);
					let foliageStopsClear = textureLoad(foliageStyles, vec2i(foliageColumn, ${FOLIAGE_STYLE_ROW.opacity + 1}), 0);
					let toStop = clamp(foliageUp / max(foliageStop.a, 0.001), 0.0, 1.0);
					let toNext = clamp((foliageUp - foliageStop.a) / max(foliageNext.a - foliageStop.a, 0.001), 0.0, 1.0);
					let toTip = clamp((foliageUp - foliageNext.a) / max(1.0 - foliageNext.a, 0.001), 0.0, 1.0);
					var part = mix(foliageFoot.rgb, foliageStop.rgb, toStop);
					part = mix(part, foliageNext.rgb, toNext);
					part *= ${RATIO};
					part = mix(part, vec3f(1.0), toTip);
					vertexOutputs.vColor = vec4f(vertexInputs.instanceColor.rgb * part, vertexOutputs.vColor.a);
					foliageClearUp = mix(mix(mix(foliageClear.r, foliageStopsClear.r, toStop), foliageStopsClear.g, toNext), foliageClear.g, toTip);
					foliageAnyClear += foliageStopsClear.r + foliageStopsClear.g;
				}
				foliageAnyClear += 1.0 - vertexInputs.instanceColor.a;
			#endif
			#if defined(VERTEXCOLOR) || defined(INSTANCESCOLOR) && defined(INSTANCES)
				vertexOutputs.vColor = vec4f(vertexOutputs.vColor.rgb, vertexOutputs.vColor.a * (1.0 - foliageClearUp));
			#endif
			let foliageLight = floor(textureLoad(foliageStyles, vec2i(foliageColumn, ${FOLIAGE_STYLE_ROW.light}), 0).rgb * 255.0 + 0.5);
			vertexOutputs.vFoliageLook = vec4f(foliageLight.r * 256.0 + foliageLight.g, foliageLight.b / 255.0, foliageUp, vertexInputs.foliageTuft.w);
		}
		#endif`

/** The grass's last piece of the vertex shader: how much of the copy is seen, and its place in the pattern (`OPACITY_END_WGSL`) */
const OPACITY_END = `#ifdef FOLIAGE_GRASS
	#if defined(VERTEXCOLOR) || defined(INSTANCESCOLOR) && defined(INSTANCES)
		var foliageSeenEnd = clamp(vertexOutputs.vColor.a * foliageWhole, 0.0, 1.0);
		if (foliageAnyClear > 0.001) { foliageSeenEnd += 2.0 * floor(vertexInputs.foliageTuft.y * 15.999); }
		vertexOutputs.vColor = vec4f(vertexOutputs.vColor.rgb, foliageSeenEnd);
	#endif
	#endif`

/** A model's end of the vertex shader: the copy's own colour's fourth is how much of it is seen, carried apart (`modelRuin`) */
const MODEL_END = `#ifdef FOLIAGE_RUIN
					#if defined(INSTANCESCOLOR) && defined(INSTANCES)
						vertexOutputs.vColor = vec4f(vertexOutputs.vColor.rgb, vertexOutputs.vColor.a / max(vertexInputs.instanceColor.a, 0.001));
					#endif
				#endif`

/** The pixels' fade into the ground at the foot (`grassLookWgsl().diffuse`) */
const LOOK_DIFFUSE = `#ifdef FOLIAGE_GRASS
			let foliageFade = fragmentInputs.vFoliageLook.y - 4.0 * floor((fragmentInputs.vFoliageLook.y + 0.5) * 0.25);
			if (foliageFade > 0.0) {
				let foliageGround = floor(fragmentInputs.vFoliageLook.w + 0.5);
				let foliageUnder = vec3f(floor(foliageGround / 65536.0), floor(foliageGround / 256.0) % 256.0, foliageGround % 256.0) / 255.0;
				baseColor = vec4f(mix(foliageUnder, baseColor.rgb, smoothstep(0.0, foliageFade, fragmentInputs.vFoliageLook.z)), baseColor.a);
			}
		#endif`

/** What comes through the tips from behind, and what shines (`grassLookWgsl().light`) */
const LOOK_LIGHT = `#ifdef FOLIAGE_GRASS
			if (fragmentInputs.vFoliageLook.x > 0.5) {
				let foliageLight = floor(fragmentInputs.vFoliageLook.x + 0.5);
				let foliageThrough = floor(foliageLight / 256.0) / 255.0;
				let foliageShines = (foliageLight % 256.0) / 255.0;
				let foliageToSun = -normalize(uniforms.foliageSun.xyz);
				let foliageBack = max(dot(-viewDirectionW, -foliageToSun), 0.0);
				color = vec4f(color.rgb + baseColor.rgb * foliageThrough * fragmentInputs.vFoliageLook.z * foliageBack * foliageBack * uniforms.foliageSun.w, color.a);
				#ifdef NORMAL
					let foliageShine = pow(max(dot(reflect(-foliageToSun, normalize(fragmentInputs.vNormalW)), viewDirectionW), 0.0), 24.0);
					color = vec4f(color.rgb + vec3f(foliageShines * foliageShine * fragmentInputs.vFoliageLook.z * uniforms.foliageSun.w), color.a);
				#endif
			}
		#endif`

/** A model's pixels over its cell's state: its leaves left out by a pattern of the world, charred (`modelRuin`) */
const MODEL_DIFFUSE = `#ifdef FOLIAGE_RUIN
			#ifndef FOLIAGE_SOLID
			if (fragmentInputs.vFoliageRuin.y > 0.0 && fract(sin(dot(floor(fragmentInputs.vPositionW * 5.0), vec3f(12.9898, 78.233, 37.719))) * 43758.5453) < fragmentInputs.vFoliageRuin.y) { discard; }
			#endif
			baseColor = vec4f(mix(baseColor.rgb, uniforms.foliageModelRuin.yzw, fragmentInputs.vFoliageRuin.x), baseColor.a);
		#endif`

/** The whole of the vertex shader's piece on a point of the world (`CUSTOM_VERTEX_UPDATE_WORLDPOS`) */
function worldPiece(): string {
	const shake = slotsUpTo(
		'uniforms.foliageCounts.x',
		range(SHAKE_SLOTS).map(
			(i) => `if (uniforms.foliageShake${i}.z > 0.0) {
					let d = anchor - uniforms.foliageShake${i}.xy;
					let r2 = dot(d, d);
					if (r2 < uniforms.foliageShake${i}.z * uniforms.foliageShake${i}.z) {
						let r = sqrt(r2);
						var f = 1.0 - r / uniforms.foliageShake${i}.z;
						f = f * f * (3.0 - 2.0 * f);
						var dir = vec2f(0.0, 1.0);
						if (r > 0.001) { dir = d / r; }
						let w = uniforms.foliageWobble${i}.x * sin(uniforms.foliageWobble${i}.y + seed);
						shaken += (dir * (uniforms.foliageShake${i}.w + w * 0.6) + vec2f(-dir.y, dir.x) * w * 0.45) * f;
					}
				}`
		)
	)
	const wind = windWgsl()
	const ruin = ruinWgsl()
	return `#ifdef FOLIAGE
			{
				let foot = finalWorld[3].xyz;
				#ifdef FOLIAGE_MODEL
					var tip = clamp((vertexInputs.position.y - model.foliageShape.x) / max(model.foliageShape.y - model.foliageShape.x, 0.001), 0.0, 1.0);
					tip *= sqrt(tip);
					let reach = length(finalWorld[1].xyz) * (model.foliageShape.y - model.foliageShape.x);
					let anchor = foot.xz;
					let swayReach = reach * 0.06;
					let shakeReach = reach * ${MODEL_REACH};
					let sway = uniforms.foliageLean.y;
					let h = fract(sin(dot(foot.xz, vec2f(12.9898, 78.233))) * 43758.5453);
					// [ruin]
					${MODEL_RUIN}
				#else
					var tip = clamp(vertexInputs.position.y, 0.0, 1.0);
					tip *= tip;
					let anchor = worldPos.xz;
					let swayReach = 0.13;
					let shakeReach = ${GRASS_REACH};
					let h = vertexInputs.foliageTuft.y;
					// [style]
					${GRASS_STYLE}
					// [state]
					${GRASS_STATE}
					// [ruin]
					${ruin.ruin}
				#endif
				let seed = fract(sin(dot(foot.xz, vec2f(12.9898, 78.233))) * 43758.5453) * 6.2831;
				// [wind]
				${wind.wind}
				// [shake] the springs of the nearest, then every walker of the walked grass
				var shaken = vec2f(0.0, 0.0);
				${shake}
				#ifndef FOLIAGE_MODEL
				${walkedWgsl()}
				#endif
				worldPos.x += shaken.x * tip * shakeReach;
				worldPos.z += shaken.y * tip * shakeReach;
				worldPos.y -= length(shaken) * tip * shakeReach * 0.35;
				// [gust]
				${wind.gust}
				// [levels]
				if (uniforms.foliageFar.x > 0.0 || uniforms.foliageCull.y > 0.0) {
					let away = distance(uniforms.foliageEye.xyz, foot);
					var kept = 1.0;
					if (uniforms.foliageFar.x > 0.0 && uniforms.foliageLevels.z > 0.0) {
						let fade = max(uniforms.foliageLevels.y, 0.001);
						kept = mix(1.0, uniforms.foliageLevels.x, clamp((away - uniforms.foliageFar.x) / fade, 0.0, 1.0));
						kept = mix(kept, uniforms.foliageFar.z, clamp((away - uniforms.foliageFar.y) / fade, 0.0, 1.0));
					} else if (uniforms.foliageFar.x > 0.0) { kept = mix(1.0, uniforms.foliageFar.z, clamp((away - uniforms.foliageFar.x) / max(uniforms.foliageFar.y - uniforms.foliageFar.x, 0.001), 0.0, 1.0)); }
					var shown = kept;
					if (uniforms.foliageCull.y > 0.0) { shown *= 1.0 - clamp((away - uniforms.foliageCull.x) / max(uniforms.foliageCull.y - uniforms.foliageCull.x, 0.001), 0.0, 1.0); }
					if (h > shown) { worldPos = vec4f(foot, worldPos.w); }
					else { worldPos = vec4f(vec3f(foot.x + (worldPos.x - foot.x) * inverseSqrt(kept), worldPos.y, foot.z + (worldPos.z - foot.z) * inverseSqrt(kept)), worldPos.w); }
				}
			}
			#endif`
}

/**
 * Where the land dies (`witherAt`, `GameView.world.wither`): a tuft sinks into itself, each at its own time, most to
 * nothing and one in four to a dead stalk; a bush shrivels to a third less. Before a point of the world is projected
 */
const WITHER_POINT = `var dying = 0.0;
			var sallow = 0.0;
			if (world.wither.on.x > 0.5) {
				let foot = finalWorld[3].xyz;
				let own = fract(sin(dot(foot.xz, vec2f(39.346, 11.135))) * 24634.6345);
				let field = witherAt(foot.xz).r;
				dying = clamp((field - 0.3 * own) / 0.55, 0.0, 1.0);
				// (its colour goes well before it sinks: a band of sallow grass ahead of the front)
				sallow = smoothstep(0.0, 0.2 + 0.16 * own, field);
				#ifdef FOLIAGE_MODEL
					let left = select(0.0, 0.55, fract(own * 7.31) < 0.16);
				#else
					let left = select(0.0, 0.5, fract(own * 7.31) < 0.07);
				#endif
				let stands = mix(1.0, left, smoothstep(0.35, 1.0, dying));
				worldPos = vec4f(foot + (worldPos.xyz - foot) * vec3f(mix(1.0, stands, 0.6), stands, mix(1.0, stands, 0.6)) * step(0.02, stands), worldPos.w);
			}`
/** And its colour: that of dying leaves first, then as grey as the ground, the little that is left darkest */
const WITHER_COLOUR = `if (sallow > 0.0) {
				let life = vertexOutputs.vColor.rgb;
				let turned = dot(life, vec3f(0.3, 0.59, 0.11)) * 2.4 * world.wither.leaf.rgb;
				vertexOutputs.vColor = vec4f(witherDrain(mix(life, turned, max(sallow * 0.85, smoothstep(0.0, 0.45, dying))), dying) * (1.0 - 0.6 * smoothstep(0.55, 1.0, dying)), vertexOutputs.vColor.a);
			}`

/** The start of the pixels' shader: the clearings, and the pattern of pixels left out (`CUSTOM_FRAGMENT_MAIN_BEGIN`) */
function seenPiece(): string {
	const clear = slotsUpTo(
		'uniforms.foliageCounts.y',
		range(CLEARINGS).map(
			(i) => `if (uniforms.foliageClear${i}.w > 0.0) {
				let away = fragmentInputs.vPositionW.xz - uniforms.foliageClear${i}.xy;
				let away2 = dot(away, away);
				if (away2 < uniforms.foliageClear${i}.z * uniforms.foliageClear${i}.z) { see = max(see, 1.0 - smoothstep(uniforms.foliageClear${i}.z * 0.55, uniforms.foliageClear${i}.z, sqrt(away2))); }
			}`
		)
	)
	return `#ifdef FOLIAGE
		#ifndef FOLIAGE_SOLID
		{
			var see = 0.0;
			${clear}
			var foliageSeen = 1.0;
			var foliageTurn = 0.0;
			#ifdef FOLIAGE_GRASS
			#if defined(VERTEXCOLOR) || defined(INSTANCESCOLOR) && defined(INSTANCES)
				if (abs(fragmentInputs.vColor.a - 1.0) > 0.001) {
					foliageTurn = floor(fragmentInputs.vColor.a * 0.5);
					foliageSeen = fragmentInputs.vColor.a - 2.0 * foliageTurn;
				}
			#endif
			#endif
			#ifdef FOLIAGE_RUIN
				foliageSeen = fragmentInputs.vFoliageRuin.z;
			#endif
			if (see > 0.0 || foliageSeen < 0.999) {
				let turn = u32(foliageTurn);
				let cell = (vec2u(fragmentInputs.position.xy) + vec2u(turn % 4u, turn / 4u)) % vec2u(4u, 4u);
				var order = array<f32, 16>(${DITHER.map((value) => `${value}.0`).join(', ')});
				if (1.0 - foliageSeen * (1.0 - see * 0.65) > (order[cell.y * 4u + cell.x] + 0.5) / 16.0) { discard; }
			}
		}
		#endif
		#endif`
}

/** What a variant is: of the grass or a model, and which of its pieces it has */
interface Variant {
	model: boolean
	/** A model in plain colours, a colour a vertex, and no picture */
	plain: boolean
	solid: boolean
	/** A picture whose alpha cuts (a card's, a model's) */
	cutout: boolean
	/** The alpha under which a pixel of a card's picture is left out (a model's is its own block's) */
	cut: number
	/** A picture at all */
	picture: boolean
	/** Lit on both of its sides by the way each faces */
	twoSided: boolean
	/** The sun's shadows fall on it */
	shadows: boolean
}

function variantOf(model: boolean, plain: boolean, flags: string): Variant {
	const said = flags.split(' ')
	const has = (flag: string) => said.includes(flag)
	const picture = !plain && (model || has('picture'))
	const cutout = said.find((flag) => flag.startsWith('cutout'))
	return {
		model,
		plain,
		solid: has('solid'),
		cutout: picture && cutout !== undefined,
		cut: Number(cutout?.split(':')[1] ?? 0.5),
		picture,
		twoSided: has('twosided'),
		shadows: model || has('shadows')
	}
}

function definesOf(variant: Variant): Set<string> {
	const defines = new Set(['FOLIAGE', 'INSTANCES', 'INSTANCESCOLOR', 'NORMAL'])
	if (variant.model) defines.add('FOLIAGE_MODEL').add('FOLIAGE_RUIN')
	else defines.add('FOLIAGE_GRASS').add('VERTEXCOLOR')
	if (variant.solid) defines.add('FOLIAGE_SOLID')
	return defines
}

const MODEL_UNIFORMS = /* wgsl */ `
struct FoliageModel {
	// the lowest and the highest of its vertices, in its own units
	foliageShape: vec4f,
	// its own colour (inside the light's clamp); a: the alpha under which a pixel of its picture is left out
	own: vec4f,
}
@group(1) @binding(2) var<uniform> model: FoliageModel;
`

/** What a variant's shaders declare of the kind's group and of a vertex */
function declarations(variant: Variant): string {
	const { model, plain, picture } = variant
	const at = model ? 3 : 4
	return /* wgsl */ `
${UNIFORMS}
@group(1) @binding(1) var foliageState: texture_2d<f32>;
${model ? MODEL_UNIFORMS : '@group(1) @binding(2) var foliageStyles: texture_2d<f32>;\n@group(1) @binding(3) var foliageWalk: texture_2d<f32>;'}
${picture ? `@group(1) @binding(${at}) var picture: texture_2d<f32>;\n@group(1) @binding(${at + 1}) var pictureSampler: sampler;` : ''}
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	${
		model
			? `${plain ? '@location(2) plainColor: vec3f,' : '@location(2) uv: vec2f,'}
	@location(3) world0: vec4f,
	@location(4) world1: vec4f,
	@location(5) world2: vec4f,
	@location(6) world3: vec4f,
	@location(7) instanceColor: vec4f,`
			: `@location(2) uv: vec2f,
	@location(3) color: vec3f,
	@location(4) world0: vec4f,
	@location(5) world1: vec4f,
	@location(6) world2: vec4f,
	@location(7) world3: vec4f,
	@location(8) instanceColor: vec4f,
	@location(9) foliageTuft: vec4f,`
	}
}
`
}

/** The view's pass of a variant */
function view(variant: Variant): string {
	const { model, plain, cutout, cut, picture, twoSided, shadows } = variant
	const defines = definesOf(variant)
	const wind = windWgsl()
	const ruin = ruinWgsl()
	const source = /* wgsl */ `
${FRAME}
${declarations(variant)}
struct Out {
	@builtin(position) position: vec4f,
	@location(0) vPositionW: vec3f,
	@location(1) vNormalW: vec3f,
	@location(2) vColor: vec4f,
	@location(3) paint: vec3f,
	@location(4) depth: f32,
	${model ? '@location(5) vFoliageRuin: vec3f,' : '@location(5) vFoliageLook: vec4f,'}
}
${model ? '' : 'var<private> foliageWhole: f32;\nvar<private> foliageAnyClear: f32;'}
${wind.definitions}
${ruin.definitions}
@vertex fn vertexMain(vertexInputs: In) -> Out {
	var vertexOutputs: Out;
	let finalWorld = mat4x4f(vertexInputs.world0, vertexInputs.world1, vertexInputs.world2, vertexInputs.world3);
	var worldPos = finalWorld * vec4f(vertexInputs.position, 1.0);
	vertexOutputs.vColor = ${model ? 'vertexInputs.instanceColor' : 'vec4f(vertexInputs.color, 1.0) * vertexInputs.instanceColor'};
	${worldPiece()}
	${WITHER_POINT}
	vertexOutputs.position = frame.viewProjection * worldPos;
	vertexOutputs.vPositionW = worldPos.xyz;
	vertexOutputs.vNormalW = (finalWorld * vec4f(vertexInputs.normal, 0.0)).xyz;
	vertexOutputs.paint = ${plain ? 'vertexInputs.plainColor' : 'vec3f(vertexInputs.uv, 0.0)'};
	vertexOutputs.depth = vertexOutputs.position.w;
	${LOOK_VERTEX}
	${wind.end}
	${ruin.end}
	${OPACITY_END}
	${MODEL_END}
	${WITHER_COLOUR}
	return vertexOutputs;
}
@fragment fn fragmentMain(fragmentInputs: Out, @builtin(front_facing) front: bool) -> @location(0) vec4f {
	${seenPiece()}
	var baseColor = vec4f(1.0);
	${picture ? 'baseColor = textureSample(picture, pictureSampler, fragmentInputs.paint.xy);' : ''}
	${cutout ? `if (baseColor.a < ${model ? 'model.own.a' : float(cut)}) { discard; }` : ''}
	baseColor = vec4f(baseColor.rgb * fragmentInputs.vColor.rgb, baseColor.a);
	${LOOK_DIFFUSE}
	${ruin.diffuse}
	${MODEL_DIFFUSE}
	if (frame.shadow.w > 0.5) { return debugView(sunlit(fragmentInputs.vPositionW, fragmentInputs.depth), fragmentInputs.depth); }
	if (worldUnseen(fragmentInputs.vPositionW.xz)) { return vec4f(worldFogOfWar(vec3f(0.0), fragmentInputs.vPositionW.xz), 1.0); }
	let viewDirectionW = normalize(frame.eye.xyz - fragmentInputs.vPositionW);
	var normalW = normalize(fragmentInputs.vNormalW);
	${twoSided ? 'if (!front) { normalW = -normalW; }' : ''}
	let hemi = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normalW, frame.skyWay.xyz) * 0.5 + 0.5);
	var sun = max(dot(normalW, -frame.sunWay.xyz), 0.0);
	${shadows ? 'if (sun > 0.0) { sun *= sunlit(fragmentInputs.vPositionW, fragmentInputs.depth); }' : ''}
	let own = ${model ? `model.own.rgb${plain ? ' * fragmentInputs.paint' : ''}` : 'vec3f(1.0)'};
	// (the sky's and the sun's clamped, the lamps' after: the client's standard material, lampLight.ts)
	var color = vec4f((clamp((hemi + frame.sunColour.rgb * sun) * own, vec3f(0.0), vec3f(1.0)) + lamps(fragmentInputs.vPositionW, normalW) * own) * baseColor.rgb, 1.0);
	${LOOK_LIGHT}
	${ruin.glow}
	return vec4f(worldOver(color.rgb, fragmentInputs.vPositionW), 1.0);
}
`
	return resolve(source, defines)
}

/**
 * A model's pass in a cascade of the sun's shadows: depth alone, its picture read only where it cuts; moved as the
 * view's pass moves it (the wind, the springs, the gusts, the levels, a stump's or a burnt bush's shrinking), so that
 * its shadow sways with its leaves
 */
function cascade(variant: Variant): string {
	const { plain, cutout } = variant
	const wind = windWgsl()
	const source = /* wgsl */ `
struct Cascade { viewProjection: mat4x4f }
@group(0) @binding(0) var<uniform> cascade: Cascade;
${declarations(variant)}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) vFoliageRuin: vec3f,
	@location(2) vColor: vec4f,
}
${wind.definitions}
@vertex fn vertexMain(vertexInputs: In) -> Out {
	var vertexOutputs: Out;
	let finalWorld = mat4x4f(vertexInputs.world0, vertexInputs.world1, vertexInputs.world2, vertexInputs.world3);
	var worldPos = finalWorld * vec4f(vertexInputs.position, 1.0);
	vertexOutputs.vColor = vertexInputs.instanceColor;
	${worldPiece()}
	vertexOutputs.clip = cascade.viewProjection * worldPos;
	vertexOutputs.uv = ${plain ? 'vec2f(0.0)' : 'vertexInputs.uv'};
	return vertexOutputs;
}
@fragment fn fragmentMain(in: Out) {
	${cutout ? 'if (textureSample(picture, pictureSampler, in.uv).a < model.own.a) { discard; }' : ''}
}
`
	return resolve(source, definesOf(variant))
}

/**
 * The grass. Streams: `normal`, `uv` (a card's picture), `color` (the shade up a blade). A copy carries eight floats
 * beside its matrix: its colour (rgb) and how much of it is seen (a), then its tuft's own (its style's value, its
 * part, its cell in its chunk, the ground's colour under it packed a byte a colour).
 * Flags: `solid` (leaves no pixel out), `picture` and `cutout:<alpha>` (a card's picture, and the alpha under which
 * a pixel of it is left out), `twosided` (lit by the way each blade faces, on both sides), `shadows` (the sun's fall on it)
 */
export const FOLIAGE_GRASS: MaterialKind = {
	name: 'foliage grass',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'uv', format: 'float32x2' },
		{ name: 'color', format: 'float32x3' }
	],
	copyFloats: () => 8,
	view: (flags) => view(variantOf(false, false, flags)),
	cascade: () => undefined
}

/**
 * A model of the game's drawn as bushes, painted with a picture. Streams: `normal`, `uv`. A copy carries its tint
 * (rgb) and how much of it is seen (a). Flags: `solid`, `cutout`, `twosided`
 */
export const FOLIAGE_MODEL: MaterialKind = {
	name: 'foliage model',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'uv', format: 'float32x2' }
	],
	copyFloats: () => 4,
	view: (flags) => view(variantOf(true, false, flags)),
	cascade: (flags) => cascade(variantOf(true, false, flags))
}

/** A model drawn as bushes in plain colours, a colour a vertex. Streams: `normal`, `colour`. Flags: `solid`, `twosided` */
export const FOLIAGE_MODEL_PLAIN: MaterialKind = {
	name: 'foliage model plain',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'colour', format: 'float32x3' }
	],
	copyFloats: () => 4,
	view: (flags) => view(variantOf(true, true, flags)),
	cascade: (flags) => cascade(variantOf(true, true, flags))
}

/** A variant's WGSL as the card is handed it, for a test and for reading */
export const foliageSource = (kind: 'grass' | 'model' | 'plain', flags: string): string => view(variantOf(kind !== 'grass', kind === 'plain', flags))
