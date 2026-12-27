import com.google.gson.JsonParser;
import com.mojang.serialization.JsonOps;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import net.minecraft.SharedConstants;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.data.registries.VanillaRegistries;
import net.minecraft.network.chat.Component;
import net.minecraft.server.Bootstrap;
import net.minecraft.server.packs.PackLocationInfo;
import net.minecraft.server.packs.PackType;
import net.minecraft.server.packs.PathPackResources;
import net.minecraft.server.packs.repository.Pack;
import net.minecraft.server.packs.repository.PackSource;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;
import net.minecraft.world.item.crafting.CraftingInput;
import net.minecraft.world.item.crafting.Recipe;
import net.minecraft.world.item.crafting.ShapedRecipe;

// Use Java Edition 26.2's pack reader and crafting logic without starting a server.
class SignalProbe {
    private static boolean compatiblePack() {
        var type = PackType.SERVER_DATA;
        var version = SharedConstants.getCurrentVersion().packVersion(type);
        var location = new PackLocationInfo(
            "trail", Component.empty(), PackSource.WORLD, Optional.empty());
        var resources = new PathPackResources.PathResourcesSupplier(Path.of("."));
        try {
            var metadata = Pack.readPackMetadata(location, resources, version, type);
            return metadata != null && metadata.compatibility().isCompatible();
        } catch (StackOverflowError invalidMetadata) {
            return false;
        }
    }

    private static ShapedRecipe decode(String text) {
        var lookup = VanillaRegistries.createLookup();
        BuiltInRegistries.DATA_COMPONENT_INITIALIZERS.build(lookup).forEach(binding -> binding.apply());
        var ops = lookup.createSerializationContext(JsonOps.INSTANCE);
        try {
            var parsed = Recipe.CODEC.parse(ops, JsonParser.parseString(text)).result().orElse(null);
            return parsed instanceof ShapedRecipe shaped ? shaped : null;
        } catch (RuntimeException | StackOverflowError invalidRecipe) {
            return null;
        }
    }

    private static CraftingInput grid(String box, int size, int x, int y) {
        var cells = new ArrayList<>(Collections.nCopies(size * size, ItemStack.EMPTY));
        for (int i = 0; i < box.length(); i++) {
            var slot = switch (box.charAt(i)) {
                case 'A' -> new ItemStack(Items.AMETHYST_SHARD);
                case 'P' -> new ItemStack(Items.PAPER);
                case 'S' -> new ItemStack(Items.STICK);
                case 'X' -> new ItemStack(Items.COBBLESTONE);
                case '.' -> ItemStack.EMPTY;
                default -> throw new IllegalArgumentException();
            };
            cells.set((y + i / 2) * size + x + i % 2, slot);
        }
        return CraftingInput.ofPositioned(size, size, cells).input();
    }

    public static void main(String[] args) throws IOException {
        SharedConstants.tryDetectVersion();
        if (!"26.2".equals(SharedConstants.getCurrentVersion().id())) {
            throw new IllegalStateException("Expected Java Edition 26.2");
        }
        Bootstrap.bootStrap();
        var prefix = "SIGNAL " + compatiblePack() + " ";
        var recipe = decode(new String(System.in.readAllBytes(), StandardCharsets.UTF_8));
        if (recipe == null) {
            Bootstrap.realStdoutPrintln(prefix + "rejected");
            return;
        }
        var expected = new ItemStack(Items.SPECTRAL_ARROW, 4);
        int correct = 0;
        int rejected = 0;
        // Row-major 2x2 patterns at every offset. Shaped matching needs no level.
        var negatives = List.of("S.AP", ".SPA", "AP.S", "AS.P", "APX.", ".PS.", "APSS", "APSX");
        for (int size : List.of(2, 3)) {
            for (int y = 0; y <= size - 2; y++) {
                for (int x = 0; x <= size - 2; x++) {
                    for (String box : List.of("APS.", "PA.S")) {
                        var input = grid(box, size, x, y);
                        if (recipe.matches(input, null) && ItemStack.matches(recipe.assemble(input), expected)) {
                            correct++;
                        }
                    }
                    for (String box : negatives) {
                        if (!recipe.matches(grid(box, size, x, y), null)) rejected++;
                    }
                }
            }
        }
        Bootstrap.realStdoutPrintln(prefix + correct + " " + rejected);
    }
}
