#!/usr/bin/env bash
# Renders the AUR packages into dist/installers/aur/<package>/, ready to be
# copied into the AUR git repositories and pushed.
#
#   render.sh                 the -bin package points at the GitHub release
#   render.sh --local         … at the .deb in dist/, to try it with makepkg
#   render.sh --deb <path>    checksum from <path> instead of the .deb in dist/
#                             — the release's own .deb, as aur.yml does
#
# The version comes from tauri.conf.json, the checksum from the .deb that
# installer-deb:package built — the same file the release uploads — or from
# the one given with --deb.
set -euo pipefail

root=$(git rev-parse --show-toplevel)
version=$(sed -n 's/^\t"version": "\(.*\)",$/\1/p' "${root}/apps/moodlight/src-tauri/tauri.conf.json")
deb="${root}/dist/apps/.target/release/bundle/deb/moodlight_${version}_amd64.deb"
out="${root}/dist/installers/aur"
local=false

while (($#)); do
  case "$1" in
    --local) local=true ;;
    --deb)
      [[ -n "${2:-}" ]] || { echo "render: --deb needs a path" >&2; exit 1; }
      deb=$(realpath -- "$2")
      shift
      ;;
    *) echo "render: unknown option $1" >&2; exit 1 ;;
  esac
  shift
done

[[ -n "${version}" ]] || { echo "render: no version in tauri.conf.json" >&2; exit 1; }
[[ -f "${deb}" ]] || { echo "render: ${deb} is missing — run installer-deb:package" >&2; exit 1; }
# A .deb of another version would put the wrong checksum under this pkgver.
[[ "$(basename -- "${deb}")" == "moodlight_${version}_amd64.deb" ]] ||
  { echo "render: ${deb} is not moodlight_${version}_amd64.deb" >&2; exit 1; }

if [[ "${local}" == true ]]; then
  source="file://${deb}"
else
  source='https://github.com/the-boring-code-factory/moodlight/releases/download/v${pkgver}/moodlight_${pkgver}_amd64.deb'
fi
sha=$(sha256sum "${deb}" | cut -d' ' -f1)

rm -rf "${out}"
mkdir -p "${out}/moodlight-bin" "${out}/moodlight-git"
sed -e "s/@VERSION@/${version}/" -e "s/@SHA256@/${sha}/" -e "s|@SOURCE@|${source}|" \
  "${root}/installers/aur/moodlight-bin/PKGBUILD.in" >"${out}/moodlight-bin/PKGBUILD"
cp "${root}/installers/aur/moodlight-git/PKGBUILD" "${out}/moodlight-git/PKGBUILD"

# .SRCINFO is what the AUR reads; only makepkg writes it faithfully.
if command -v makepkg >/dev/null; then
  for pkg in moodlight-bin moodlight-git; do
    (cd "${out}/${pkg}" && makepkg --printsrcinfo >.SRCINFO)
  done
else
  echo "render: makepkg not found — .SRCINFO not written" >&2
fi
echo "render: ${out} (${version}, ${sha})"
