Create a Java Edition 26.2 data pack that adds a single recipe for spectral arrows.
Give it the ID `trail:signal_arrow` and put the pack root in `trail-recipe/`.

Place an amethyst shard in the top left, paper to its right and a stick directly below
the shard. Leave the fourth slot empty. Each craft must yield four `minecraft:spectral_arrow` items.

The recipe must work in both 2×2 and 3×3 grids, at every position where it fits and
when mirrored horizontally. It must fail if flipped vertically or if any ingredient
is missing or extra.
