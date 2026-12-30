/** What the sky, the far land and the water have in common on the card: the scene's numbers, the colour of the air, the sea */
import { SWELL_FLOATS, SWELL_TRAINS } from '@v12-engine/client'
import { FRAME, textureBinding, uniformBinding } from '@v12-engine/render'

/** Where each part of the block of numbers begins that is written by itself */
export const FAR_AT = { sea: 36, crest: 40, surf: 44, breeze: 48, flood: 52, mud: 56, front: 60, lip: 64, still: 68, swell: 72 } as const
export const FAR_FLOATS = FAR_AT.swell + SWELL_FLOATS
export const FAR_BINDINGS = [uniformBinding('far', 0), textureBinding('farNoise', 1)]

/** The scene's numbers alone, for a shader with no frame (the water's velocity) */
export const FAR_NUMBERS = /* wgsl */ `
struct Far {
	// overhead, and the seconds gone by
	high: vec4f,
	// at the horizon, and how much of the stars is seen
	low: vec4f,
	// round the sun, and 1 where that is the moon
	glow: vec4f,
	// the clouds' lit side, and how much of the sky they cover
	cloudLit: vec4f,
	// their dark side, and the seconds a flood's waves have run
	cloudShade: vec4f,
	// the sea by the shore, and how high it stands
	shallow: vec4f,
	// out at sea, and how strong the surf is
	deep: vec4f,
	// the map's middle and its half width and depth
	map: vec4f,
	// how far the wind has carried the clouds, and how many seconds the swell ran in this frame
	wind: vec4f,
	// the open sea: how high its waves are, how much foam it has, how rough its small waves are, how far one sees into it
	sea: vec4f,
	// the colour of light through a crest, and how dead the water is (0 to 1)
	crest: vec4f,
	// what rolls in to a shore: from one breaker to the next, how far they have come (in breakers), how high they wash up, how high they stand
	surf: vec4f,
	// which way the wind blows, the seconds the small waves have run, how strong it is
	breeze: vec4f,
	// a flood: 1 where there is one, how far its front has come along its way, the height it settles at, how high its front stands
	flood: vec4f,
	// a flood's colour, and how much at rest it is (0 to 1)
	mud: vec4f,
	// which way a flood's front goes, how far across it reaches there, how fast it is
	front: vec4f,
	// where its front is on the map, how high it pours in from where it comes from, how brown it is
	lip: vec4f,
	// sheltered water, pools and ditches: its own colour, and how much of it that is (0 to 1)
	still: vec4f,
	swell: array<vec4f, ${SWELL_TRAINS * 2}>,
}
@group(1) @binding(0) var<uniform> far: Far;
`

export const FAR = /* wgsl */ `
${FRAME}
${FAR_NUMBERS}
// two noises that repeat: soft hills on hills (r), and finer, billowed (g)
@group(1) @binding(1) var farNoise: texture_2d<f32>;

fn noiseAt(at: vec2f, level: f32) -> vec2f {
	return textureSampleLevel(farNoise, repeatSampler, at, level).rg;
}

// The air's colour along a way from the eye, with no cloud in it: what far things melt into, so nothing has an edge
fn airColour(way: vec3f) -> vec3f {
	let up = max(way.y, 0.0);
	let toSun = -frame.sunWay.xyz;
	let base = mix(far.low.rgb, far.high.rgb, pow(smoothstep(0.0, 0.7, up), 0.55));
	// the sun's side is warm, most of all where the air is thick
	let near = max(dot(way, toSun), 0.0);
	let warm = (0.42 * pow(near, 7.0) + 0.5 * pow(near, 36.0)) * mix(1.0, 0.3, smoothstep(0.0, 0.5, up));
	return mix(base, far.glow.rgb, clamp(warm, 0.0, 1.0));
}
`

/** How what is seen from afar melts into the air */
export const AIR = /* wgsl */ `
${FAR}
// Whether \`shaded\` leaves nothing of a colour at a place of the map, never seen
fn unlit(place: vec2f) -> bool {
	let aside = abs(place - far.map.xy) - (far.map.zw - vec2f(0.5));
	return max(aside.x, aside.y) <= 0.0 && worldUnseen(place);
}
// In the shade of what is not seen, as the map's own edge is where it is nearest, and out of it further off
fn shaded(colour: vec3f, at: vec3f) -> vec3f {
	let aside = at.xz - far.map.xy;
	let half = far.map.zw - vec2f(0.5);
	let out = max(abs(aside.x) - half.x, abs(aside.y) - half.y);
	return mix(worldFogOfWar(colour, far.map.xy + clamp(aside, -half, half)), colour, smoothstep(0.0, 70.0, out));
}

// Into the air by how far it is: the scene's own haze near the map, the sky's colour behind it further out
fn intoAir(colour: vec3f, at: vec3f) -> vec3f {
	let ray = at - frame.eye.xyz;
	let away = length(ray);
	let flat = normalize(vec3f(ray.x, 0.0001, ray.z));
	let air = mix(world.hazeColour.rgb, airColour(flat), smoothstep(80.0, 420.0, away));
	// the scene's haze ends in nothing seen at all: far off it goes on thinning instead, so that a range is paler than the
	// one before it and still has a shape
	// (and however near a film draws the haze, never so thin that its peaks are cut from paper)
	let far = max(worldHazeShare(300.0) * 1.15, 0.3) * exp(-max(away - 300.0, 0.0) / 650.0);
	let share = max(worldHazeShare(away), far * smoothstep(200.0, 340.0, away));
	// their feet stand in mist, seen from the ground; from high up one looks through it
	let across = smoothstep(0.42, 0.12, -ray.y / away);
	let low = 1.0 + 2.2 * smoothstep(75.0, 5.0, at.y) * smoothstep(160.0, 420.0, away) * across;
	return mix(air, colour, pow(share, low));
}
`

export const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** For a vertex shader: where what is far is drawn */
export const FARTHER = /* wgsl */ `
// The camera sees 400 cells, the land and the sea go on for more: what is further is drawn nearer along the same way from the
// eye, which looks the same, each still behind what is before it
fn drawnAt(place: vec3f) -> vec3f {
	let ray = place - frame.eye.xyz;
	let away = length(ray);
	if (away <= 330.0) { return place; }
	return frame.eye.xyz + ray * ((330.0 + 60.0 * (1.0 - exp((330.0 - away) / 420.0))) / away);
}
`
