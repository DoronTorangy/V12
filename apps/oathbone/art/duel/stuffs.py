"""What bones and iron look like before the mud: the nodes of a colour by the place"""


def bone(n, at, seed):
	"""Old bone, stained as tea does it, with cracks and pores"""
	broad, fine = n.noise(at, 11, seed=seed + 1), n.noise(at, 60, 5, seed=seed + 2)
	colour = n.mix(n.ease(broad, 0.36, 0.66), (0.33, 0.25, 0.15), (0.62, 0.55, 0.42))
	colour = n.mix(n.sum('MULTIPLY', n.ease(fine, 0.52, 0.7), 0.55), colour, (0.16, 0.10, 0.055))
	where = n.add('ShaderNodeVectorMath', {0: at, 1: n.add('ShaderNodeTexNoise', {'Vector': at, 'Scale': 26.0}).outputs[1]}, operation='MULTIPLY_ADD')
	where.inputs[2].default_value = (seed, seed, seed)
	n.put(where.inputs[1], (1.0, 1.0, 1.0))
	bent = n.add('ShaderNodeVectorMath', {0: where.outputs[0], 1: n.add('ShaderNodeVectorMath', {0: n.add('ShaderNodeTexNoise', {'Vector': at, 'Scale': 30.0}).outputs[1], 3: 0.03}, operation='SCALE').outputs[0]}, operation='ADD').outputs[0]
	cracks = n.add('ShaderNodeTexVoronoi', {'Vector': bent, 'Scale': 14.0}, feature='DISTANCE_TO_EDGE').outputs['Distance']
	some = n.ease(n.noise(at, 8, seed=seed + 9), 0.50, 0.60)
	return n.mix(n.sum('MULTIPLY', n.ease(cracks, 0.035, 0.0), some), colour, (0.035, 0.022, 0.015))


def iron(n, at, seed):
	"""Dark iron that has rusted for a while"""
	broad, fine = n.noise(at, 9, seed=seed + 1), n.noise(at, 55, 5, seed=seed + 2)
	colour = n.mix(n.ease(fine, 0.4, 0.66), (0.055, 0.058, 0.066), (0.15, 0.155, 0.17))
	return n.mix(n.sum('MULTIPLY', n.ease(broad, 0.48, 0.62), n.ease(fine, 0.3, 0.55)), colour, (0.17, 0.062, 0.022))


def leather(n, at, seed):
	return n.mix(n.ease(n.noise(at, 24, 5, seed=seed), 0.35, 0.65), (0.05, 0.03, 0.02), (0.13, 0.08, 0.05))


def tooth(n, at, seed):
	return n.mix(n.ease(n.noise(at, 40, seed=seed), 0.35, 0.65), (0.42, 0.32, 0.17), (0.66, 0.58, 0.42))
