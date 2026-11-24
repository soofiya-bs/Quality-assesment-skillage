/**
 * Stops floods. A whole academy can share one Wi-Fi address, so the limits are far above what real students reach:
 * they exist to stop a script from filling the database.
 */
const WINDOW = 5 * 60_000, PER_ADDRESS = 1500, TOTAL = 3000;
let start = 0, total = 0;
const seen = new Map<string, number>();

export function allowSubmission(req: Request): boolean {
  if (Date.now() - start > WINDOW) { start = Date.now(); total = 0; seen.clear(); }
  // The last address is the one added by our own host's proxy, so a visitor cannot fake it.
  const address = req.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() ?? 'local';
  const n = (seen.get(address) ?? 0) + 1;
  seen.set(address, n);
  return ++total <= TOTAL && n <= PER_ADDRESS;
}
