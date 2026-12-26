import { defaultServerPropertiesValidationLimits } from "@minecraft-skills/catalog";
import { type BoundedFileIoOverrides, readBoundedFile } from "./boundedFile.js";

export function readBoundedServerProperties(
  filePath: string,
  overrides?: BoundedFileIoOverrides,
): string {
  const { maxInputBytes } = defaultServerPropertiesValidationLimits;
  const contents = readBoundedFile(
    filePath,
    maxInputBytes,
    {
      notRegular: "server validate-properties requires a regular, non-symlink local file",
      tooLarge: `server validate-properties refuses files larger than ${maxInputBytes} bytes`,
      openFailed: "server validate-properties could not safely open a regular local file",
      changedBefore: "server validate-properties file identity changed before it could be read",
      changedDuring: "server validate-properties file identity changed while it was being read",
      invalidLength: "server validate-properties received an invalid local file read length",
    },
    overrides,
  );
  try {
    // Like Java's UTF-8 InputStreamReader, preserve U+FEFF as part of the first key.
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(contents);
  } catch {
    throw new Error("server validate-properties requires strict UTF-8 input");
  }
}
