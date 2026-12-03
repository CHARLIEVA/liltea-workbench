#!/usr/bin/env bash
# Check the bundle and the exact ZIP consumed by electron-updater.
set -euo pipefail

output=$1
version=$2
signed=$3
artifact="Liltea-Workbench-$version-arm64"
dmg="$output/$artifact.dmg"
app="$output/unpacked/Liltea Workbench.app"
resources="$app/Contents/Resources"

mkdir -p "$output/unpacked"
ditto -x -k "$output/$artifact.zip" "$output/unpacked"
test "$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Contents/Info.plist")" = com.charlieva.liltea-workbench
test "$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$app/Contents/Info.plist")" = "$version"
grep -qx 'provider: github' "$resources/app-update.yml"
grep -iqx 'owner: CHARLIEVA' "$resources/app-update.yml"
grep -qx 'repo: liltea-workbench' "$resources/app-update.yml"
cmp LICENSE "$resources/LICENSE"
test -s "$output/$artifact.zip.blockmap"
test -s "$dmg"
codesign --verify --deep --strict "$app"

if [[ "$signed" == true ]]; then
  identity=$(codesign -dv --verbose=4 "$app" 2>&1)
  grep -qx "TeamIdentifier=$APPLE_TEAM_ID" <<< "$identity"
  xcrun stapler validate "$app"
  if [[ -n "${APPLE_KEYCHAIN_PROFILE:-}" ]]; then
    auth=(--keychain-profile "$APPLE_KEYCHAIN_PROFILE")
  else
    auth=(--apple-id "$APPLE_ID" --password "$APPLE_APP_SPECIFIC_PASSWORD" --team-id "$APPLE_TEAM_ID")
  fi
  xcrun notarytool submit "$dmg" "${auth[@]}" --wait --output-format json | jq -e '.status == "Accepted"'
  xcrun stapler staple "$dmg"
  xcrun stapler validate "$dmg"
fi

ruby - "$output" "$version" "$artifact" <<'RUBY'
require "base64"
require "digest"
require "json"
require "yaml"

directory, version, artifact = ARGV
manifest_path = File.join(directory, "latest-mac.yml")
manifest = YAML.safe_load(File.read(manifest_path))
abort "Wrong update version" unless manifest.fetch("version") == version
zip = manifest.fetch("files").find { |file| file.fetch("url") == "#{artifact}.zip" }
abort "Update ZIP is missing from the manifest" unless zip
zip_path = File.join(directory, zip.fetch("url"))
zip_digest = Base64.strict_encode64(Digest::SHA512.file(zip_path).digest)
abort "Update ZIP checksum or size mismatch" unless zip.fetch("sha512") == zip_digest &&
  zip.fetch("size") == File.size(zip_path)
manifest.fetch("files").each do |file|
  next unless file.fetch("url") == "#{artifact}.dmg"

  dmg_path = File.join(directory, file.fetch("url"))
  file["sha512"] = Base64.strict_encode64(Digest::SHA512.file(dmg_path).digest)
  file["size"] = File.size(dmg_path)
end
manifest["path"] = zip.fetch("url")
manifest["sha512"] = zip_digest
File.write(manifest_path, YAML.dump(manifest))
puts JSON.generate(event: "macos_update_verified", version: version, artifact: zip.fetch("url"))
RUBY
