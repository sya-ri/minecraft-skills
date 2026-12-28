import { type BoundedFileIoOverrides, readBoundedFile } from "@minecraft-skills/lint/files";

export type FabricModJarFileIoOverrides = BoundedFileIoOverrides;

export function readFabricModJarFile(
  filePath: string,
  maxBytes: number,
  overrides?: FabricModJarFileIoOverrides,
): Buffer {
  return readBoundedFile(
    filePath,
    maxBytes,
    {
      notRegular: "fabric validate-mod requires a regular local .jar file",
      tooLarge: `fabric validate-mod refuses archives larger than ${maxBytes} bytes`,
      openFailed: "fabric validate-mod could not open the requested JAR file",
      changedBefore: "fabric validate-mod archive changed before it could be read",
      changedDuring: "fabric validate-mod archive changed while it was being read",
      invalidLength: "fabric validate-mod received an invalid local file read length",
    },
    overrides,
  );
}
