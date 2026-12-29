/**
 * Auto-backup retention policy.
 *
 * Auto-backups are made every few data changes, so a busy session can produce
 * several in minutes. Keeping only the newest N meant a single session could
 * push out every older backup. Instead we keep:
 *   - the newest `recent` backups (undo for the last few minutes/hours),
 *   - the newest backup of each of the last `daily` distinct days with a backup,
 *   - the newest backup of each of the last `weekly` distinct weeks with a backup.
 * "Distinct days/weeks with a backup" rather than calendar windows, so history
 * still reaches back when the app is used infrequently.
 */

const AUTO_BACKUP_RE = /^auto-(\d{4})-(\d{2})-(\d{2})T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z\.phub$/;

const DEFAULT_POLICY = { recent: 5, daily: 7, weekly: 4 };

/** Parse the UTC timestamp embedded in an auto-backup filename, or null. */
function parseBackupTime(filename) {
  const m = AUTO_BACKUP_RE.exec(filename);
  if (!m) return null;
  const [, y, mo, d, h, mi, s, ms] = m.map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi, s, ms));
}

function pad(n) {
  return String(n).padStart(2, '0');
}

/** Local calendar day, e.g. 2026-12-29. */
function dayKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Local week, identified by the date of its Monday. */
function weekKey(date) {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return dayKey(monday);
}

/**
 * Decide which auto-backup files to delete.
 * Files whose names don't parse are never deleted.
 * @param {string[]} filenames
 * @param {{recent?: number, daily?: number, weekly?: number}} [policy]
 * @returns {string[]} filenames to delete
 */
function selectBackupsToDelete(filenames, policy = {}) {
  const { recent, daily, weekly } = { ...DEFAULT_POLICY, ...policy };

  const backups = filenames
    .map(name => ({ name, time: parseBackupTime(name) }))
    .filter(b => b.time !== null)
    .sort((a, b) => b.time - a.time); // newest first

  const keep = new Set(backups.slice(0, recent).map(b => b.name));

  const keepNewestPerBucket = (keyFn, limit) => {
    const seen = new Set();
    for (const b of backups) {
      const key = keyFn(b.time);
      if (seen.has(key)) continue;
      if (seen.size >= limit) break;
      seen.add(key);
      keep.add(b.name);
    }
  };

  keepNewestPerBucket(dayKey, daily);
  keepNewestPerBucket(weekKey, weekly);

  return backups.filter(b => !keep.has(b.name)).map(b => b.name);
}

module.exports = {
  DEFAULT_POLICY,
  parseBackupTime,
  selectBackupsToDelete,
};
