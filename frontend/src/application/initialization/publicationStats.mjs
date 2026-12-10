export function summarizePublications(records) {
  const shared = new Set(), featured = new Set(), projects = new Set();
  for (const {snapshot} of records) {
    if (!snapshot || !Array.isArray(snapshot.sections)) throw new Error("Invalid published snapshot");
    if (snapshot.sections.some(s => s.sectionKey === "resume" && s.isVisible === true)) {
      if (!Array.isArray(snapshot.resumeRecords)) throw new Error("Invalid resume references");
      for (const r of snapshot.resumeRecords) {
        if (typeof r.id !== "string" || !r.details?.documentId) throw new Error("Invalid resume reference");
        featured.add(r.id.toLowerCase());
        if (r.details.allowView === true || r.details.allowDownload === true) shared.add(r.id.toLowerCase());
      }
    }
    for (const r of snapshot.projects ?? []) if (typeof r.id === "string") projects.add(r.id.toLowerCase());
  }
  return {sharedIds:[...shared],featuredIds:[...featured],projectIds:[...projects]};
}
