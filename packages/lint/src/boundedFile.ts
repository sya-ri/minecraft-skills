import {
  type BigIntStats,
  closeSync,
  constants,
  fstatSync,
  lstatSync,
  openSync,
  readSync,
} from "node:fs";

type BoundedFileIo = {
  close: (handle: number) => void;
  fstat: (handle: number) => BigIntStats;
  lstat: (path: string) => BigIntStats | undefined;
  open: (path: string, flags: number) => number;
  read: (
    handle: number,
    buffer: Buffer,
    offset: number,
    length: number,
    position: number,
  ) => number;
};

type BoundedOpenFlags = {
  readonly: number;
  noFollow: number | undefined;
  nonBlock: number | undefined;
};

type FileReadErrors = {
  notRegular: string;
  tooLarge: string;
  openFailed: string;
  changedBefore: string;
  changedDuring: string;
  invalidLength: string;
};

export type BoundedFileIoOverrides = Partial<BoundedFileIo> & {
  /** Bind a directory scan's byte accounting to the file we actually open. */
  expectedPathSnapshot?: BigIntStats;
  openFlags?: BoundedOpenFlags;
};

const defaultIo: BoundedFileIo = {
  close: closeSync,
  fstat: (handle) => fstatSync(handle, { bigint: true }),
  lstat: (path) => lstatSync(path, { bigint: true, throwIfNoEntry: false }),
  open: openSync,
  read: readSync,
};

const defaultOpenFlags: BoundedOpenFlags = {
  readonly: constants.O_RDONLY,
  noFollow: typeof constants.O_NOFOLLOW === "number" ? constants.O_NOFOLLOW : undefined,
  nonBlock: typeof constants.O_NONBLOCK === "number" ? constants.O_NONBLOCK : undefined,
};

function sameFileSnapshot(left: BigIntStats, right: BigIntStats): boolean {
  return (
    left.dev === right.dev &&
    left.ino === right.ino &&
    left.mode === right.mode &&
    left.nlink === right.nlink &&
    left.size === right.size &&
    left.mtimeNs === right.mtimeNs &&
    left.ctimeNs === right.ctimeNs
  );
}

function pathMatchesSnapshot(filePath: string, snapshot: BigIntStats, io: BoundedFileIo): boolean {
  try {
    const status = io.lstat(filePath);
    return Boolean(
      status?.isFile() && !status.isSymbolicLink() && sameFileSnapshot(status, snapshot),
    );
  } catch {
    return false;
  }
}

function safeOpenFlags(flags: BoundedOpenFlags): number {
  return flags.readonly | (flags.noFollow ?? 0) | (flags.nonBlock ?? 0);
}

/** Read one stable regular file. Reject links and special files before opening them. */
export function readBoundedFile(
  filePath: string,
  maxBytes: number,
  errors: FileReadErrors,
  overrides: BoundedFileIoOverrides = {},
): Buffer {
  const { expectedPathSnapshot, openFlags = defaultOpenFlags, ...ioOverrides } = overrides;
  const io = { ...defaultIo, ...ioOverrides };

  let pathBefore: BigIntStats | undefined;
  try {
    pathBefore = io.lstat(filePath);
  } catch {
    pathBefore = undefined;
  }
  if (!pathBefore?.isFile() || pathBefore.isSymbolicLink()) {
    throw new Error(errors.notRegular);
  }
  if (expectedPathSnapshot && !sameFileSnapshot(expectedPathSnapshot, pathBefore)) {
    throw new Error(errors.changedBefore);
  }
  if (BigInt(maxBytes) < pathBefore.size) {
    throw new Error(errors.tooLarge);
  }

  let file: number;
  try {
    file = io.open(filePath, safeOpenFlags(openFlags));
  } catch {
    throw new Error(errors.openFailed);
  }
  try {
    const descriptorBefore = io.fstat(file);
    if (
      !descriptorBefore.isFile() ||
      !sameFileSnapshot(pathBefore, descriptorBefore) ||
      !pathMatchesSnapshot(filePath, pathBefore, io)
    ) {
      throw new Error(errors.changedBefore);
    }
    if (BigInt(maxBytes) < descriptorBefore.size) {
      throw new Error(errors.tooLarge);
    }

    const contents = Buffer.allocUnsafe(Number(descriptorBefore.size));
    let offset = 0;
    while (offset < contents.byteLength) {
      const remaining = contents.byteLength - offset;
      const bytesRead = io.read(file, contents, offset, remaining, offset);
      if (!Number.isSafeInteger(bytesRead) || bytesRead < 0 || remaining < bytesRead) {
        throw new Error(errors.invalidLength);
      }
      if (bytesRead === 0) break;
      offset += bytesRead;
    }

    const descriptorAfter = io.fstat(file);
    if (
      offset !== contents.byteLength ||
      !descriptorAfter.isFile() ||
      !sameFileSnapshot(descriptorBefore, descriptorAfter) ||
      !pathMatchesSnapshot(filePath, pathBefore, io)
    ) {
      throw new Error(errors.changedDuring);
    }
    return contents;
  } finally {
    io.close(file);
  }
}

export function readBoundedArchiveFile(
  filePath: string,
  maxBytes: number,
  { command, extension }: { command: string; extension: string },
  overrides?: BoundedFileIoOverrides,
): Buffer {
  return readBoundedFile(
    filePath,
    maxBytes,
    {
      notRegular: `${command} requires a regular local ${extension} file`,
      tooLarge: `${command} refuses archives larger than ${maxBytes} bytes`,
      openFailed: `${command} could not open the requested ${extension} file`,
      changedBefore: `${command} archive changed before it could be read safely`,
      changedDuring: `${command} archive changed while it was being read`,
      invalidLength: `${command} received an invalid local file read length`,
    },
    overrides,
  );
}
