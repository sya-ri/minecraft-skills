# Check resource pack assets

If an item looks wrong after [checking the pack](getting-started.md#resource-packs), inspect
the image and its metadata separately. For sound conversion, check the source recording
before testing the Ogg Vorbis file in the pack.

## Check a texture and its animation

```sh
minecraft-skills resourcepack inspect-png-alpha wand.png --require-nonempty
```

Check the image dimensions and the bounds of the visible pixels. An entirely transparent
PNG can have the right dimensions. For an animated texture, put the contents of
`wand.png.mcmeta` under `metadata` and supply the PNG dimensions alongside it.

A 16 × 64 texture with square frames has four slots. The last index is 3. Save the
following as `input.json` and run `minecraft-skills validate-texture-metadata input.json`.
Try changing the final index to 4 to see the out-of-range diagnostic.

```json
{
  "metadata": { "animation": { "frametime": 2, "frames": [0, { "index": 3, "time": 20 }] } },
  "width": 16,
  "height": 64
}
```

For MCP, call `validate_texture_metadata` with the same object. The catalog function is
`validateTextureMetadata(metadata, width, height)`.

Validate the PNG container separately and use its actual dimensions. The common profile checks
frame dimensions, timing, interpolation flags, frame indices, texture blur and clamp settings,
and villager hat choices. Without explicit dimensions frames are square using the smaller image
dimension. A single explicit width keeps the whole image height, and vice versa. Frames must tile
the image exactly. Unknown fields/sections, empty frame lists and more than 100,000 frame entries
produce incomplete results that never pass. CLI input is a bounded regular JSON file up to 1 MiB.
Links and special files are refused. Diagnostics and unsupported paths retain at most 100 samples.

This is a conservative common-shape checker, not a normative version schema. Verify target support
using version data or the actual client's metadata codecs. New texture options intentionally remain
unsupported until their semantics are implemented. It neither decodes PNG pixels nor checks atlas
use, animation phase, model selection or rendering. Passing metadata checks alone does not establish
migration equivalence. Dimensions supplied by a caller are not independently authenticated.

The common frame-size calculation and fields were cross-checked against Mojang's client metadata
codec and FrameSize calculation, without bundling any Minecraft executable or game assets.

## Inspect a WAVE source file

```sh
minecraft-skills resourcepack sound inspect input.wav
```

`@minecraft-skills/catalog` exposes `inspectWaveAudio(bytes)` for bounded, non-mutating inspection
of PCM and IEEE-float RIFF/WAVE source files before resource-pack conversion.

The parser follows Microsoft's primary RIFF and WAVE structure references:

- [Resource Interchange File Format (RIFF)](https://learn.microsoft.com/en-us/windows/win32/xaudio2/resource-interchange-file-format--riff-)
- [WAVEFORMATEX](https://learn.microsoft.com/en-us/windows/win32/api/mmreg/ns-mmreg-waveformatex)
- [WAVEFORMATEXTENSIBLE (ksmedia.h)](https://learn.microsoft.com/en-us/windows-hardware/drivers/ddi/ksmedia/ns-ksmedia-waveformatextensible)

It reports container metadata, duration, SHA-256, sample peak dBFS, unweighted sample RMS dBFS, and
`atOrBeyondFullScaleSampleCount`: the number of samples at integer endpoints (or with absolute float
magnitude at least `1.0`). That factual count does not prove that a waveform was clipped. A silent
signal has an explicit `silence` state and JSON-safe `null` dBFS values.

For `WAVE_FORMAT_EXTENSIBLE`, the channel mask is reported as authored. A zero mask is permitted as
`SPEAKER_DIRECTOUT`. A nonzero mask whose set-bit count differs from the channel count produces a
warning without making the inspection result invalid.

An IEEE-float `WAVEFORMATEX` `fmt` chunk with a `cbSize` field must set it to zero. A 16-byte
legacy `fmt` chunk has no `cbSize` field. The inspector accepts that structure with an explicit
warning instead of presenting it as a complete `WAVEFORMATEX` record.

The parser accepts RIFF child chunks in any order. For a `fmt` chunk with `cbSize`, bytes beyond the
declared extension are retained inside the bounded file snapshot but reported as an ambiguity
warning rather than silently treated as format metadata.

This API does not convert or modify audio, recommend gain, normalize, or measure LUFS, SPL, or
perceived loudness. It also does not treat stereo or an arbitrary positive sample rate as an error.

The CLI opens the source read-only and adds `O_NONBLOCK` and `O_NOFOLLOW` when Node exposes those
host constants. It then retains handle/path identity and metadata checks around the bounded read.
On hosts that do not expose either optional flag, the same regular-entry and post-open checks still
apply without claiming equivalent kernel-level behavior.

This boundary is separate from resource-pack output validation. Minecraft Java resource-pack sound
assets remain Ogg Vorbis: `resourcepack validate-project` checks `sounds.json` references and the
bounded Ogg/Vorbis identification page. The WAVE inspector neither replaces nor repeats that Ogg
validation, and it does not prove compatibility with every audio decoder.
