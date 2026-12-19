#!/usr/bin/env bash
# The Pages landing page's pictures (src/landing/img/, imported by src/landing/page.ts):
#   banner.jpg   1920x620: the README's banner (promo/banner.jpg, tools/key-art.mjs) cut to the landing's shape, the
#                title and the years high enough to clear the columns that overlap its foot;
#   plate.jpg    960 wide: a fight in the Remastered look (shot fight);
#   dungeon.jpg  960 wide: Doom's first corridor, lit, in the Remastered look (shot dungeon);
#   <look>.jpg   the map and its frame in each look at the opening (shots look-<look>, the slugs web/tools/promo/shots.js
#                gives), 400 square; Remastered's 640, shown larger.
# The shots are whole screens (1280x768), taken in a development build as web/tools/promo/shots.js describes:
# promo.shot('fight') at /?at=fight:orc&peek, promo.shot('dungeon') at /?at=place:doom&lit&peek, and each look at
# /?at=world:42,20&peek (screen.loadTiles(look), then promo.shot('look-' + slug)), the message area cleared first.
# Needs ImageMagick 7. Run from anywhere: bash web/tools/landing-art.sh [shots folder, default screenshots/]
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
shots="${1:-$root/screenshots}"
out="$root/web/src/landing/img"
mkdir -p "$out"
jpg=(-strip -interlace Plane -quality 80)

magick "$root/promo/banner.jpg" -crop 1840x594+0+150 +repage -resize 1920x620! "${jpg[@]}" "$out/banner.jpg"
magick "$shots/fight.png" -resize 960x "${jpg[@]}" "$out/plate.jpg"
magick "$shots/dungeon.png" -resize 960x "${jpg[@]}" "$out/dungeon.jpg"
for look in remastered standard lairware pc-vga nintendo pc-ultima-v pc-mcga apple-ii-color apple-ii-mono macintosh-b-w pc-ega pc-cga commodore-64; do
  size=400
  [[ $look == remastered ]] && size=640
  name=$look
  [[ $look == standard ]] && name=u3-2026 # the Standard look is called U3 2026
  magick "$shots/look-$look.png" -crop 768x768+0+0 +repage -resize "${size}x${size}" "${jpg[@]}" "$out/$name.jpg"
done
du -ch "$out"/*.jpg | tail -1
