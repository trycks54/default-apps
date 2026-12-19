set -eu
dest="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/Web"
mkdir -p "$dest"
cp -R ../assets ../home.png ../*.css ../*.html "$dest/"
for file in ../*.js; do
 case "$file" in ../aurakit.js|../remote-quit.js) continue;; esac
 cp "$file" "$dest/"
done
cp bridge.js "$dest/aurakit.js"
# File URLs have opaque origins. The receiver still verifies the sending window,
# and the native navigation delegate restricts frames to bundled files.
sed -i '' -E 's/, *location.origin\)/,"*")/g; s/([a-zA-Z]+).origin *!== *location.origin/!["null","file:\/\/",location.origin].includes(\1.origin)/g' "$dest/"*.js
sed -i '' -e '/src="remote-quit.js/d' -e '/src="https:.*peerjs/d' -e '/id="allowRemoteQuit"/d' -e 's/Aura Browser/Stage/g' "$dest/"*.html
# StageClip owns the flashlight on resume. Do not gate the picker twice.
sed -i '' -e "s/const returning = load('launched') === true;/const returning = false;/" -e 's/Aura Browser/Stage/g' "$dest/preferences.js"
