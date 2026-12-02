import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { ResumeServerDataProvider, useResumeServerData } from "../../context/ResumeServerDataContext.jsx";
import { getResume, createResume, updateResume, duplicateResume, archiveResume, restoreResume } from "../../services/Resume/resumeService.js";
import { listResumeDocuments, uploadResumeDocument, fetchResumePdf } from "../../services/Resume/resumeDocumentService.js";
import { useProjectData } from "../../context/ProjectDataContext.jsx";
import { useExperienceData } from "../../context/ExperienceDataContext.jsx";
import { useEducationData } from "../../context/EducationDataContext.jsx";
import { useSkillData } from "../../context/SkillDataContext.jsx";
import { useCertificationData } from "../../context/CertificationDataContext.jsx";
import { useTrainingData } from "../../context/TrainingDataContext.jsx";
import "./ResumeManager.css";
const compositionTypes={experience:"experience",education:"education",skills:"skill",projects:"project",certifications:"certification",training:"training"};
const recordLabel=r=>[r.title,r.name,r.projectName,r.jobTitle,r.position,r.skillName,r.certificationName,r.trainingName,r.institutionName,r.credentialName].find(v=>typeof v==="string"&&v.trim())||r.id;
function ResumeComposition({record,busy,onSave,onCancel}) {
  const p=useProjectData(), e=useExperienceData(), ed=useEducationData(), s=useSkillData(), c=useCertificationData(), t=useTrainingData();
  const groups={projects:p.activeProjects,experience:e.activeExperiences,education:ed.activeEducationRecords,skills:s.activeSkills,certifications:c.activeCertifications,training:t.activeTrainingRecords};
  const [sections,setSections]=useState(()=>{const existing=[...(record.sections||[])].sort((a,b)=>a.sortOrder-b.sortOrder);return [...existing,...Object.keys(compositionTypes).filter(k=>!existing.some(x=>x.sectionKey===k)).map(sectionKey=>({sectionKey,isVisible:true,settings:{}}))];});
  const [items,setItems]=useState(()=>[...(record.items||[])].sort((a,b)=>a.sortOrder-b.sortOrder));
  const [summary,setSummary]=useState(()=>typeof record.draftData?.summary==="string"?record.draftData.summary:"");
  const [portfolioUrl,setPortfolioUrl]=useState(()=>typeof record.draftData?.externalPortfolioUrl==="string"?record.draftData.externalPortfolioUrl:"");
  const [error,setError]=useState("");
  const unavailable=[p,e,ed,s,c,t].some(x=>x.isLoading||x.error);
  function move(index,delta){setSections(old=>{const next=[...old];const j=index+delta;if(j<0||j>=next.length)return old;[next[index],next[j]]=[next[j],next[index]];return next;});}
  function toggle(k,id){setItems(old=>old.some(x=>x.sectionKey===k&&x.sourceRecordId===id)?old.filter(x=>!(x.sectionKey===k&&x.sourceRecordId===id)):[...old,{sectionKey:k,sourceType:compositionTypes[k],sourceRecordId:id,settings:{}}]);}
  function save(ev){ev.preventDefault();setError("");if(items.length>200||sections.length>40){setError("Maximum 200 records and 40 sections.");return;}if(portfolioUrl.trim()){try{const u=new URL(portfolioUrl);if(!["https:","http:"].includes(u.protocol))throw new Error();}catch{setError("Enter a valid HTTP or HTTPS Portfolio URL.");return;}}const counts={};void onSave({sections:sections.map((x,i)=>({...x,sortOrder:i})),items:items.map(x=>({...x,sortOrder:counts[x.sectionKey]=(counts[x.sectionKey]??-1)+1})),draftData:{...record.draftData,summary,externalPortfolioUrl:portfolioUrl.trim()}});}
  return <form className="rm-form rm-composition" onSubmit={save}><h2>Build Resume - {record.title}</h2><p>Choose professional records and arrange sections. Saving changes structured content only; existing PDFs are preserved.</p>{error&&<p role="alert">{error}</p>}{unavailable&&<p role="status">Some professional libraries are loading or unavailable. Existing selections are preserved.</p>}<fieldset disabled={busy}><label>Professional summary<textarea rows={5} maxLength={12000} value={summary} onChange={ev=>setSummary(ev.target.value)}/></label><label>External Portfolio URL<input type="url" maxLength={2000} value={portfolioUrl} onChange={ev=>setPortfolioUrl(ev.target.value)}/></label>{sections.map((section,i)=>{const k=section.sectionKey;const records=Array.isArray(groups[k])?groups[k]:[];const selected=items.filter(x=>x.sectionKey===k);return <article className="rm-card" key={k}><div className="rm-actions"><h2>{k}</h2><button type="button" disabled={i===0} onClick={()=>move(i,-1)}>Up</button><button type="button" disabled={i===sections.length-1} onClick={()=>move(i,1)}>Down</button><label><input type="checkbox" checked={section.isVisible} onChange={ev=>setSections(old=>old.map(x=>x.sectionKey===k?{...x,isVisible:ev.target.checked}:x))}/>Visible</label></div>{records.map(r=><label key={r.id}><input type="checkbox" checked={selected.some(x=>x.sourceRecordId===r.id)} onChange={()=>toggle(k,r.id)}/>{recordLabel(r)}</label>)}{selected.filter(x=>!records.some(r=>r.id===x.sourceRecordId)).map(x=><div className="rm-actions" key={x.sourceRecordId}><span>Existing selection: {x.sourceRecordId}</span><button type="button" onClick={()=>toggle(k,x.sourceRecordId)}>Remove selection</button></div>)}{!records.length&&!selected.length&&<p>No available records.</p>}</article>;})}<div className="rm-actions"><button type="button" onClick={onCancel}>Cancel</button><button type="submit" className="rm-primary" disabled={unavailable}>Save composition</button></div></fieldset></form>;
}
function ResumeDocuments({record,onClose,onChanged}) {
  const [docs,setDocs]=useState([]);
  const [file,setFile]=useState(null);
  const [version,setVersion]=useState(record.rowVersion);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [preview,setPreview]=useState("");
  const [active,setActive]=useState(record.recordStatus==="active");
  const request=useRef(null);
  const url=useRef("");
  const lock=useRef(true);
  useEffect(()=>{
    const c=new AbortController(); request.current=c; lock.current=true;
    Promise.all([getResume(record.id,{signal:c.signal}),listResumeDocuments(record.id,{signal:c.signal})]).then(([r,d])=>{
      if(c.signal.aborted)return;
      if(!Array.isArray(d))throw new Error("Invalid document list");
      setVersion(r.rowVersion);setActive(r.recordStatus==="active");setDocs(d);
    }).catch(()=>{if(!c.signal.aborted)setError("Unable to load documents. Close and reopen to retry.");}).finally(()=>{if(!c.signal.aborted){lock.current=false;setBusy(false);}});
    return ()=>{request.current?.abort();if(url.current)URL.revokeObjectURL(url.current);};
  },[record.id]);
  async function run(work){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError("");setNotice("");
    const c=new AbortController();request.current=c;
    try{await work(c.signal);}catch(e){if(!c.signal.aborted)setError(e?.status===409?"Record changed. Close and reopen before retrying.":e?.publicMessage||"Document operation failed. Close and reopen before retrying.");}
    finally{if(!c.signal.aborted){lock.current=false;setBusy(false);}}
  }
  function upload(e){e.preventDefault();if(!file||!active||!version)return;
    if(file.type!=="application/pdf"||!file.size||file.size>15*1024*1024){setError("Select a PDF up to 15 MiB.");return;}
    if(!window.confirm("Save this PDF as a new document version?"))return;
    void run(async signal=>{
      const result=await uploadResumeDocument(record.id,version,file,{signal});
      if(signal.aborted)return;
      setVersion(result.rowVersion);setFile(null);setNotice("PDF saved. Previous versions are preserved.");
      await onChanged();
      const d=await listResumeDocuments(record.id,{signal});if(!signal.aborted)setDocs(d);
    });
  }
  function open(d,download){void run(async signal=>{
    const blob=await fetchResumePdf(record.id,d.id,download,{signal});if(signal.aborted)return;
    if(!(blob instanceof Blob))throw new Error("Invalid PDF response");
    const next=URL.createObjectURL(blob);
    if(download){const a=document.createElement("a");a.href=next;a.download=d.originalFileName||"resume.pdf";document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(next),60000);}
    else{if(url.current)URL.revokeObjectURL(url.current);url.current=next;setPreview(next);}
  });}
  return <section className="rm-form rm-documents" aria-label="Resume documents">
    <div className="rm-actions"><h2>PDF documents - {record.title}</h2><button type="button" disabled={busy} onClick={onClose}>Close</button></div>
    {error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{busy&&<p role="status">Working...</p>}
    {active&&<form onSubmit={upload}><fieldset disabled={busy||!!error}><label>Select PDF<input key={version} type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><button className="rm-primary" disabled={!file||!version} type="submit">{docs.length?"Save new PDF version":"Upload PDF"}</button></fieldset></form>}
    <h3>Document history</h3>{!docs.length&&!busy&&<p>No saved PDFs.</p>}
    {docs.map(d=><article className="rm-card" key={d.id}><h2>{d.originalFileName}</h2><p>Version {d.documentVersion} {d.isCurrent?"- Current":""} | {(d.fileSize/1024).toFixed(1)} KiB | {d.createdAt?new Date(d.createdAt).toLocaleString():""}</p><div className="rm-actions"><button disabled={busy} type="button" onClick={()=>open(d,false)}>Preview</button><button disabled={busy} type="button" onClick={()=>open(d,true)}>Download</button></div></article>)}
    {preview&&<div><button type="button" onClick={()=>{URL.revokeObjectURL(url.current);url.current="";setPreview("");}}>Close preview</button><iframe title="Resume PDF preview" src={preview}/></div>}
  </section>;
}
const choices = {
  purpose: [["professional","Professional"],["student","Student"],["researcher","Researcher"],["creative","Creative"],["developer_engineer","Developer / Engineer"],["entrepreneur","Entrepreneur"],["educator","Educator"],["freelancer","Freelancer"]],
  professionalField: [["technology_engineering","Technology / Engineering"],["corporate_business","Corporate / Business"],["academic_research","Academic / Research"],["art_design","Art / Design"],["architecture_product_design","Architecture / Product Design"],["healthcare_science","Healthcare / Science"]],
  visualStyle: [["professional","Professional"],["technical","Technical"],["modern","Modern"],["academic","Academic"]]
};
const emptyDraft = {title:"",targetRole:"",description:"",purpose:"professional",professionalField:"technology_engineering",visualStyle:"professional",resumeType:"generated"};
const metadata = r => Object.fromEntries(Object.keys(emptyDraft).map(k => [k,r[k] ?? emptyDraft[k]]));
function ResumeForm({record,busy,onSave,onCancel}) {
  const [draft,setDraft] = useState(()=>metadata(record || emptyDraft));
  const change = (key,value) => setDraft(d=>({...d,[key]:value}));
  return <form className="rm-form" onSubmit={e=>{e.preventDefault(); if(draft.title.trim()) void onSave({...draft,title:draft.title.trim()});}}>
    <h2>{record ? "Edit Resume" : "New Resume"}</h2>
    <fieldset disabled={busy}>
      <label>Resume name<input required maxLength={200} value={draft.title} onChange={e=>change("title",e.target.value)}/></label>
      <label>Target role<input maxLength={200} value={draft.targetRole} onChange={e=>change("targetRole",e.target.value)}/></label>
      {!record && <label>Resume type<select value={draft.resumeType} onChange={e=>change("resumeType",e.target.value)}><option value="generated">Build a Resume</option><option value="uploaded">Upload an existing Resume</option></select></label>}
      {Object.entries(choices).map(([key,options])=><label key={key}>{({purpose:"Purpose",professionalField:"Professional field",visualStyle:"Visual style"})[key]}<select value={draft[key]} onChange={e=>change(key,e.target.value)}>{!options.some(([v])=>v===draft[key]) && <option value={draft[key]}>{draft[key]}</option>}{options.map(([v,name])=><option key={v} value={v}>{name}</option>)}</select></label>)}
      <label>Description<textarea rows={3} maxLength={2000} value={draft.description} onChange={e=>change("description",e.target.value)}/></label>
      <div className="rm-actions"><button type="button" onClick={onCancel}>Cancel</button><button className="rm-primary" type="submit" disabled={!draft.title.trim()}>{busy ? "Saving..." : "Save metadata"}</button></div>
    </fieldset>
  </form>;
}
const label = value => String(value || "Not specified").replace(/_/g, " ");
function Manager() {
  const { resumes, loading, error, refresh } = useResumeServerData();
  const [query, setQuery] = useState("");
  const [editor,setEditor] = useState(null);
  const [documents,setDocuments] = useState(null);
  const [composition,setComposition] = useState(null);
  function build(r){return perform(async()=>{const fresh=await getResume(r.id);if(fresh.recordStatus!=="active"||fresh.resumeType!=="generated")throw new Error("Resume unavailable");setComposition(fresh);});}
  function saveComposition(updates){return perform(async()=>{await updateResume(composition.id,composition.rowVersion,updates);setComposition(null);setMessage({text:"Resume composition saved. Existing PDF preserved; regenerate separately."});await refresh();});}
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState(null);
  const lock = useRef(false);
  async function perform(work) {
    if(lock.current) return;
    lock.current=true; setBusy(true); setMessage(null);
    try { await work(); }
    catch(e) { setMessage({error:true,text:e?.status===409 ? "The operation conflicts with the current record state. Refresh and reopen the record before retrying." : e?.publicMessage || "Unable to complete the Resume operation. Refresh before retrying."}); }
    finally { lock.current=false; setBusy(false); }
  }
  function edit(r) { return perform(async()=>{const record=await getResume(r.id); if(record.recordStatus!=="active") throw new Error("Archived"); setEditor({record});}); }
  function save(draft) { return perform(async()=>{
    if(editor.record) { const {resumeType: ignoredType,...updates}=draft; void ignoredType; await updateResume(editor.record.id,editor.record.rowVersion,updates); }
    else await createResume(draft);
    setEditor(null); setMessage({text:"Resume metadata saved. PDF creation is a separate step."}); await refresh();
  }); }
  function transition(r,action) {
    if(!window.confirm(`${action} ${r.title}?`)) return;
    return perform(async()=>{await ({Duplicate:duplicateResume,Archive:archiveResume,Restore:restoreResume})[action](r.id,r.rowVersion);setMessage({text:`${action} completed.`});await refresh();});
  }
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const visible = resumes.filter(r => (status === "all" || r.recordStatus === status) && (type === "all" || r.resumeType === type) && [r.title,r.targetRole,r.professionalField,r.purpose].some(v => String(v || "").toLowerCase().includes(query.trim().toLowerCase())));
  const stats = [["Total",resumes.length],["Active",resumes.filter(r=>r.recordStatus === "active").length],["PDF ready",resumes.filter(r=>r.currentDocumentId).length],["Archived",resumes.filter(r=>r.recordStatus === "archived").length]];
  return <main className="resume-manager">
    <header className="rm-header"><div><h1>Resume Manager</h1><p>Create, organize and manage your professional resumes.</p></div><div className="rm-actions"><button type="button" onClick={()=>void refresh()} disabled={loading || busy || !!editor || !!documents || !!composition}>Refresh</button><button className="rm-primary" type="button" disabled={loading || busy || !!editor || !!documents || !!composition || !!error} onClick={()=>{setMessage(null);setEditor({record:null});}}>New Resume</button></div></header>
    <aside className="rm-notice"><strong>Existing browser resumes</strong><p>Your previous Resume builder remains available. Browser records are not yet migrated to the server.</p><Link to="/resumes/legacy">Open existing Resume builder</Link></aside>
    {message && <p className="rm-feedback" role={message.error ? "alert" : "status"}>{message.text}</p>}
    {composition && <ResumeComposition key={composition.id} record={composition} busy={busy} onSave={saveComposition} onCancel={()=>setComposition(null)}/>}
    {documents && <ResumeDocuments key={documents.id} record={documents} onClose={()=>setDocuments(null)} onChanged={refresh}/>}
    {editor && <ResumeForm record={editor.record} busy={busy} onSave={save} onCancel={()=>setEditor(null)}/>}
    <section className="rm-stats" aria-label="Resume statistics">{stats.map(([name,count])=><div key={name}><span>{name}</span><strong>{loading || error ? "â€”" : count}</strong></div>)}</section>
    <section className="rm-filters" aria-label="Resume filters"><label>Search<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search resumes..."/></label><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="archived">Archived</option></select></label><label>Type<select value={type} onChange={e=>setType(e.target.value)}><option value="all">All types</option><option value="generated">Generated</option><option value="uploaded">Uploaded</option></select></label></section>
    {loading ? <p role="status">Loading server resumes...</p> : error ? <div role="alert"><p>{error.publicMessage || "Unable to load server resumes."}</p><button type="button" onClick={()=>void refresh()}>Retry</button></div> : visible.length === 0 ? <div className="rm-empty"><h2>{resumes.length ? "No matching resumes" : "No server resumes yet"}</h2><p>{resumes.length ? "Try changing your filters." : "Existing browser resumes are preserved. Use New Resume to create server metadata. Open PDF documents to upload or preview a PDF."}</p></div> : <section className="rm-cards" aria-label="Server resumes">{visible.map(r=><article className="rm-card" key={r.id}><h2>{r.title}</h2><p>{r.targetRole || "No target role"}</p><div className="rm-tags"><span>{label(r.recordStatus)}</span><span>{label(r.resumeType)}</span></div><dl><dt>Purpose</dt><dd>{label(r.purpose)}</dd><dt>Professional field</dt><dd>{label(r.professionalField)}</dd><dt>Visual style</dt><dd>{label(r.visualStyle)}</dd><dt>PDF</dt><dd>{r.currentDocumentId ? "Available" : "Not saved"}</dd></dl><div className="rm-actions">{r.recordStatus === "active" ? <><button type="button" disabled={busy || !!editor || !!documents || !!composition} onClick={()=>void edit(r)}>Edit</button><button type="button" disabled={busy || !!editor || !!documents || !!composition || !r.rowVersion || r.resumeType!=="generated"} onClick={()=>void transition(r,"Duplicate")}>Duplicate</button><button type="button" disabled={busy || !!editor || !!documents || !!composition || !r.rowVersion} onClick={()=>void transition(r,"Archive")}>Archive</button></> : <button type="button" disabled={busy || !!editor || !!documents || !!composition || !r.rowVersion} onClick={()=>void transition(r,"Restore")}>Restore</button>}</div><div className="rm-actions">{r.recordStatus==="active"&&r.resumeType==="generated"&&<button type="button" disabled={busy || !!editor || !!documents || !!composition} onClick={()=>void build(r)}>Build Resume</button>}<button type="button" disabled={busy || !!editor || !!documents || !!composition} onClick={()=>setDocuments(r)}>PDF documents</button></div></article>)}</section>}
  </main>;
}
export default function ResumeManager() { return <ResumeServerDataProvider><Manager/></ResumeServerDataProvider>; }