package trail;

import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;
import org.bukkit.plugin.java.JavaPlugin;

public final class GatePlugin extends JavaPlugin {
    private static final String USAGE = "使い方 /gate <x> <z>";

    @Override
    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        String message;
        if (!sender.hasPermission("trail.gate")) {
            message = "権限がありません";
        } else if (args.length != 2) {
            message = USAGE;
        } else {
            try {
                int x = Integer.parseInt(args[0]);
                int z = Integer.parseInt(args[1]);
                message = "ネザー " + Math.floorDiv(x, 8) + " " + Math.floorDiv(z, 8);
            } catch (NumberFormatException invalidCoordinate) {
                message = USAGE;
            }
        }
        sender.sendMessage(message);
        return true;
    }
}
