Create a Java Edition 1.21 resource pack that replaces the paper icon with an original
waypoint marker. Name the item `Wayfinder` in US English (`en_us`) and `道しるべ` in Japanese
(`ja_jp`). Keep all other items unchanged. Put the pack root in `waypoint-icon/`.

Use `minecraft:item/generated` with `trail:item/waypoint` as the only texture layer.
Draw a filled cyan diamond (`#16C8DA`) on a transparent 16×16 canvas. Leave a two-pixel
margin on each side. Center each row horizontally. From top to bottom, the filled rows
must be 2, 4, 6, 8, 10, 12, 12, 10, 8, 6, 4 and 2 pixels wide.

Fill only the central 4×4 pixels with gold (`#FFD04D`). Use fully opaque colors and
a fully transparent background. Omit outlines and animation.
