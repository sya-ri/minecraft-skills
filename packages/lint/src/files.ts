// Filesystem adapters shared by the regular CLI and the standalone linter.
export {
  type BoundedFileIoOverrides,
  readBoundedArchiveFile,
  readBoundedFile,
} from "./boundedFile.js";
export { readBoundedPngFile, readFilePrefix } from "./filePrefix.js";
export { readMixinConfigCliFiles } from "./mixinConfigFiles.js";
export {
  classifyProjectEntry,
  readDatapackProjectFiles,
  readProjectFiles,
} from "./projectFiles.js";
export { readResourcepackProjectFiles } from "./resourcepackProjectFiles.js";
export { readBoundedServerProperties } from "./serverPropertiesFile.js";
