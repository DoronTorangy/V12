/**
 * The ground's and the water's kinds of material for `@v12-engine/render`: the WGSL of the client's GroundTiles and
 * GroundPaint plugins (`groundMaterial.ts`, `groundPaintPlugin.ts`) and of its WaterDepth plugin (`waterMaterial.ts`),
 * transplanted with every constant, on one block of uniforms each and the renderer's bindings, and lit as Babylon's
 * standard material lit them (the sky's light by how a point faces, the sun's through its shadows, the two clamped;
 * for the water Blinn-Phong highlights of both) with the renderer's `sunlit` for the shadows.
 *
 * What the ground samples, of the sixteen textures WebGPU lets a stage have: the frame's (three cascades, the fog
 * of war, the clouds' picture and mask, the withering's field: seven) and eight of its own (`GROUND_BINDINGS`): fifteen. The tiles, the water and
 * the walls of cliffs are the red, green and blue of one texture a cell (`groundCells`); the paints' masks the four
 * channels of one (`groundPaintMasks`); their pictures the layers of one array (`groundPaintPictures`). The water
 * samples the frame's and three of its own: ten.
 *
 * Colours are lit as stored (gamma space) and the scene's fog laid so; then `worldSpace` turns them into the space the
 * picture's passes work in (linear where the look processes the picture), and the rings, the sky in the water, the
 * clouds' shadows, the mist and the fog of war come after it, as the client's plugins came after Babylon's conversion.
 */
import { type Binding, FRAME, type MaterialKind, textureBinding, uniformBinding } from '@v12-engine/render'
import { SHORE_BELOW, SHORE_REACH } from '#client/client/waterField'

/** How many circles the ground draws at once (`GroundRing`) */
export const GROUND_RINGS_MAX = 16
/** Paints laid into the ground at most, at once: a channel of the masks and a layer of the pictures each */
export const GROUND_PAINTS = 4

/** The floats of the ground's block of uniforms, and where each of its parts begins */
export const GROUND_FLOATS = 8 * 4 + GROUND_RINGS_MAX * 2 * 4 + 4 + GROUND_PAINTS * 8
export const GROUND_AT = {
	info: 0,
	bounds: 4,
	shown: 8,
	layout: 12,
	tint: 16,
	tintLow: 20,
	tintHigh: 24,
	cliffLooks: 28,
	rings: 32,
	paintSize: 32 + GROUND_RINGS_MAX * 8,
	paintInfo: 36 + GROUND_RINGS_MAX * 8,
	paintColor: 36 + GROUND_RINGS_MAX * 8 + GROUND_PAINTS * 4
} as const

/** The ground's own group of bindings: its uniforms and its eight textures (their samplers are the frame's) */
export const GROUND_BINDINGS: readonly Binding[] = [
	uniformBinding('uniforms', 0),
	textureBinding('groundLayers', 1, { array: true }),
	textureBinding('groundNormals', 2, { array: true }),
	textureBinding('groundCells', 3),
	textureBinding('groundOverlay', 4),
	textureBinding('groundPairs', 5),
	textureBinding('groundRepeats', 6),
	textureBinding('groundPaintMasks', 7),
	textureBinding('groundPaintPictures', 8, { array: true })
]

const GROUND_DECLARATIONS = /* wgsl */ `
struct Ground {
	// the map's width and depth in cells, the cells a texture covers, how far a border wanders
	groundInfo: vec4f,
	// the bounds of play (x0, z0, x1, z1): beyond them the ground is darker
	groundBounds: vec4f,
	// 1 with the overlay, 1 with the grid, how deep the pictures' normals light the ground, how many rings
	groundShown: vec4f,
	// the unpainted ground's layer, 1 where it is drawn as it is, 1 with borders, the water's index in their table
	groundLayout: vec4f,
	// how much of the tint, 1 / the cells a patch of it is across; how ragged the tiles' borders are, 1 where rounded
	groundTint: vec4f,
	groundTintLow: vec4f,
	groundTintHigh: vec4f,
	// the layer of the first of the looks painted on walls; from which angle a slope turns to a wall, and where it is one
	groundCliffLooks: vec4f,
	// the rings: where (x, z), radius, width; then their colours and how much shows
	groundRings: array<vec4f, ${GROUND_RINGS_MAX * 2}>,
	// the map's width and depth, how many paints are laid
	paintSize: vec4f,
	// a paint: world units a repeat of its picture, how much shows, 1 where laid, 1 with a picture
	paintInfo: array<vec4f, ${GROUND_PAINTS}>,
	// its colour, and which channel of the masks and layer of the pictures is its own
	paintColor: array<vec4f, ${GROUND_PAINTS}>,
}
@group(1) @binding(0) var<uniform> uniforms: Ground;
// the pictures of the ground, a layer each: the cliffs' rock, the tiles, the unpainted ground, the borders, the walls
@group(1) @binding(1) var groundLayers: texture_2d_array<f32>;
// their normal maps, where the ground is lit by them (the layers again where it is not: never read then)
@group(1) @binding(2) var groundNormals: texture_2d_array<f32>;
// a texel a cell: its tile (red), its water (green), its cliff's wall (blue: the corners on the top low, the look painted
// high), and how far around it is that one tile (alpha: markPlain)
@group(1) @binding(3) var groundCells: texture_2d<f32>;
// a colour a cell laid over the ground (the editor's)
@group(1) @binding(4) var groundOverlay: texture_2d<f32>;
// every tile by every tile: the layer of their border's picture (red), how far it reaches (green)
@group(1) @binding(5) var groundPairs: texture_2d<f32>;
// a texel a layer: how its picture lies on the ground
@group(1) @binding(6) var groundRepeats: texture_2d<f32>;
// the paints' masks over the whole map, a channel each
@group(1) @binding(7) var groundPaintMasks: texture_2d<f32>;
// and their pictures, a layer each
@group(1) @binding(8) var groundPaintPictures: texture_2d_array<f32>;
// how a layer's picture lies on the ground: from a point of the ground to a place on the picture
fn groundRepeatOf(r: vec4f) -> mat2x2f {
	let cells = max(r.r * 255.0 / 8.0, 0.125);
	let a = r.g * 255.0 / 256.0 * 6.28318530718;
	return mat2x2f(cos(a), sin(a), -sin(a), cos(a)) * (1.0 / cells);
}
fn groundRepeat(layer: f32) -> mat2x2f { return groundRepeatOf(textureLoad(groundRepeats, vec2i(i32(layer), 0), 0)); }
// a picture's normal (a texel of its normal map) as how it tilts the ground along x and z: its slope, turned as the
// picture lies on the ground (repeat), whatever its size there
fn groundTilt(texel: vec3f, repeat: mat2x2f) -> vec2f {
	let n = texel * 2.0 - 1.0;
	return (n.xy * repeat) / (length(repeat[0]) * max(n.z, 0.25));
}
// a tile's picture at a point of the ground: its colour, its height there in alpha, how it tilts the ground, and how
// deep it blends into others. The unpainted ground's (tile 0) is its own texture, or one in grey over \`natural\`, the
// colours of its slope and height
struct GroundPicture { colour: vec4f, tilt: vec2f, depth: f32 }
fn groundPicture(tile: f32, place: vec2f, dpx: vec2f, dpy: vec2f, natural: vec3f) -> GroundPicture {
	let painted = tile > 0.5;
	let layer = i32(select(uniforms.groundLayout.x, tile, painted));
	let how = textureLoad(groundRepeats, vec2i(layer, 0), 0);
	let bareRepeat = 1.0 / uniforms.groundInfo.z;
	var repeat = mat2x2f(bareRepeat, 0.0, 0.0, bareRepeat);
	if (painted) { repeat = groundRepeatOf(how); }
	let at = repeat * place;
	let dx = repeat * dpx;
	let dy = repeat * dpy;
	var picture = GroundPicture(textureSampleGrad(groundLayers, repeatSampler, at, layer, dx, dy), vec2f(0.0), how.b);
	if (!painted && uniforms.groundLayout.y < 0.5) { picture.colour = vec4f(natural * picture.colour.rgb * 2.0, picture.colour.a); }
	// (how deep the pictures' normals light the ground, GroundLooks.relief: sampled beside the colours, where it is on)
	if (uniforms.groundShown.z > 0.0) {
		picture.tilt = groundTilt(textureSampleGrad(groundNormals, repeatSampler, at, layer, dx, dy).xyz, repeat);
	}
	return picture;
}
fn groundHash(p: vec2f) -> f32 { return fract(sin(dot(p, vec2f(127.1, 311.7))) * 43758.5453); }
fn groundNoise(p: vec2f) -> f32 {
	let i = floor(p);
	var f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(groundHash(i), groundHash(i + vec2f(1.0, 0.0)), f.x), mix(groundHash(i + vec2f(0.0, 1.0)), groundHash(i + vec2f(1.0, 1.0)), f.x), f.y);
}
// the nine cells around a point: the middle first, then its sides, then its corners, the ones with the largest shares first
const groundAround = array<vec2f, 9>(
	vec2f(0.0, 0.0), vec2f(-1.0, 0.0), vec2f(1.0, 0.0), vec2f(0.0, -1.0), vec2f(0.0, 1.0),
	vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(1.0, 1.0)
);
// how far down a cliff's wall the ground on its top hangs, at most, a share of the wall
const groundCliffLip = 0.3;
// how far up the wall of a cliff a point of its cell is, 0..1, by the corners on the top (cliffUp)
fn groundCliffUp(bits: i32, p: vec2f) -> f32 {
	let a = f32(bits & 1);
	let b = f32((bits >> 1u) & 1);
	let c = f32((bits >> 2u) & 1);
	let d = f32((bits >> 3u) & 1);
	if (p.x + p.y <= 1.0) {
		return a + (b - a) * p.x + (c - a) * p.y;
	}
	return d + (c - d) * (1.0 - p.x) + (b - d) * (1.0 - p.y);
}
// which way the top of a cliff is from its wall's cell (cliffTop)
fn groundCliffTop(bits: i32) -> vec2f {
	var to = vec2f(0.0);
	for (var k = 0; k < 4; k++) {
		if (((bits >> u32(k)) & 1) == 1) {
			to += vec2f(f32(k % 2), f32(k / 2)) - 0.5;
		}
	}
	return sign(to);
}
// the tile a cell is painted with, as it is seen from a point of the cell \`own\`: a cliff's wall seen from its top is
// the top's ground, which keeps its paint to the edge. Then its own water
fn groundCellAt(at: vec2f, own: vec2i) -> vec2f {
	let cell = vec2i(clamp(at, vec2f(0.0), uniforms.groundInfo.xy - 1.0));
	let texel = textureLoad(groundCells, cell, 0);
	let wall = i32(texel.b * 255.0 + 0.5) & 15;
	if (wall > 0) {
		let toTop = groundCliffTop(wall);
		if (dot(vec2f(own - cell), toTop) > 0.0) {
			return vec2f(floor(textureLoad(groundCells, vec2i(clamp(vec2f(cell) + toTop, vec2f(0.0), uniforms.groundInfo.xy - 1.0)), 0).r * 255.0 + 0.5), texel.g);
		}
	}
	return vec2f(floor(texel.r * 255.0 + 0.5), texel.g);
}
`

/** The GroundTiles plugin's part of the fragment: the tiles blended by height, their borders, the walls of cliffs, the
 * tint, the pictures' normals, the editor's overlay and grid. `cliff`: a wall shaped finer than the grid, or a rock on one */
const groundTiles = (cliff: boolean): string => /* wgsl */ `
	{
		let place = in.world.xz;
		let dpx = dpdx(place);
		let dpy = dpdy(place);
		let normal = normalize(in.normal);
		let relief = uniforms.groundShown.z;
		// the cell this point is in: the walls of cliffs are by it (cliffCells)
${
	cliff
		? `
		// a wall shaped finer than the grid (CliffShape): its cell and how far up it is, as its vertices say
		let own = vec2i(floor(in.cliff.yz));
`
		: `
		let own = vec2i(clamp(floor(place), vec2f(0.0), uniforms.groundInfo.xy - 1.0));
`
}
		var blended = vec3f(0.0);
		var tilt = vec2f(0.0);
		// a cell whose points are of one tile however the borders wander says so (1); else, wandered, the middle of the
		// cells that meet here may say that those are of one (0.5). Then no border is looked for
		var only = textureLoad(groundCells, vec2i(clamp(floor(place), vec2f(0.0), uniforms.groundInfo.xy - 1.0)), 0);
		var f = place - 0.5;
		if (only.a < 0.9) {
			let wobble = vec2f(groundNoise(place * 0.55), groundNoise(place * 0.55 + 19.7)) - 0.5;
			// (and in small tatters on top, GroundBorders.ragged: hills on hills, so no one size of them shows)
			var tatters = vec2f(0.0);
			if (uniforms.groundTint.z > 0.0) {
				let large = vec2f(groundNoise(place * 2.3 + 3.1), groundNoise(place * 2.3 + 41.3));
				let small = vec2f(groundNoise(place * 5.1 + 11.9), groundNoise(place * 5.1 + 67.7));
				tatters = (large + 0.5 * small - 0.75) * uniforms.groundTint.z;
			}
			f = place + wobble * uniforms.groundInfo.w + tatters - 0.5;
			only = textureLoad(groundCells, vec2i(clamp(floor(f + 0.5), vec2f(0.0), uniforms.groundInfo.xy - 1.0)), 0);
		}
		if (only.a > 0.4) {
			let picture = groundPicture(floor(only.r * 255.0 + 0.5), place, dpx, dpy, baseColor.rgb);
			blended = picture.colour.rgb;
			tilt = picture.tilt;
		} else {
			let corner = floor(f);
			let t = fract(f);
			// the tiles that meet here, how much of each, and whether each is under water: those of the four cells around the
			// point; or, with rounded borders (GroundBorders.round), the first four tiles of the nine around it, each with
			// all of its cells' share. (Vectors, not arrays: a card keeps those in its registers)
			var tiles = vec4f(-2.0);
			var weights = vec4f(0.0);
			var wet = vec4<bool>(false);
			if (uniforms.groundTint.w > 0.5) {
				let middle = floor(f + 0.5);
				let d = f - middle;
				let low = 0.5 * (0.5 - d) * (0.5 - d);
				let high = 0.5 * (0.5 + d) * (0.5 + d);
				let most = 0.75 - d * d;
				for (var k = 0; k < 9; k++) {
					let o = groundAround[k];
					let cell = groundCellAt(middle + o, own);
					let shares = select(select(most, low, o < vec2f(0.0)), high, o > vec2f(0.0));
					var slot = tiles == vec4f(cell.x);
					if (!any(slot)) {
						// (the first place still empty; none where four are there)
						let empty = tiles < vec4f(-1.0);
						slot = vec4<bool>(empty.x, empty.y && !empty.x, empty.z && !empty.y, empty.w && !empty.z);
						tiles = select(tiles, vec4f(cell.x), slot);
						wet = select(wet, vec4<bool>(cell.y > 0.0), slot);
					}
					weights += select(vec4f(0.0), vec4f(shares.x * shares.y), slot);
				}
			} else {
				let c0 = groundCellAt(corner, own);
				let c1 = groundCellAt(corner + vec2f(1.0, 0.0), own);
				let c2 = groundCellAt(corner + vec2f(0.0, 1.0), own);
				let c3 = groundCellAt(corner + vec2f(1.0, 1.0), own);
				tiles = vec4f(c0.x, c1.x, c2.x, c3.x);
				wet = vec4f(c0.y, c1.y, c2.y, c3.y) > vec4f(0.0);
				weights = vec4f(1.0 - t.x, t.x, 1.0 - t.x, t.x) * vec4f(1.0 - t.y, 1.0 - t.y, t.y, t.y);
			}
			// their pictures: a tile that is there twice is sampled once (the same place, layer and gradients: the same texel)
			let there = tiles > vec4f(-1.0);
			let p0 = groundPicture(tiles.x, place, dpx, dpy, baseColor.rgb);
			var p1 = p0;
			var p2 = p0;
			var p3 = p0;
			if (there.y && tiles.y != tiles.x) { p1 = groundPicture(tiles.y, place, dpx, dpy, baseColor.rgb); }
			if (there.z && tiles.z != tiles.x) {
				p2 = p1;
				if (tiles.z != tiles.y) { p2 = groundPicture(tiles.z, place, dpx, dpy, baseColor.rgb); }
			}
			if (there.w && tiles.w != tiles.x) {
				p3 = p1;
				if (tiles.w == tiles.z) { p3 = p2; } else if (tiles.w != tiles.y) { p3 = groundPicture(tiles.w, place, dpx, dpy, baseColor.rgb); }
			}
			// how high each stands here: its picture's height, raised the nearer its cells are (what is not there: under all)
			let heights = select(vec4f(-2.0), vec4f(p0.colour.a, p1.colour.a, p2.colour.a, p3.colour.a) + weights, there);
			let depths = select(vec4f(0.0), vec4f(p0.depth, p1.depth, p2.depth, p3.depth), there);
			// blended by height (heightBlend): what is within the depth of the highest shows, the higher the more
			let cut = max(max(heights.x, heights.y), max(heights.z, heights.w)) - max(dot(depths, weights), 0.01);
			var share = max(heights - cut, vec4f(0.0));
			share /= share.x + share.y + share.z + share.w;
			blended = p0.colour.rgb * share.x + p1.colour.rgb * share.y + p2.colour.rgb * share.z + p3.colour.rgb * share.w;
			tilt = p0.tilt * share.x + p1.tilt * share.y + p2.tilt * share.z + p3.tilt * share.w;
			// the border of the two tiles that most of this point is: their texture along it, when they have one
			if (uniforms.groundLayout.z > 0.5) {
				// (to the borders, water is water whatever is painted under it)
				let kinds = select(tiles, vec4f(uniforms.groundLayout.w), wet);
				let none = vec4f(0.0);
				let sums = vec4f(
					dot(select(none, weights, kinds == kinds.xxxx), vec4f(1.0)),
					dot(select(none, weights, kinds == kinds.yyyy), vec4f(1.0)),
					dot(select(none, weights, kinds == kinds.zzzz), vec4f(1.0)),
					dot(select(none, weights, kinds == kinds.wwww), vec4f(1.0))
				);
				var a = kinds.x;
				var wa = sums.x;
				if (sums.y > wa) { a = kinds.y; wa = sums.y; }
				if (sums.z > wa) { a = kinds.z; wa = sums.z; }
				if (sums.w > wa) { a = kinds.w; wa = sums.w; }
				var b = -1.0;
				var wb = 0.0;
				if (kinds.x != a && sums.x > wb) { b = kinds.x; wb = sums.x; }
				if (kinds.y != a && sums.y > wb) { b = kinds.y; wb = sums.y; }
				if (kinds.z != a && sums.z > wb) { b = kinds.z; wb = sums.z; }
				if (kinds.w != a && sums.w > wb) { b = kinds.w; wb = sums.w; }
				if (b > -0.5) {
					let pair = textureLoad(groundPairs, vec2i(i32(a), i32(b)), 0);
					let layer = floor(pair.r * 255.0 + 0.5);
					if (layer > 0.5) {
						// 0 on the border, 1 in the middle of a cell, and a little ragged
						let off = (wa - wb) / max(wa + wb, 0.0001) + (groundNoise(place * 1.7 + 7.3) - 0.5) * 0.3;
						let reach = max(pair.g, 0.02);
						let band = 1.0 - smoothstep(reach * 0.5, reach, off);
						let edgeRepeat = groundRepeat(layer);
						let border = textureSampleGrad(groundLayers, repeatSampler, edgeRepeat * place, i32(layer), edgeRepeat * dpx, edgeRepeat * dpy);
						blended = mix(blended, border.rgb, band * border.a);
						// (a border's picture has no normals of its own: it lies flat)
						tilt *= 1.0 - band * border.a;
					}
				}
			}
		}
		// the walls of cliffs (cliffCells): which corners of this cell stand on the top, and how far up the wall this point is
		let position = in.world;
		// its four bits low; high, which of the looks painted on the walls with their own picture it is, from 1 (setCliffLooks)
		let wallByte = i32(textureLoad(groundCells, own, 0).b * 255.0 + 0.5);
		let bits = wallByte & 15;
		let lookOf = wallByte >> 4u;
${
	cliff
		? `
		let up = clamp(in.cliff.x, 0.0, 1.0);
`
		: `
		let up = groundCliffUp(bits, clamp(place - vec2f(own), vec2f(0.0), vec2f(1.0)));
`
}
		let upEdge = max(fwidth(up), 0.002);
		let dwx = dpdx(position);
		let dwy = dpdy(position);
		// the face as it is, not smoothed over its neighbours': which planes the rock is laid along
		let across = cross(dwx, dwy);
		let face = abs(across) / max(length(across), 1e-12);
		// a slope that is no cliff keeps its paint, unless it is as steep as a wall
		let slopeRock = select(smoothstep(uniforms.groundCliffLooks.y, uniforms.groundCliffLooks.z, acos(clamp(normal.y, 0.0, 1.0))), 0.0, bits > 0);
		var lit = blended;
		if (bits > 0 || slopeRock > 0.0) {
			// whose walls these are: the tile on the top's (the cell the corners on the top lean to), a slope's own tile's
			let toTop = groundCliffTop(bits);
			let topCell = vec2i(clamp(vec2f(own) + toTop, vec2f(0.0), uniforms.groundInfo.xy - 1.0));
			let topTile = floor(textureLoad(groundCells, topCell, 0).r * 255.0 + 0.5);
			let wallOf = select(uniforms.groundLayout.x, topTile, topTile > 0.5);
			var wallLayer = floor(textureLoad(groundRepeats, vec2i(i32(wallOf), 0), 0).a * 255.0 + 0.5);
			// a look painted on it with a picture of its own: that picture
			if (lookOf > 0) {
				wallLayer = uniforms.groundCliffLooks.x + f32(lookOf - 1);
			}
			// rock laid on from the three planes, each as much as the face looks along it (MapCliff.scale its size)
			let cells = 1.0 / length(groundRepeat(wallLayer)[0]);
			var w = face * face * face * face + 1e-5;
			w *= step(vec3f(0.02), w / (w.x + w.y + w.z));
			w /= w.x + w.y + w.z;
			let wallAt = position / cells;
			let ax = dwx / cells;
			let ay = dwy / cells;
			var rock = vec3f(0.0);
			if (w.x > 0.0) {
				rock += textureSampleGrad(groundLayers, repeatSampler, wallAt.zy, i32(wallLayer), ax.zy, ay.zy).rgb * w.x;
			}
			if (w.z > 0.0) {
				rock += textureSampleGrad(groundLayers, repeatSampler, wallAt.xy, i32(wallLayer), ax.xy, ay.xy).rgb * w.z;
			}
			if (w.y > 0.0) {
				rock += textureSampleGrad(groundLayers, repeatSampler, wallAt.xz, i32(wallLayer), ax.xz, ay.xz).rgb * w.y;
			}
			lit = mix(blended, rock, slopeRock);
			if (bits > 0) {
				// the top's ground, laid along the wall (across the way to the top, and up; from above where the face is flat),
				// hangs over the lip: deeper where the noise says and where its picture stands high (its height, as tiles blend
				// by), cut sharp by how far up the wall it is
				let along = select(normalize(vec2f(-toTop.y, toTop.x)), vec2f(1.0, 0.0), all(toTop == vec2f(0.0)));
				let fromAbove = w.y >= max(w.x, w.z);
				let lipAt = select(vec2f(dot(position.xz, along), position.y), position.xz, fromAbove);
				let lipX = select(vec2f(dot(dwx.xz, along), dwx.y), dwx.xz, fromAbove);
				let lipY = select(vec2f(dot(dwy.xz, along), dwy.y), dwy.xz, fromAbove);
				let topLayer = select(uniforms.groundLayout.x, topTile, topTile > 0.5);
				let bareRepeat = 1.0 / uniforms.groundInfo.z;
				var repeat = mat2x2f(bareRepeat, 0.0, 0.0, bareRepeat);
				if (topTile > 0.5) {
					repeat = groundRepeat(topTile);
				}
				var top = textureSampleGrad(groundLayers, repeatSampler, repeat * lipAt, i32(topLayer), repeat * lipX, repeat * lipY);
				if (topTile < 0.5 && uniforms.groundLayout.y < 0.5) {
					top = vec4f(baseColor.rgb * top.rgb * 2.0, top.a);
				}
				let hang = groundCliffLip * (0.3 + 0.7 * groundNoise(place * 1.9 + 3.7)) + (top.a - 0.5) * groundCliffLip * 0.8;
				let onTop = smoothstep(1.0 - hang - upEdge, 1.0 - hang + upEdge, up);
				// the foot: where the cell lies flat below the wall (a corner of a cliff), its own ground
				let onFoot = 1.0 - smoothstep(0.0, 0.03 + upEdge, up);
				lit = mix(mix(rock, blended, onFoot), top.rgb, onTop);
			}
		}
		// a tint over many cells that breaks the pictures' repeats (GroundLooks.tint): between its low and high colours by a
		// large, slow noise of two octaves
		if (uniforms.groundTint.x > 0.0) {
			let tintAt = place * uniforms.groundTint.y;
			let slow = groundNoise(tintAt) * 0.65 + groundNoise(tintAt * 2.3 + 17.0) * 0.35;
			lit *= mix(vec3f(1.0), mix(uniforms.groundTintLow.rgb, uniforms.groundTintHigh.rgb, smoothstep(0.2, 0.8, slow)), uniforms.groundTint.x);
		}
		// the pictures' normals tilt the ground's as it is lit; a cliff's wall and the rock of a steep slope lie as they are
		if (relief > 0.0) {
			normalW = normalize(normalW + vec3f(tilt.x, 0.0, tilt.y) * relief * select(1.0 - slopeRock, 0.0, bits > 0));
		}
		// beyond the bounds of play: scenery, darker
		let bounds = uniforms.groundBounds;
		if (place.x < bounds.x || place.y < bounds.y || place.x > bounds.z || place.y > bounds.w) {
			lit *= 0.35;
		}
		// what the editor lays over it: a colour per cell, and lines between the cells
		let shown = uniforms.groundShown;
		let cellOf = vec2i(clamp(floor(place), vec2f(0.0), uniforms.groundInfo.xy - 1.0));
		let over = textureLoad(groundOverlay, cellOf, 0);
		if (shown.x > 0.5) {
			lit = mix(lit, over.rgb, over.a);
		}
		let edge = 0.5 - abs(fract(place) - 0.5);
		let line = 1.0 - smoothstep(0.0, 1.5 * max(fwidth(place.x), fwidth(place.y)), min(edge.x, edge.y));
		if (shown.y > 0.5) {
			lit = mix(lit, vec3f(0.05), line * 0.45);
		}
		baseColor = vec4f(lit, baseColor.a);
	}
`

/** The GroundPaint plugin's part: each paint laid over the ones before, as much as its mask says (the masks' texture
 * read once; a slot's channel of it and its layer of the pictures by its number) */
const GROUND_PAINT = /* wgsl */ `
	if (uniforms.paintSize.z > 0.5) {
		let paintAt = in.world.xz;
		let paintMap = paintAt / uniforms.paintSize.xy;
		var painted = baseColor.rgb;
		let paintMasks = textureSampleLevel(groundPaintMasks, mapSampler, paintMap, 0.0);
		for (var i = 0; i < ${GROUND_PAINTS}; i++) {
			if (f32(i) >= uniforms.paintSize.z) {
				break;
			}
			let paintInfo = uniforms.paintInfo[i];
			let paintColor = uniforms.paintColor[i];
			let tiled = paintAt / paintInfo.x;
			let picture = mix(vec3f(1.0), textureSampleGrad(groundPaintPictures, repeatSampler, tiled, i32(paintColor.w), paintDx / paintInfo.x, paintDy / paintInfo.x).rgb, paintInfo.w);
			let shown = paintMasks[i32(paintColor.w)] * paintInfo.y * paintInfo.z;
			painted = mix(painted, paintColor.rgb * picture, shown);
		}
		baseColor = vec4f(painted, baseColor.a);
	}
`

/**
 * Where the land dies (the frame's `witherAt`, `GameView.world.wither`): dead ground laid over the living. It comes in
 * veins that run ahead of the rest, thicken and close, so that the front is a net of black lines with living ground in
 * its meshes; what is about to die is already the colour of dying grass; dead ground nothing feeds is ash. A line
 * along the veins' edges glows where it still feeds (`witherGlow`, added after the light). On a wall the picture would
 * smear, so a wall is drained alone.
 */
const GROUND_WITHER = /* wgsl */ `
	var witherGlow = vec3f(0.0);
	let wither = witherAt(in.world.xz);
	if (wither.r > 0.004) {
		let at = in.world.xz;
		// veins: the ridges of a noise, bent by a slower one, a coarse net and a fine
		let bent = at + (vec2f(groundNoise(at * 0.31 + 3.0), groundNoise(at * 0.31 + 41.0)) - 0.5) * 7.0 + (vec2f(groundNoise(at * 1.1), groundNoise(at * 1.1 + 23.0)) - 0.5) * 1.6;
		let coarse = 1.0 - abs(2.0 * groundNoise(bent * 0.27) - 1.0);
		let fine = 1.0 - abs(2.0 * groundNoise(bent * 0.83 + 9.0) - 1.0);
		let first = max(pow(coarse, 5.0), pow(fine, 7.0) * 0.72) * 0.72 + groundNoise(at * 0.21 + 5.0) * 0.28;
		let level = smoothstep(0.35, 0.7, normalW.y);
		var dead = baseColor.rgb;
		var deadTilt = vec2f(0.0);
		var high = 0.5;
		let layers = world.wither.ground.xy;
		if (layers.x >= 0.0) {
			let repeat = groundRepeat(layers.x);
			let texel = textureSampleGrad(groundLayers, repeatSampler, repeat * at, i32(layers.x), repeat * paintDx, repeat * paintDy);
			dead = texel.rgb;
			high = texel.a;
			if (uniforms.groundShown.z > 0.0) {
				deadTilt = groundTilt(textureSampleGrad(groundNormals, repeatSampler, repeat * at, i32(layers.x), repeat * paintDx, repeat * paintDy).rgb, repeat);
			}
			let cold = smoothstep(0.35, 0.65, 1.0 - wither.g + (groundNoise(at * 0.4 + 13.0) - 0.5) * 0.5) * step(0.0, layers.y);
			if (cold > 0.0) {
				let ashRepeat = groundRepeat(layers.y);
				let ash = textureSampleGrad(groundLayers, repeatSampler, ashRepeat * at, i32(layers.y), ashRepeat * paintDx, ashRepeat * paintDy);
				dead = mix(dead, ash.rgb, cold);
				high = mix(high, ash.a, cold);
			}
		}
		// each place dies once the field passes its own threshold: the veins' lowest, the dead ground's cracks before its lumps
		let own = clamp(1.0 - first + (high - 0.5) * 0.36, 0.03, 1.0);
		let come = wither.r * 1.16;
		let share = smoothstep(own - 0.02, own + 0.14, come);
		// (what is about to: the grass's colour gone out of it)
		let soon = smoothstep(0.0, 0.34, wither.r);
		let grey = dot(baseColor.rgb, vec3f(0.3, 0.59, 0.11));
		let dying = mix(baseColor.rgb, grey * 2.0 * world.wither.leaf.rgb, soon * 0.75) * (1.0 - 0.35 * soon);
		let wall = witherDrain(dying, wither.r) * mix(1.0, 0.7, wither.r);
		baseColor = vec4f(mix(wall, mix(dying, dead, share), level), baseColor.a);
		normalW = normalize(normalW + vec3f(deadTilt.x, 0.0, deadTilt.y) * uniforms.groundShown.z * share * level);
		// the front's edge, alight as embers under a crust are: a thin line hot where it has just come, and behind it only the
		// cracks of the dead ground, deep red, breathing slowly along the veins
		let line = smoothstep(own - 0.03, own + 0.01, come) * (1.0 - smoothstep(own + 0.015, own + 0.06, come));
		let rim = smoothstep(own - 0.02, own + 0.06, come) * (1.0 - smoothstep(own + 0.08, own + 0.45, come));
		let crack = 1.0 - smoothstep(0.22, 0.46, high);
		let breath = 0.3 + 0.7 * smoothstep(0.35, 0.8, groundNoise(at * 0.35 + vec2f(world.wither.on.y * 0.35, -world.wither.on.y * 0.21)));
		// (embers in ash: most of a vein is under a grey crust, and only grains of it are open and bright)
		let coals = smoothstep(0.42, 0.78, groundNoise(at * 5.5) * 0.6 + groundNoise(at * 1.7 + 4.0) * 0.4);
		let ember = world.wither.edge.rgb * mix(world.wither.edge.rgb, vec3f(1.0), 0.18) * vec3f(0.8, 0.6, 0.55);
		witherGlow = (world.wither.edge.rgb * line * (0.25 + 0.75 * crack) * (0.3 + 0.9 * coals) + ember * rim * crack * (0.2 + 0.8 * coals)) * (world.wither.edge.a * breath * wither.g * level * (1.0 - smoothstep(0.85, 1.0, wither.r)));
	}
`

const GROUND_RINGS = /* wgsl */ `
	if (uniforms.groundShown.w > 0.5) {
		let ringAt = in.world.xz;
		let ringSoft = length(fwidth(ringAt)) * 0.75 + 1e-4;
		for (var i = 0; i < ${GROUND_RINGS_MAX}; i++) {
			if (f32(i) >= uniforms.groundShown.w) {
				break;
			}
			let ring = uniforms.groundRings[i];
			let tint = uniforms.groundRings[i + ${GROUND_RINGS_MAX}];
			let off = abs(length(ringAt - ring.xy) - ring.z);
			let line = 1.0 - smoothstep(ring.w * 0.5 - ringSoft, ring.w * 0.5 + ringSoft, off);
			let halo = (1.0 - smoothstep(ring.w * 0.5, ring.w * 2.0 + ringSoft, off)) * 0.3;
			color = vec4f(mix(color.rgb, tint.rgb, clamp(max(line, halo), 0.0, 1.0) * tint.a), color.a);
		}
	}
`

/**
 * The ground's view. Flags: `cliff` (a wall shaped finer than the grid: its vertices carry `groundCliff`, how far up
 * the wall and the middle of its cell), `rock` (a rock on a wall: each copy carries its `groundCliff` and its colour)
 */
const groundView = (flags: string): string => {
	const rock = flags.includes('rock')
	const cliff = rock || flags.includes('cliff')
	return /* wgsl */ `
${FRAME}
${GROUND_DECLARATIONS}
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	@location(2) colour: vec4f,
	${cliff && !rock ? '@location(3) cliff: vec3f,' : ''}
	@location(4) world0: vec4f,
	@location(5) world1: vec4f,
	@location(6) world2: vec4f,
	@location(7) world3: vec4f,
	${rock ? '@location(8) cliff: vec4f,\n\t@location(9) tint: vec4f,' : ''}
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) colour: vec4f,
	@location(3) cliff: vec3f,
	@location(4) depth: f32,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	out.normal = normalize((world * vec4f(in.normal, 0.0)).xyz);
	out.colour = ${rock ? 'in.tint' : 'in.colour'};
	out.cliff = ${cliff ? 'in.cliff.xyz' : 'vec3f(0.0)'};
	out.depth = out.clip.w;
	return out;
}
// (it leaves at once where nothing is seen, and asks how things change across pixels after: beside such a pixel that is
// not known, and what is drawn there is all but black)
@diagnostic(off, derivative_uniformity)
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	if (frame.shadow.w < 0.5 && worldUnseen(in.world.xz)) { return vec4f(worldFogOfWar(vec3f(0.0), in.world.xz), 1.0); }
	var baseColor = vec4f(1.0);
	var normalW = normalize(in.normal);
	// the ground's own colour of its slope and height, a vertex (a rock's: its copy's)
	baseColor = vec4f(baseColor.rgb * in.colour.rgb, baseColor.a);
	let paintDx = dpdx(in.world.xz);
	let paintDy = dpdy(in.world.xz);
	${groundTiles(cliff)}
	${GROUND_PAINT}
	${GROUND_WITHER}
	// the light: the sky's by how the ground faces, the sun's as much as its shadows leave (their fade at their far
	// end is in sunlit), the two clamped, as Babylon's standard material has them. No highlight: the ground has none
	let hemi = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normalW, frame.skyWay.xyz) * 0.5 + 0.5);
	var sun = max(dot(normalW, -frame.sunWay.xyz), 0.0);
	if (sun > 0.0) {
		sun *= sunlit(in.world, in.depth);
	}
	// the lamps' light after the clamp (lampLight.ts: (clamp(hemi + sun) + lamps) * baseColor)
	var color = vec4f((clamp(hemi + frame.sunColour.rgb * sun, vec3f(0.0), vec3f(1.0)) + lamps(in.world, normalW)) * baseColor.rgb + witherGlow, 1.0);
	// the world's terms in the client's order (worldOver's, with the rings in their place: after the scene's fog,
	// before the clouds' shadows, so as bright at night as by day)
	let hazeShare = worldHazeShare(distance(in.world, frame.eye.xyz));
	color = vec4f(worldSpace(worldHaze(color.rgb, hazeShare)), color.a);
	${GROUND_RINGS}
	color = vec4f(worldCloud(color.rgb, in.world.xz, hazeShare), color.a);
	color = vec4f(worldMist(color.rgb, in.world), color.a);
	color = vec4f(worldFogOfWar(color.rgb, in.world.xz), color.a);
	if (frame.shadow.w > 0.5) {
		return debugView(sunlit(in.world, in.depth), in.depth);
	}
	// (no velocity, normal or depth is written beside the colour: the temporal blend and the occlusion work from the
	// view's depth, picture.ts. The occlusion so sees the ground's faces, not normalW tilted by the relief)
	return color;
}
`
}

/**
 * The ground: its tiles painted from the layers of one array, the walls of cliffs, the paints laid into it, the rings
 * on it. Drawn last of what hides (`order: 'last'`); throws no shadow (the sun's are thrown on it).
 * Streams: `normal`, `colour` (the ground's own colours, RGBA), `groundCliff` (the shaped walls' meshes alone).
 * A `rock` copy carries eight floats: its `groundCliff` (half way up, its cell's middle x and z, 0) and its colour
 */
export const GROUND: MaterialKind = {
	name: 'ground',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'colour', format: 'float32x4' },
		{ name: 'groundCliff', format: 'float32x3' }
	],
	copyFloats: (flags) => (flags.includes('rock') ? 8 : 0),
	view: groundView,
	cascade: () => undefined
}

/** The floats of the water's block of uniforms, and where each of its parts begins */
export const WATER_FLOATS = 9 * 4
export const WATER_AT = { info: 0, shallow: 4, deep: 8, sky: 12, waves: 16, foam: 20, look: 24, sunLight: 28, skyLight: 32 } as const

/** The water's own group of bindings: its uniforms, its ripples, the ground's heights under it, the shore's field */
export const WATER_BINDINGS: readonly Binding[] = [
	uniformBinding('uniforms', 0),
	textureBinding('waterPicture', 1),
	textureBinding('waterGround', 2, { sampleType: 'unfilterable-float' }),
	textureBinding('waterField', 3)
]

const WAVE_SPAN = `${SHORE_REACH + SHORE_BELOW}.0`
const WAVE_BELOW = `${SHORE_BELOW}.0`

/*
 * The waves, a point of the water at a time (waterWave(p, depth): how much of a crest is there, how much foam, and how
 * soft the bank is), from the shore's field: how far the shore is and which way the water flows (waterMaterial.ts)
 */
const WATER_WAVES = /* wgsl */ `
fn waterRipples(q: vec2f, len: f32) -> f32 {
	let k = 6.2831853 / len;
	let n = sin(dot(q, vec2f(0.95, 0.31)) * k + sin(q.y * k * 0.37) * 1.3) + sin(dot(q, vec2f(-0.42, 0.91)) * k * 1.27) + sin(dot(q, vec2f(0.63, -0.78)) * k * 0.83 + 1.7);
	return smoothstep(0.15, 1.0, n / 2.2);
}
fn waterWave(p: vec2f, depth: f32) -> vec3f {
	let f = textureSampleLevel(waterField, mapSampler, (p + 0.5) / uniforms.waterInfo.xy, 0.0);
	let d = f.r * ${WAVE_SPAN} - ${WAVE_BELOW};
	let flow = f.gb * 2.0 - 1.0;
	let river = clamp(length(flow) * 1.2 - 0.1, 0.0, 1.0);
	let len = uniforms.waterWaves.y;
	let t = uniforms.waterWaves.z;
	let wander = sin(p.x * 0.21 + sin(p.y * 0.17) * 1.7) * 0.5 + sin(p.y * 0.13 - p.x * 0.07) * 0.4;
	let s = fract((d + t) / len + wander * 0.3);
	let crest = max(smoothstep(0.86, 1.0, s), pow(max(1.0 - s / 0.86, 0.0), 3.0));
	let near = 1.0 - smoothstep(uniforms.waterWaves.w * 0.35, uniforms.waterWaves.w, d);
	let breaking = 1.0 - smoothstep(0.0, len * 0.9, d);
	let bubbles = 0.65 + 0.35 * sin(p.x * 3.1 + sin(p.y * 2.7 + 6.2831853 * t / len) * 2.0) * sin(p.y * 2.3 - p.x * 1.3);
	let surge = 0.5 + 0.5 * cos(6.2831853 * t / len);
	let wash = (1.0 - smoothstep(0.0, 0.05 + surge * 0.2, depth)) * (1.0 - smoothstep(1.0, 2.5, d));
	let shoreCrest = crest * near;
	let shoreFoam = clamp(crest * crest * breaking * 1.2 + wash * 0.9, 0.0, 1.0) * bubbles;
	let phase = fract(t / (len * 2.0));
	let r1 = waterRipples(p - flow * (phase * len * 2.0), len * 0.6);
	let r2 = waterRipples(p - flow * (fract(phase + 0.5) * len * 2.0) + vec2f(0.37, 0.71) * len, len * 0.6);
	let rippled = mix(r1, r2, abs(1.0 - 2.0 * phase));
	let riverCrest = rippled * 1.1;
	let riverFoam = clamp((1.0 - smoothstep(0.0, 0.25, depth)) * (0.3 + rippled * 0.9) + (1.0 - smoothstep(0.0, 1.5, d)) * rippled * 0.4, 0.0, 1.0) * bubbles;
	return vec3f(vec2f(mix(shoreCrest, riverCrest, river), mix(shoreFoam, riverFoam, river)) * uniforms.waterWaves.x, smoothstep(0.0, 0.05, depth));
}
`

/** The water's view. Flag: `waves` (the bands that roll in to the shore and the ripples down a river, from the field) */
const waterView = (flags: string): string => {
	const waves = flags.includes('waves')
	return /* wgsl */ `
${FRAME}
struct Water {
	// the terrain's vertices across and down, how deep the water has all of its deep colour, how deep it hides the shore
	waterInfo: vec4f,
	waterShallow: vec4f,
	waterDeep: vec4f,
	// what it mirrors seen from low over it
	waterSky: vec4f,
	// the waves: strength, length, how far they have come, how far from the shore they are seen
	waterWaves: vec4f,
	waterFoamColor: vec4f,
	// how far its ripples have flowed (u, v), how much of what is under it it hides
	waterLook: vec4f,
	// the sun's and the sky's light as its highlights take them
	waterSunLight: vec4f,
	waterSkyLight: vec4f,
}
@group(1) @binding(0) var<uniform> uniforms: Water;
// the ripples' picture: how steep they are (red, green), a foam's lace (blue)
@group(1) @binding(1) var waterPicture: texture_2d<f32>;
// the ground's height, a texel a vertex of the terrain
@group(1) @binding(2) var waterGround: texture_2d<f32>;
// the shore's field: how far the shore is (red), which way the water flows (green and blue)
@group(1) @binding(3) var waterField: texture_2d<f32>;
fn waterGroundAt(v: vec2i) -> f32 {
	return textureLoad(waterGround, clamp(v, vec2i(0), vec2i(uniforms.waterInfo.xy) - 1), 0).r;
}
fn waterGroundHeight(p: vec2f) -> f32 {
	let i = floor(p);
	let f = p - i;
	let c = vec2i(i);
	return mix(mix(waterGroundAt(c), waterGroundAt(c + vec2i(1, 0)), f.x), mix(waterGroundAt(c + vec2i(0, 1)), waterGroundAt(c + vec2i(1, 1)), f.x), f.y);
}
${waves ? WATER_WAVES : ''}
// how steep the ripples are at their steepest
const RIPPLE_SLOPE = 0.3;
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	@location(2) world0: vec4f,
	@location(3) world1: vec4f,
	@location(4) world2: vec4f,
	@location(5) world3: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	out.normal = normalize((world * vec4f(in.normal, 0.0)).xyz);
	// the ripples: a picture every six cells, flowing
	out.uv = in.position.xz / 6.0 + uniforms.waterLook.xy;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	// (read before a pixel may be left out: its smaller sizes are picked by how the place changes across pixels)
	// small waves at two sizes, the second turned: by whole numbers, so that neither jumps where the flow begins again
	let ripple = textureSample(waterPicture, repeatSampler, in.uv);
	let ripple2 = textureSample(waterPicture, repeatSampler, vec2f(2.0 * in.uv.x + in.uv.y, 2.0 * in.uv.y - in.uv.x));
	let steep = ripple.rg * 2.0 - 1.0;
	let steep2 = ripple2.rg * 2.0 - 1.0;
	let waterSlope = (steep + vec2f(2.0 * steep2.x - steep2.y, steep2.x + 2.0 * steep2.y) * 0.36) * RIPPLE_SLOPE;
	let waterLace = smoothstep(0.15, 0.7, ripple.b * 0.6 + ripple2.b * 0.4);
	var baseColor = vec4f(vec3f(0.92 + waterSlope.x * 0.5 - waterSlope.y * 0.35), 1.0);
	let waterDepth = in.world.y - waterGroundHeight(in.world.xz);
	${waves ? 'var waterWaveHere = waterWave(in.world.xz, waterDepth);\n\twaterWaveHere.y *= 0.5 + 0.65 * waterLace;' : ''}
	let waterFoam = (1.0 - smoothstep(0.0, 0.05, waterDepth)) * (0.55 + 0.6 * waterLace);
	var alpha = uniforms.waterLook.z;
	alpha = mix(alpha * smoothstep(0.0, uniforms.waterInfo.w, waterDepth), 0.5, waterFoam * 0.25);
	${waves ? '// as soft at the bank as the water is\n\talpha = mix(alpha, 1.0, waterWaveHere.y * 0.85 * waterWaveHere.z);' : ''}
	// how deep the water is here: none, and nothing is drawn
	if (waterDepth <= 0.0) {
		discard;
	}
	baseColor = vec4f(baseColor.rgb * mix(uniforms.waterShallow.rgb, uniforms.waterDeep.rgb, smoothstep(0.05, uniforms.waterInfo.z, waterDepth)), baseColor.a);
	baseColor = vec4f(mix(baseColor.rgb, vec3f(0.92, 0.95, 0.95), waterFoam * 0.3), baseColor.a);
	${waves ? '// a crest a little lighter, its foam where it breaks\n\tbaseColor = vec4f(mix(baseColor.rgb * (1.0 + waterWaveHere.x * 0.8), uniforms.waterFoamColor.rgb, waterWaveHere.y), baseColor.a);' : ''}
	// the light: the sky's and the sun's, clamped (no shadow falls on the water), and the highlight of each
	// (Blinn-Phong, power 48, in the water's colour of highlights)
	let normalW = normalize(in.normal - vec3f(waterSlope.x, 0.0, waterSlope.y));
	let viewDirectionW = normalize(frame.eye.xyz - in.world);
	let hemi = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normalW, frame.skyWay.xyz) * 0.5 + 0.5);
	let sun = max(dot(normalW, -frame.sunWay.xyz), 0.0);
	var specularBase = pow(max(dot(normalW, normalize(viewDirectionW + frame.skyWay.xyz)), 0.0), 48.0) * uniforms.waterSkyLight.rgb;
	specularBase += pow(max(dot(normalW, normalize(viewDirectionW - frame.sunWay.xyz)), 0.0), 48.0) * uniforms.waterSunLight.rgb;
	// the lamps' light after the clamp, and their highlights with the sun's and the sky's
	let lampLight = lampsLit(in.world, normalW, viewDirectionW, 48.0);
	specularBase += lampLight.shine;
	let finalDiffuse = (clamp(hemi + frame.sunColour.rgb * sun, vec3f(0.0), vec3f(1.0)) + lampLight.diffuse) * baseColor.rgb;
	let finalSpecular = specularBase * vec3f(0.35, 0.4, 0.45);
	var color = vec4f(max(finalDiffuse + finalSpecular, vec3f(0.0)), alpha);
	let hazeShare = worldHazeShare(distance(in.world, frame.eye.xyz));
	color = vec4f(worldSpace(worldHaze(color.rgb, hazeShare)), color.a);
	// seen from low over it, it mirrors the sky
	let waterFresnel = pow(1.0 - clamp(dot(normalW, viewDirectionW), 0.0, 1.0), 3.0) * smoothstep(0.0, uniforms.waterInfo.w, waterDepth);
	color = vec4f(mix(color.rgb, uniforms.waterSky.rgb, waterFresnel * 0.6), mix(color.a, 1.0, waterFresnel));
	// where the land has died so has the water: black, and hardly a sky in it
	let waterDead = smoothstep(0.15, 0.9, witherAt(in.world.xz).r);
	color = vec4f(mix(color.rgb, witherDrain(color.rgb, 1.0) * vec3f(0.3, 0.29, 0.31), waterDead), mix(color.a, max(color.a, 0.92 * smoothstep(0.0, uniforms.waterInfo.w, waterDepth)), waterDead));
	color = vec4f(worldCloud(color.rgb, in.world.xz, hazeShare), color.a);
	color = vec4f(worldMist(color.rgb, in.world), color.a);
	color = vec4f(worldFogOfWar(color.rgb, in.world.xz), color.a);
	return color;
}
`
}

/**
 * The water: as deep as it is over the ground under it, every pixel (none where the ground is above it), its shore,
 * its foam, its waves, the sky mirrored in it seen from low. Blended, the first of what blends (`order: 0`), both of
 * its faces drawn; throws no shadow and takes none. Stream: `normal`
 */
export const WATER: MaterialKind = {
	name: 'water',
	streams: [{ name: 'normal', format: 'float32x3' }],
	copyFloats: () => 0,
	view: waterView,
	cascade: () => undefined
}
