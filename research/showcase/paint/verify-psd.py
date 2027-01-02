"""Independent, read-only compatibility test. Requires Pillow. No assets produced."""
import json
from pathlib import Path

from PIL import Image

kit = Path(__file__).resolve().parents[3] / "local" / "showcase" / "paint"
layers = json.loads((kit / "manifest.json").read_text(encoding="utf-8"))["layers"]
with Image.open(kit / "Stock-Heads.psd") as doc:
    assert doc.format == "PSD" and doc.mode == "RGBA" and doc.size == (1024, 1024)
    assert doc.n_frames == len(layers) == 15
    assert [layer[0] for layer in doc.layers] == [r["name"] for r in layers]
    with Image.open(kit / "UV-guide.png") as merged:
        assert doc.tobytes() == merged.tobytes()
    # Pillow starts on the composite. Revisit the first individual layer last.
    for i in [*range(2, 16), 1]:
        doc.seek(i)
        doc.load()
        if i == 1:
            assert doc.getextrema() == ((25, 25), (38, 38), (53, 53), (255, 255))
        elif 6 <= i <= 9:
            assert doc.getchannel("A").getextrema() == (0, 0)
        else:
            if i <= 5:
                name = f"Select-0{i-1}"
            elif i <= 13:
                name = f"Wire-LOD{14-i}"
            else:
                name = "Seams" if i == 14 else "Protect-eyes"
            with Image.open(kit / (name + ".png")) as expected:
                assert doc.tobytes() == expected.tobytes(), name
print("Pillow decoded the merged PSD and all 15 individual layers, with exact guide and mask matches.")
