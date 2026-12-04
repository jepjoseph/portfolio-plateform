import { useEffect, useState } from "react";
import { fetchResumePdf } from "../../../services/Resume/resumeDocumentService.js";
import { API_BASE_URL } from "../../../services/apiClient.js";
import "./PortfolioResumeAssets.css";
function loadPdf(record, publicRoute, download, options = {}) {
  if (!publicRoute) return fetchResumePdf(record.id, record.details.documentId, download, options);
  const query = new URLSearchParams({routeKey:publicRoute,...(download ? {download:"1"} : {})});
  return fetch(`${API_BASE_URL}/public/portfolio-assets/resume/${encodeURIComponent(record.id)}/${encodeURIComponent(record.details.documentId)}/pdf?${query}`, {signal:options.signal,credentials:"omit",cache:"no-store"}).then(response => {
    if (!response.ok || !response.headers.get("content-type")?.startsWith("application/pdf")) throw new Error("PDF unavailable");
    return response.blob();
  });
}

export default function PortfolioResumeAssets({ record, publicRoute = "" }) {
  const { details } = record;
  const [opened, setOpened] = useState(false);
  const [state, setState] = useState({url:"", error:""});
  const [downloadError, setDownloadError] = useState("");
  const visible = details.allowView === true && (opened || details.displayMode === "embedded");
  useEffect(() => {
    if (!visible) return undefined;
    const controller = new AbortController();
    let url = "";
    loadPdf(record, publicRoute, false, {signal:controller.signal}).then(blob => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setState({url,error:""});
    }).catch(() => { if (!controller.signal.aborted) setState({url:"",error:"Unable to load the selected PDF."}); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [visible, record.id, details.documentId, publicRoute]);
  async function download() {
    setDownloadError("");
    try {
      const blob = await loadPdf(record, publicRoute, true);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = "resume.pdf";
      document.body.appendChild(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch { setDownloadError("Unable to download the selected PDF."); }
  }
  return <article className={`portfolio-resume-asset portfolio-resume-${details.displayMode}`}>
    <h3>{record.title || "Professional Resume"}</h3>
    {details.showDescription && record.description && <p>{record.description}</p>}
    {details.showUpdatedDate && record.updatedAt && <p>Resume updated: {String(record.updatedAt).slice(0,10)}</p>}
    <div className="portfolio-resume-actions">
      {details.allowView && details.displayMode !== "embedded" && <button type="button" onClick={() => {setState({url:"",error:""});setOpened(v=>!v);}}>{opened ? "Close PDF" : "View PDF"}</button>}
      {details.allowDownload && <button type="button" onClick={download}>Download PDF</button>}
    </div>
    {downloadError && <p role="alert">{downloadError}</p>}
    {visible && (state.error ? <p role="alert">{state.error}</p> : state.url ? <iframe title={`${record.title || "Resume"} PDF`} src={state.url} /> : <p role="status">Loading PDF...</p>)}
  </article>;
}
