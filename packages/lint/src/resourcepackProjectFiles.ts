import {
  defaultResourcepackPngValidationLimits,
  defaultResourcepackProjectValidationLimits,
  type ResourcepackPngValidationLimits,
  type ResourcepackProjectValidationLimits,
  vorbisIdentificationPageBytes,
} from "@minecraft-skills/catalog";
import { readBoundedPngFile, readFilePrefix } from "./filePrefix.js";
import { ProjectScanLimitError, readProjectFiles } from "./projectFiles.js";

type ProjectScanLimits = Pick<
  ResourcepackProjectValidationLimits,
  | "maxBinaryContentBytes"
  | "maxContentDepth"
  | "maxFiles"
  | "maxPathLength"
  | "maxTextContentCharacters"
>;

export function readResourcepackProjectFiles(
  root: string,
  limits: ProjectScanLimits = defaultResourcepackProjectValidationLimits,
  pngLimits: Pick<
    ResourcepackPngValidationLimits,
    "maxInputBytes"
  > = defaultResourcepackPngValidationLimits,
  rootEntries?: readonly string[],
): Array<{ path: string; content?: string | Uint8Array }> {
  let binaryBytes = 0;
  return readProjectFiles<Uint8Array>(root, limits, /\.(?:json|mcmeta)$/i, {
    rootEntries,
    readBinary(path, fullPath) {
      if (path.toLowerCase().endsWith(".ogg")) {
        const remainingBinaryBytes = limits.maxBinaryContentBytes - binaryBytes;
        if (remainingBinaryBytes < vorbisIdentificationPageBytes) {
          throw new ProjectScanLimitError(
            `resourcepack validate-project refuses binary content larger than the remaining ${remainingBinaryBytes}-byte project budget`,
          );
        }
        const content = readFilePrefix(fullPath, vorbisIdentificationPageBytes);
        binaryBytes += content.byteLength;
        return content;
      } else if (path.toLowerCase().endsWith(".png")) {
        const remainingBinaryBytes = limits.maxBinaryContentBytes - binaryBytes;
        if (remainingBinaryBytes < 1) {
          throw new ProjectScanLimitError(
            "resourcepack validate-project refuses PNG content because the project binary-content budget is exhausted",
          );
        }
        const readLimit = Math.min(pngLimits.maxInputBytes, remainingBinaryBytes);
        const pngContent = readBoundedPngFile(fullPath, readLimit, "resourcepack validate-project");
        if (pngContent.byteLength > remainingBinaryBytes) {
          throw new ProjectScanLimitError(
            `resourcepack validate-project refuses PNG content larger than the remaining ${remainingBinaryBytes}-byte project budget`,
          );
        }
        binaryBytes += pngContent.byteLength;
        return pngContent;
      }
      return undefined;
    },
  });
}
