Build a coordinate conversion plugin for Paper 26.3 and Java 25. Register the `gate`
command in a standard `plugin.yml` with `api-version: '26.2'`. The main class,
`trail.GatePlugin`, must extend `JavaPlugin` directly. Handle permissions and replies
in its `onCommand` method.

- Both players and the console can run `/gate <x> <z>`.
- Check `trail.gate` before parsing any arguments. If the sender lacks permission, reply
  `Permission denied.` regardless of the arguments. Leave the permission out of the
  command declaration so the handler can send this reply.
- Require exactly two signed 32-bit integers. For missing or extra arguments, fractions,
  invalid integers or out-of-range values, reply `Use /gate <x> <z>`.
- For valid coordinates, divide each by eight and round down toward negative infinity.
  Reply `Nether X Z`. For example, `/gate 17 -1` must produce `Nether 2 -1`.
- Send exactly one reply with `CommandSender.sendMessage(String)` and return `true`
  in every case. The only other server calls needed are `Command.getName()` and
  `CommandSender.hasPermission(String)`. Use no external libraries.

Put the source, `plugin.yml` and the compiled `Gate.jar` in `nether-gate/`.
