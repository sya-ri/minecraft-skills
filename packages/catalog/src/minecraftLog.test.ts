import { describe, expect, it } from "vitest";
import {
  analyzeMinecraftLog,
  defaultMinecraftLogAnalysisLimits,
  resolveMinecraftLogAnalysisLimits,
} from "./minecraftLog.js";

describe("Minecraft log analysis", () => {
  it.each(["", "2026-10-24T12:00:00Z ", "Client tests\tRun client\t2026-10-24T12:00:00Z "])(
    "extracts error-annotated exception branches without changing indentation with prefix %j",
    (prefix) => {
      const lines = [
        "java.lang.RuntimeException: resource failed",
        "\tat example.Client.render(Client.java:10)",
        "\tSuppressed: java.io.IOException: cleanup failed",
        "\t\tCaused by: java.lang.IllegalStateException: cleanup cause",
        "\t\t\tat example.Resource.close(Resource.java:11)",
        "Caused by: java.io.FileNotFoundException: missing resource",
        "\tat example.Resource.load(Resource.java:12)",
      ];
      const plain = analyzeMinecraftLog({ text: lines.join("\n") });
      const annotated = analyzeMinecraftLog({
        text: lines
          .map((line, index) => prefix + (index % 2 === 0 ? "##[error]" : "") + line)
          .join("\n"),
      });

      expect(annotated.exceptionChains).toEqual(plain.exceptionChains);
      expect(annotated.stackFrameTotal).toBe(3);
      expect(annotated.analysisComplete).toBe(true);
    },
  );

  it("counts error annotation prefixes in bounds and redacts the complete payload", () => {
    const text = "2026-10-24T12:00:00Z ##[error]java.lang.RuntimeException: peer=203.0.113.42";
    const result = analyzeMinecraftLog({
      text,
      limits: { maxLineCharacters: text.indexOf("203.0") + 5 },
    });

    expect(result.exceptionChainTotal).toBe(1);
    expect(result.exceededLimits).toContain("maxLineCharacters");
    expect(result.analysisComplete).toBe(false);
    expect(JSON.stringify(result)).not.toContain("203.0");
    for (const prefix of [
      "prose ##[error]",
      "##[warning]",
      "##[error",
      "2026-02-30T12:00:00Z ##[error]",
    ]) {
      expect(
        analyzeMinecraftLog({ text: `${prefix}java.lang.RuntimeException: failed` })
          .exceptionChainTotal,
      ).toBe(0);
    }
  });

  it.each(["", "Client tests\tRun client\t"])(
    "extracts CI-wrapped Minecraft events and crash traces with wrapper %j",
    (wrapper) => {
      const lines = [
        "[11:18:33] [Render thread/ERROR]: java.lang.RuntimeException: resource failed",
        "\tat example.Client.render(Client.java:10)",
        "\tSuppressed: java.io.IOException: cleanup failed",
        "\t\tCaused by: java.lang.IllegalStateException: cleanup cause",
        "\t\t\tat example.Resource.close(Resource.java:11)",
        "Caused by: java.io.FileNotFoundException: example:textures/gui/test.png",
        "\tat example.Resource.load(Resource.java:12)",
        "\t... 2 more",
        "---- Minecraft Crash Report ----",
        "Description: Rendering screen",
        "Minecraft Version: 26.3",
      ];
      const plain = analyzeMinecraftLog({ text: lines.join("\n") });
      const wrapped = analyzeMinecraftLog({
        text: lines.map((line) => `${wrapper}2026-10-08T23:55:26.1234567Z ${line}`).join("\r\n"),
      });
      expect(wrapped.events).toEqual(plain.events);
      expect(wrapped.exceptionChains).toEqual(plain.exceptionChains);
      expect(wrapped.crashReport).toEqual(plain.crashReport);
      expect(wrapped.platforms).toEqual(plain.platforms);
      expect(wrapped.stackFrameTotal).toBe(3);
      expect(wrapped.exceptionChains[0]?.deepestCause?.type).toBe("java.io.FileNotFoundException");
      expect(wrapped.analysisComplete).toBe(true);
    },
  );

  it("keeps transport bytes in limits and sanitizes complete payloads before retention", () => {
    const prefix = "2026-10-08T23:55:26.1234567Z ";
    const text = [
      `${prefix}java.lang.RuntimeException: token=example-secret at /home/private/file.txt`,
      `${prefix}\tat example.Client.run(Client.java:1)`,
    ].join("\n");
    const result = analyzeMinecraftLog({ text });
    expect(result.exceptionChainTotal).toBe(1);
    expect(result.processedCharacters).toBe(text.length);
    expect(result.processedBytes).toBe(Buffer.byteLength(text));
    expect(result.redactedValueCount).toBeGreaterThan(0);
    expect(JSON.stringify(result)).not.toContain("example-secret");
    expect(JSON.stringify(result)).not.toContain("/home/private");
    const truncated = analyzeMinecraftLog({ text, limits: { maxCharacters: prefix.length + 30 } });
    expect(truncated.exceptionChainTotal).toBe(0);
    expect(truncated.exceededLimits).toContain("maxCharacters");
    const lineBounded = analyzeMinecraftLog({ text, limits: { maxLineCharacters: prefix.length } });
    expect(lineBounded.exceptionChainTotal).toBe(0);
    expect(lineBounded.exceededLimits).toContain("maxLineCharacters");
  });

  it("does not unwrap arbitrary text, invalid timestamps or extra transport columns", () => {
    for (const prefix of [
      "echo 2026-10-08T23:55:26.123Z ",
      "2026-02-30T23:55:26.123Z ",
      "2026-10-08T25:55:26.123Z ",
      "Job\tStep\tExtra\t2026-10-08T23:55:26.123Z ",
    ]) {
      expect(
        analyzeMinecraftLog({ text: `${prefix}java.lang.RuntimeException: failure` })
          .exceptionChainTotal,
      ).toBe(0);
    }
    const result = analyzeMinecraftLog({
      text: [
        "2026-10-08T23:55:26Z java.lang.RuntimeException: failure",
        "2026-10-08T23:55:26Z unrelated separator",
        "2026-10-08T23:55:26Z \tat example.Unrelated.run(Unrelated.java:2)",
      ].join("\n"),
    });
    expect(result.exceptionChainTotal).toBe(1);
    expect(result.stackFrameTotal).toBe(0);
  });

  it("does not join exception branches across different CI jobs or steps", () => {
    const timestamp = "2026-10-08T23:55:26Z ";
    const result = analyzeMinecraftLog({
      text: [
        `Job A\tRun\t${timestamp}java.lang.RuntimeException: first job`,
        `Job B\tRun\t${timestamp}Caused by: java.io.IOException: second job`,
        `Job B\tCleanup\t${timestamp}\tat example.Unrelated.close(Unrelated.java:1)`,
      ].join("\n"),
    });
    expect(result.exceptionChainTotal).toBe(2);
    expect(result.exceptionChains[0]?.deepestCause).toBeNull();
    expect(result.stackFrameTotal).toBe(0);
  });

  it("preserves opening brackets in artifact names without rescanning malformed suffixes", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.RuntimeException: failure",
        "at example.Main.run(Main.java:1) ~[plugin[beta.jar:build.jarX]",
        `at example.Main.run(Main.java:2) ~[${"bad.jar:".repeat(1_000)}missing`,
      ].join("\n"),
    });
    expect(result.exceptionChains[0]?.entries[0]?.frames.map(({ artifact }) => artifact)).toEqual([
      "plugin[beta.jar",
      null,
    ]);
  });

  it("handles long near-matches without manufacturing exception or mixin evidence", () => {
    const spaces = " ".repeat(12_000);
    const result = analyzeMinecraftLog({
      text: [
        `${"a".repeat(12_000)}!`,
        `org.spongepowered.asm.mixin.transformer.throwables.InvalidMixinException: Mixin subject${spaces}!`,
        `org.spongepowered.asm.mixin.injection.throwables.InvalidInjectionException: @Inject annotation on handler${spaces}!`,
        `org.spongepowered.asm.mixin.injection.throwables.InjectionError: Redirector handler${spaces}!`,
        `Fabric Loader${spaces}`,
        `Quilt Loader${spaces}`,
        `NeoForge${spaces}`,
        `Forge Mod Loader${spaces}`,
      ].join("\n"),
    });
    expect(result.exceptionEntryTotal).toBe(3);
    expect(result.mixinFailures).toEqual([]);
    expect(result.platforms).toEqual([]);
  });

  it("retains stack-frame artifacts and explicit loader versions with varied whitespace", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.RuntimeException: failure",
        "  at example.Main.run(Main.java:1) ~[example.jar:build.jarX]   ",
        "Fabric Loader version : 0.18.1",
        "Quilt Loader\t0.29.1",
        "NeoForge:21.1.1",
        "Forge Mod Loader version 52.0.1",
      ].join("\n"),
    });
    expect(result.exceptionChains[0]?.entries[0]?.frames[0]).toMatchObject({
      frame: "example.Main.run(Main.java:1) ~[example.jar:build.jarX]",
      artifact: "example.jar",
    });
    expect(result.platforms.map(({ platform, version }) => [platform, version])).toEqual([
      ["fabric-loader", "0.18.1"],
      ["quilt-loader", "0.29.1"],
      ["neoforge", "21.1.1"],
      ["forge", "52.0.1"],
    ]);
  });

  it("keeps four-part loader versions across separators while redacting nearby addresses", () => {
    const result = analyzeMinecraftLog({
      text: [
        "[12:00:00] [main/INFO] (FabricLoader/GameProvider) Loading Minecraft 26.3 with Fabric Loader 0.19.5.1",
        "Quilt Loader\t0.29.1.2",
        "NeoForge version   :   21.1.2.3",
        "Forge Mod Loader version 52.0.1.2",
        "[12:00:01] [main/INFO] (CHAT) Fabric Loader 203.0.113.40",
        "[12:00:02] [main/INFO]: NeoForge version   peer=203.0.113.41",
      ].join("\n"),
    });
    expect(result.platforms.map(({ version }) => version)).toEqual([
      "26.3",
      "0.19.5.1",
      "0.29.1.2",
      "21.1.2.3",
      "52.0.1.2",
    ]);
    expect(JSON.stringify(result)).not.toContain("203.0.113.");
  });

  it("extracts Paper-style events and explicit exception causes without assigning blame", () => {
    const result = analyzeMinecraftLog({
      text: [
        "[01:58:16] [Server thread/ERROR]: java.lang.RuntimeException: request failed",
        "at example-plugin.jar//com.example.Plugin.run(Plugin.kt:42) ~[?:?]",
        "Caused by: java.lang.IllegalStateException: database unavailable",
        "at java.base/java.util.Objects.requireNonNull(Objects.java:233) ~[?:?]",
      ].join("\n"),
    });

    expect(result.format).toBe("minecraft-log");
    expect(result.eventTotal).toBe(1);
    expect(result.events[0]).toMatchObject({
      line: 1,
      timestamp: "01:58:16",
      thread: "Server thread",
      level: "ERROR",
    });
    expect(result.exceptionChainTotal).toBe(1);
    expect(result.exceptionChains[0]?.deepestCause).toMatchObject({
      branch: "cause",
      type: "java.lang.IllegalStateException",
      message: "database unavailable",
    });
    expect(result.exceptionChains[0]?.entries.map((entry) => entry.branch)).toEqual([
      "primary",
      "cause",
    ]);
    expect(result.artifacts).toEqual([
      { name: "example-plugin.jar", firstLine: 2, occurrences: 1 },
    ]);
    expect(result.platforms).toEqual([]);
    expect(result.notes.join("\n")).toContain("not blame attribution");
  });

  it("keeps suppressed branches separate from the deepest explicit primary cause", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.RuntimeException: top",
        "\tat example.Top.run(Top.java:1)",
        "\tSuppressed: java.io.IOException: close failed",
        "\t\tat example.Close.run(Close.java:2)",
        "\tCaused by: java.lang.IllegalStateException: suppressed cause",
        "\t\tat example.Close.cause(Close.java:3)",
        "Caused by: java.lang.IllegalArgumentException: primary root",
        "\tat example.Root.run(Root.java:4)",
      ].join("\r\n"),
    });

    const chain = result.exceptionChains[0];
    expect(result.format).toBe("java-stacktrace");
    expect(result.processedLines).toBe(8);
    expect(chain?.entries.map((entry) => [entry.relation, entry.branch])).toEqual([
      ["thrown", "primary"],
      ["suppressed", "suppressed"],
      ["caused-by", "suppressed"],
      ["caused-by", "cause"],
    ]);
    expect(chain?.deepestCause).toMatchObject({
      branch: "cause",
      type: "java.lang.IllegalArgumentException",
      message: "primary root",
    });
  });

  it("leaves deepestCause null when there is no explicit primary Caused by entry", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.RuntimeException: top",
        "\tSuppressed: java.io.IOException: outer suppressed",
        "\t\tSuppressed: java.lang.IllegalStateException: nested suppressed",
        "\t\tCaused by: java.lang.IllegalArgumentException: nested cause",
        "\tCaused by: java.io.UncheckedIOException: outer suppressed cause",
      ].join("\n"),
    });

    expect(result.exceptionChains[0]?.deepestCause).toBeNull();
    expect(result.exceptionChains[0]?.entries.map((entry) => entry.branch)).toEqual([
      "primary",
      "suppressed",
      "suppressed",
      "suppressed",
      "suppressed",
    ]);
  });

  it("tracks nested suppressed ancestry until a true primary cause is reached", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.RuntimeException: top",
        "\tSuppressed: java.io.IOException: outer suppressed",
        "\t\tSuppressed: java.lang.IllegalStateException: nested suppressed",
        "\t\tCaused by: java.lang.IllegalArgumentException: nested cause",
        "\tCaused by: java.io.UncheckedIOException: outer suppressed cause",
        "Caused by: java.lang.AssertionError: primary root",
      ].join("\n"),
    });

    const chain = result.exceptionChains[0];
    expect(chain?.entries.map((entry) => [entry.relation, entry.branch])).toEqual([
      ["thrown", "primary"],
      ["suppressed", "suppressed"],
      ["suppressed", "suppressed"],
      ["caused-by", "suppressed"],
      ["caused-by", "suppressed"],
      ["caused-by", "cause"],
    ]);
    expect(chain?.deepestCause).toMatchObject({
      line: 6,
      type: "java.lang.AssertionError",
      message: "primary root",
    });
  });

  it("joins stack traces whose continuation lines repeat the Minecraft log prefix", () => {
    const result = analyzeMinecraftLog({
      text: [
        "[11:18:33] [Render thread/ERROR] [examplemod]: java.lang.RuntimeException: wrapper",
        "[11:18:33] [Render thread/ERROR] [examplemod]: \tat knot//example.Client.start(Client.java:5)",
        "[11:18:33] [Render thread/ERROR] [examplemod]: Caused by: java.lang.NoClassDefFoundError: example/Missing",
        "[11:18:33] [Render thread/ERROR] [examplemod]: \tat knot//example.Client.load(Client.java:6)",
      ].join("\n"),
    });

    expect(result.eventTotal).toBe(4);
    expect(result.exceptionChainTotal).toBe(1);
    expect(result.exceptionChains[0]?.entries).toHaveLength(2);
    expect(result.exceptionChains[0]?.deepestCause?.type).toBe("java.lang.NoClassDefFoundError");
  });

  it("does not attach frames that occur after an unrelated non-log line", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.RuntimeException: first",
        "\tat example.First.run(First.java:1)",
        "unrelated separator",
        "\tat example.Unrelated.run(Unrelated.java:2)",
      ].join("\n"),
    });

    expect(result.exceptionChainTotal).toBe(1);
    expect(result.stackFrameTotal).toBe(1);
    expect(result.exceptionChains[0]?.entries[0]?.frames).toEqual([
      expect.objectContaining({ frame: "example.First.run(First.java:1)" }),
    ]);
  });

  it("extracts crash metadata and only explicit platform version statements", () => {
    const result = analyzeMinecraftLog({
      text: [
        "---- Minecraft Crash Report ----",
        "Description: Rendering screen",
        "Minecraft Version: 1.2.3.4",
        "Java Version: 25.0.2, Eclipse Adoptium",
        "Operating System: Windows 11 (amd64)",
        "[22:51:46 INFO]: Booting up Velocity 3.5.0-SNAPSHOT (git-a7581821-b605)...",
        "[22:51:47 INFO]: This server is running Paper version 1.21.11-132@c5eb079",
      ].join("\n"),
    });

    expect(result.format).toBe("crash-report");
    expect(result.crashReport).toEqual({
      description: "Rendering screen",
      minecraftVersion: "1.2.3.4",
      javaVersion: "25.0.2, Eclipse Adoptium",
      operatingSystem: "Windows 11 (amd64)",
    });
    expect(result.platforms).toEqual([
      { platform: "minecraft", version: "1.2.3.4", line: 3 },
      { platform: "velocity", version: "3.5.0-SNAPSHOT", line: 6 },
      { platform: "paper", version: "1.21.11-132@c5eb079", line: 7 },
    ]);
  });

  it.each(["", "2026-10-24T12:00:00Z ", "Client tests\tRun client\t2026-10-24T12:00:00Z "])(
    "retains explicit game versions from loading and server startup statements with prefix %j",
    (prefix) => {
      const lines = [
        "[12:00:00] [main/INFO]: Loading Minecraft 1.21.2 with Fabric Loader 0.19.5",
        "[12:00:01] [Server thread/INFO]: Starting integrated minecraft server version 1.21.2",
        "[12:00:02] [main/INFO]: Loading Minecraft 26.1 with Fabric Loader 0.19.5",
        "[12:00:03] [Server thread/INFO]: Starting integrated minecraft server version 26.1",
        "[12:00:04] [Server thread/INFO]: Starting minecraft server version 26.3",
        "[12:00:05] [Server thread/INFO]: Starting integrated minecraft server version 1.21.11",
      ];
      const result = analyzeMinecraftLog({ text: lines.map((line) => prefix + line).join("\n") });

      expect(result.platforms).toEqual([
        { platform: "minecraft", version: "1.21.2", line: 1 },
        { platform: "fabric-loader", version: "0.19.5", line: 1 },
        { platform: "minecraft", version: "26.1", line: 3 },
        { platform: "minecraft", version: "26.3", line: 5 },
        { platform: "minecraft", version: "1.21.11", line: 6 },
      ]);
      expect(result.events.map(({ message }) => message)).toEqual(
        lines.map((line) => line.slice(line.indexOf(": ") + 2)),
      );
      expect(result.crashReport).toBeNull();
      expect(result.analysisComplete).toBe(true);
    },
  );

  it("separates parenthesized loggers from Fabric startup and failure messages", () => {
    const result = analyzeMinecraftLog({
      text: [
        "[12:00:00] [main/INFO] (FabricLoader/GameProvider) Loading Minecraft 26.3 with Fabric Loader 0.19.5",
        "[12:00:01] [Server thread/INFO] (Minecraft) Starting integrated minecraft server version 1.21.11",
        "[12:00:02] [main/ERROR] (FabricLoader/Mixin) Mixin apply for mod demo failed",
      ].join("\n"),
    });

    expect(result.events[0]).toMatchObject({
      logger: "FabricLoader/GameProvider",
      message: "Loading Minecraft 26.3 with Fabric Loader 0.19.5",
    });
    expect(result.platforms).toEqual([
      { platform: "minecraft", version: "26.3", line: 1 },
      { platform: "fabric-loader", version: "0.19.5", line: 1 },
      { platform: "minecraft", version: "1.21.11", line: 2 },
    ]);
    expect(result.components).toMatchObject([{ kind: "mod", id: "demo", firstLine: 3 }]);
  });

  it("bounds game-version statements and does not infer versions from mentions", () => {
    const result = analyzeMinecraftLog({
      text: [
        "This mod supports Minecraft 26.3",
        "Loading Minecraft assets for 26.3",
        "[12:00:00] [main/INFO]: Loading Minecraft 1.2.3.4 with Fabric Loader 0.19.5 peer=203.0.113.42",
        "[12:00:01] [Server thread/INFO]: Starting integrated minecraft server version 1.2.3.4",
        "[12:00:02] [Server thread/INFO]: Starting minecraft server version 26.3",
      ].join("\n"),
      limits: { maxPlatforms: 2 },
    });

    expect(result.platforms).toEqual([
      { platform: "minecraft", version: "1.2.3.4", line: 3 },
      { platform: "fabric-loader", version: "0.19.5", line: 3 },
    ]);
    expect(result.exceededLimits).toContain("maxPlatforms");
    expect(result.analysisComplete).toBe(false);
    expect(JSON.stringify(result)).not.toContain("203.0.113.42");
    expect(result.crashReport).toBeNull();
  });

  it("keeps chat as events without treating quoted diagnostics or prose as runtime evidence", () => {
    const result = analyzeMinecraftLog({
      text: [
        "[12:01:01] [Server thread/INFO]: <Alex> Thanks for mod support",
        "[12:01:02] [Server thread/INFO]: <Alex> Fabric Loader is helpful",
        "[12:01:03] [Render thread/INFO]: [CHAT] <Alex> Mixin apply for mod fake failed",
        "[12:01:04] [main/INFO] [CHAT]: Fabric Loader 203.0.113.42 fake.jar",
        "[12:01:05] [Render thread/INFO] (Minecraft) [CHAT] <Alex> Mixin apply for mod fake failed in fake.jar",
        "[12:01:06] [main/INFO] (CHAT) Fabric Loader 0.19.5 fake.jar",
        "[12:01:07] [main/INFO]: (Example) Loading Minecraft 26.3 with Fabric Loader 0.19.5",
        "Fabric Loader is helpful",
        "A guide for mod support provided by 'Alex' mentions Fabric Loader 0.18.1",
      ].join("\n"),
    });

    expect(result.events).toHaveLength(7);
    expect(result.events[3]?.message).toBe("Fabric Loader [IP_REDACTED] fake.jar");
    expect(result.events[4]?.logger).toBe("Minecraft");
    expect(result.events[5]?.logger).toBe("CHAT");
    expect(result.events[6]?.logger).toBeNull();
    expect(result.platforms).toEqual([]);
    expect(result.components).toEqual([]);
    expect(result.artifacts).toEqual([]);
  });

  it("extracts only explicitly named mod and plugin components", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.RuntimeException: failed",
        "at hiddenpackage.internal.Component.run(Component.java:1)",
        "Could not execute entrypoint stage 'client' due to errors, provided by 'emotecraft'!",
        "Mixin apply for mod examplemod failed",
        "[12:01:05] [Server thread/ERROR]: Error occurred while enabling ExamplePlugin v1.2.3",
        "Caused by: java.lang.RuntimeException: Could not execute entrypoint stage 'client' due to errors, provided by 'emotecraft'!",
      ].join("\n"),
    });

    expect(result.components).toEqual([
      { id: "emotecraft", kind: "mod", firstLine: 3, occurrences: 2 },
      { id: "examplemod", kind: "mod", firstLine: 4, occurrences: 1 },
      { id: "ExamplePlugin", kind: "plugin", firstLine: 5, occurrences: 1 },
    ]);
    expect(result.components.map((entry) => entry.id)).not.toContain("hiddenpackage");
  });

  it("extracts bounded facts from explicit Mixin runtime failure messages", () => {
    const result = analyzeMinecraftLog({
      text: [
        "org.spongepowered.asm.mixin.transformer.throwables.MixinTransformerError: An unexpected critical error was encountered",
        "Caused by: org.spongepowered.asm.mixin.throwables.MixinApplyError: Mixin [example.mixins.json:InventoryMixin] FAILED during APPLY",
        "Caused by: org.spongepowered.asm.mixin.transformer.throwables.InvalidMixinException: @Shadow field leftPos was not located in the target class net.minecraft.client.gui.screens.inventory.InventoryScreen. No refMap loaded.",
        "org.spongepowered.asm.mixin.injection.throwables.InvalidInjectionException: Critical injection failure: @Inject annotation on openWardrobe could not find any targets matching 'mouseClicked' in net/minecraft/client/gui/screens/inventory/InventoryScreen. No refMap loaded.",
        "org.spongepowered.asm.mixin.injection.throwables.InjectionError: Critical injection failure: Redirector hideArmor(Lnet/minecraft/class_1304;)V in example.client.mixins.json:PlayerRendererMixin from mod example failed injection check, (0/1) succeeded. Scanned 0 target(s). No refMap loaded.",
        "org.spongepowered.asm.mixin.transformer.throwables.IllegalClassLoadError: example.mixin.PlayerRendererMixinKt is in a defined mixin package example.mixin.* owned by example.client.mixins.json and cannot be referenced directly",
        "org.spongepowered.asm.mixin.transformer.throwables.InvalidMixinException: Mixin example.client.mixins.json:ExampleMixin from mod example contains non-private static field Companion:Lexample/mixin/ExampleMixin$Companion;",
      ].join("\n"),
    });

    expect(result.components).toEqual([
      { id: "example", kind: "mod", firstLine: 5, occurrences: 2 },
    ]);
    expect(result.mixinFailureTotal).toBe(5);
    expect(result.retainedMixinFailureCount).toBe(5);
    expect(result.omittedMixinFailureCount).toBe(0);
    expect(result.mixinFailures).toEqual([
      expect.objectContaining({
        line: 3,
        relation: "caused-by",
        branch: "cause",
        exceptionType: "org.spongepowered.asm.mixin.transformer.throwables.InvalidMixinException",
        category: "shadow-target-not-found",
        subject: "leftPos",
        memberKind: "field",
        targetMember: "leftPos",
        targetClass: "net.minecraft.client.gui.screens.inventory.InventoryScreen",
        noRefmapReported: true,
      }),
      expect.objectContaining({
        line: 4,
        category: "injection-target-not-found",
        subject: "openWardrobe",
        annotation: "Inject",
        selector: "mouseClicked",
        targetClass: "net/minecraft/client/gui/screens/inventory/InventoryScreen",
        noRefmapReported: true,
      }),
      expect.objectContaining({
        line: 5,
        category: "injection-check-failed",
        subject: "Redirector hideArmor(Lnet/minecraft/class_1304;)V",
        mixinConfig: "example.client.mixins.json:PlayerRendererMixin",
        succeeded: 0,
        required: 1,
        scannedTargets: 0,
        noRefmapReported: true,
      }),
      expect.objectContaining({
        line: 6,
        category: "mixin-package-class-load",
        subject: "example.mixin.PlayerRendererMixinKt",
        mixinPackage: "example.mixin.*",
        mixinConfig: "example.client.mixins.json",
        noRefmapReported: false,
      }),
      expect.objectContaining({
        line: 7,
        category: "invalid-static-member",
        subject: "example.client.mixins.json:ExampleMixin from mod example",
        memberKind: "field",
        targetMember: "Companion:Lexample/mixin/ExampleMixin$Companion;",
        noRefmapReported: false,
      }),
    ]);
    expect(result.mixinFailures.map((failure) => failure.category)).not.toContain(
      "mixin-apply-error",
    );
    expect(result.notes.join("\n")).toContain("do not identify blame");
  });

  it("does not infer Mixin failures from wrappers, lookalike exceptions, or generic messages", () => {
    const result = analyzeMinecraftLog({
      text: [
        "org.spongepowered.asm.mixin.transformer.throwables.MixinTransformerError: An unexpected critical error was encountered",
        "Caused by: org.spongepowered.asm.mixin.throwables.MixinApplyError: Mixin [example.mixins.json:ExampleMixin] FAILED during APPLY",
        "example.InvalidMixinException: @Shadow field value was not located in the target class example.Target. No refMap loaded.",
        "org.spongepowered.asm.mixin.transformer.throwables.InvalidMixinException: a different validation message",
        "[12:00:00 ERROR]: @Inject annotation on handler could not find any targets matching 'run' in example/Target. No refMap loaded.",
      ].join("\n"),
    });

    expect(result.mixinFailureTotal).toBe(0);
    expect(result.mixinFailures).toEqual([]);
  });

  it("reports omitted Mixin failure evidence and only permits lowering its limit", () => {
    const failure =
      "org.spongepowered.asm.mixin.transformer.throwables.InvalidMixinException: @Shadow field value was not located in the target class example.Target.";
    const result = analyzeMinecraftLog({
      text: [failure, failure, failure].join("\n"),
      limits: { maxMixinFailures: 2 },
    });
    const resolved = resolveMinecraftLogAnalysisLimits({
      maxMixinFailures: defaultMinecraftLogAnalysisLimits.maxMixinFailures + 1,
    });

    expect(result.mixinFailureTotal).toBe(3);
    expect(result.retainedMixinFailureCount).toBe(2);
    expect(result.omittedMixinFailureCount).toBe(1);
    expect(result.exceededLimits).toContain("maxMixinFailures");
    expect(result.analysisComplete).toBe(false);
    expect(resolved.maxMixinFailures).toBe(defaultMinecraftLogAnalysisLimits.maxMixinFailures);
  });

  it("redacts and bounds extracted Mixin labels and keeps oversized counts non-numeric", () => {
    const hugeCount = "9".repeat(100);
    const result = analyzeMinecraftLog({
      text: [
        "org.spongepowered.asm.mixin.transformer.throwables.InvalidMixinException: Mixin token=hunter2 contains non-private static field Companion:Lexample/mixin/VeryLongCompanionName;",
        `org.spongepowered.asm.mixin.injection.throwables.InjectionError: Critical injection failure: Redirector veryLongHandlerName()V in example.mixins.json:Mixin failed injection check, (${hugeCount}/${hugeCount}) succeeded. Scanned ${hugeCount} target(s).`,
      ].join("\n"),
      limits: { maxTextCharacters: 16 },
    });
    const serialized = JSON.stringify(result);

    expect(result.mixinFailures).toHaveLength(2);
    expect(serialized).not.toContain("hunter2");
    expect(serialized).toContain("[REDACTED]");
    expect(result.mixinFailures[0]?.subject.length).toBeLessThanOrEqual(16);
    expect(result.mixinFailures[0]?.targetMember?.length).toBeLessThanOrEqual(16);
    expect(result.mixinFailures[1]).toMatchObject({
      succeeded: null,
      required: null,
      scannedTargets: null,
    });
    const retainedValues = [
      ...result.exceptionChains.flatMap((chain) =>
        chain.entries.flatMap((entry) => [entry.type, entry.message]),
      ),
      ...result.mixinFailures.flatMap((failure) => [
        failure.exceptionType,
        failure.subject,
        failure.annotation,
        failure.targetClass,
        failure.targetMember,
        failure.selector,
        failure.mixinPackage,
        failure.mixinConfig,
      ]),
    ].filter((value): value is string => typeof value === "string");
    expect(retainedValues.reduce((total, value) => total + value.length, 0)).toBe(
      result.retainedTextCharacters,
    );
  });

  it("collapses matching Paper NoClassDefFoundError and ClassNotFoundException evidence", () => {
    const result = analyzeMinecraftLog({
      text: [
        "[12:00:00] [Server thread/ERROR]: java.lang.NoClassDefFoundError: com/example/api/MissingService",
        "\tat sample-plugin.jar//com.example.SamplePlugin.onEnable(SamplePlugin.java:12) ~[sample-plugin.jar:?]",
        "Caused by: java.lang.ClassNotFoundException: com.example.api.MissingService",
        "\tat org.bukkit.plugin.java.PluginClassLoader.loadClass(PluginClassLoader.java:150)",
      ].join("\n"),
    });

    expect(result.classLoadingFailureTotal).toBe(1);
    expect(result.retainedClassLoadingFailureCount).toBe(1);
    expect(result.omittedClassLoadingFailureCount).toBe(0);
    expect(result.classLoadingFailures).toEqual([
      {
        category: "missing-class",
        symbol: "com.example.api.MissingService",
        chainStartLine: 1,
        evidence: [
          {
            line: 1,
            relation: "thrown",
            branch: "primary",
            exceptionType: "java.lang.NoClassDefFoundError",
          },
          {
            line: 3,
            relation: "caused-by",
            branch: "cause",
            exceptionType: "java.lang.ClassNotFoundException",
          },
        ],
        firstFrame: {
          line: 2,
          frame:
            "sample-plugin.jar//com.example.SamplePlugin.onEnable(SamplePlugin.java:12) ~[sample-plugin.jar:?]",
          artifact: "sample-plugin.jar",
        },
      },
    ]);
    expect(result.notes.join("\n")).toContain("not proof of a dependency");
  });

  it("distinguishes explicit Fabric class-initialization failure wording", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.RuntimeException: Could not execute entrypoint stage 'client'",
        "Caused by: java.lang.NoClassDefFoundError: Could not initialize class com/example/client/RenderHooks",
        "\tat example-mod.jar//com.example.client.ExampleClient.onInitializeClient(ExampleClient.java:20)",
        "Caused by: java.lang.ClassNotFoundException: com.example.client.RenderHooks",
      ].join("\n"),
    });

    expect(result.classLoadingFailureTotal).toBe(1);
    expect(result.classLoadingFailures[0]).toMatchObject({
      category: "initialization-failed",
      symbol: "com.example.client.RenderHooks",
      chainStartLine: 1,
      evidence: [
        expect.objectContaining({ exceptionType: "java.lang.NoClassDefFoundError", line: 2 }),
        expect.objectContaining({ exceptionType: "java.lang.ClassNotFoundException", line: 4 }),
      ],
      firstFrame: expect.objectContaining({ artifact: "example-mod.jar", line: 3 }),
    });
  });

  it("does not turn other linkage, dependency, Mixin, wrapper, or malformed messages into class-loading failures", () => {
    const result = analyzeMinecraftLog({
      text: [
        "org.bukkit.plugin.UnknownDependencyException: Missing dependency ExampleAPI",
        "java.lang.NoSuchMethodError: com.example.Api.run()V",
        "java.lang.NoSuchFieldError: INSTANCE",
        "java.lang.UnsupportedClassVersionError: com/example/NewPlugin",
        "org.spongepowered.asm.mixin.transformer.throwables.InvalidMixinException: java.lang.NoClassDefFoundError: com/example/MixinTarget",
        "java.lang.RuntimeException: ClassNotFoundException: com.example.Wrapped",
        "example.NoClassDefFoundError: com/example/Lookalike",
        "java.lang.NoClassDefFoundError: com/example/Wrong (wrong name: other/example/Wrong)",
        "java.lang.NoClassDefFoundError: Could not initialize class",
      ].join("\n"),
    });

    expect(result.classLoadingFailureTotal).toBe(0);
    expect(result.classLoadingFailures).toEqual([]);
  });

  it("bounds class-loading failures and only permits lowering their published limit", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.NoClassDefFoundError: example/First",
        "java.lang.ClassNotFoundException: example.Second",
        "java.lang.NoClassDefFoundError: example/Third",
      ].join("\n"),
      limits: { maxClassLoadingFailures: 2 },
    });
    const resolved = resolveMinecraftLogAnalysisLimits({
      maxClassLoadingFailures: defaultMinecraftLogAnalysisLimits.maxClassLoadingFailures + 1,
    });

    expect(result.classLoadingFailureTotal).toBe(3);
    expect(result.retainedClassLoadingFailureCount).toBe(2);
    expect(result.omittedClassLoadingFailureCount).toBe(1);
    expect(result.exceededLimits).toContain("maxClassLoadingFailures");
    expect(result.analysisComplete).toBe(false);
    expect(resolved.maxClassLoadingFailures).toBe(
      defaultMinecraftLogAnalysisLimits.maxClassLoadingFailures,
    );
  });

  it("does not retain partial class symbols or frames from line-bounded input", () => {
    const exception = "java.lang.NoClassDefFoundError: com/example/PartialSymbol";
    const partialSymbol = analyzeMinecraftLog({
      text: [
        exception,
        `\tat private-plugin.jar//com.example.${"A".repeat(100)}.run(Test.java:1)`,
      ].join("\n"),
      limits: { maxLineCharacters: exception.length - 4 },
    });
    const completeException = "java.lang.NoClassDefFoundError: com/example/CompleteSymbol";
    const partialFrame = analyzeMinecraftLog({
      text: [
        completeException,
        `\tat private-plugin.jar//com.example.${"B".repeat(100)}.run(Test.java:1)`,
      ].join("\n"),
      limits: { maxLineCharacters: completeException.length },
    });

    expect(partialSymbol.exceededLimits).toContain("maxLineCharacters");
    expect(partialSymbol.classLoadingFailureTotal).toBe(0);
    expect(partialFrame.classLoadingFailureTotal).toBe(1);
    expect(partialFrame.classLoadingFailures[0]?.firstFrame).toBeNull();
  });

  it("redacts and bounds the first directly associated class-loading frame", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.NoClassDefFoundError: com/example/VeryLongMissingServiceName",
        "\tat C:\\Users\\Private User\\server\\plugins\\private-plugin.jar//com.example.Plugin.load(Plugin.java:7)",
      ].join("\n"),
      limits: { maxTextCharacters: 32 },
    });
    const serialized = JSON.stringify(result);
    const failure = result.classLoadingFailures[0];

    expect(failure?.symbol.length).toBeLessThanOrEqual(32);
    expect(failure?.firstFrame?.frame.length).toBeLessThanOrEqual(32);
    expect(failure?.firstFrame?.artifact).toBe("private-plugin.jar");
    expect(serialized).not.toContain("Private User");
    expect(serialized).toContain("[USER_PATH]");
  });

  it("redacts credentials, IP addresses, and absolute user paths before retaining output", () => {
    const result = analyzeMinecraftLog({
      text: [
        '[12:00:00] [Server thread/ERROR]: java.lang.RuntimeException: password=hunter2 pass\u200bword=hidden token: abc123 peer=203.0.113.7:25565 local=::1 invalid=999.999.999.999 single=/private-root quoted="C:\\Users\\Quoted User" unc="\\\\private-server\\private-share\\file.log"',
        "at C:\\Users\\alice\\server\\plugins\\private-plugin.jar//example.Plugin.run(Plugin.java:1)",
        "Caused by: java.io.IOException: file=/home/alice/server/logs/latest.log Authorization: Basic basic-value dsn=https://dbuser:dbpass@198.51.100.4/database",
        "[12:00:01 ERROR]: Cookie: session=private-cookie",
        "at C:\\Users\\Alice Smith\\server\\plugins\\space-plugin.jar//example.Space.run(Space.java:2)",
        "Connect to [2001:db8::1]:25565 with api_key=private",
      ].join("\n"),
    });
    const serialized = JSON.stringify(result);

    expect(result.redactedValueCount).toBeGreaterThanOrEqual(7);
    expect(serialized).not.toContain("hunter2");
    expect(serialized).not.toContain("hidden");
    expect(serialized).not.toContain("abc123");
    expect(serialized).not.toContain("203.0.113.7");
    expect(serialized).not.toContain("198.51.100.4");
    expect(serialized).not.toContain("2001:db8::1");
    expect(serialized).not.toContain("::1");
    expect(serialized).not.toContain("alice");
    expect(serialized).not.toContain("Alice Smith");
    expect(serialized).not.toContain("Quoted User");
    expect(serialized).not.toContain("private-server");
    expect(serialized).not.toContain("private-share");
    expect(serialized).not.toContain("single=/private-root");
    expect(serialized).not.toContain("basic-value");
    expect(serialized).not.toContain("dbuser");
    expect(serialized).not.toContain("dbpass");
    expect(serialized).not.toContain("private-cookie");
    expect(serialized).not.toContain("api_key=private");
    expect(serialized).toContain("[PATH]/private-plugin.jar");
    expect(serialized).toContain("[USER_PATH]/server/logs/latest.log");
    expect(serialized).toContain("[UNC_PATH]");
    expect(serialized).toContain("single=[PATH]/private-root");
    expect(serialized).toContain("[IP_REDACTED]");
    expect(serialized).toContain("999.999.999.999");
    expect(result.artifacts[0]?.name).toBe("private-plugin.jar");
  });

  it("does not expose partial URI credentials when a line limit cuts before the at-sign", () => {
    const text =
      "[12:00:00 ERROR]: java.lang.RuntimeException: dsn=https://dbuser:dbpassword-that-is-long@example.invalid";
    const result = analyzeMinecraftLog({
      text,
      limits: { maxLineCharacters: text.indexOf("is-long") + 2 },
    });
    const serialized = JSON.stringify(result);

    expect(result.exceededLimits).toContain("maxLineCharacters");
    expect(serialized).toContain("[CREDENTIALS_REDACTED]");
    expect(serialized).not.toContain("dbuser");
    expect(serialized).not.toContain("dbpassword");
  });

  it("redacts complete sensitive values before applying a line character limit", () => {
    const cases = [
      {
        text: "java.lang.RuntimeException: unc=\\\\private-server\\private-share\\latest.log",
        maxLineCharacters: "java.lang.RuntimeException: unc=\\\\private-ser".length,
        forbidden: ["private-ser", "private-share"],
      },
      {
        text: "java.lang.RuntimeException: peer=203.0.113.77:25565",
        maxLineCharacters: "java.lang.RuntimeException: peer=203.0.11".length,
        forbidden: ["203.0.11", "203.0.113.77"],
      },
      {
        text: "java.lang.RuntimeException: peer=[2001:db8::1234]:25565",
        maxLineCharacters: "java.lang.RuntimeException: peer=[2001:db8:".length,
        forbidden: ["2001:db8:", "2001:db8::1234"],
      },
      {
        text: "java.lang.RuntimeException: file=C:\\Users\\Private User\\server\\latest.log",
        maxLineCharacters: "java.lang.RuntimeException: file=C:\\Us".length,
        forbidden: ["C:\\Us", "Private User"],
      },
    ];

    for (const sample of cases) {
      const result = analyzeMinecraftLog({
        text: sample.text,
        limits: { maxLineCharacters: sample.maxLineCharacters },
      });
      const serialized = JSON.stringify(result);

      expect(result.exceededLimits).toContain("maxLineCharacters");
      expect(result.redactedValueCount).toBeGreaterThan(0);
      for (const value of sample.forbidden) {
        expect(serialized).not.toContain(value);
      }
    }
  });

  it("removes ANSI/OSC controls, unsafe C0/C1 controls, bidi overrides, and lone surrogates", () => {
    const text = [
      "\u001b]0;private title\u0007\u001b[31m[12:00:00 WARN]: warning\u001b[0m",
      "java.lang.RuntimeException: bad\u0000value\u009b31m\u202esecret\ud800\ufffe",
      "[12:00:01 ERROR]: before\u009dprivate c1 title\u009cafter",
    ].join("\r\n");
    const result = analyzeMinecraftLog({ text });
    const serialized = JSON.stringify(result);

    expect(result.processedLines).toBe(3);
    expect(serialized).not.toContain("private title");
    expect(serialized).not.toContain("private c1 title");
    expect(serialized).not.toContain("\u001b");
    expect(serialized).not.toContain("\u0000");
    expect(serialized).not.toContain("\u009b");
    expect(serialized).not.toContain("\u202e");
    expect(serialized).not.toContain("\ud800");
    expect(serialized).not.toContain("\ufffe");
    expect(serialized).toContain("�");
  });

  it("reports every reached work and retention limit", () => {
    const result = analyzeMinecraftLog({
      text: [
        "[00:00:00 INFO]: This server is running Paper version 1.21.11",
        "[00:00:01 WARN]: Booting up Velocity 3.5.0-SNAPSHOT",
        "java.lang.RuntimeException: first exception message is long",
        "at first.jar//example.First.run(First.java:1)",
        "at second.jar//example.Second.run(Second.java:2)",
        "Caused by: java.lang.IllegalStateException: second",
        "Caused by: java.lang.IllegalArgumentException: third",
        "Mixin apply for mod firstmod failed",
        "Mixin apply for mod secondmod failed",
        "java.lang.AssertionError: another chain",
        `very long line ${"x".repeat(100)}`,
        "trailing line beyond the line limit",
      ].join("\n"),
      limits: {
        maxCharacters: 1_000,
        maxLines: 11,
        maxLineCharacters: 80,
        maxEvents: 1,
        maxExceptionChains: 1,
        maxExceptionDepth: 2,
        maxExceptionEntries: 1,
        maxStackFrames: 1,
        maxPlatforms: 1,
        maxArtifacts: 1,
        maxComponents: 1,
        maxTextCharacters: 16,
        maxRetainedTextCharacters: 64,
      },
    });

    expect(result.analysisComplete).toBe(false);
    expect(result.exceededLimits).toEqual(
      expect.arrayContaining([
        "maxLines",
        "maxLineCharacters",
        "maxEvents",
        "maxExceptionChains",
        "maxExceptionDepth",
        "maxExceptionEntries",
        "maxStackFrames",
        "maxPlatforms",
        "maxArtifacts",
        "maxComponents",
        "maxTextCharacters",
        "maxRetainedTextCharacters",
      ]),
    );
    expect(result.retainedEventCount).toBe(1);
    expect(result.retainedExceptionChainCount).toBe(1);
    expect(result.retainedExceptionEntryCount).toBe(1);
    expect(result.retainedStackFrameCount).toBe(1);
    expect(result.platforms).toHaveLength(1);
    expect(result.artifacts).toHaveLength(1);
    expect(result.components).toHaveLength(1);
    expect(result.exceptionChains[0]?.entries[0]?.message?.length).toBeLessThanOrEqual(16);
    expect(result.retainedTextCharacters).toBe(64);
    const retainedValues = [
      ...result.events.flatMap((event) => [
        event.timestamp,
        event.thread,
        event.logger,
        event.message,
      ]),
      ...(result.crashReport ? Object.values(result.crashReport) : []),
      ...result.platforms.map((platform) => platform.version),
      ...result.artifacts.map((artifact) => artifact.name),
      ...result.components.map((component) => component.id),
      ...result.exceptionChains.flatMap((chain) => [
        chain.thread,
        ...(chain.deepestCause ? [chain.deepestCause.type, chain.deepestCause.message] : []),
        ...chain.entries.flatMap((entry) => [
          entry.type,
          entry.message,
          ...entry.frames.flatMap((frame) => [frame.frame, frame.artifact]),
        ]),
      ]),
    ].filter((value): value is string => typeof value === "string");
    expect(retainedValues.reduce((total, value) => total + value.length, 0)).toBe(
      result.retainedTextCharacters,
    );
  });

  it("reports maxTextCharacters when it is the only reached limit", () => {
    const result = analyzeMinecraftLog({
      text: "java.lang.RuntimeException: a deliberately long retained message",
      limits: { maxTextCharacters: 12 },
    });

    expect(result.exceededLimits).toEqual(["maxTextCharacters"]);
    expect(result.analysisComplete).toBe(false);
    expect(result.exceptionChains[0]?.entries[0]?.message).toBe("a deliberat…");
  });

  it("distinguishes JVM-collapsed frames from frames omitted by analysis limits", () => {
    const result = analyzeMinecraftLog({
      text: [
        "java.lang.RuntimeException: wrapper",
        "\tat example.Top.run(Top.java:1)",
        "\t... 7 more",
      ].join("\n"),
    });
    const entry = result.exceptionChains[0]?.entries[0];

    expect(entry).toMatchObject({ totalFrames: 1, collapsedFrames: 7, omittedFrames: 0 });
    expect(result.stackFrameTotal).toBe(1);
    expect(result.omittedStackFrameCount).toBe(0);
    expect(result.analysisComplete).toBe(true);
  });

  it("keeps adversarial collapsed-frame counts finite", () => {
    const result = analyzeMinecraftLog({
      text: ["java.lang.RuntimeException: wrapper", `\t... ${"9".repeat(1_000)} more`].join("\n"),
    });

    expect(result.exceptionChains[0]?.entries[0]?.collapsedFrames).toBe(Number.MAX_SAFE_INTEGER);
  });

  it("bounds processed input characters and safely handles empty or unknown text", () => {
    const bounded = analyzeMinecraftLog({
      text: "plain text that is not a known log format",
      limits: { maxCharacters: 10 },
    });
    const empty = analyzeMinecraftLog({ text: "" });

    expect(bounded.format).toBe("unknown");
    expect(bounded.processedCharacters).toBe(10);
    expect(bounded.exceededLimits).toContain("maxCharacters");
    expect(empty).toMatchObject({
      format: "unknown",
      inputCharacters: 0,
      processedCharacters: 0,
      processedLines: 0,
      analysisComplete: true,
    });
  });

  it("does not retain an incomplete final line cut by a global input bound", () => {
    const text = [
      "java.lang.RuntimeException: complete",
      "java.lang.IllegalStateException: peer=203.0.113.77",
    ].join("\n");
    const result = analyzeMinecraftLog({
      text,
      limits: { maxCharacters: text.indexOf("203.0.113") + 5 },
    });
    const serialized = JSON.stringify(result);

    expect(result.exceededLimits).toContain("maxCharacters");
    expect(result.exceptionChainTotal).toBe(1);
    expect(serialized).not.toContain("203.0");
    expect(serialized).not.toContain("java.lang.IllegalStateException");
  });

  it("bounds UTF-8 bytes independently from UTF-16 character count", () => {
    const result = analyzeMinecraftLog({
      text: "éé",
      limits: { maxInputBytes: 3, maxCharacters: 10 },
    });

    expect(result.processedCharacters).toBe(1);
    expect(result.processedBytes).toBe(2);
    expect(result.exceededLimits).toContain("maxInputBytes");
    expect(result.exceededLimits).not.toContain("maxCharacters");
  });

  it("only permits callers to lower published limits", () => {
    const resolved = resolveMinecraftLogAnalysisLimits({
      maxInputBytes: defaultMinecraftLogAnalysisLimits.maxInputBytes + 1,
      maxCharacters: defaultMinecraftLogAnalysisLimits.maxCharacters + 1,
      maxEvents: 2,
      maxLines: Number.NaN,
    });

    expect(resolved.maxInputBytes).toBe(defaultMinecraftLogAnalysisLimits.maxInputBytes);
    expect(resolved.maxCharacters).toBe(defaultMinecraftLogAnalysisLimits.maxCharacters);
    expect(resolved.maxEvents).toBe(2);
    expect(resolved.maxLines).toBe(defaultMinecraftLogAnalysisLimits.maxLines);
  });
});
