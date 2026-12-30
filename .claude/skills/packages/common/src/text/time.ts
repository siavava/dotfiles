/** The time as the ledgers show it. */

/** Returns a time as `YYYY-MM-DD HH:MM` in UTC. The default is now. */
export function utcMinute(time: Date = new Date()): string {
  return time.toISOString().slice(0, 16).replace('T', ' ')
}
