"""제목 글자. raw/의 원본 그림을 그대로 쓰고, 둘레의 흰 여백만 고른 두께로 다시 두른다.

    python3 art/titles.py        (numpy, scipy, Pillow와 macOS의 sips가 있어야 한다)

글자는 본문 글꼴처럼 매끈하게, 그림은 픽셀로 둔다. 그래서 제목은 팔레트 검사를 받지 않는다.
결과는 art/titles/에 두고 build.mjs가 public/text/로 옮긴다. 원본이 바뀌었을 때만 다시 돌린다.
"""
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

ART = Path(__file__).parent
RAW = ART.parent / "raw"
# 게임 그림 한 칸이 제목 그림에서는 이만큼이다. 화면에서 이 배율로 줄여 보여 준다.
DOT = 6
RIM = 2.4 * DOT
# 이름, 원본, 글자 살의 폭(칸)
TITLES = [
    ("logo", "logo.svg", 187), ("start", "home v2/start.svg", 158), ("setting", "home v2/setting.svg", 77),
    ("credits-button-text", "credits-button-text.png", 94),
    ("mode-select-title", "mode-select-title.png", 160), ("stage-select-title", "stage-select-title.png", 252),
    ("business-start-title", "text/business-start-title.png", 183), ("business-end-title", "text/business-end-title.png", 181),
    ("closing-soon-title", "text/closing-soon-title.png", 221), ("game-over-title", "text/game-over-title.png", 160),
]


def load(path):
    if path.suffix != ".svg":
        return Image.open(path).convert("RGBA")
    with tempfile.NamedTemporaryFile(suffix=".png") as png:
        subprocess.run(["sips", "-s", "format", "png", path, "--out", png.name], check=True, capture_output=True)
        return Image.open(png.name).convert("RGBA")


def biggest(mask, least):
    label, count = ndimage.label(mask)
    size = ndimage.sum(mask, label, range(count + 1))
    return np.isin(label, np.flatnonzero(size >= least))


def rimmed(image, unit, rim):
    """어두운 테두리 안쪽은 원본 그대로 두고, 그 밖에 흰 여백을 rim만큼 두른다. unit은 한 칸의 길이다."""
    a = np.pad(np.array(image).astype(float), ((int(6 * unit),) * 2, (int(6 * unit),) * 2, (0, 0)))
    dark = (a[..., 3] > 128) & (a[..., :3].max(-1) < 115)
    inside = ndimage.binary_fill_holes(biggest(dark, 4000))
    away = ndimage.distance_transform_edt
    # 낱말 사이 좁은 틈을 메우고, 여백이 만나는 뾰족한 골을 둥글린다.
    wide = away(~inside) <= rim + 3 * unit
    white = away(wide) - 3 * unit
    # 테두리 가장자리의 반투명한 점은 흰 여백 위에 얹힌다.
    keep = np.clip(1.5 - away(~inside), 0, 1)[..., None]
    rgb = a[..., :3] * keep + 255 * (1 - keep)
    out = np.dstack([rgb, np.clip(white + 0.5, 0, 1) * 255]).round().astype(np.uint8)
    made = Image.fromarray(out)
    return made.crop(made.getbbox())


def flesh_width(image):
    a = np.array(image).astype(int)
    colour = biggest((a[..., 3] > 128) & (a[..., :3].max(-1) - a[..., :3].min(-1) > 60) & (a[..., :3].max(-1) > 115), 600)
    across = np.flatnonzero(colour.any(0))
    return across[-1] - across[0] + 1


def shrink(image, by):
    size = (round(image.width / by), round(image.height / by))
    # 투명한 곳의 색이 가장자리에 묻지 않게 premultiply해서 줄인다.
    return image.convert("RGBa").resize(size, Image.LANCZOS).convert("RGBA")


def zero():
    """튜토리얼 간판의 0. 원본이 없어 다른 숫자와 같은 살·그늘·빛으로 그린다."""
    y, x = np.mgrid[0:1024, 0:1024]
    r = lambda cx, cy, rx, ry: np.hypot((x - cx) / rx, (y - cy) / ry)
    a = np.zeros((1024, 1024, 4), np.uint8)
    a[r(512, 512, 330, 410) <= 1] = (58, 6, 54, 255)
    ring = (r(512, 512, 262, 342) <= 1) & (r(512, 512, 84, 160) > 1)
    a[ring] = (255, 138, 0, 255)
    a[ring & (r(506, 500, 254, 330) <= 1) & (r(518, 524, 90, 168) > 1)] = (255, 168, 0, 255)
    angle = np.degrees(np.arctan2(y - 512, x - 512))
    shine = (np.abs(np.hypot((x - 512) / 205, (y - 512) / 285) - 1) < 0.075)
    a[shine & (angle > -165) & (angle < -112)] = (255, 222, 158, 255)
    a[np.hypot(x - 316, y - 494) < 17] = (255, 222, 158, 255)
    return Image.fromarray(a)


def main():
    (ART / "titles").mkdir(exist_ok=True)
    for name, source, wide in TITLES:
        image = load(RAW / source)
        by = flesh_width(image) / (wide * DOT)
        shrink(rimmed(image, by * DOT, RIM * by), by).save(ART / f"titles/{name}.png", optimize=True)
    # 간판 숫자는 서로 바꿔 끼우므로 높이가 같다.
    for number in range(4):
        image = zero() if number == 0 else load(RAW / f"stage-number-{number}.png")
        made = rimmed(image, 40, 60)
        shrink(made, made.height / (27 * DOT)).save(ART / f"titles/stage-number-{number}.png", optimize=True)


main()
