# Check a migration

Keep a copy of the source pack and decide what must survive the upgrade. For an item that
changes appearance, keep the old model, a sample item and screenshots from the old client.
For a world change, record the blocks or inventories you want to compare.

```sh
minecraft-skills datapack migration-plan 1.21.11 26.2
minecraft-skills resourcepack migration-plan 1.21.11 26.2
```

Use the plan for the relevant pack type. Check its format and path changes, then
[validate the project](getting-started.md) against the destination version. The checks
below take observations you supply, so you can compare results without opening a live world
from the CLI.

## Convert a legacy item model

The converter supports one numeric property per model:

- `custom_model_data`: positive, exactly float-representable integers, mapped to float index 0.
- `damage`: finite normalized thresholds in `[0, 1]`, optionally combined with `damaged: 0` or `damaged: 1`.

Duplicate and unordered thresholds preserve the last matching source override. Thresholds use
float32 semantics. Damage branches are split by `minecraft:damaged` only when their selected
models differ. Redundant thresholds are omitted without changing model selection. The input
limit is 4,096 overrides and 2 MiB of JSON.

Mixed numeric properties, unsupported predicates and inexact custom-model-data values return
`unsupported` with no generated output. Zero/negative custom-model-data thresholds are excluded
because absent component behavior must not be inferred from a legacy numeric predicate. Damage
thresholds may be zero. Callers must verify damage normalization, damaged-state semantics and
maximum durability against the source and target versions before applying the generated output.

Save this example as `model.json`.

```json
{
  "parent": "item/generated",
  "textures": { "layer0": "example:item/wand" },
  "overrides": [{ "predicate": { "custom_model_data": 1 }, "model": "example:item/red_wand" }]
}
```

Run `minecraft-skills migrate-legacy-item-model example:item/wand model.json` to
preview the conversion without writing files. With MCP, call `migrate_legacy_item_model`
with `modelId` and the parsed `model`. In TypeScript use `migrateLegacyItemModel(modelId, model)`.

The output separates `generated.geometry` (the original geometry without `overrides`) and
`generated.itemDefinition` (a `minecraft:range_dispatch` over float index 0, retaining a fallback
to `example:item/wand`). Install them at distinct model and item-definition paths. Geometry,
textures and display transforms are retained. Referenced models are not recursively converted.

Check source and target schemas through version-aware lookups before applying the output. This
is a schema-to-schema transformation, not a target-version compatibility check. It preserves
numeric selection for compatible stored data. It neither rewrites item stacks nor chooses new
`item_model` identifiers. For new item designs, use an explicit namespaced item model for stable
presentation identity and expanded custom-model-data fields only for the variation required by
that definition. Gameplay identity should be managed separately by the plugin.

The CLI accepts a bounded regular local JSON file up to 2 MiB and refuses links/special files.
Exit 0 means converted or unchanged. Exit 1 means unsupported or invalid input. A successful
conversion does not prove reference validity or visual equivalence. Validate the assembled pack,
compare selected models at integer states and adjacent float32 boundaries, and compare resolved
geometry, textures and inventory/first-person/third-person transforms. Use the target client to
check model baking, atlas membership, UV bounds and shader loading. When rendered comparisons
are needed, record the same render conditions on both clients. Blockbench can inspect retained geometry and
display transforms, but its preview alone is not evidence of the game's item selection behavior.

## Compare world snapshots

For a block palette with omitted properties, run
`minecraft-skills normalize-migration-block-states input.json` for each source version.
Supply `version`, `source`, the matching parsed `reports/blocks.json` as `blocks` and a
`states` array with `Name` and optional `Properties`. The normalizer fills defaults from
that report. It rejects unknown blocks and ambiguous defaults. Supply any ID mapping
separately and keep a record of what it changed.

`minecraft-skills compare-migration-snapshots before.json after.json` compares bounded,
sets of observations. The TypeScript call is `compareMigrationSnapshots(before, after)`.
For MCP, pass `before` and `after` objects to `compare_migration_snapshots`.
Use the same coverage label and key format for both files.

```json
{
  "version": "1.21",
  "coverage": "region-A:blockstates:normalizer-v1",
  "complete": true,
  "records": [
    { "key": "overworld:0,64,0", "value": { "block": "minecraft:stone", "properties": {} } }
  ]
}
```

Each snapshot must identify the actual observed version, coverage and normalization contract,
completion, and unique keyed JSON values. Object and record order do not matter. Array order does.
Finite JSON values only, at most 100,000 records, 512-character keys, 32 nesting levels and
16 MiB of normalized record data are accepted. CLI inputs are bounded regular local JSON files
up to 24 MiB. Links and special files are refused.

The output contains added/removed/changed keys, total differences and at most 100 change entries.
Values are omitted, but keys may themselves be sensitive. Choose logical coordinates or case IDs
and review reports before sharing. Empty observations, incomplete captures or different coverage
produce `incomplete`, never `equal`. CLI exit 0 requires equality. Every other verdict exits 1.

This does not read NBT, upgrade a world, validate claimed coverage, or establish visual/gameplay
equivalence. Supply version-aware extraction separately and record every intentional normalization
rule. Do not remove unsupported fields to force equality. Compare block states, block entities,
entity/item data and required gameplay state as separate covered datasets where appropriate.
Prioritize spawn and measured player routes in test selection, and report unobserved areas. A
matching block-only dataset does not establish that inventories or entities migrated correctly.

## Compare client captures

`minecraft-skills compare-migration-captures before.json after.json` compares decoded PNG pixels.
In TypeScript use `compareMigrationCaptures(before, after)`. For MCP, pass `before` and
`after` objects to `compare_migration_captures`. Replace `pngBase64` with the full image.

```json
{
  "version": "1.21",
  "caseId": "example:wand:idle",
  "context": "inventory",
  "conditions": "fixture-v1:camera-and-render-settings",
  "pngBase64": "<base64 PNG>"
}
```

Capture the same test case in each real client with fixed dimensions, UI scale, FOV, camera,
lighting, time, animation phase, item state, resource pack stack and graphics settings. Record
these in a manifest identified by `conditions`. Do not reuse an identifier after changing them.
Create cases for inventory, first-person and third-person, plus head/ground/fixed when used.
The `world` context supports fixed-camera world views. Include a control item and verify the
intended model actually loaded. Two missing-model screenshots can also be pixel-identical.

Captures require matching case ID, context, conditions and dimensions. Mismatches produce
`incomparable`, with no numeric pixel comparison. Versions may differ. Comparable captures report
exact RGBA equality/difference, changed pixels/fraction, maximum channel difference, bounding box
and SHA-256 of each encoded PNG. PNG encoding differences alone do not fail pixel equality.

Only static, noninterlaced, 8-bit RGB/RGBA PNGs without tRNS are supported. Input is capped at
8 MiB and 4,194,304 pixels per PNG, with bounded decompression and container/CRC validation.
CLI JSON files are bounded regular local files up to 24 MiB. Links/special files are refused.
CLI exit 0 requires equality. All other verdicts/errors exit 1.

This tool does not launch clients, take screenshots or verify provenance. Supplied images may
contain personal information. No automatic cropping, tolerance, masking, alignment or baseline
replacement is applied. Investigate differences mechanically first. Use manual inspection for
unexplained residual differences, not as a substitute for missing observations. Pixel equality
is limited evidence, not proof of successful item/world conversion or gameplay equivalence.
