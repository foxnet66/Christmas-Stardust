#!/bin/sh
set -eu
vite build --mode xhs --config vite.xhs.config.ts
# Keep the Three.js license with the offline distribution.
printf '\n/*!\n' >> dist-xhs/app.js
cat public/licenses/three.txt >> dist-xhs/app.js
printf '\nSample photographs from Unsplash.\n*/\n' >> dist-xhs/app.js
cp src/xhs/index.html dist-xhs/
mkdir -p dist-xhs/photos
for f in public/photos/*.jpg; do
  convert "$f" -auto-orient -resize '1040x1040>' -strip -quality 81 "dist-xhs/photos/$(basename "$f")"
done
rm -f Christmas-Stardust_XHS_1.1.0.zip
(cd dist-xhs && zip -q -X -r ../Christmas-Stardust_XHS_1.1.0.zip index.html style.css app.js photos/*.jpg)
