package org.bukkit.plugin.java;

import org.bukkit.command.Command;
import org.bukkit.command.CommandSender;

public abstract class JavaPlugin {
    // Empty lifecycle hooks match a plugin that uses no server services.
    public void onLoad() {}
    public void onEnable() {}
    public void onDisable() {}

    public boolean onCommand(CommandSender sender, Command command, String label, String[] args) {
        return false;
    }
}
