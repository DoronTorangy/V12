"""
The clips for cutscenes (`acts/`: talking, grief, what two do together, work, war, the dead, the small ones): for every one of the folk on legs of
their own, a file of clips alone beside the model, baked on that one's own rig, since hands and feet must land where they are said to, whatever the
size:

  blender --background --factory-startup --python packages/folk/art/acting.py -- [tidesworn … | heroes | town | brinehold | all | stale] [dead] [whole] [gather]

- `folk/<id>.acting.glb`: for films. Heroes, townsfolk, the lords of the Dreadmarrow and who has a name in the films (`NAMED`) have every clip; soldiers have what soldiers do in films
  (`SOLDIERS`), since each has a file. `whole`: every clip for whoever is made now. A film switches it on by `acting('<id>')` of `folk/view` (`ModelDef.clipsFile`).
- `folk/<id>.dead.glb`: those of who has risen from the dead (`acts/dead.py`) alone, small, for play. (`dead`: only these are made.)

The files are gzipped (the client unpacks them). The models are not made again for it, and they know nothing of it: clips are laid by the names of
the joints, so colours, plates and faces may change. Joints that are new, gone or elsewhere (a cape cut anew, a broader shoulder) need the clips made
again. `stale` makes them for just those whose model, as it was last built, has other joints than their clips.
Seconds, marks, strides and pairs go to `src/acting.json` (`gather`: from the files that are there). For who makes films: `ACTING.md`.
"""
import glob
import gzip
import importlib
import json
import math
import os
import struct
import sys
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True

import numpy as np
from mathutils import Quaternion, Vector

import dress
import riders
import townsfolk
from acts import dead, grief, pairs, small, talk, war, work
from acts.pairs import PAIRS
from acts.player import FREE, Person, Player, join, unsnapped
from model import gl
from motion import smooth

OUT = os.path.join(HERE, '..', 'public', 'models', 'folk')
TOLD = os.path.join(HERE, '..', 'src', 'acting.json')
RACES = ('brinehold', 'coldforge', 'windhollow', 'mothveil', 'dreadmarrow')
# what is played with empty hands, and what with what they hold
EMPTY = (talk, grief, pairs, work, war, small)
ARMED = (talk, pairs, war)
WITH_WEAPON = ('Talk_', 'Execute', 'Guard_', 'Look_Round', 'Battle_Cry', 'Charge_Start', 'Wounded_Stagger', 'Wounded_Stand', 'Tired_Walk')


HEROES = ('tidesworn', 'krakenbride', 'whalebane', 'cinderhart', 'glazemother', 'fusewick', 'stormshepherd', 'skyquiver', 'herdfather', 'palewing', 'silkreaver', 'duskregent')
LORDS = ('skarneth', 'aldrec', 'marrowhand', 'bonewright')
# soldiers with a name and a part in the films: they have every clip too
NAMED = ('kell',)
# what those have who are neither: they stand guard, are pushed about, flee, fall, are carried off, and sit at fires
SOLDIERS = set('''Talk_Point Talk_OpenHand Talk_ShakeHead Talk_Nod Talk_LookDown Talk_LookAway Talk_Stop Talk_Shrug Execute Guard_Shaking Guard_GivesWay Look_Round Battle_Cry Charge_Start Wounded_Stagger
Wounded_Stand Tired_Walk Free_Idle Kneel_Down Kneel_Idle Kneel_Up OneKnee_Down OneKnee_Idle OneKnee_Up Beg Stand_Over Cower_Down Cower_Idle Cower_Up Lie_Idle Lie_Dead Shove Shoved Shoved_Down Fallen_Idle Fallen_Up Helped_Up
Help_Up Moved_Aside Grabbed Grabbed_Hold Grabbed_LetGo Drag_Body Dragged Bound_Kneel Executed Hold_Back Held_Back Hold_Dying Dying_Held Dying_Dies Dead_Held Laid_Down Eyes_Closed Carried_Shoulder Carried_Shoulder_Walk
Carry_Shoulder Carry_Shoulder_Walk Carried_Arms Carried_Arms_Walk Take_Over Hand_Over Pull_Out Pulled_Out Wounded_Crawl Startled Sit_Down Sit_Fire Sit_Eat Sit_Up Pick_Up Holds_Small Set_Down Grab_Collar Grab_Hold Grab_LetGo Collapse Collapsed Collapsed_Up Turned_Body Wave Chained_Stand Chained_Walk Push_Door Cut_Rope Dig_Spade Shiver
Run_Scared'''.split())


def empty(name):
	"""Whether a clip is made for empty hands (`hold: []`)"""
	return name == 'Executed' or not (name.startswith(WITH_WEAPON) or name.endswith('_Dead') or 'Dead_' in name)


def people():
	"""id → (race, how he is made)"""
	found = {}
	for race in RACES:
		if not os.path.exists(os.path.join(HERE, race + '.py')): continue
		for name, make in importlib.import_module(race).people.items(): found[name] = (race, make)
	for name, make in riders.people.items(): found[name] = ('windhollow', make)
	for name, (race, make) in townsfolk.people.items(): found[name] = ('town', make)
	return found


class Cast:
	"""One of the folk, made dry (the rig and how they stand, nothing drawn), and the clips there are for them"""
	def __init__(self, name, make):
		self.name = name
		dress.STATE['dry'] = True
		self.model = make()
		self.holds = [at for _, at in self.model.held if at.startswith('handslot')]
		# (who rides sits on the horse's joints)
		self.legs = hasattr(self.model.rig, 'leg') and not hasattr(self.model.rig, 'steed')
		if not self.legs: return
		actor = self.model.actor
		own = self.model.clips
		self.free = Person(Player(actor, FREE), self.holds, True, own)
		self.armed = Person(Player(actor, actor.base), self.holds, False, own) if self.holds else self.free
		if self.free.player.beast: self.free.player.base.update(actor.base, grip=(0,))

	def dead(self): return [(clip, self.armed.player) for clip in dead.clips(self.armed)]

	def clips(self):
		"""(clip, who plays it) of all"""
		made = []
		if self.holds:
			for part in ARMED: made += [(clip, self.armed.player) for clip in getattr(part, 'armed', part.clips)(self.armed)]
		for part in EMPTY: made += [(clip, self.free.player) for clip in part.clips(self.free)]
		return made + self.dead()


def cast(name): return Cast(name, people()[name][1])


# ================================================================ into a file
def few(turns, off):
	"""Which frames are needed: between two of them a straight line is never further off than `off` (in half radians)"""
	keep, open_ = {0, len(turns) - 1}, [(0, len(turns) - 1)]
	while open_:
		a, b = open_.pop()
		if b - a < 2: continue
		t = (np.arange(a + 1, b) - a)[:, None] / (b - a)
		line = turns[a] * (1 - t) + turns[b] * t
		line /= np.maximum(np.linalg.norm(line, axis=1, keepdims=True), 1e-9) if turns.shape[1] == 4 else 1
		far = np.linalg.norm(turns[a + 1:b] - line, axis=1)
		worst = int(far.argmax())
		if far[worst] <= off: continue
		middle = a + 1 + worst
		keep.add(middle)
		open_ += [(a, middle), (middle, b)]
	return sorted(keep)


class File:
	"""A GLB of nodes and clips, nothing else: what is said twice is written once"""
	def __init__(self, rig):
		self.rig, self.names = rig, rig.names
		self.accessors, self.known, self.blob, self.moves = [], {}, bytearray(), []

	def put(self, values, kind, component, normalized=False, span=False):
		raw = values.tobytes()
		key = (raw, kind, component)
		if key in self.known: return self.known[key]
		said = dict(bufferView=0, byteOffset=len(self.blob), componentType=component, count=len(values), type=kind)
		if normalized: said['normalized'] = True
		if span: said.update(min=[float(values.min())], max=[float(values.max())])
		self.blob += raw + b'\0' * (-len(raw) % 4)
		self.accessors.append(said)
		self.known[key] = len(self.accessors) - 1
		return self.known[key]

	def clip(self, clip):
		channels, samplers = [], []
		def track(joint, path, values, off):
			still = bool((np.abs(values - values[0]).max(0) < 1e-5).all())
			at = [0] if still else few(values, off)
			times = np.array([0, clip.long] if still else [i / clip.fps for i in at], '<f4')
			kept = values[[0, 0]] if still else values[at]
			written = np.round(kept * 32767).astype('<i2') if path == 'rotation' else kept.astype('<f4').round(4)
			output = self.put(written, 'VEC4', 5122, True) if path == 'rotation' else self.put(written, 'VEC3', 5126)
			samplers.append(dict(input=self.put(times, 'SCALAR', 5126, span=True), output=output))
			channels.append(dict(sampler=len(samplers) - 1, target=dict(node=self.names.index(joint), path=path)))
		def turned(turns):
			said, last = [], None
			for turn in turns:
				turn = turn.normalized()
				if last and turn.dot(last) < 0: turn = -turn
				said.append(gl(turn))
				last = turn
			return np.array(said, 'f8')
		swinging = {joint for chain in self.rig.chains for joint in chain['joints']}
		for joint in self.names:
			if joint == 'root' or joint.startswith(('handslot', 'backslot', 'hipslot', 'slot')): continue
			track(joint, 'rotation', turned([local[joint] for local, _ in clip.frames]), .010 if joint in swinging else .0024)
		track('hips', 'translation', np.array([(p.x, p.z, -p.y) for _, p in clip.frames], 'f8'), .0018)
		for joint, said in clip.loose.items():
			track(joint, 'rotation', turned([turn for turn, _ in said]), .003)
			track(joint, 'translation', np.array([(p.x, p.z, -p.y) for _, p in said], 'f8'), .003)
		told = dict(seconds=round(clip.long, 3), loop=clip.loop)
		if clip.speed: told['stride'] = round(clip.speed, 3)
		if getattr(clip, 'about', None): told.update(about=clip.about, part=clip.part)
		if clip.marks: told['marks'] = [[what, round(at, 2)] for what, at in clip.marks]
		self.moves.append(dict(name=clip.name, channels=channels, samplers=samplers, extras=told))

	def write(self, path):
		rig, names = self.rig, self.names
		nodes = []
		for name in names:
			parent, at = rig.joints[name]
			local = at - (rig[parent] if parent else Vector())
			node = dict(name=name, translation=[round(local.x, 5), round(local.z, 5), round(-local.y, 5)])
			if name in rig.turns: node['rotation'] = [round(v, 6) for v in gl(rig.turns[name])]
			children = [names.index(other) for other in names if rig.joints[other][0] == name]
			if children: node['children'] = children
			nodes.append(node)
		file = dict(asset=dict(version='2.0', generator='folk/art/acting'), scene=0, scenes=[dict(nodes=[names.index('root')])], nodes=nodes, animations=self.moves, accessors=self.accessors,
			bufferViews=[dict(buffer=0, byteOffset=0, byteLength=len(self.blob))], buffers=[dict(byteLength=len(self.blob))])
		said = json.dumps(file, separators=(',', ':')).encode()
		said += b' ' * (-len(said) % 4)
		whole = struct.pack('<4sII', b'glTF', 2, 12 + 8 + len(said) + 8 + len(self.blob)) + struct.pack('<I4s', len(said), b'JSON') + said + struct.pack('<I4s', len(self.blob), b'BIN\0') + bytes(self.blob)
		# (whole or not at all: others read it while it is made)
		packed = gzip.compress(whole, 9, mtime=0)
		with open(path + '.new', 'wb') as out: out.write(packed)
		os.replace(path + '.new', path)
		return len(packed)


def read(path):
	"""A GLB: what it says, and its bytes"""
	with open(path, 'rb') as file: raw = file.read()
	if raw[:2] == b'\x1f\x8b': raw = gzip.decompress(raw)
	long = struct.unpack('<I', raw[12:16])[0]
	return json.loads(raw[20:20 + long]), raw[20 + long + 8:]


def dropped(name, rig):
	"""Where what he held lies when his own `Death_A` is over, as the model's file has it: slot → (turn, place) in the hand's own terms"""
	path = os.path.join(OUT, name + '.glb')
	if not os.path.exists(path): return {}
	file, raw = read(path)
	found = {}
	for clip in file.get('animations', []):
		if clip['name'] != 'Death_A': continue
		for channel in clip['channels']:
			joint, what = file['nodes'][channel['target']['node']]['name'], channel['target']['path']
			if not joint.startswith('handslot'): continue
			said = file['accessors'][clip['samplers'][channel['sampler']]['output']]
			kind, wide = ('<i2', 4) if what == 'rotation' else ('<f4', 3)
			view = file['bufferViews'][said['bufferView']]
			at = view.get('byteOffset', 0) + said.get('byteOffset', 0) + (said['count'] - 1) * np.dtype(kind).itemsize * wide
			x, y, z, *w = np.frombuffer(raw, kind, wide, at).astype(float)
			found.setdefault(joint, {})[what] = Quaternion((w[0], x, -z, y)).normalized() if w else Vector((x, -z, y))
	return {slot: (said['rotation'], said['translation']) for slot, said in found.items() if len(said) == 2}


def taken_up(clip, person, lies):
	"""What he had dropped stays where it lies until it is taken (`clip.takes`), and comes into the hand"""
	rig = person.player.rig
	death = person.death
	world, place = person.player.actor.pose({**person.base, **death.fn(death.long)})
	begins, ends = clip.takes
	for slot, (turn, at) in lies.items():
		hand = 'hand' + slot[-2:]
		there_turn, there = world[hand] @ turn, place[hand] + world[hand] @ at
		rest_turn, rest = rig.turns.get(slot, Quaternion()), rig[slot] - rig[hand]
		said = []
		for i in range(len(clip.frames)):
			now, spot = person.player.pose(clip.fn(min(i / clip.fps, clip.long)))
			back = now[hand].inverted()
			much = smooth((i / clip.fps - begins) / (ends - begins))
			lying, away = back @ there_turn, back @ (there - spot[hand])
			if lying.dot(rest_turn) < 0: lying = -lying
			said.append((lying.slerp(rest_turn, much), away.lerp(rest, much)))
		clip.loose[slot] = said


def make(name, only_dead=False, whole=False):
	person = Cast(name, people()[name][1])
	# (a wagon, a kraken's arm, a bird: nothing here is for them)
	if not person.legs: return print('no legs', name)
	lies = dropped(name, person.model.rig) if person.holds else {}
	sizes = []
	def file(clips, path):
		for clip, player in clips:
			unsnapped(clip.bake(player))
			if hasattr(clip, 'takes'): taken_up(clip, person.armed, lies)
		join([clip for clip, _ in clips], person.model.rig.chains)
		made = File(person.model.rig)
		for clip, _ in clips: made.clip(clip)
		sizes.append(made.write(os.path.join(OUT, name + path)))
	file(person.dead(), '.dead.glb')
	if not only_dead:
		clips = person.clips()
		names = [clip.name for clip, _ in clips]
		assert len(set(names)) == len(names), sorted(name for name in names if names.count(name) > 1)
		if not (whole or name in HEROES or name in LORDS + NAMED or name in townsfolk.people): clips = [(clip, player) for clip, player in clips if clip.name in SOLDIERS or 'Dead' in clip.name]
		file(clips, '.acting.glb')
	print('acting', name, 'KB', [round(size / 1024) for size in sizes], flush=True)


def fits(name):
	"""Whether the files of clips are of the model as it is built now: the same joints in the same places, to 4 mm"""
	def joints(path):
		file, _ = read(os.path.join(OUT, path))
		only = {i for skin in file['skins'] for i in skin['joints']} if 'skins' in file else range(len(file['nodes']))
		return {file['nodes'][i]['name']: np.array(file['nodes'][i].get('translation', (0, 0, 0))) for i in only}
	model = joints(name + '.glb')
	for path in ('.acting.glb', '.dead.glb'):
		if not os.path.exists(os.path.join(OUT, name + path)): return False
		clips = joints(name + path)
		if any(joint not in clips or np.abs(clips[joint] - at).max() > .004 for joint, at in model.items()): return False
	return True


def older(name):
	"""Whether the model was built before its clips were made"""
	clips = os.path.join(OUT, name + '.acting.glb')
	return os.path.exists(clips) and os.path.getmtime(os.path.join(OUT, name + '.glb')) < os.path.getmtime(clips)


# ================================================================ what is told of them
def gather():
	"""`src/acting.json`: what every clip is (as the first who has it plays it), the strides of each, and how they are built"""
	clips, strides, bodies, about, who = {}, {}, {}, {}, {}
	paths = sorted(glob.glob(os.path.join(OUT, '*.acting.glb')))
	for path in paths:
		name = os.path.basename(path)[:-len('.acting.glb')]
		file, _ = read(path)
		at = {node['name']: node for node in file['nodes']}
		def high(joint):
			parent = next((node for node in file['nodes'] if file['nodes'].index(at[joint]) in node.get('children', [])), None)
			return at[joint]['translation'][1] + (high(parent['name']) if parent else 0)
		bodies[name] = dict(hip=round(high('hips'), 3), shoulder=round(high('upperarm.l'), 3))
		for clip in file['animations']:
			told = dict(clip['extras'])
			who.setdefault(clip['name'], []).append(name)
			if 'stride' in told: strides.setdefault(name, {})[clip['name']] = told.pop('stride')
			if clip['name'] not in clips:
				about[clip['name']] = (told.pop('part', ''), told.pop('about', ''))
				if empty(clip['name']): told['empty'] = True
				if clip['name'] in PAIRS: told['pair'] = PAIRS[clip['name']]
				clips[clip['name']] = told
	with open(TOLD, 'w') as out: json.dump(dict(clips=clips, bodies=bodies, strides=strides), out, indent='\t')
	write_list(clips, about, strides, who, len(paths))
	print('gathered', len(clips), 'clips of', len(paths))


# the parts of the list: the file they are made in, and how their names begin
PARTS = {'Talking, with what they hold': ('talk', 'Talk_'), 'Talking, with empty hands': ('talk', 'Free_'), 'Grief, surrender, fear': ('grief', ''), 'Two together': ('pairs', ''), 'Work': ('work', ''), 'War': ('war', ''),
	'The small ones, and hands held': ('small', ''), 'The dead': ('dead', '')}
LINE = '<!-- what follows is written by `acting.py -- gather` -->'


def write_list(clips, about, strides, who, many):
	"""The tables of `ACTING.md`: what stands over the line stays"""
	path = os.path.join(HERE, 'ACTING.md')
	with open(path) as file: head = file.read().split(LINE)[0]
	halves = {told['pair']['other']: name for name, told in clips.items() if 'pair' in told}
	rows = {}
	for name, told in clips.items():
		made_in, what = about[name]
		part = next((title for title, (module, start) in PARTS.items() if module == made_in and name.startswith(start)), 'The dead')
		stands = ''
		if 'pair' in told:
			pair = told['pair']
			aside = f", {abs(pair['left'])} m to the {'left' if pair['left'] > 0 else 'right'}" if pair['left'] else ''
			faces = {180: 'face to face', 0: 'the same way'}.get(pair['turn'], f"turned {abs(pair['turn'])}° to the {'left' if pair['turn'] > 0 else 'right'}")
			stands = f"`{pair['other']}`: {pair['forward']} m ahead{aside}, {faces}" + (', lifted' if 'lift' in pair else '')
		elif name in halves: stands = f'with `{halves[name]}`'
		marks = ', '.join(f'{what} {at}' for what, at in told.get('marks', []))
		seconds = f"{told['seconds']:g}" + (' loop' if told['loop'] else '')
		paces = [pace[name] for pace in strides.values() if name in pace]
		if paces: seconds += f' ({min(map(abs, paces)):.1f} to {max(map(abs, paces)):.1f} m/s)'
		few_ = '*' if name in SOLDIERS or 'Dead' in name else '' if len(who[name]) > 9 else ' (' + ', '.join(who[name]) + ')'
		rows.setdefault(part, []).append(f"| `{name}`{few_} | {seconds} | {marks} | {stands} | {what} |")
	said = head + LINE + '\n'
	for title in PARTS:
		said += f'\n## {title}\n\n| Clip | Seconds | Marks | The other | What |\n| --- | --- | --- | --- | --- |\n' + '\n'.join(rows.get(title, [])) + '\n'
	with open(path, 'w') as file: file.write(said)


def main(said):
	all_ = people()
	wanted = [name for name, (race, _) in all_.items() if name in said or race in said or 'all' in said or (name in HEROES and 'heroes' in said)]
	if 'stale' in said:
		# (who has no model yet has none to fit; a model older than its clips is built first: they are made from what the code says now)
		off = [name for name in all_ if name not in wanted and os.path.exists(os.path.join(OUT, name + '.glb')) and not fits(name)]
		waits = [name for name in off if older(name)]
		wanted += [name for name in off if name not in waits]
		print('stale:', *wanted, flush=True)
		if waits: print('their models are older than their clips, and have other joints. Build these first:', *waits, flush=True)
	# (who is named is made in the order they are named in)
	wanted.sort(key=lambda name: said.index(name) if name in said else len(said))
	failed = []
	for name in wanted:
		try: make(name, 'dead' in said, 'whole' in said)
		except Exception:
			traceback.print_exc()
			failed.append(name)
	if failed: print('NOT MADE', *failed)
	if 'gather' in said: gather()


if __name__ == '__main__': main(sys.argv[sys.argv.index('--') + 1:])
