"""Download small copies of the card pictures the card popularity page shows.

Run it after build_popularity.py. It only downloads pictures that are not saved
yet, so later runs are quick. Needs Pillow (a free picture library):

    pip install Pillow
    python pipeline/popularity/fetch_images.py
"""
import io
import json
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from PIL import Image

from build_popularity import OUTPUT, PAGE

IMAGES = PAGE / "images"
LONG_SIDE = 560  # pixels: sharp enough to read a card, small enough for phones
DOWNLOADS_AT_ONCE = 4


def shrink(picture_bytes):
    """Turn a full-size picture into a small WebP (a compact picture format)."""
    image = Image.open(io.BytesIO(picture_bytes)).convert("RGBA")
    image.thumbnail((LONG_SIDE, LONG_SIDE), Image.LANCZOS)
    out = io.BytesIO()
    image.save(out, "WEBP", quality=70)
    return out.getvalue()


def download(url):
    request = urllib.request.Request(url, headers={"User-Agent": "swu-deck-workbench/0.1"})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return response.read()
        except OSError:
            if attempt == 2:
                raise
            time.sleep(3 * (attempt + 1))


def save(name, url):
    try:
        (IMAGES / name).write_bytes(shrink(download(url)))
        return None
    except OSError as error:
        return f"{name}: {error}"


def main():
    data = json.loads(OUTPUT.read_text(encoding="utf-8").removeprefix("window.SWU_DATA=").rstrip().rstrip(";"))
    entries = [*data["cards"], *data["leaders"].values(), *data["bases"].values()]
    wanted = {e["image"]: e["imageUrl"] for e in entries if e["image"]}
    IMAGES.mkdir(parents=True, exist_ok=True)
    missing = [(name, url) for name, url in wanted.items() if not (IMAGES / name).exists()]
    print(f"{len(wanted)} pictures needed, {len(missing)} to download")
    with ThreadPoolExecutor(DOWNLOADS_AT_ONCE) as pool:
        problems = [p for p in pool.map(lambda item: save(*item), missing) if p]
    for problem in problems:
        print("Could not get", problem)
    print(f"Saved {len(missing) - len(problems)} new pictures")


if __name__ == "__main__":
    main()
