import { footprintOf, type Registry } from '@v12-engine/engine'
import type { PrefabFile } from './MapEditor'

/*
 * A prefab's picture: a small plan of it seen from above, drawn from its contents and nothing else (no model is
 * loaded, no engine is made), for the Content drawer, the Place panel and the search. Buildings as their footprints,
 * units as rings, scenery as dots, camps as diamonds, regions as their shapes, points as ticks, paths as lines
 */

/**
 * The picture's size, a side, in pixels
 *
 * @internal
 */
export const PREFAB_PICTURE = 96

/**
 * The picture of a prefab, as an address to put in an image (`data:` SVG)
 *
 * @internal
 */
export function prefabPicture(file: PrefabFile, registry: Registry): string {
	const { contents } = file
	const marks: string[] = []
	// the bounds of everything, in cells
	let minX = Infinity
	let minZ = Infinity
	let maxX = -Infinity
	let maxZ = -Infinity
	const reach = (x: number, z: number, r = 0.5) => {
		minX = Math.min(minX, x - r)
		minZ = Math.min(minZ, z - r)
		maxX = Math.max(maxX, x + r)
		maxZ = Math.max(maxZ, z + r)
	}
	for (const object of contents.objects) {
		const def = registry.units.has(object.type) ? registry.unit(object.type) : undefined
		const { w, d } = def && def.kind !== 'unit' ? footprintOf(def) : { w: 0, d: 0 }
		reach(object.x, object.z, Math.max(w, d) / 2 || 0.6)
	}
	for (const camp of contents.camps) reach(camp.x, camp.z, 1)
	for (const doodad of contents.doodads) reach(doodad.x, doodad.z, 0.5)
	for (const point of contents.points) reach(point.x, point.z, 0.5)
	for (const region of contents.regions) {
		const { shape } = region
		if (shape.kind === 'circle') reach(shape.x, shape.z, shape.radius)
		else if (shape.kind === 'polygon') for (const point of shape.points) reach(shape.x + point.x, shape.z + point.z, 0)
		else reach(shape.x, shape.z, Math.max(shape.width, shape.depth) / 2)
	}
	for (const path of contents.paths) for (const point of path.points) reach(point.x, point.z, 0.5)
	for (const light of contents.lights ?? []) reach(light.x, light.z, 0.5)
	for (const effect of contents.fx ?? []) reach(effect.x, effect.z, 0.5)
	for (const decal of contents.decals ?? []) reach(decal.x, decal.z, (decal.size ?? 2) / 2)
	for (const list of Object.values(contents.things ?? {})) for (const thing of list) reach(thing.x, thing.z, 0.5)
	if (!Number.isFinite(minX)) return ''
	// into the picture, with a margin, the longer side filling it; z down the picture as it goes down the map
	const size = PREFAB_PICTURE
	const margin = 6
	const span = Math.max(maxX - minX, maxZ - minZ, 1)
	const scale = (size - margin * 2) / span
	const px = (x: number) => margin + (x - minX + (span - (maxX - minX)) / 2) * scale
	const pz = (z: number) => margin + (z - minZ + (span - (maxZ - minZ)) / 2) * scale
	const n = (value: number) => Math.round(value * 10) / 10
	for (const region of contents.regions) {
		const { shape } = region
		if (shape.kind === 'circle') marks.push(`<circle cx="${n(px(shape.x))}" cy="${n(pz(shape.z))}" r="${n(shape.radius * scale)}" class="region"/>`)
		else if (shape.kind === 'polygon')
			marks.push(
				`<polygon points="${shape.points.map((point) => `${n(px(shape.x + point.x))},${n(pz(shape.z + point.z))}`).join(' ')}" class="region"/>`
			)
		else
			marks.push(
				`<rect x="${n(px(shape.x - shape.width / 2))}" y="${n(pz(shape.z - shape.depth / 2))}" width="${n(shape.width * scale)}" height="${n(shape.depth * scale)}" class="region"/>`
			)
	}
	for (const path of contents.paths)
		marks.push(`<polyline points="${path.points.map((p) => `${n(px(p.x))},${n(pz(p.z))}`).join(' ')}" class="path"/>`)
	for (const doodad of contents.doodads)
		marks.push(`<circle cx="${n(px(doodad.x))}" cy="${n(pz(doodad.z))}" r="${n(Math.max(1.5, 0.35 * scale))}" class="doodad"/>`)
	for (const object of contents.objects) {
		const def = registry.units.has(object.type) ? registry.unit(object.type) : undefined
		if (def && def.kind !== 'unit') {
			const { w, d } = footprintOf(def)
			marks.push(
				`<rect x="${n(px(object.x - w / 2))}" y="${n(pz(object.z - d / 2))}" width="${n(w * scale)}" height="${n(d * scale)}" rx="1" class="building"/>`
			)
		} else marks.push(`<circle cx="${n(px(object.x))}" cy="${n(pz(object.z))}" r="${n(Math.max(2, 0.45 * scale))}" class="unit"/>`)
	}
	for (const camp of contents.camps) {
		const x = n(px(camp.x))
		const z = n(pz(camp.z))
		const r = n(Math.max(2.5, 0.7 * scale))
		marks.push(`<polygon points="${x},${n(z - r)} ${n(x + r)},${z} ${x},${n(z + r)} ${n(x - r)},${z}" class="camp"/>`)
	}
	for (const point of contents.points) marks.push(`<circle cx="${n(px(point.x))}" cy="${n(pz(point.z))}" r="2" class="point"/>`)
	for (const list of Object.values(contents.things ?? {}))
		for (const thing of list) marks.push(`<circle cx="${n(px(thing.x))}" cy="${n(pz(thing.z))}" r="2" class="thing"/>`)
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">` +
		`<style>.building{fill:#d9a441;stroke:#8a5a14;stroke-width:1}.unit{fill:#5aa0e0;stroke:#2a5a90;stroke-width:1}.doodad{fill:#5f9a4a}` +
		`.camp{fill:#d0514a}.region{fill:rgba(90,160,224,0.18);stroke:#5aa0e0;stroke-width:1;stroke-dasharray:3 2}.path{fill:none;stroke:#b0a080;stroke-width:2}` +
		`.point{fill:#e0d060}.thing{fill:#c080e0}</style>` +
		`<rect width="${size}" height="${size}" rx="8" fill="#2b3a2b"/>${marks.join('')}</svg>`
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
