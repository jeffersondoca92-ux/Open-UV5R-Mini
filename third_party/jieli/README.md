# JieLi's libraries

Three libraries from JieLi's public BR23 SDK, [fw-AC63_BT_SDK](https://github.com/Jieli-Tech/fw-AC63_BT_SDK), folder
`cpu/br23/liba/`, commit `fdc018de81629e21e594d677cf05f87d288be0f0`, unchanged. Licence: Apache-2.0 (`LICENSE.jieli`,
the SDK's `LICENSE`). They are kept here so a build needs no download and still works if that repository goes away.

| File | What we use | SHA-256 |
| --- | --- | --- |
| `cpu.a` | the FM receiver, clock and power helpers | `ab64317f6f697a804b7c672f5215e5e92d37b9926c19e3714e989b8a02101c4c` |
| `media.a` | the DAC set-up | `dba153b525eb654fd055a4a0e130471f148f835319960bdf28188b7da228a4e9` |
| `btctrler.a` | the Bluetooth controller | `f63db0097b5d41096b3228ca038898f317694d6d293d1ba48beddfab85778869` |

`make` copies them into `build/sdk/`, where the build reads them, when they are not there yet
(`tools/sdk/fm_libs.sh`). Do not edit them. More: [docs/THIRD-PARTY.md](../../docs/THIRD-PARTY.md),
[docs/DEPENDENCIES.md](../../docs/DEPENDENCIES.md).
