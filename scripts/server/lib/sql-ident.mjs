/** شناسه‌های SQL امن — جلوگیری از تزریق از طریق نام ستون/جدول */
const SAFE_IDENT = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export function assertSafeIdent(id, label = 'identifier') {
  const s = String(id ?? '');
  if (!SAFE_IDENT.test(s)) {
    throw new Error(`Invalid SQL ${label}: ${s.slice(0, 64)}`);
  }
  return s;
}

export function quoteId(id) {
  const s = assertSafeIdent(id);
  return `"${s.replace(/"/g, '""')}"`;
}

export function assertSafeIdents(ids, label = 'identifier') {
  for (const id of ids) assertSafeIdent(id, label);
}
