import {
	allocCompactHeightfield,
	allocHeightfield,
	allocHeightfieldLayerSet,
	buildCompactHeightfield,
	buildHeightfieldLayers,
	buildTileCacheLayer,
	calcGridSize,
	ChunkIdsArray,
	cloneRcConfig,
	createHeightfield,
	createRcConfig,
	Detour,
	DetourTileCacheParams,
	erodeWalkableArea,
	filterLedgeSpans,
	filterLowHangingWalkableObstacles,
	filterWalkableLowHeightSpans,
	freeCompactHeightfield,
	freeHeightfield,
	freeHeightfieldLayerSet,
	getHeightfieldLayerAreas,
	getHeightfieldLayerCons,
	getHeightfieldLayerHeights,
	markWalkableTriangles,
	NavMesh,
	type NavMeshCreateParams,
	NavMeshParams,
	type QueryFilter,
	rasterizeTriangles,
	Raw,
	RecastBuildContext,
	RecastChunkyTriMesh,
	recastConfigDefaults,
	statusFailed,
	TileCache,
	TileCacheData,
	TileCacheMeshProcess,
	TriangleAreasArray,
	TrianglesArray,
	vec3,
	VerticesArray
} from '@recast-navigation/core'
import { dtIlog2, dtNextPow2, getBoundingBox } from '@recast-navigation/generators'
import type { NavigationBuild, NavigationSpeeds } from './builds'

/*
 * Ground that slows, in the ways units are sent (EN2). A cell's speed (its tile's and its layers', `groundSpeedOfCell`)
 * is an area of the navigation's: each triangle of the ground is marked with its cell's as it is cut, so the
 * navigation's polygons part where the speed does, and a path weighs each polygon by `1 / speed` (`setAreaCosts`), so a
 * road around the mud wins when it is quicker. Ordinary ground (speed 1) is area 0 as it always was: a map without slow
 * ground is cut and walked exactly as before. Each polygon's area is the speed under its middle, worked out whenever a
 * tile is made (`groundMeshProcess`): as it is built, as it is read again, as a building comes or goes on it. Where a
 * slowing layer of cells changes in play (`RecastNavigation.groundChanged`), the tiles it reaches are cut again from the
 * ground with its speeds as they are now (`groundTileLayers`), as a world made or loaded now cuts them: made again only
 * from the layers they were first cut into, their polygons would part where the speed did then
 */

/** The areas of slow (or quick) ground: a speed in steps of a sixteenth, 1..62. 0 is ordinary ground, 63 Recast's walkable */
const STEPS = 16
const WALKABLE = 63

/** The area of ground of this speed: 0 for ordinary ground, else its speed in sixteenths, 1 at the least and 62 at the most */
export function areaOfSpeed(speed: number): number {
	if (speed === 1 || !(speed >= 0)) return 0
	const steps = Math.round(speed * STEPS)
	return steps === STEPS ? 0 : Math.min(Math.max(steps, 1), WALKABLE - 1)
}

/** What a path pays for each area of slow ground, on a filter: `1 / speed`, ordinary ground 1 */
export function setAreaCosts(filter: QueryFilter): void {
	for (let area = 1; area < WALKABLE; area++) filter.setAreaCost(area, STEPS / area)
}

/** The speed of a cell of a build's grid: 1 off it, or with no grid */
export function speedOfBuild(speeds: NavigationSpeeds | undefined, x: number, z: number): number {
	if (!speeds) return 1
	const column = Math.floor(x)
	const row = Math.floor(z)
	if (column < 0 || row < 0 || column >= speeds.width || row >= speeds.depth) return 1
	return speeds.values[row * speeds.width + column]
}

/**
 * What makes a tile's polygons, as Recast's tile cache asks: each walkable (flags 1), its area the speed of the ground
 * under its middle (`speedAt`). Without one, every polygon is ordinary ground, as Recast's default makes them
 */
export function groundMeshProcess(speedAt?: (x: number, z: number) => number): TileCacheMeshProcess {
	return new TileCacheMeshProcess((params: NavMeshCreateParams, polyAreas, polyFlags) => {
		const count = params.polyCount()
		if (!speedAt) {
			for (let i = 0; i < count; i++) {
				polyAreas.set(i, 0)
				polyFlags.set(i, 1)
			}
			return
		}
		// a polygon's corners, as indices into the tile's vertices (voxels from its corner), then as many for its neighbours
		const nvp = params.nvp()
		const raw = params.raw
		const cs = raw.cs
		const originX = raw.get_bmin(0)
		const originZ = raw.get_bmin(2)
		for (let i = 0; i < count; i++) {
			let x = 0
			let z = 0
			let corners = 0
			for (let j = 0; j < nvp; j++) {
				const vertex = params.polys(i * nvp * 2 + j)
				// Recast's "no more corners"
				if (vertex === 0xffff) break
				x += params.verts(vertex * 3)
				z += params.verts(vertex * 3 + 2)
				corners++
			}
			const speed = corners ? speedAt(originX + (x / corners) * cs, originZ + (z / corners) * cs) : 1
			polyAreas.set(i, areaOfSpeed(speed))
			polyFlags.set(i, 1)
		}
	})
}

/** How a build is cut into tiles: Recast's config for one tile with its border, the bounds of the whole, the grid of tiles */
export interface TileCut {
	config: ReturnType<typeof createRcConfig>
	bbMin: [number, number, number]
	bbMax: [number, number, number]
	/** Tiles across and down */
	tileWidth: number
	tileHeight: number
	expectedLayersPerTile: number
	maxObstacles: number
}

/** How a build is cut into tiles, as Recast's `generateTileCache` works it out */
function tileCutOf(build: NavigationBuild): TileCut {
	const { bbMin, bbMax } = getBoundingBox(build.positions as unknown as number[], build.indices as unknown as number[])
	const { expectedLayersPerTile, maxObstacles, ...recastConfig } = { ...recastConfigDefaults, ...build.config }
	const config = createRcConfig(recastConfig)
	const gridSize = calcGridSize(bbMin, bbMax, config.cs)
	config.width = gridSize.width
	config.height = gridSize.height
	config.minRegionArea = config.minRegionArea * config.minRegionArea
	config.mergeRegionArea = config.mergeRegionArea * config.mergeRegionArea
	config.detailSampleDist = config.detailSampleDist < 0.9 ? 0 : config.cs * config.detailSampleDist
	config.detailSampleMaxError = config.ch * config.detailSampleMaxError
	const tileSize = Math.floor(config.tileSize)
	const tileWidth = Math.floor((config.width + tileSize - 1) / tileSize)
	const tileHeight = Math.floor((config.height + tileSize - 1) / tileSize)
	config.borderSize = config.walkableRadius + 3
	config.width = config.tileSize + config.borderSize * 2
	config.height = config.tileSize + config.borderSize * 2
	return { config, bbMin: [...bbMin] as TileCut['bbMin'], bbMax: [...bbMax] as TileCut['bbMax'], tileWidth, tileHeight, expectedLayersPerTile, maxObstacles }
}

/** The tile cache's parameters of a cut: room for every tile of it and its obstacles, or as much as `room` says */
function tileCacheParamsOf(
	{ config, bbMin, tileWidth, tileHeight, expectedLayersPerTile, maxObstacles }: TileCut,
	room?: { tiles: number; obstacles: number }
): DetourTileCacheParams {
	return DetourTileCacheParams.create({
		orig: bbMin,
		cs: config.cs,
		ch: config.ch,
		width: config.tileSize,
		height: config.tileSize,
		walkableHeight: config.walkableHeight * config.ch,
		walkableRadius: config.walkableRadius * config.cs,
		walkableClimb: config.walkableClimb * config.ch,
		maxSimplificationError: config.maxSimplificationError,
		maxTiles: room?.tiles ?? tileWidth * tileHeight * expectedLayersPerTile,
		maxObstacles: room?.obstacles ?? maxObstacles
	})
}

/**
 * What rasterises the tiles of a build into their compressed layers, from the triangles given (indices into its
 * positions, three to a triangle; all of them when left out): a tile is made of the triangles under it and its border,
 * so a tile made from fewer triangles, those that reach it among them, is the same tile. Undefined where its triangles
 * could not be sorted into chunks
 */
function tileRasterizer(
	build: NavigationBuild,
	cut: TileCut,
	compressor: InstanceType<typeof Raw.RecastFastLZCompressor>,
	/** Sorted into Recast's chunks (all the build's triangles, for every tile), or none where each tile is given its own */
	chunked = true,
	/** The speed of the ground at a point, where it is not the build's own (`NavigationBuild.speeds`) */
	speedOf: ((x: number, z: number) => number) | undefined = build.speeds && ((x, z) => speedOfBuild(build.speeds, x, z))
): { rasterize(tileX: number, tileY: number, own?: Uint32Array): InstanceType<typeof TileCacheData>[]; destroy(): void } | undefined {
	const { positions } = build
	const { config, bbMin, bbMax } = cut
	const buildContext = new RecastBuildContext()
	const verticesArray = new VerticesArray()
	verticesArray.copy(positions as unknown as number[])
	// as Recast's own counts it: the number of indices of the whole build
	const numVertices = build.indices.length
	const trianglesArray = new TrianglesArray()
	const chunkyTriMesh = new RecastChunkyTriMesh()
	const destroy = () => {
		verticesArray.destroy()
		trianglesArray.destroy()
	}
	if (chunked) {
		trianglesArray.copy(build.indices as unknown as number[])
		if (!chunkyTriMesh.init(verticesArray, trianglesArray, build.indices.length / 3, 256)) {
			destroy()
			return undefined
		}
	}

	/** The speed's area of the `t`th triangle of a chunk (its corners, as indices of the ground's vertices), by its middle */
	const areaOf = (corners: { get(index: number): number }, t: number) => {
		let x = 0
		let z = 0
		for (let k = 0; k < 3; k++) {
			const vertex = corners.get(t * 3 + k)
			x += positions[vertex * 3]
			z += positions[vertex * 3 + 2]
		}
		const speed = speedOf!(x / 3, z / 3)
		// ground nobody on foot goes through (a thicket, `navigationSpeedOn`): left out, as a wall's is
		if (speed < 0) return 0
		const area = areaOfSpeed(speed)
		return area === 0 ? WALKABLE : area
	}

	/** Marks a run of triangles walkable (with their speeds) and rasterises them into the heightfield: false where Recast could not */
	const rasterizeRun = (tileConfig: ReturnType<typeof cloneRcConfig>, heightfield: ReturnType<typeof allocHeightfield>, tris: InstanceType<typeof TrianglesArray>, count: number) => {
		const areas = new TriangleAreasArray()
		areas.resize(count)
		markWalkableTriangles(buildContext, tileConfig.walkableSlopeAngle, verticesArray, numVertices, tris, count, areas)
		// what is walkable takes its cell's speed: the one change from Recast's own
		if (speedOf) for (let t = 0; t < count; t++) if (areas.get(t) === WALKABLE) areas.set(t, areaOf(tris, t))
		const rasterized = rasterizeTriangles(buildContext, verticesArray, numVertices, tris, areas, count, heightfield, tileConfig.walkableClimb)
		areas.destroy()
		return rasterized
	}

	const rasterize = (tileX: number, tileY: number, own?: Uint32Array): InstanceType<typeof TileCacheData>[] => {
		const tcs = config.tileSize * config.cs
		const tileConfig = cloneRcConfig(config)
		const tileBoundsMin: [number, number, number] = [
			bbMin[0] + tileX * tcs - config.borderSize * config.cs,
			bbMin[1],
			bbMin[2] + tileY * tcs - config.borderSize * config.cs
		]
		const tileBoundsMax: [number, number, number] = [
			bbMin[0] + (tileX + 1) * tcs + config.borderSize * config.cs,
			bbMax[1],
			bbMin[2] + (tileY + 1) * tcs + config.borderSize * config.cs
		]
		for (let i = 0; i < 3; i++) {
			tileConfig.set_bmin(i, tileBoundsMin[i])
			tileConfig.set_bmax(i, tileBoundsMax[i])
		}
		const heightfield = allocHeightfield()
		if (
			!createHeightfield(buildContext, heightfield, tileConfig.width, tileConfig.height, tileBoundsMin, tileBoundsMax, tileConfig.cs, tileConfig.ch)
		) {
			freeHeightfield(heightfield)
			return []
		}
		if (own) {
			// the tile's own triangles, as one run
			if (own.length) {
				trianglesArray.copy(own as unknown as number[])
				if (!rasterizeRun(tileConfig, heightfield, trianglesArray, own.length / 3)) {
					freeHeightfield(heightfield)
					return []
				}
			}
		} else {
			const maxChunkIds = 512
			const chunkIdsArray = new ChunkIdsArray()
			chunkIdsArray.resize(maxChunkIds)
			const overlapping = chunkyTriMesh.getChunksOverlappingRect(
				[tileBoundsMin[0], tileBoundsMin[2]],
				[tileBoundsMax[0], tileBoundsMax[2]],
				chunkIdsArray,
				maxChunkIds
			)
			for (let i = 0; i < overlapping; ++i) {
				const nodeId = chunkIdsArray.get(i)
				if (!rasterizeRun(tileConfig, heightfield, chunkyTriMesh.getNodeTris(nodeId), chunkyTriMesh.nodes(nodeId).n)) {
					chunkIdsArray.destroy()
					freeHeightfield(heightfield)
					return []
				}
			}
			chunkIdsArray.destroy()
		}
		filterLowHangingWalkableObstacles(buildContext, config.walkableClimb, heightfield)
		filterLedgeSpans(buildContext, config.walkableHeight, config.walkableClimb, heightfield)
		filterWalkableLowHeightSpans(buildContext, config.walkableHeight, heightfield)
		const compactHeightfield = allocCompactHeightfield()
		const compacted = buildCompactHeightfield(buildContext, config.walkableHeight, config.walkableClimb, heightfield, compactHeightfield)
		freeHeightfield(heightfield)
		if (!compacted || !erodeWalkableArea(buildContext, config.walkableRadius, compactHeightfield)) {
			freeCompactHeightfield(compactHeightfield)
			return []
		}
		const layerSet = allocHeightfieldLayerSet()
		const layered = buildHeightfieldLayers(buildContext, compactHeightfield, config.borderSize, config.walkableHeight, layerSet)
		freeCompactHeightfield(compactHeightfield)
		if (!layered) {
			freeHeightfieldLayerSet(layerSet)
			return []
		}
		const tiles: InstanceType<typeof TileCacheData>[] = []
		for (let i = 0; i < layerSet.nlayers(); i++) {
			const tile = new TileCacheData()
			const layer = layerSet.layers(i)
			const header = new Raw.dtTileCacheLayerHeader()
			header.magic = Detour.DT_TILECACHE_MAGIC
			header.version = Detour.DT_TILECACHE_VERSION
			header.tx = tileX
			header.ty = tileY
			header.tlayer = i
			const min = layer.bmin()
			const max = layer.bmax()
			header.set_bmin(0, min.x)
			header.set_bmin(1, min.y)
			header.set_bmin(2, min.z)
			header.set_bmax(0, max.x)
			header.set_bmax(1, max.y)
			header.set_bmax(2, max.z)
			header.width = layer.width()
			header.height = layer.height()
			header.minx = layer.minx()
			header.maxx = layer.maxx()
			header.miny = layer.miny()
			header.maxy = layer.maxy()
			header.hmin = layer.hmin()
			header.hmax = layer.hmax()
			const status = buildTileCacheLayer(
				compressor,
				header,
				getHeightfieldLayerHeights(layer),
				getHeightfieldLayerAreas(layer),
				getHeightfieldLayerCons(layer),
				tile
			)
			if (statusFailed(status)) break
			tiles.push(tile)
		}
		freeHeightfieldLayerSet(layerSet)
		return tiles
	}
	return { rasterize, destroy }
}

/**
 * Builds a tile cache and its navmesh from a build, as Recast's `generateTileCache` does, but with each triangle of the
 * ground marked with its cell's speed (`NavigationBuild.speeds`) before it is rasterised. What it gives is Recast's own;
 * the caller exports and lets go of it
 */
export function generateGroundTileCache(build: NavigationBuild): { navMesh: NavMesh; tileCache: TileCache; process: TileCacheMeshProcess } {
	const { speeds } = build
	const tileCache = new TileCache()
	const navMesh = new NavMesh()
	const process = groundMeshProcess((x, z) => speedOfBuild(speeds, x, z))
	const cut = tileCutOf(build)
	const { config, bbMin, tileWidth, tileHeight, expectedLayersPerTile } = cut
	let rasterizer: ReturnType<typeof tileRasterizer>
	const fail = (error: string): never => {
		rasterizer?.destroy()
		tileCache.destroy()
		navMesh.destroy()
		throw new Error(`Navmesh generation failed: ${error}`)
	}
	const allocator = new Raw.RecastLinearAllocator(32000)
	const compressor = new Raw.RecastFastLZCompressor()
	if (!tileCache.init(tileCacheParamsOf(cut), allocator, compressor, process)) fail('Failed to initialize tile cache')
	const tileBits = Math.min(Math.floor(dtIlog2(dtNextPow2(tileWidth * tileHeight * expectedLayersPerTile))), 14)
	const navMeshParams = NavMeshParams.create({
		orig: vec3.fromArray(bbMin),
		tileWidth: config.tileSize * config.cs,
		tileHeight: config.tileSize * config.cs,
		maxTiles: 1 << tileBits,
		maxPolys: 1 << (22 - tileBits)
	})
	if (!navMesh.initTiled(navMeshParams)) fail('Failed to initialize tiled navmesh')
	rasterizer = tileRasterizer(build, cut, compressor)
	if (!rasterizer) return fail('Failed to build chunky triangle mesh')
	for (let y = 0; y < tileHeight; ++y) {
		for (let x = 0; x < tileWidth; ++x) for (const tile of rasterizer.rasterize(x, y)) tileCache.addTile(tile)
	}
	for (let y = 0; y < tileHeight; y++) {
		for (let x = 0; x < tileWidth; x++)
			if (statusFailed(tileCache.buildNavMeshTilesAt(x, y, navMesh))) fail(`Failed to build nav mesh tiles at ${x}, ${y}`)
	}
	rasterizer.destroy()
	return { navMesh, tileCache, process }
}

/** A tile of the grid by its column and row: `tx * 65536 + ty` */
export const tileKey = (tx: number, ty: number): number => tx * 65536 + ty

/**
 * Some tiles of a build made again (`RecastNavigation.reshape`): each tile's compressed layers, made as
 * `generateGroundTileCache` makes them, from the triangles that reach it. Also the bounds of the whole build, for the
 * caller to know the tiles are cut on the grid it has (a build of other bounds is cut on another). `speedOf` is the speed
 * of the ground at a point where the build has no speeds of its own (a part of the ground, `RecastNavigation.groundChanged`).
 * Undefined where they could not be made
 */
export function groundTileLayers(
	build: NavigationBuild,
	tiles: readonly number[],
	cut: TileCut = tileCutOf(build),
	speedOf?: (x: number, z: number) => number
): Map<number, Uint8Array[]> | undefined {
	const { config, bbMin, tileWidth, tileHeight } = cut
	const tcs = config.tileSize * config.cs
	const border = config.borderSize * config.cs
	// each tile wanted, the triangles that reach it with its border, in the build's order
	const own = new Map<number, number[]>(tiles.map((key) => [key, []]))
	const { positions, indices } = build
	for (let t = 0; t < indices.length; t += 3) {
		let x0 = Infinity
		let x1 = -Infinity
		let z0 = Infinity
		let z1 = -Infinity
		for (let k = 0; k < 3; k++) {
			const v = indices[t + k] * 3
			x0 = Math.min(x0, positions[v])
			x1 = Math.max(x1, positions[v])
			z0 = Math.min(z0, positions[v + 2])
			z1 = Math.max(z1, positions[v + 2])
		}
		const tx0 = Math.max(0, Math.floor((x0 - border - bbMin[0]) / tcs))
		const tx1 = Math.min(tileWidth - 1, Math.floor((x1 + border - bbMin[0]) / tcs))
		const ty0 = Math.max(0, Math.floor((z0 - border - bbMin[2]) / tcs))
		const ty1 = Math.min(tileHeight - 1, Math.floor((z1 + border - bbMin[2]) / tcs))
		for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) own.get(tileKey(tx, ty))?.push(indices[t], indices[t + 1], indices[t + 2])
	}
	const made = new Map<number, Uint8Array[]>()
	const compressor = new Raw.RecastFastLZCompressor()
	const rasterizer = speedOf ? tileRasterizer(build, cut, compressor, false, speedOf) : tileRasterizer(build, cut, compressor, false)
	if (!rasterizer) {
		Raw.destroy(compressor)
		return undefined
	}
	try {
		for (const key of tiles) {
			const layers = rasterizer.rasterize(Math.floor(key / 65536), key % 65536, Uint32Array.from(own.get(key)!))
			made.set(
				key,
				layers.map((layer) => {
					const bytes = layer.toTypedArray().slice()
					// made by Recast (dtBuildTileCacheLayer), in no tile cache: let go of here
					layer.destroy()
					return bytes
				})
			)
		}
	} finally {
		rasterizer.destroy()
		Raw.destroy(compressor)
	}
	return made
}

/**
 * The grid a build is cut on: its bounds and its tiles across and down. A build of the same grid as another's is cut
 * into the same tiles, so a tile of one may be made again alone from the other (`groundTileLayers`)
 */
export function tileGridOf(build: NavigationBuild): {
	bbMin: readonly number[]
	bbMax: readonly number[]
	tileWidth: number
	tileHeight: number
	/** A tile's side, in ground units */
	tileSize: number
	/** How far round a tile the ground it is made of reaches, in ground units */
	border: number
	/** The whole of how it is cut, for `groundTileLayers` and `emptyTileCache` not to work it out again */
	cut: TileCut
} {
	const cut = tileCutOf(build)
	const { bbMin, bbMax, tileWidth, tileHeight, config } = cut
	return { bbMin, bbMax, tileWidth, tileHeight, tileSize: config.tileSize * config.cs, border: config.borderSize * config.cs, cut }
}

/**
 * A tile cache of the grid a build is cut on (`tileGridOf`), empty, with room for `room`'s tiles and obstacles: what
 * a column of tiles made again alone is made into the navmesh's tiles through (`RecastNavigation.groundChanged`,
 * `reshape`), as the whole's tile cache would make them. It works in the allocator and compressor given (the whole's:
 * a tile is made in one call, and each starts the allocator over), which it does not take. Undefined where Recast
 * would not make it
 */
export function columnTileCache(
	cut: TileCut,
	process: TileCacheMeshProcess,
	room: { tiles: number; obstacles: number },
	allocator: InstanceType<typeof Raw.RecastLinearAllocator>,
	compressor: InstanceType<typeof Raw.RecastFastLZCompressor>
): TileCache | undefined {
	const tileCache = new TileCache()
	const params = tileCacheParamsOf(cut, room)
	const made = tileCache.init(params, allocator, compressor, process)
	// Detour copies them in: let go of here, as a column may be made many times a game
	Raw.destroy(params.raw)
	if (made) return tileCache
	tileCache.destroy()
	return undefined
}

/**
 * Puts a compressed layer (`groundTileLayers`) in a tile cache, which does not take it: its copy is given back, to be let
 * go of (`destroy`) once the tile cache is. Undefined where the tile cache would not take it
 */
export function addTileLayer(tileCache: TileCache, bytes: Uint8Array): InstanceType<typeof TileCacheData> | undefined {
	const data = new TileCacheData()
	data.copy(bytes)
	if (!statusFailed(tileCache.addTile(data, 0).status)) return data
	data.destroy()
	return undefined
}

/**
 * Which layer of its column a compressed layer (`groundTileLayers`) is: the navmesh's tile made of it is at that layer.
 * Its header (Detour's `dtTileCacheLayerHeader`) leads it uncompressed: magic, version, tx, ty, then the layer, each an int
 */
export const layerOf = (bytes: Uint8Array): number => new DataView(bytes.buffer, bytes.byteOffset, 20).getInt32(16, true)
