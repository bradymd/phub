const path = require('path');
const fs = require('fs').promises;
const fsSync = require('fs');

/**
 * Join a renderer-supplied relative path onto a trusted base directory and
 * guarantee the result stays inside that base.
 */
function safeJoin(baseDir, relativePath) {
  const resolvedBase = path.resolve(baseDir);
  const target = path.resolve(resolvedBase, relativePath || '');
  if (target !== resolvedBase && !target.startsWith(resolvedBase + path.sep)) {
    throw new Error('Path escapes allowed directory');
  }
  return target;
}

async function atomicWriteFile(targetPath, content, encoding) {
  const dir = path.dirname(targetPath);
  await fs.mkdir(dir, { recursive: true });
  const tempPath = path.join(
    dir,
    `.${path.basename(targetPath)}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`
  );

  try {
    await fs.writeFile(tempPath, content, encoding);
    await fs.rename(tempPath, targetPath);
  } catch (err) {
    try {
      await fs.unlink(tempPath);
    } catch {}
    throw err;
  }
}

function rememberSelectedPath(filePath, grantSet) {
  if (filePath) {
    grantSet.add(path.resolve(filePath));
  }
}

function assertSelectedPath(filePath, grantSet) {
  const resolved = path.resolve(filePath || '');
  if (!grantSet.has(resolved)) {
    throw new Error('File path was not selected in this session');
  }
  return resolved;
}

/**
 * Delete decrypted copies of documents opened in external apps.
 * `temp` holds them today; `.temp` is where older versions put them.
 * Synchronous so it can run from the will-quit handler. Never throws.
 */
function clearDecryptedTempDirs(hubDir) {
  for (const name of ['temp', '.temp']) {
    try {
      fsSync.rmSync(path.join(hubDir, name), { recursive: true, force: true });
    } catch (err) {
      console.error(`Failed to clear ${name} directory:`, err);
    }
  }
}

module.exports = {
  clearDecryptedTempDirs,
  assertSelectedPath,
  atomicWriteFile,
  rememberSelectedPath,
  safeJoin,
};
