// Read-only 24h capture of resortstatus.com status + advice per resort (W2 Q5).
// Usage: node scripts/feed-capture.cjs [hours=24] [intervalMin=15] > .capture/feed-YYYYMMDD.jsonl
const RESORTS = ["stevens-pass", "crystal-mountain", "summit-snoqualmie", "white-pass", "mt-baker"];
const BASE = "https://resortstatus.com";
const hours = Number(process.argv[2] || 24), intervalMin = Number(process.argv[3] || 15);
const get = async (p) => { try { const r = await fetch(BASE + p); return r.ok ? await r.json() : { httpStatus: r.status }; } catch (e) { return { fetchError: String(e.message) }; } };
async function sample() {
  const at = new Date().toISOString();
  for (const k of RESORTS) {
    const s = await get(`/api/v2/status?resortKey=${k}`);
    const t = await get(`/api/v2/advice?day=today&resortKey=${k}`);
    const m = await get(`/api/v2/advice?day=tomorrow&resortKey=${k}`);
    process.stdout.write(JSON.stringify({
      at, resort: k,
      status: s.status, season: s.resortSeasonStatus, overrideActive: s.resortSeasonStatusOverrideActive,
      opToday: s.resortOperatingStatusToday, opEvaluated: s.resortOperatingStatusEvaluated, opReason: s.resortOperatingStatusReason,
      sources: (s.sourceChecks || []).map((c) => ({ name: c.name ?? c.source ?? c.id, status: c.status })),
      road: s.roadAlertAssessment ? { closure: s.roadAlertAssessment.hasActiveClosure, recent: s.roadAlertAssessment.hasRecentClosure } : null,
      power: s.powerStatus?.status, httpStatus: s.httpStatus, fetchError: s.fetchError,
      today: { decision: t.decision, trace: t.computed?.ruleTrace }, tomorrow: { decision: m.decision, trace: m.computed?.ruleTrace },
    }) + "\n");
  }
}
(async () => { const end = Date.now() + hours * 3600e3; while (Date.now() < end) { await sample(); await new Promise((r) => setTimeout(r, intervalMin * 60e3)); } })();
