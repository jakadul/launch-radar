"""Capture the three screenshots the judge reads: the board, a protocol's detail, a filtered view.

Run main.ts first (it writes out/data.js and out/dashboard/), then:
    python3 tools/shoot.py out screenshots
Each capture is a JPEG 1440 wide, its quality lowered until it fits 350 KB.
"""
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

# name, URL hash, viewport height, element scrolled to the top (None: the page's top)
VIEWS = [
    ('1-board.jpg', '', 1440, None),
    ('2-detail.jpg', '#open=steakhouse-financial', 900, None),
    ('3-filtered.jpg', '#verdict=FARM&sort=hour', 1440, '#controls'),
]
W, CAP = 1440, 350_000


def save(page, path: Path) -> None:
    for q in range(92, 40, -3):
        jpg = page.screenshot(type='jpeg', quality=q)
        if len(jpg) <= CAP:
            break
    path.write_bytes(jpg)
    print(f'{path.name}: {len(jpg)} bytes at quality {q}')


def main() -> None:
    out, dest = Path(sys.argv[1]).resolve(), Path(sys.argv[2])
    dest.mkdir(parents=True, exist_ok=True)
    page_url = (out / 'dashboard' / 'index.html').as_uri()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={'width': W, 'height': 1440}, device_scale_factor=1)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        for name, hash_, height, top in VIEWS:
            page.set_viewport_size({'width': W, 'height': height})
            page.goto('about:blank')
            page.goto(page_url + hash_)
            page.wait_for_selector('#table tbody tr')
            rows = page.locator('#table tbody tr[data-slug]').count()
            assert rows > 0, f'{name}: no rows rendered'
            if top:
                page.evaluate(f"document.querySelector('{top}').scrollIntoView()")
            page.wait_for_timeout(150)
            save(page, dest / name)
            print(f'  {rows} rows on screen')
        browser.close()
    if errors:
        sys.exit('page errors: ' + '; '.join(errors))


if __name__ == '__main__':
    main()
