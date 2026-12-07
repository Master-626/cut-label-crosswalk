// Shared browser/CLI handoff format. Keep tag and demand records distinct.
function csvCell(value) {
  let text = String(value ?? '');
  if (/^[=+@-]/.test(text.trimStart()) || /^[\t\r\n]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

/** Render a fresh analyze() report using the existing UTF-8 CSV handoff format. */
export function handoffCsv(report) {
  const rows = [['record', 'physical_tag', 'old_part', 'stage', 'status', 'new_part',
    'reviewer', 'note', 'quantity', 'allocated', 'open', 'evidence_json', 'source_id', 'audit_id']];
  for (const row of report.rows) {
    rows.push(['tag', row.tag, row.old, row.stage, row.status, row.to,
      row.assignment?.reviewer, row.assignment?.note, '', '', '',
      JSON.stringify({before: row.before, candidates: row.candidates, details: row.evidence}),
      report.sourceId, report.auditId]);
  }
  for (const demand of report.demand) {
    rows.push(['demand', '', '', '', '', demand.to, '', '', demand.quantity,
      demand.allocated, demand.remaining, JSON.stringify(demand), report.sourceId, report.auditId]);
  }
  return '\uFEFF' + rows.map(row => row.map(csvCell).join(',')).join('\r\n');
}
