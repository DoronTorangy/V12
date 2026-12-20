/**
 * The pieces of the grass's shaders that are the ruin's and the walked grass's, in WGSL as the client has them
 * (`foliageRuin.ts`' `ruinWgsl`, `foliageWalked.ts`' `walkedWgsl`: those files make Babylon's textures, so their text
 * is kept here, every constant as it is). Written against Babylon's names, which `shaders.ts` keeps: `uniforms`,
 * `vertexInputs`, `vertexOutputs`, `fragmentInputs`, `worldPos`, `finalWorld`, `baseColor`, `color`, and its `#ifdef`s.
 */
import { FOLIAGE_STYLE_ROW } from './textures'

/**
 * The ruin's code of the grass: what goes before `main` (`definitions`: the tint and the burn handed to the end), the
 * `ruin` piece of the vertex shader (after `state`, reading `cellState`, `cellAt`, `foot`, `worldPos`, `tip`), the end,
 * where the colour is turned towards the tint and how far a burning copy has burnt is handed to the pixels (`end`:
 * `vFoliageLook.y`, four a step over its fade into the ground), and the pixels' (`diffuse`: charred above the burning
 * edge; `glow`: the edge glowing, embers in what is charred, `foliageFire`)
 */
export function ruinWgsl(): { definitions: string; ruin: string; end: string; diffuse: string; glow: string } {
	return {
		definitions: `#ifdef FOLIAGE
				#ifndef FOLIAGE_MODEL
					var<private> foliageRuinTint: vec4f;
					var<private> foliageBurn: f32;
					var<private> foliageRuinSeen: f32;
				#endif
				#endif`,
		ruin: `foliageRuinTint = vec4f(0.0);
					foliageBurn = 0.0;
					foliageRuinSeen = 1.0;
					let ruinState = floor(cellState.x * 255.0 + 0.5);
					if (ruinState > 0.5) {
						let ruinLook = textureLoad(foliageStyles, vec2i(i32(vertexInputs.foliageTuft.x + 0.5), ${FOLIAGE_STYLE_ROW.ruin}), 0);
						let ruinBurnt = textureLoad(foliageStyles, vec2i(i32(vertexInputs.foliageTuft.x + 0.5), ${FOLIAGE_STYLE_ROW.ruin + 1}), 0);
						let up = worldPos.y - foot.y;
						let rise = clamp(vertexInputs.position.y, 0.0, 1.0);
						let spread = worldPos.xz - foot.xz;
						let ruinStep = floor(cellState.w * 255.0 + 0.5);
						var ruinDone = 1.0;
						if (ruinStep > 0.5) {
							let ruinOver = 0.25 * exp2(ruinStep / 16.0);
							let ruinUnit = exp2(floor((ruinStep + 15.0) / 16.0) - 9.0);
							let back = uniforms.foliageRuin.x - floor(cellState.y * 255.0 + 0.5) * ruinUnit;
							let round = 256.0 * ruinUnit;
							ruinDone = clamp((back - round * floor(back / round)) / ruinOver, 0.0, 1.0);
						}
						let jag = 0.18 + 0.14 * fract(sin(dot(worldPos.xz, vec2f(4.898, 7.23))) * 23421.631);
						if (ruinState < 1.5) {
							let turn = fract(sin(dot(vec2f(cellAt), vec2f(12.9898, 78.233))) * 43758.5453) * 6.2831;
							worldPos.x += cos(turn) * up * 0.8;
							worldPos.z += sin(turn) * up * 0.8;
							worldPos.y = foot.y + up * 0.12;
							tip *= 0.2;
							foliageRuinTint = vec4f(ruinLook.rgb, 0.7);
							foliageRuinSeen = 1.0 - textureLoad(foliageStyles, vec2i(i32(vertexInputs.foliageTuft.x + 0.5), ${FOLIAGE_STYLE_ROW.opacity + 1}), 0).b;
						} else if (ruinState < 2.5) {
							let share = ruinLook.a;
							let tall = max(length(finalWorld[1].xyz), 0.001);
							worldPos.y = foot.y + min(up * share * 1.6, tall * share);
							worldPos.x = foot.x + spread.x * (1.0 - 0.5 * rise);
							worldPos.z = foot.z + spread.y * (1.0 - 0.5 * rise);
							tip *= share;
							foliageRuinTint = vec4f(ruinLook.rgb, 0.3 * rise);
							foliageRuinSeen = 1.0 - textureLoad(foliageStyles, vec2i(i32(vertexInputs.foliageTuft.x + 0.5), ${FOLIAGE_STYLE_ROW.opacity + 1}), 0).b;
						} else if (ruinState < 4.5) {
							var burnt = 1.0;
							if (ruinState < 3.5) { burnt = ruinDone; }
							let shrink = smoothstep(0.2, 1.0, burnt);
							let curl = burnt * rise * 1.4;
							let bent = vec2f(spread.x * cos(curl) - spread.y * sin(curl), spread.x * sin(curl) + spread.y * cos(curl));
							worldPos.y = foot.y + up * mix(1.0, jag, shrink);
							worldPos.x = foot.x + bent.x * (1.0 - 0.7 * rise * shrink);
							worldPos.z = foot.z + bent.y * (1.0 - 0.7 * rise * shrink);
							if (h > mix(1.0, 0.35, shrink)) { worldPos = vec4f(foot, worldPos.w); }
							tip *= 1.0 - burnt;
							let edge = 1.0 - burnt * 1.08;
							foliageRuinTint = vec4f(ruinBurnt.rgb, 0.92 * smoothstep(edge - 0.2, edge + 0.05, rise));
							foliageRuinSeen = 1.0 - textureLoad(foliageStyles, vec2i(i32(vertexInputs.foliageTuft.x + 0.5), ${FOLIAGE_STYLE_ROW.opacity}), 0).a;
							if (ruinState < 3.5) { foliageBurn = 1.0 + floor(burnt * 254.0 + 0.5); }
						} else if (ruinState < 5.5) {
							let share = mix(0.06, 1.0, ruinDone * ruinDone * (3.0 - 2.0 * ruinDone));
							worldPos.y = foot.y + up * share;
							worldPos.x = foot.x + spread.x * mix(0.6, 1.0, share);
							worldPos.z = foot.z + spread.y * mix(0.6, 1.0, share);
							tip *= share;
						}
					}`,
		end: `#ifdef FOLIAGE
			#ifndef FOLIAGE_MODEL
			#if defined(VERTEXCOLOR) || defined(INSTANCESCOLOR) && defined(INSTANCES)
				if (foliageRuinTint.a > 0.0) {
					vertexOutputs.vColor = vec4f(mix(vertexOutputs.vColor.rgb, foliageRuinTint.rgb * mix(0.62, 1.0, clamp(vertexInputs.position.y, 0.0, 1.0)), foliageRuinTint.a), mix(vertexOutputs.vColor.a, foliageRuinSeen, foliageRuinTint.a));
				}
				#ifdef FOLIAGE_GRASS
					foliageAnyClear += 1.0 - foliageRuinSeen;
				#endif
			#endif
			#ifdef FOLIAGE_GRASS
				vertexOutputs.vFoliageLook = vec4f(vertexOutputs.vFoliageLook.x, vertexOutputs.vFoliageLook.y + 4.0 * foliageBurn, vertexOutputs.vFoliageLook.z, vertexOutputs.vFoliageLook.w);
			#endif
			#endif
			#endif`,
		diffuse: `#ifdef FOLIAGE_GRASS
			{
				let foliageBurnt = floor((fragmentInputs.vFoliageLook.y + 0.5) * 0.25);
				if (foliageBurnt > 0.5) {
					let foliageEdge = 1.0 - (foliageBurnt - 1.0) / 254.0 * 1.08;
					baseColor = vec4f(baseColor.rgb * mix(1.0, 0.3, smoothstep(foliageEdge - 0.02, foliageEdge + 0.02, fragmentInputs.vFoliageLook.z)), baseColor.a);
				}
			}
			#endif`,
		glow: `#ifdef FOLIAGE_GRASS
			{
				let foliageBurnt = floor((fragmentInputs.vFoliageLook.y + 0.5) * 0.25);
				if (foliageBurnt > 0.5) {
					let foliageDone = (foliageBurnt - 1.0) / 254.0;
					let foliageEdge = 1.0 - foliageDone * 1.08;
					let foliageAway = (fragmentInputs.vFoliageLook.z - foliageEdge) / 0.045;
					let foliageFlicker = 0.75 + 0.25 * sin(uniforms.foliageRuin.x * 19.0 + dot(fragmentInputs.vPositionW.xz, vec2f(3.1, 2.3)));
					var foliageSpeck = step(0.96, fract(sin(dot(floor(fragmentInputs.vPositionW * 7.0), vec3f(12.9898, 78.233, 37.719))) * 43758.5453));
					foliageSpeck *= step(foliageEdge, fragmentInputs.vFoliageLook.z) * (1.0 - foliageDone) * (1.0 - foliageDone);
					color = vec4f(color.rgb + uniforms.foliageFire.rgb * (exp(-foliageAway * foliageAway) + 0.6 * foliageSpeck) * foliageFlicker, color.a);
				}
			}
			#endif`
	}
}

/**
 * The walked grass's code: what the `shake` piece of the grass adds to the springs' (`shaken`, of `anchor`, `foot`,
 * `tip`, `seed`), pushed away from who walks in it and laid down under feet, standing up again by the time since
 * (`FoliageWalk`)
 */
export function walkedWgsl(): string {
	return `{
					let walkSize = vec2i(textureDimensions(foliageWalk, 0));
					let walkCell = clamp(vec2i(floor(foot.xz)), vec2i(0), vec2i(walkSize.x / 2 - 1, walkSize.y - 1));
					let pushed = floor(textureLoad(foliageWalk, vec2i(walkCell.x * 2, walkCell.y), 0) * 255.0 + 0.5);
					let laidDown = floor(textureLoad(foliageWalk, vec2i(walkCell.x * 2 + 1, walkCell.y), 0) * 255.0 + 0.5);
					let away = anchor - (vec2f(walkCell) + pushed.xy / 32.0 - 4.0);
					let r = length(away);
					var dir = vec2f(cos(seed), sin(seed));
					if (r > 0.001) { dir = away / r; }
					let bend = floor(pushed.z / 16.0);
					let around = (pushed.z - bend * 16.0 + 1.0) * 0.2;
					if (bend > 0.0 && r < around) {
						let ago = uniforms.foliageWalked.x - pushed.w;
						let since = (ago - 256.0 * floor(ago / 256.0)) / 16.0 - uniforms.foliageWalked.y;
						var f = 1.0 - r / around;
						f = f * f * (3.0 - 2.0 * f);
						var held = 1.0;
						if (since > 0.0) { held = exp(-4.6 * since / uniforms.foliageWalked.z) * (1.0 + uniforms.foliageWalked.w * (cos(9.4248 * since) - 1.0)); }
						shaken += dir * (bend / 8.0) * held * f;
					}
					var lay = laidDown.x / 255.0;
					if (lay > 0.0) {
						if (laidDown.y > 0.5) {
							let ago = uniforms.foliageWalked.x - laidDown.z - laidDown.w * 256.0;
							lay *= max(0.0, 1.0 - (ago - 65536.0 * floor(ago / 65536.0)) / 16.0 / (laidDown.y * laidDown.y / 256.0));
						}
						let tall = length(finalWorld[1].xyz);
						worldPos.y = foot.y + (worldPos.y - foot.y) * (1.0 - 0.8 * lay);
						worldPos.x += dir.x * tip * lay * tall * 0.6;
						worldPos.z += dir.y * tip * lay * tall * 0.6;
					}
				}`
}
