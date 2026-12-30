# What a build depends on, and our copies

Building the firmware and the web page needs code from other projects. We keep a copy of each, so the project can still
be built if one of them is removed. Licences: [THIRD-PARTY.md](THIRD-PARTY.md).

| What | Original | Our copy |
| --- | --- | --- |
| JieLi's three libraries (FM radio, Bluetooth) | [fw-AC63_BT_SDK](https://github.com/Jieli-Tech/fw-AC63_BT_SDK) commit `fdc018d` | in this repository, [third_party/jieli/](../third_party/jieli/README.md), and in the release |
| The compiler, pi32v2-llvm 23.1.6-2, for Linux, macOS and Windows | [jvitkauskas/pi32v2-llvm](https://github.com/jvitkauskas/pi32v2-llvm) tag `pi32v2-23.1.6-2` | `pi32v2-llvm-23.1.6-2-*` |
| The compiler's source code | the same tag | `pi32v2-llvm-23.1.6-2-source.tar.gz` |
| The processor's instruction set, disassembler data and notes | [jvitkauskas/pi32v2-isa](https://github.com/jvitkauskas/pi32v2-isa) commit `701a76f` | `pi32v2-isa-701a76f.tar.gz` |
| The compiler as WebAssembly, for the web page, and its C headers | built by `web/toolchain/build-wasm.sh` | `llvm.wasm.gz`, `clang-include.json` |
| What that script downloads: wasi-sdk 34, YoWASP's WASI patch | [wasi-sdk](https://github.com/WebAssembly/wasi-sdk), [YoWASP](https://github.com/YoWASP/llvm-project) commit `97196c8` | `wasi-sdk-34.0-x86_64-linux.tar.gz`, `yowasp-wasi-97196c8.patch` |

The other files in the third column are in the release
**[build-dependencies](https://github.com/MegaTheLEGEND/UV-5R-Mini-Apps/releases/tag/build-dependencies)** of the apps
repository, with a `SHA256SUMS`. It is there and not here because every tag of this repository is offered as a firmware
version on the web page.

Not kept: the rest of JieLi's SDK (no build of ours uses it, and it bundles other companies' code with terms of its own), Baofeng's stock firmware (no licence allows it; keep your own file), and common tools such as Python, make, gcc
and Node.js. MM9PDY's to-stock patches are in `web/vendor/mm9pdy/`.

## Using the copies

- **JieLi's libraries**: nothing to do. `make` copies them into `build/sdk/`.
- **The compiler on Linux**: `sh tools/fetch_toolchain.sh ~/pi32v2-llvm`, then `make TOOLCHAIN=$HOME/pi32v2-llvm/bin`.
  It tries our copy first, then the original, and checks the SHA-256.
- **The compiler on Windows or macOS**: download the file for your computer from the release and unpack it.
- **pi32v2-isa**: unpack it next to this repository and name the folder `pi32v2-isa`.
- **The WebAssembly compiler**: unpack `llvm.wasm.gz` to `~/wasm/out/llvm.wasm`. To build it from source instead, unpack
  wasi-sdk in `~/wasm`, unpack the compiler's source as `~/wasm/src` and apply the patch and the two fix-ups by hand, as
  the first part of `web/toolchain/build-wasm.sh` does; the script skips its downloads when those folders are there.

## When a version changes

Do these in one pull request:

1. JieLi's libraries: `sh tools/sdk/fm_libs.sh <clone>`, copy the files from `build/sdk/` to `third_party/jieli/`, and
   change the commit and SHA-256 in its README.
2. The compiler: add the new files to the release, keep the old ones, and change the version and SHA-256 in
   `tools/fetch_toolchain.sh` and `LLVM_TAG` in `web/toolchain/build-wasm.sh` and `.github/workflows/`.
3. The table above and [THIRD-PARTY.md](THIRD-PARTY.md).
