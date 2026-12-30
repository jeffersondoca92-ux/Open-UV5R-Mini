#!/bin/sh
# Download pi32v2-llvm for Linux x64 (the version the site and the releases are built with), check its SHA-256 and
# unpack it. Tries our own copy first, then the original project (docs/DEPENDENCIES.md).
#
#   sh tools/fetch_toolchain.sh <folder> [archive]     # then: make TOOLCHAIN=<folder>/bin
#
# archive: where the download is kept (default <folder>.tar.xz); if it is there already and right, nothing is downloaded.
set -e
DIR=${1:?usage: sh tools/fetch_toolchain.sh <folder> [archive]}
FILE=${2:-$DIR.tar.xz}
VER=23.1.6-2
SHA256=b9aa6878a3e9863d54f7dea96ec5dd2e4f438b02a1503f7b042fa601bb5e4c22
NAME=pi32v2-llvm-$VER-linux-x64.tar.xz

good() { [ -f "$FILE" ] && echo "$SHA256  $FILE" | sha256sum -c - > /dev/null 2>&1; }

if ! good; then
	for url in \
		"https://github.com/MegaTheLEGEND/UV-5R-Mini-Apps/releases/download/build-dependencies/$NAME" \
		"https://github.com/jvitkauskas/pi32v2-llvm/releases/download/pi32v2-$VER/$NAME"; do
		echo "downloading $url"
		curl -fsSL --connect-timeout 20 --max-time 300 --retry 2 --retry-all-errors -o "$FILE" "$url" && good && break
		echo "no good copy from there" >&2
	done
fi
good || { echo "could not get $NAME with the right SHA-256" >&2; exit 1; }
mkdir -p "$DIR"
tar xJf "$FILE" -C "$DIR" --strip-components=1
echo "pi32v2-llvm $VER is in $DIR"
