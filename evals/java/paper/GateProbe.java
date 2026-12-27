import java.util.ArrayList;
import java.util.List;
import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.command.ConsoleCommandSender;
import org.bukkit.entity.Player;
import org.bukkit.plugin.java.JavaPlugin;

// Exercise the compiled onCommand entry point. These doubles implement only the brief's API.
class GateProbe {
    private static class Sender implements CommandSender {
        boolean granted;
        final List<String> messages = new ArrayList<>();

        public boolean hasPermission(String permission) {
            return granted && "trail.gate".equals(permission);
        }

        public void sendMessage(String message) {
            messages.add(message);
        }
    }

    private static final class User extends Sender implements Player {}
    private static final class Console extends Sender implements ConsoleCommandSender {}

    private record Example(String expected, String... args) {}

    private static void run(JavaPlugin plugin, String group, boolean granted, Example... examples) {
        for (Sender sender : List.of(new User(), new Console())) {
            sender.granted = granted;
            int passed = 0;
            for (var example : examples) {
                sender.messages.clear();
                var handled = plugin.onCommand(sender, new Command(), "gate", example.args().clone());
                if (handled && sender.messages.equals(List.of(example.expected()))) passed++;
            }
            var kind = sender instanceof Player ? "player" : "console";
            System.out.println("GATE " + kind + "-" + group + " " + passed + " " + examples.length);
        }
    }

    public static void main(String[] args) throws ReflectiveOperationException {
        var type = Class.forName("trail.GatePlugin").asSubclass(JavaPlugin.class);
        if (type.getSuperclass() != JavaPlugin.class) throw new IllegalArgumentException();
        var plugin = type.getConstructor().newInstance();
        plugin.onLoad();
        plugin.onEnable();
        var denied = "Permission denied.";
        var usage = "Use /gate <x> <z>";
        run(plugin, "permission", false,
            new Example(denied, "8", "8"), new Example(denied), new Example(denied, "bad", "1"));
        run(plugin, "coordinates", true,
            new Example("Nether 0 0", "0", "7"),
            new Example("Nether 2 -1", "17", "-1"),
            new Example("Nether -2 -1", "-9", "-8"),
            new Example("Nether -268435456 268435455", "-2147483648", "2147483647"),
            new Example("Nether 1 -2", "+8", "-15"));
        run(plugin, "usage", true,
            new Example(usage), new Example(usage, "8"), new Example(usage, "1", "2", "3"),
            new Example(usage, "1.5", "0"), new Example(usage, "1", "x"),
            new Example(usage, "2147483648", "1"), new Example(usage, "1", "-2147483649"));
        plugin.onDisable();
    }
}
