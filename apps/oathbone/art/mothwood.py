"""Makes the moth wood's trees from the shared art's (V12's own, packages/assets, `wilds`): the same shapes, with bark of a
dark plum and crowns of three hues that lie near each other. The strong colours are left to what glows.

A model's colours are numbers in its file, which multiply its pictures: only those are changed.

	python3 art/mothwood.py
"""

import json
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent
SHARED = HERE.parent.parent / "packages/assets/groups/wilds/models/wilds"
FOLDER = HERE / "public/models/moth"

BARK = [0.42, 0.34, 0.4]
CROWNS = {
    # the blue-green of a pond at dusk
    "dusk": [0.28, 0.41, 0.48],
    # slate turning to violet
    "heather": [0.41, 0.33, 0.52],
    # an old rose, the rarest
    "mallow": [0.52, 0.31, 0.44],
}
LEVELS = ["", ".lod1", ".lod2"]


def recolour(source: Path, target: Path, colours: dict[str, list[float]]) -> None:
    data = source.read_bytes()
    length = struct.unpack("<I", data[12:16])[0]
    scene = json.loads(data[20 : 20 + length])
    for material in scene["materials"]:
        if material["name"] in colours:
            material["pbrMetallicRoughness"]["baseColorFactor"] = [*colours[material["name"]], 1]
    text = json.dumps(scene, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    rest = data[20 + length :]
    head = struct.pack("<4sII", b"glTF", 2, 20 + len(text) + len(rest))
    target.write_bytes(head + struct.pack("<I4s", len(text), b"JSON") + text + rest)


FOLDER.mkdir(parents=True, exist_ok=True)
for level in LEVELS:
    for number in range(1, 5):
        for name, crown in CROWNS.items():
            recolour(SHARED / f"oak_{number}{level}.glb", FOLDER / f"oak_{name}_{number}{level}.glb", {"bark": BARK, "leaves": crown})
        recolour(SHARED / f"bare_tree_{number}{level}.glb", FOLDER / f"bare_tree_{number}{level}.glb", {"bark": BARK})
    for number in range(1, 4):
        recolour(SHARED / f"bush_{number}{level}.glb", FOLDER / f"bush_{number}{level}.glb", {"leaves": CROWNS["dusk"]})
