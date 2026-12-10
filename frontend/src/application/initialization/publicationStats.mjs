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

// Retry only failed entries from the same portfolio collection.
export async function verifyPublications(portfolios, api, previous = [], isCurrent = () => true) {
  const retained = new Map(previous.filter(x => x.state !== "failed").map(x => [x.id, x]));
  const entries = [];
  for (const portfolio of portfolios) {
    if (!isCurrent()) return null;
    if (retained.has(portfolio.id)) { entries.push(retained.get(portfolio.id)); continue; }
    try {
      const result = await api.getPublication(portfolio.id);
      if (!isCurrent()) return null;
      if (result.publication?.isPublished === false || result.publication === null) {
        entries.push({id:portfolio.id,state:"offline"}); continue;
      }
      if (result.publication?.isPublished !== true || !result.primaryRoute) throw new Error("Invalid publication status");
      const published = await api.getPublicPortfolio(result.primaryRoute);
      if (!isCurrent()) return null;
      if (published.version !== result.publication.version || published.primaryRoute !== result.primaryRoute) throw new Error("Publication changed during retrieval");
      summarizePublications([published]);
      entries.push({id:portfolio.id,state:"online",record:{...published,title:portfolio.title}});
    } catch {
      if (!isCurrent()) return null;
      entries.push({id:portfolio.id,state:"failed"});
    }
  }
  return isCurrent() ? entries : null;
}
