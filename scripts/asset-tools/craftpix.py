"""Import the OGA edition of Craftpix dungeon props independently of legacy packs."""
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'game-assets-raw/craftpix/objects.zip'
DIGEST = 'cab84966d4a16704c6d07aa7aa80aeb49c647eaf200262abe45e4b78dc509e57'
SHEET = 'PNG/Other_objects.png'


def add_props(out, entries):
    dest = Path(out) / 'props/craftpix_dungeon.png'
    key = 'assets/props/' + dest.name
    source = 'craftpix/objects.zip/' + SHEET
    if any(e['file'] == key and e['source'] != source for e in entries):
        raise ValueError('Prop sheet output already belongs to another pack')
    if SOURCE.exists():
        if sha256(SOURCE.read_bytes()).hexdigest() != DIGEST:
            raise ValueError('Only the reviewed OGA edition is supported')
        with ZipFile(SOURCE) as archive:
            data = archive.read(SHEET)
    else:
        data = dest.read_bytes()
    if sha256(data).hexdigest() != 'cc85ba73c3ba90969de3d3c63ef1746eb704bd056d7e15111f64f96a3c0f8f47':
        raise ValueError('Unexpected Craftpix sheet')
    dest.parent.mkdir(exist_ok=True, parents=True)
    dest.write_bytes(data)
    entries[:] = [e for e in entries if e['file'] != key]
    entries.append(dict(file=key, source=source, width=352, height=112,
                        sha256_16=sha256(data).hexdigest()[:16], kind='prop',
                        license='CraftPix.net 2D Game Assets - OGA-BY 3.0',
                        url='https://opengameart.org/content/pixel-art-objects-for-rpg-dungeon-asset-pack'))


if __name__ == '__main__':
    out = ROOT / 'public/assets'
    path = out / 'manifests/asset-manifest.json'
    manifest = json.loads(path.read_text())
    add_props(out, manifest['assets'])
    path.write_text(json.dumps(manifest, indent=1))
