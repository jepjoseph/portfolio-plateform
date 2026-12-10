import { useState, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useResumeServerData } from "../../context/ResumeServerDataContext.jsx";
import { getResume, createResume, updateResume, duplicateResume, archiveResume, restoreResume, deleteResume, listResumes } from "../../services/Resume/resumeService.js";
import { listResumeDocuments, uploadResumeDocument, fetchResumePdf, restoreResumeVersion, exitResumeHistory, saveHistoricalPdf, listResumeHistory, updateResumeVersionMetadata, planResumeDeletion,confirmResumeDeletion } from "../../services/Resume/resumeDocumentService.js";
import { useProjectData } from "../../context/ProjectDataContext.jsx";
import { useExperienceData } from "../../context/ExperienceDataContext.jsx";
import { useEducationData } from "../../context/EducationDataContext.jsx";
import { useSkillData } from "../../context/SkillDataContext.jsx";
import { useCertificationData } from "../../context/CertificationDataContext.jsx";
import { useTrainingData } from "../../context/TrainingDataContext.jsx";
import { useProfileData } from "../../context/ProfileDataContext.jsx";
import ResumeHeaderBuilder from "./components/ResumeHeaderBuilder/ResumeHeaderBuilder.jsx";
import ProfessionalSummaryBuilder from "./components/ProfessionalSummaryBuilder/ProfessionalSummaryBuilder.jsx";
import { buildSelectedResumeHeader } from "../../services/Resume/resumeSelectionUtils.js";
import ProfessionalContactsBuilder, { normalizeContacts, contactSections, safeWebUrl } from "./components/ProfessionalContactsBuilder.jsx";
import { resumeRecordDetails } from "../../services/Resume/resumeRecordDetails.js";
import { resumeTemplates, resolveResumeAppearance, migrateResumeAppearance, resetResumeAppearance } from "../../services/Resume/resumeAppearanceDefaults.js";
import "./ResumeManager.css";

const purposeLayouts = {
  professional: ["experience","skills","projects","education","certifications","training"],
  student: ["education","projects","skills","experience","training","certifications"],
  researcher: ["education","projects","experience","skills","certifications","training"],
  creative: ["projects","skills","experience","education","training","certifications"],
  developer_engineer: ["skills","projects","experience","certifications","education","training"],
  entrepreneur: ["projects","experience","skills","education","certifications","training"],
  educator: ["education","experience","certifications","training","skills","projects"],
  freelancer: ["skills","projects","experience","certifications","training","education"],
};
const purposeSectionTitles = {
  professional: {experience:"Professional Experience"},
  student: {projects:"Academic & Personal Projects"},
  researcher: {projects:"Research & Projects"},
  creative: {projects:"Creative Projects"},
  developer_engineer: {skills:"Technical Skills",projects:"Engineering & Development Projects"},
  entrepreneur: {projects:"Projects & Ventures"},
  educator: {},
  freelancer: {},
};
const resumeSectionTitle = (purpose,key) => purposeSectionTitles[purpose]?.[key] || ({experience:"Experience",education:"Education",skills:"Skills",projects:"Projects",certifications:"Certifications",training:"Training",portfolios:"Portfolio"})[key] || key;
function arrangeResumeSections(sections,purpose) {
  const order=purposeLayouts[purpose];
  if(!order)return sections;
  const rank=key=>{const index=order.indexOf(key);return index<0?order.length:index;};
  return [...sections].sort((a,b)=>rank(a.sectionKey)-rank(b.sectionKey));
}
const purposeGuidance = {
  professional:"Emphasize relevant experience and demonstrated accomplishments.",
  student:"Emphasize education, coursework, projects and transferable skills.",
  researcher:"Emphasize research methods, academic work and documented findings.",
  creative:"Emphasize creative projects, process and demonstrated outcomes.",
  developer_engineer:"Emphasize technical skills, engineering projects and problem solving.",
  entrepreneur:"Emphasize initiative, leadership and documented business outcomes.",
  educator:"Emphasize teaching, mentoring and relevant qualifications.",
  freelancer:"Emphasize services, completed projects and documented client outcomes.",
};
const fieldGuidance = {
  technology_engineering:"Use accurate technical and engineering terminology.",
  corporate_business:"Use business, operations and organizational terminology.",
  academic_research:"Use precise academic and research terminology.",
  art_design:"Use design, creative process and portfolio terminology.",
  architecture_product_design:"Use architecture, product design and development terminology.",
  healthcare_science:"Use accurate healthcare or scientific terminology only when supported.",
};

async function loadResumePdfPicture(url) {
  const source=new URL(url,window.location.href);
  if(!["http:","https:","blob:","data:"].includes(source.protocol))throw new Error("Unsupported profile picture URL.");
  const image=new Image();
  if(source.protocol==="http:"||source.protocol==="https:"){
    const trusted=source.origin===window.location.origin||source.origin==="http://localhost:5000"||source.origin==="https://api.motich.com";
    image.crossOrigin=trusted?"use-credentials":"anonymous";
  }
  await new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>reject(new Error("Profile picture loading timed out.")),15000);
    image.onload=()=>{clearTimeout(timeout);resolve();};
    image.onerror=()=>{clearTimeout(timeout);reject(new Error("Selected profile picture could not be loaded for PDF generation."));};
    image.src=source.href;
  });
  if(!image.naturalWidth||!image.naturalHeight)throw new Error("Selected profile picture is invalid.");
  const side=Math.min(image.naturalWidth,image.naturalHeight);
  const size=Math.min(800,side);
  const canvas=document.createElement("canvas");
  canvas.width=size;canvas.height=size;
  const context=canvas.getContext("2d");
  if(!context)throw new Error("Unable to prepare profile picture.");
  context.save();context.beginPath();context.arc(size/2,size/2,size/2,0,Math.PI*2);context.clip();
  context.drawImage(image,(image.naturalWidth-side)/2,(image.naturalHeight-side)/2,side,side,0,0,size,size);
  context.restore();
  try{return {data:canvas.toDataURL("image/png"),width:size,height:size};}catch{throw new Error("Profile picture cannot be exported. Check picture server CORS permissions.");}
}

async function makeResumePdf(model) {
  const {jsPDF}=await import("jspdf");
  const cfg=model.config;
  const sizes={letter:[612,792],a4:[210*72/25.4,297*72/25.4],legal:[612,1008],a5:[148*72/25.4,210*72/25.4]};
  const [W,H]=sizes[cfg.pageSize]||sizes.letter;
  const picture=model.pictureUrl?await loadResumePdfPicture(model.pictureUrl):null;
  const build=density=>{
    const compact=density!=="standard", extra=density==="extra";
    const margin=compact?29:47, body=extra?9:compact?9.5:10.5, gap=compact?4:8, pad=compact?3:5, gutter=10;
    const doc=new jsPDF({unit:"pt",format:[W,H],precision:5});
    const ops=[]; const bottom=H-margin; const width=W-2*margin;
    const rgb=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16));
    const font=(size,bold)=>{doc.setFont(cfg.font,bold?"bold":"normal");doc.setFontSize(size);};
    const blocks=[];
    const add=(key,lines)=>{if(lines.length)blocks.push({key,lines});};
    const line=(text,size=body,bold=false,color=cfg.text,url="",after=0)=>({text,size,bold,color,url,after});
    const profile=[];
    if(picture)profile.push({picture:true});
    if(model.name)profile.push(line(model.name,compact?18:22,true,cfg.accent));
    if(model.targetRole)profile.push(line(model.targetRole,compact?10:12,true,cfg.accent));
    if(model.role&&model.role.trim().toLowerCase()!==String(model.targetRole||"").trim().toLowerCase())profile.push(line(model.role,body,false,cfg.secondary));
    if(model.contact)profile.push({...line(model.contact,body,false,cfg.secondary),contact:true});
    for(const url of model.profileLinks || [])profile.push({...line(url,body,false,cfg.secondary,safeWebUrl(url)),contact:true});
    add("profile",profile);
    if(model.summary)add("summary",[line("Professional summary",compact?10.5:12,true,cfg.accent,"",2),line(model.summary)]);
    for(const section of model.sections){
      const lines=[line(section.title,compact?10.5:12,true,cfg.accent,"",2)];
      for(const entry of section.records){
        lines.push(line(entry.title,compact?10:11,true,cfg.text));
        for(const field of entry.fields){
          if(["responsibilities","achievements","honors","outcomes","awards"].includes(field.id))for(const value of field.values)lines.push(line("- "+value));
          else lines.push(line(field.label+": "+field.values.join("; ")));
        }
        lines[lines.length-1].after=compact?3:6;
      }
      add(section.key,lines);
    }

    const bands=[];let left=[],right=[];
    const flush=()=>{if(left.length||right.length){bands.push({left,right});left=[];right=[];}};
    for(const b of blocks){const place=cfg.ratio===100?"full":cfg.placement[b.key];if(place==="left")left.push(b);else if(place==="right")right.push(b);else{flush();bands.push({full:[b]});}}flush();
    const later=(a,b)=>a.page>b.page||a.page===b.page&&a.y>=b.y?a:b;
    function flow(list,start,x,w,sidebar){
      let {page,y}=start;
      const ensure=h=>{if(y+h>bottom){page++;y=margin;}};
      for(const block of list){
        ensure(pad+body*3);y+=pad;
        // Adaptive photo header: measure the actual printable column in points.
        if(block.key==="profile"&&block.lines.some(l=>l.picture)){
          const side=extra?44:compact?50:57, photoGap=8;
          const textLines=block.lines.filter(l=>!l.picture&&!l.contact);
          const available=w-2*pad-side-photoGap;
          const measured=textLines.map(l=>{font(l.size,l.bold);return {l,lines:doc.splitTextToSize(String(l.text),Math.max(1,available)),step:l.size*(compact?1.12:1.22)};});
          const textHeight=measured.reduce((sum,m)=>sum+m.lines.length*m.step+(m.l.after||0),0);
          const height=Math.max(side,textHeight);
          if(textLines.length&&available>=Math.max(90,body*10)&&height<=bottom-margin-pad&&measured.every(m=>m.lines.length<=4)){
            ensure(height);
            ops.push({page,x:x+pad,y,w:side,h:side,sidebar,picture:true,side});
            let ty=y;
            for(const m of measured){for(const text of m.lines){ops.push({page,x:x+side+photoGap,y:ty,w:w-side-photoGap,h:m.step,sidebar,text,l:m.l});ty+=m.step;}ty+=m.l.after||0;}
            y+=height;
            for(const l of block.lines.filter(l=>l.contact)){
              y+=3;
              font(l.size,l.bold);
              const step=l.size*(compact?1.12:1.22);
              for(const text of doc.splitTextToSize(String(l.text),w-2*pad)){ensure(step);ops.push({page,x,y,w,h:step,sidebar,text,l});y+=step;}
              y+=l.after||0;
            }
            y+=pad+gap;continue;
          }
        }
        for(const l of block.lines){
          if(l.contact&&block.lines.some(v=>!v.contact))y+=3;
          if(l.picture){const side=Math.min(extra?44:compact?50:57,w-2*pad);ensure(side+4);ops.push({page,x,y,w,h:side+4,sidebar,picture:true,side});y+=side+4;continue;}
          font(l.size,l.bold);
          const wrapped=doc.splitTextToSize(String(l.text),w-2*pad);
          const step=l.size*(compact?1.12:1.22);
          for(const text of wrapped){ensure(step);ops.push({page,x,y,w,h:step,sidebar,text,l});y+=step;}
          y+=l.after||0;
        }
        y+=pad+gap;
      }
      return {page,y};
    }
    let cursor={page:0,y:margin};
    for(const band of bands){
      if(band.full)cursor=flow(band.full,cursor,margin,width,false);
      else{const lw=(width-gutter)*cfg.ratio/100;cursor=later(flow(band.left,cursor,margin,lw,cfg.ratio<=50),flow(band.right,cursor,margin+lw+gutter,width-gutter-lw,cfg.ratio>50));}
    }
    const pages=Math.max(1,...ops.map(o=>o.page+1));
    for(let page=0;page<pages;page++){
      if(page)doc.addPage([W,H]);
      doc.setFillColor(...rgb(cfg.background));doc.rect(0,0,W,H,"F");
      for(const o of ops.filter(o=>o.page===page))if(o.sidebar){doc.setFillColor(...rgb(cfg.sidebar));doc.rect(o.x,o.y,o.w,o.h,"F");}
      for(const o of ops.filter(o=>o.page===page)){
        if(o.picture){doc.addImage(picture.data,"PNG",o.x+(o.w-o.side)/2,o.y,o.side,o.side);continue;}
        font(o.l.size,o.l.bold);doc.setTextColor(...rgb(o.l.color));
        if(o.l.url)doc.textWithLink(o.text,o.x+pad,o.y+o.l.size,{url:o.l.url});else doc.text(o.text,o.x+pad,o.y+o.l.size);
      }
    }
    return {doc,pages,density};
  };
  let result;
  for(const density of cfg.density==="auto"?["standard","compact","extra"]:[cfg.density]){result=build(density);if(!cfg.pageTarget||result.pages<=cfg.pageTarget)break;}
  return {file:new File([result.doc.output("blob")],"resume.pdf",{type:"application/pdf"}),pages:result.pages,density:result.density};
}

function ResumeRenderedPreview({model}) {
  const [state,setState]=useState({url:"",error:"",pages:0,density:""});
  const serialized=JSON.stringify(model);
  useEffect(()=>{
    let cancelled=false,objectUrl="";
    const timer=window.setTimeout(async()=>{
      try{
        const current=JSON.parse(serialized);
        const result=await makeResumePdf(current);
        if(cancelled)return;
        objectUrl=URL.createObjectURL(result.file);
        setState({url:objectUrl,error:"",pages:result.pages,density:result.density});
      }catch(e){if(!cancelled)setState({url:"",error:e.message||"Unable to render Resume.",pages:0,density:""});}
    },350);
    return ()=>{cancelled=true;window.clearTimeout(timer);if(objectUrl)URL.revokeObjectURL(objectUrl);};
  },[serialized]);
  return <div className="rm-rendered-document">{state.error?<p role="alert">{state.error}</p>:state.url?<><p role="status">{state.pages} page(s) | {state.density} density{model.config.pageTarget&&state.pages>model.config.pageTarget?" | Page target exceeded; all content retained.":""}</p><iframe title="Formatted Resume document" src={state.url}/></>:<p role="status">Preparing document...</p>}</div>;
}

const compositionTypes={experience:"experience",education:"education",skills:"skill",projects:"project",certifications:"certification",training:"training"};
const labelText=(...values)=>values.find(v=>typeof v==="string"&&v.trim())?.trim()||"";
const recordLabel=(r,key)=>{
  const join=(...values)=>[...new Set(values.filter(Boolean))].join(" — ");
  const labels={
    education:()=>join(labelText(r.institution?.name,r.institutionName),labelText(r.credential?.name,r.credentialName,r.degree)),
    experience:()=>join(labelText(r.position?.title,r.jobTitle,r.position,r.title),labelText(r.organization?.name,r.organizationName,r.companyName)),
    projects:()=>labelText(r.title,r.name,r.projectName),
    skills:()=>labelText(r.name,r.skillName,r.title),
    certifications:()=>labelText(r.name,r.title,r.certificationName),
    training:()=>labelText(r.title,r.name,r.trainingName),
  };
  return labels[key]?.()||labelText(r.title,r.name)||"Unnamed record";
};
function HistoricalPdfPaper({resumeId,documentId}) {
  const [result,setResult]=useState(null);
  useEffect(()=>{const c=new AbortController();let url="";fetchResumePdf(resumeId,documentId,false,{signal:c.signal}).then(blob=>{if(!c.signal.aborted){url=URL.createObjectURL(blob);setResult({documentId,url});}}).catch(()=>{if(!c.signal.aborted)setResult({documentId,error:"Unable to load historical PDF."});});return()=>{c.abort();if(url)URL.revokeObjectURL(url);};},[resumeId,documentId]);
  if(result?.documentId!==documentId)return <p role="status">Loading historical PDF...</p>;
  return result.error?<p role="alert">{result.error}</p>:<iframe title="Historical Resume PDF" src={result.url} style={{width:"100%",height:"80vh",border:0}}/>;
}
function ResumeComposition({record,busy,onSave,onCancel,onRestored,onExitHistory,readOnly=false}) {
  const [pending,setPending]=useState(null);
  const historicalId=pending?.id||record.restoredDocumentId;
  const sameId=(a,b)=>Boolean(a&&b&&String(a).toLowerCase()===String(b).toLowerCase());
  const pendingRestore=Boolean(pending&&!sameId(pending.id,record.restoredDocumentId));
  const [savedPdfOpen,setSavedPdfOpen]=useState(false);
  const [historyOpen,setHistoryOpen]=useState(false);
  const [draft,setDraft]=useState(()=>metadata(record));
  const change=(key,value)=>{setDraft(old=>({...old,[key]:value}));if(key==="purpose")setSections(old=>arrangeResumeSections(old,value));};
  const {profile}=useProfileData();
  const p=useProjectData(), e=useExperienceData(), ed=useEducationData(), s=useSkillData(), c=useCertificationData(), t=useTrainingData();
  const groups={projects:p.activeProjects,experience:e.activeExperiences,education:ed.activeEducationRecords,skills:s.activeSkills,certifications:c.activeCertifications,training:t.activeTrainingRecords};
  const [sections,setSections]=useState(()=>{const existing=[...(record.sections||[])].filter(x=>x.sectionKey!=="portfolios").sort((a,b)=>a.sortOrder-b.sortOrder);const all=[...existing,...Object.keys(compositionTypes).filter(k=>!existing.some(x=>x.sectionKey===k)).map(sectionKey=>({sectionKey,isVisible:true,settings:{}}))];return existing.length?all:arrangeResumeSections(all,record.purpose);});
  const [items,setItems]=useState(()=>[...(record.items||[])].filter(x=>x.sectionKey!=="portfolios").sort((a,b)=>a.sortOrder-b.sortOrder));
  const [summary,setSummary]=useState(()=>typeof record.draftData?.summary==="string"?record.draftData.summary:"");
  const [contacts,setContacts]=useState(()=>normalizeContacts(record.draftData?.professionalContactsV1));
  const [headerSelections,setHeaderSelections]=useState(()=>record.draftData?.headerSelections||{});
  const [summaryMeta,setSummaryMeta]=useState(()=>record.draftData?.summaryMeta||{});
  const [overrides,setOverrides]=useState(()=>migrateResumeAppearance(record.draftData));
  const config=resolveResumeAppearance({purpose:draft.purpose,professionalField:draft.professionalField,visualStyle:draft.visualStyle,overrides});
  const template=config.template;
  const override=(key,value)=>setOverrides(old=>({...old,[key]:value}));
  const [preview,setPreview]=useState(false);
  const preparing=useRef(false);

  const selected=k=>items.filter(x=>x.sectionKey===k).map(x=>(groups[k]||[]).find(r=>r.id===x.sourceRecordId)).filter(Boolean);
  const detailsFor=(k,r)=>resumeRecordDetails(k,r);
  const fieldEnabled=(item,field)=>item?.settings?.resumeFields?.[field.id] ?? field.enabled;
  function setField(k,id,field,enabled){setItems(old=>old.map(item=>item.sectionKey===k&&item.sourceRecordId===id?{...item,settings:{...item.settings,resumeFields:{...item.settings?.resumeFields,[field]:enabled}}}:item));}
  const contentSections=sections.filter(x=>x.isVisible&&x.sectionKey!=="portfolios").map(x=>({title:resumeSectionTitle(draft.purpose,x.sectionKey),key:x.sectionKey,records:selected(x.sectionKey).map(r=>({id:r.id,title:recordLabel(r,x.sectionKey),fields:detailsFor(x.sectionKey,r).filter(field=>fieldEnabled(items.find(item=>item.sectionKey===x.sectionKey&&item.sourceRecordId===r.id),field))}))})).filter(x=>x.records.length);
  const header=buildSelectedResumeHeader(profile,headerSelections);
  const previewModel={config,pictureUrl:header.picture?.imageUrl,name:header.name,targetRole:draft.targetRole,role:header.professionalTitle,contact:[header.email,header.phone,header.location].filter(Boolean).join(" | "),profileLinks:[...new Set([header.linkedin,header.website].filter(Boolean))],summary,sections:[...contentSections,...contactSections(contacts)]};
  const appearanceGuidance=[purposeGuidance[draft.purpose],fieldGuidance[draft.professionalField]].filter(Boolean).join(" ");
  const aiDraft={professionalGoals:appearanceGuidance,targetRole:draft.targetRole,template,headerSelections,summary,skills:selected("skills").map(r=>({name:recordLabel(r,"skills")})),experiences:selected("experience").map(r=>({position:recordLabel(r,"experience")})),projects:selected("projects").map(r=>({name:recordLabel(r,"projects")})),education:selected("education").map(r=>({degree:recordLabel(r,"education")})),certifications:selected("certifications").map(r=>({name:recordLabel(r,"certifications")}))};
  const [error,setError]=useState("");
  const unavailable=[p,e,ed,s,c,t].some(x=>x.isLoading||x.error);
  function move(index,delta){setSections(old=>{const next=[...old];const j=index+delta;if(j<0||j>=next.length)return old;[next[index],next[j]]=[next[j],next[index]];return next;});}
  function toggle(k,id){setItems(old=>old.some(x=>x.sectionKey===k&&x.sourceRecordId===id)?old.filter(x=>!(x.sectionKey===k&&x.sourceRecordId===id)):[...old,{sectionKey:k,sourceType:compositionTypes[k],sourceRecordId:id,settings:{}}]);}
  async function save(ev){ev.preventDefault();if(preparing.current)return;preparing.current=true;try{setError("");if(historicalId){if(pendingRestore||ev.nativeEvent.submitter?.value==="pdf"){try{await onRestored({id:historicalId},ev.nativeEvent.submitter?.value==="pdf");setPending(null);}catch(e){setError(e.publicMessage||e.message);}}return;}if(!draft.title.trim()){setError("Enter a Resume name in Resume configuration.");return;}if(items.length>200||sections.length>40){setError("Maximum 200 records and 40 sections.");return;}if(contacts.some(c=>!c.fullName.trim())){setError("Enter a name for every professional contact or remove the empty entry.");return;}const generate=ev.nativeEvent.submitter?.value==="pdf";let file=null;
try{

  if(generate){
    if(headerSelections.pictureId&&!header.picture?.imageUrl)throw new Error("Selected profile picture is unavailable. Reload the Profile or choose another picture.");
    if(items.some(x=>x.sectionKey!=="portfolios"&&!selected(x.sectionKey).some(r=>r.id===x.sourceRecordId)))throw new Error("Resolve unavailable professional records before generating a PDF.");
    file=(await makeResumePdf(previewModel)).file;
  }
}catch(e){setError(e.message||"Unable to prepare Resume PDF.");return;}
  const nextSections=sections;
  const nextItems=items;
const counts={};const {resumeType: ignoredType,...fields}=draft; void ignoredType; await onSave({...fields,title:fields.title.trim(),sections:nextSections.map((x,i)=>({...x,sortOrder:i})),items:nextItems.map(x=>({...x,sortOrder:counts[x.sectionKey]=(counts[x.sectionKey]??-1)+1})),draftData:{...record.draftData,summary,summaryMeta,headerSelections,template,appearanceV1:overrides,professionalContactsV1:contacts,retiredPortfolioComposition:record.draftData?.retiredPortfolioComposition??{sections:(record.sections||[]).filter(x=>x.sectionKey==="portfolios"),items:(record.items||[]).filter(x=>x.sectionKey==="portfolios")}}},file); }finally{preparing.current=false;}}
  const renderPaper=()=> historicalId?<HistoricalPdfPaper key={historicalId} resumeId={record.id} documentId={historicalId}/>:<ResumeRenderedPreview model={previewModel}/>;
  if(readOnly)return <section aria-label="Saved Resume preview">{historicalId?renderPaper():unavailable?<p role="status">Professional libraries are loading or unavailable.</p>:items.some(x=>x.sectionKey!=="portfolios"&&!selected(x.sectionKey).some(r=>r.id===x.sourceRecordId))?<p role="alert">Some selected records are unavailable. Open Edit to resolve them.</p>:headerSelections.pictureId&&!header.picture?.imageUrl?<p role="alert">Selected profile picture is unavailable.</p>:renderPaper()}</section>;
  return <form className="rm-form rm-composition" onSubmit={save} noValidate><h2>Edit Resume - {draft.title}</h2><p>Choose professional records and arrange sections. Saving changes structured content only; existing PDFs are preserved.</p>{historicalId&&<p role="status">{pendingRestore?`Version ${pending.documentVersion} selected. Click Save Draft to activate it.`:"Historical PDF draft saved."} Original editable fields are unavailable; preserved draft controls are read-only.</p>}{error&&<p role="alert">{error}</p>}{unavailable&&<p role="status">Some professional libraries are loading or unavailable. Existing selections are preserved.</p>}<div className="rm-editor-toolbar"><div className="rm-actions"><button type="button" onClick={onCancel} data-rm-action="cancel"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 5l14 14M19 5L5 19"/></svg>Cancel</button><button type="button" data-rm-action="preview" onClick={()=>setPreview(v=>!v)}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>{preview?"Hide preview":"Private preview"}</button><button type="button" disabled={busy||!record.currentDocumentId} title={record.currentDocumentId?"View last saved PDF":"No saved PDF yet"} onClick={()=>setSavedPdfOpen(true)} data-rm-action="pdf"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/></svg>View PDF</button><button type="button" disabled={busy} onClick={()=>setHistoryOpen(true)} data-rm-action="history"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 4v7h7M3 11a9 9 0 1 1 3 8M12 7v5l4 2"/></svg>Version History</button><button type="submit" className="rm-primary" disabled={busy||(historicalId?!pendingRestore:unavailable)} data-rm-action="draft"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 3h13l3 3v15H4zM8 3v7h8V3M8 21v-7h8v7"/></svg>Save Draft</button><button type="submit" value="pdf" className="rm-primary" disabled={busy||(!historicalId&&unavailable)} data-rm-action="save"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 14l2 2 5-5"/></svg>Save Resume &amp; PDF</button>{pendingRestore&&<button type="button" disabled={busy} onClick={()=>setPending(null)}>Cancel restoration</button>}{record.restoredDocumentId&&!pendingRestore&&<button type="button" disabled={busy} onClick={()=>void onExitHistory()}>Edit preserved draft</button>}</div></div><fieldset disabled={busy}><div className="rm-editor-grid"><div className="rm-editor-controls"><fieldset disabled={Boolean(historicalId)}><details><summary>Resume configuration</summary><label>Resume name<input required maxLength={200} placeholder="e.g. Software Engineer - Professional Resume" value={draft.title} onChange={e=>change("title",e.target.value)}/></label><label>Target role<input maxLength={200} placeholder="e.g. Full-Stack Software Engineer" value={draft.targetRole} onChange={e=>change("targetRole",e.target.value)}/></label><label>Description<textarea rows={3} maxLength={2000} placeholder="e.g. Resume highlighting relevant experience, technical projects and professional qualifications." value={draft.description} onChange={e=>change("description",e.target.value)}/></label><h3>Document appearance</h3>
{Object.entries(choices).map(([key,options])=><label key={key}>{({purpose:"Purpose",professionalField:"Professional field",visualStyle:"Visual style"})[key]}<select value={draft[key]} onChange={e=>change(key,e.target.value)}>{!options.some(([v])=>v===draft[key])&&<option value={draft[key]}>{draft[key]}</option>}{options.map(([v,name])=><option key={v} value={v}>{name}</option>)}</select></label>)}
<p className="rm-appearance-guidance">{appearanceGuidance}</p>
<h3>Document template</h3><div className="rm-template-gallery">{Object.entries(resumeTemplates).map(([id,t])=><button type="button" key={id} aria-pressed={template===id} onClick={()=>setOverrides(old=>({...resetResumeAppearance(old,"layout"),template:id}))}><span className="rm-template-mini" style={{gridTemplateColumns:t.ratio===100?"1fr":`${t.ratio}fr ${100-t.ratio}fr`}}><i/>{t.ratio!==100&&<i/>}</span>{t.label}</button>)}</div>
<button type="button" onClick={()=>setOverrides(old=>resetResumeAppearance(old,"layout"))}>Reset layout defaults</button>
{config.ratio!==100&&<><label>Left column width: {config.ratio}%<input type="range" min="25" max="75" value={config.ratio} onChange={e=>override("ratio",Number(e.target.value))}/></label>{Object.entries(config.placement).map(([key,value])=><label key={key}>{key} placement<select value={value} onChange={e=>override("placement",{...config.placement,[key]:e.target.value})}><option value="full">Full width</option><option value="left">Left</option><option value="right">Right</option></select></label>)}</>}
<h3>Typography and page</h3><label>Font<select value={config.font} onChange={e=>override("font",e.target.value)}>{["helvetica","times","courier"].map(v=><option key={v}>{v}</option>)}</select></label><label>Density<select value={config.density} onChange={e=>override("density",e.target.value)}>{["auto","standard","compact","extra"].map(v=><option key={v}>{v}</option>)}</select></label><label>Page size<select value={config.pageSize} onChange={e=>override("pageSize",e.target.value)}><option value="letter">US Letter (8.5 x 11 in)</option><option value="a4">A4 (210 x 297 mm)</option><option value="legal">US Legal (8.5 x 14 in)</option><option value="a5">A5 (148 x 210 mm)</option></select></label><label>Page target<select value={config.pageTarget} onChange={e=>override("pageTarget",Number(e.target.value))}><option value={1}>One page</option><option value={2}>Two pages</option><option value={0}>Automatic pages</option></select></label><button type="button" onClick={()=>setOverrides(old=>resetResumeAppearance(resetResumeAppearance(old,"typography"),"page"))}>Reset typography and page</button><h3>Document colors</h3>{["accent","secondary","text","background","sidebar"].map(key=><label key={key}>{key}<input type="color" value={config[key]} onChange={e=>override(key,e.target.value)}/></label>)}<button type="button" onClick={()=>setOverrides(old=>resetResumeAppearance(old,"style"))}>Reset colors</button><button type="button" onClick={()=>setOverrides({})}>Reset all appearance defaults</button><p>Live and private previews use the same PDF renderer as Save Resume &amp; PDF. Auto density tries readable settings before adding pages.</p></details><details><summary>Profile information</summary><ResumeHeaderBuilder hideHeaderPreview profile={profile||{}} selections={headerSelections} onChange={setHeaderSelections}/></details><details><summary>Professional summary</summary><ProfessionalSummaryBuilder profile={profile||{}} resumeDraft={aiDraft} summary={summary} summaryMeta={summaryMeta} documentType="resume" onChange={v=>{setSummary(v.summary);setSummaryMeta(v.summaryMeta);}}/></details><details><summary>Professional References &amp; Referrals</summary>{(record.draftData?.internalPortfolioId||record.draftData?.externalPortfolioUrl)&&<p>Previous resume-specific portfolio links are retained in historical draft data but no longer displayed. Select your registered website or portfolio under Profile information.</p>}<ProfessionalContactsBuilder contacts={contacts} onChange={setContacts}/></details><details><summary>Information selector and section arrangement</summary><p className="rm-appearance-guidance">Purpose sets the recommended section order. Use Up and Down to customize it.</p><button type="button" onClick={()=>setSections(old=>arrangeResumeSections(old,draft.purpose))}>Reset to Purpose Layout</button>{sections.map((section,i)=>{const k=section.sectionKey;const records=Array.isArray(groups[k])?groups[k]:[];const selected=items.filter(x=>x.sectionKey===k);return <article className="rm-card" key={k}><div className="rm-actions"><h2>{resumeSectionTitle(draft.purpose,k)}</h2><button type="button" disabled={i===0} onClick={()=>move(i,-1)}>Up</button><button type="button" disabled={i===sections.length-1} onClick={()=>move(i,1)}>Down</button><label><input type="checkbox" checked={section.isVisible} onChange={ev=>setSections(old=>old.map(x=>x.sectionKey===k?{...x,isVisible:ev.target.checked}:x))}/>Visible</label></div>{records.map(r=>{const item=selected.find(x=>x.sourceRecordId===r.id);const fields=detailsFor(k,r);return <div key={r.id} className="rm-record-choice"><label><input type="checkbox" checked={Boolean(item)} onChange={()=>toggle(k,r.id)}/>{recordLabel(r,k)}</label>{item&&fields.length>0&&<details><summary>Information to include</summary>{fields.map(field=><label key={field.id}><input type="checkbox" checked={fieldEnabled(item,field)} onChange={ev=>setField(k,r.id,field.id,ev.target.checked)}/>{field.label}</label>)}</details>}</div>;})}{selected.filter(x=>!records.some(r=>r.id===x.sourceRecordId)).map(x=><div className="rm-actions" key={x.sourceRecordId}><span>Previously selected record (unavailable)</span><button type="button" onClick={()=>toggle(k,x.sourceRecordId)}>Remove selection</button></div>)}{!records.length&&!selected.length&&<p>No available records.</p>}</article>;})}</details></fieldset></div><div className="rm-live"><h2>Live Resume</h2>{renderPaper()}</div></div></fieldset>{historyOpen&&<ResumePdfDialog record={record} history onClose={()=>setHistoryOpen(false)} onChanged={()=>{}} onRestored={d=>{setPending(d);setHistoryOpen(false);}} workingDocumentId={historicalId} onPreserved={historicalId?async()=>{if(await onExitHistory()){setPending(null);setHistoryOpen(false);}}:undefined}/>}{savedPdfOpen&&<ResumePdfDialog record={record} onClose={()=>setSavedPdfOpen(false)} onChanged={()=>{}}/>}{preview&&<div className="rm-preview-overlay" role="dialog" aria-label="Private Preview"><button type="button" onClick={()=>setPreview(false)}>Close preview</button>{renderPaper()}</div>}</form>;
}
function ResumePdfDialog({record,onClose,onChanged,onRestored,onPreserved,workingDocumentId,history=false}) {
  const dialog=useRef(null);
  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>{if(node.open)node.close();};
  },[]);
  return <dialog ref={dialog} className="rm-pdf-dialog resume-manager" aria-label={history?"Resume Version History":"Saved Resume PDF"} onCancel={e=>{e.preventDefault();onClose();}}>
    <ResumeDocuments record={record} direct={!history} history={history} onPreserved={onPreserved} workingDocumentId={workingDocumentId} onRestored={onRestored} onClose={onClose} onChanged={onChanged}/>
  </dialog>;
}
function ResumeDocuments({record,onClose,onChanged,onRestored,onPreserved,workingDocumentId,direct=false,history=false}) {
  const [docs,setDocs]=useState([]);
  const [previewId,setPreviewId]=useState(null);
  const [clearOpen,setClearOpen]=useState(false);
  const [deleteTarget,setDeleteTarget]=useState(null);
  const deletionDialog=useRef(null);
  const modalOpen=clearOpen||Boolean(deleteTarget);
  useEffect(()=>{
    const dialog=deletionDialog.current;
    if(modalOpen&&dialog&&!dialog.open)dialog.showModal();
    return ()=>{if(dialog?.open)dialog.close();};
  },[modalOpen]);
  const [cutoff,setCutoff]=useState("");
  // Temporary release guard: remove only after lifecycle validation.

  const historyColors={danger:"#dc2626",info:"#2563eb",success:"#16a34a",warning:"#b45309",link:"#0891b2",protect:"#9333ea"};
  const historyTone=(tone)=>({color:`var(--rm-history-${tone}, ${historyColors[tone]})`});
  const [deletionPlan,setDeletionPlan]=useState(null);
  const deletionEnabled=deletionPlan?.deletionEnabled===true;
  const formatHistoryBytes=value=>{
    if(typeof value!=="number"||!Number.isSafeInteger(value)||value<0)return "Unavailable";
    const exact=`${value.toLocaleString("en-US")} ${value===1?"byte":"bytes"}`;
    if(value<1024)return exact;
    const unit=value>=1024**3?[1024**3,"GiB"]:value>=1024**2?[1024**2,"MiB"]:[1024,"KiB"];
    return `${(value/unit[0]).toFixed(2)} ${unit[1]} (${exact})`;
  };
  const [editing,setEditing]=useState(null);
  const [label,setLabel]=useState("");
  const [notes,setNotes]=useState("");
  const [preservedRecord,setPreservedRecord]=useState(null);
  const [preservedPreview,setPreservedPreview]=useState(false);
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
    Promise.all([getResume(record.id,{signal:c.signal}),(history?listResumeHistory:listResumeDocuments)(record.id,{signal:c.signal})]).then(([r,d])=>{
      if(c.signal.aborted)return;
      if(!Array.isArray(d))throw new Error("Invalid document list");
      setVersion(r.rowVersion);setActive(r.recordStatus==="active");setDocs(d);setPreservedRecord(r);
      if(direct && r.currentDocumentId){return fetchResumePdf(record.id,r.currentDocumentId,false,{signal:c.signal}).then(blob=>{if(!c.signal.aborted){url.current=URL.createObjectURL(blob);setPreview(url.current);}});}
    }).catch(()=>{if(!c.signal.aborted)setError("Unable to load documents. Close and reopen to retry.");}).finally(()=>{if(!c.signal.aborted){lock.current=false;setBusy(false);}});
    return ()=>{request.current?.abort();if(url.current)URL.revokeObjectURL(url.current);};
  },[record.id,direct,history]);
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
  const isWorking=d=>Boolean(workingDocumentId&&String(d.id).toLowerCase()===String(workingDocumentId).toLowerCase());
  function restore(d){if(isWorking(d)||lock.current)return;if(!window.confirm(`Select PDF version ${d.documentVersion} as the working draft? Click Save Draft to persist it. Original editable fields are unavailable.`))return;onRestored(d);}

  function closeDeletion(){if(lock.current)return;setClearOpen(false);setDeleteTarget(null);setDeletionPlan(null);setCutoff("");setError("");}
  const cutoffVersion=docs.find(d=>d.id===cutoff)?.documentVersion;
  function cutoffStatus(d){
    const blocked=deletionPlan?.blocked.find(x=>x.id.toLowerCase()===d.id.toLowerCase());
    const reasons=[...new Set([...(blocked?.protectionReasons||d.protectionReasons||[]),...(d.isCurrent?["Last saved PDF"]:[]),...(isWorking(d)?["Selected working draft"]:[])])];
    const retained=d.id===cutoff?"Selected cutoff - retained":cutoffVersion!=null&&d.documentVersion>cutoffVersion?"Newer - retained":"";
    if(reasons.length)return [retained,"Protected: "+reasons.join(" / ")].filter(Boolean).join(" | ");
    if(retained)return retained;
    if(cutoffVersion==null)return "Select as cutoff";
    if(deletionPlan)return deletionPlan.eligible.some(x=>x.id.toLowerCase()===d.id.toLowerCase())?"Eligible for deletion":"Excluded - retained";
    return "Potentially eligible - review required";
  }
  function inspectDeletion(d,clear){
    if(!clear)setDeleteTarget(d);
    setDeletionPlan(null);
    void run(async signal=>{
      const plan=await planResumeDeletion(record.id,d.id,version,clear,{signal});
      if(signal.aborted)return;
      if(!Array.isArray(plan.eligible)||!Array.isArray(plan.blocked))throw new Error("Invalid deletion plan");
      const blocked=[...plan.blocked,...plan.eligible.filter(isWorking).map(x=>({...x,protectionReasons:["Selected working draft"]}))];
      setDeletionPlan({deletionEnabled:plan.deletionEnabled===true,clear,selected:d.documentVersion,documentId:d.id,rowVersion:version,eligible:plan.eligible.filter(x=>!isWorking(x)),blocked,hasWorking:plan.eligible.some(isWorking),pdfAssets:Array.isArray(plan.pdfAssets)?plan.pdfAssets:null,potentialReclaimBytes:plan.potentialReclaimBytes});
    });
  }
  function confirmDeletion(){
    const p=deletionPlan;
    if(!deletionEnabled||!p||lock.current||!active||error||p.hasWorking||!p.eligible.length||p.rowVersion!==version)return;
    if(!window.confirm(`Permanently delete ${p.eligible.length} version(s)? This cannot be undone.`))return;
    setDeletionPlan(null);
    void run(async signal=>{
      const result=await confirmResumeDeletion(record.id,p.documentId,p.rowVersion,p.clear,p.eligible.map(d=>d.id),{signal});
      if(signal.aborted)return;
      if(url.current)URL.revokeObjectURL(url.current);url.current="";setPreview("");setPreviewId(null);setEditing(null);
      const pending=result.cleanup.some(x=>x.status!=="completed");
      setClearOpen(false);setDeleteTarget(null);setCutoff("");setNotice(`${result.eligible.length} version(s) deleted.${pending?" Some PDF cleanup tasks require follow-up.":""}`);
      const [r,d]=await Promise.all([getResume(record.id,{signal}),listResumeHistory(record.id,{signal})]);
      if(signal.aborted)return;setVersion(r.rowVersion);setDocs(d);setPreservedRecord(r);await onChanged();
    });
  }
  function changeDetails(d,values){setDeletionPlan(null);void run(async signal=>{
    await updateResumeVersionMetadata(record.id,d.id,{versionLabel:d.versionLabel??null,versionNotes:d.versionNotes??null,isPinned:Boolean(d.isPinned)},values,{signal});
    const fresh=await listResumeHistory(record.id,{signal});if(signal.aborted)return;setDocs(fresh);setEditing(null);setNotice("Version details saved.");
  });}
  function closePdf(){if(url.current)URL.revokeObjectURL(url.current);url.current="";setPreview("");setPreviewId(null);}
  function open(d,download){if(!download&&previewId===d.id){closePdf();return;}void run(async signal=>{
    const blob=await fetchResumePdf(record.id,d.id,download,{signal});if(signal.aborted)return;
    if(!(blob instanceof Blob))throw new Error("Invalid PDF response");
    const next=URL.createObjectURL(blob);
    if(download){const a=document.createElement("a");a.href=next;a.download=d.originalFileName||"resume.pdf";document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(next),60000);}
    else{setPreservedPreview(false);if(url.current)URL.revokeObjectURL(url.current);url.current=next;setPreview(next);setPreviewId(d.id);}
  });}
  return <section className={`rm-form rm-documents${history?" rm-version-history":""}`} aria-label="Resume documents">
    <div className="rm-actions"><div className="rm-history-heading"><h2>{history&&<ResumeCardIcon kind="restore"/>}{history?"Version History":"PDF documents"}</h2><p>{record.title}{history?` · ${docs.length} PDF versions`:""}</p></div><button type="button" disabled={busy} data-rm-action="cancel" onClick={onClose}><ResumeCardIcon kind="file"/> Close</button></div>
    {history&&<><div className="rm-actions"><button type="button" data-rm-action="delete" disabled={busy||!active||docs.length<2} onClick={()=>{setClearOpen(v=>!v);setDeletionPlan(null);setCutoff("");}}><ResumeCardIcon kind="trash"/> Clear History</button></div>{!deletionEnabled&&<p role="status" style={historyTone("warning")}>Review a deletion plan to check whether deletion is available for this Resume.</p>}</>}{error&&<p role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}{busy&&<p role="status">Working...</p>}
    {!direct&&!history&&active&&<form onSubmit={upload}><fieldset disabled={busy||!!error}><label>Select PDF<input key={version} type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><button className="rm-primary" disabled={!file||!version} type="submit">{docs.length?"Save new PDF version":"Upload PDF"}</button></fieldset></form>}
    {history&&<p>Preview, download or select a saved PDF. Save Draft persists the selected draft without changing the saved PDF. Historical editable content is unavailable. Deletion requires a server-validated plan and explicit confirmation.</p>}{!direct&&!history&&<h3>Document history</h3>}{!busy&&!error&&!docs.some(d=>d.isCurrent)&&<p>This Resume has not been saved as a PDF yet.</p>}
    {history&&record.resumeType==="generated"&&<article className="rm-card rm-preserved-draft"><h2><ResumeCardIcon kind="edit"/> Preserved Editable Draft</h2><p>Saved editable composition (revision {preservedRecord?.contentRevision??record.contentRevision??"unknown"}). {workingDocumentId?"Preserved draft available":"Active editable draft"}. Not a numbered PDF version.</p><div className="rm-actions"><button type="button" data-rm-action="preview" disabled={busy||!preservedRecord} onClick={()=>{if(url.current)URL.revokeObjectURL(url.current);url.current="";setPreview("");setPreviewId(null);setPreservedPreview(v=>!v);}}><ResumeCardIcon kind="eye"/> {preservedPreview?"Close Preview":"Preview"}</button><button type="button" data-rm-action="history" disabled={busy||!onPreserved||!active} onClick={()=>void onPreserved()}><ResumeCardIcon kind="restore"/> Restore Draft</button></div><p>Always protected · Retained separately from PDF history.</p>{preservedPreview&&preservedRecord&&<section className="rm-preserved-preview" aria-label="Preserved editable draft preview"><div className="rm-actions"><h3>Editable draft preview - revision {preservedRecord.contentRevision}</h3><button type="button" data-rm-action="cancel" onClick={()=>setPreservedPreview(false)}>Close preview</button></div><p>Rendered from saved selections and current professional library records, not a saved PDF.</p><ResumeComposition key={`preserved-${preservedRecord.id}-${preservedRecord.contentRevision}`} record={{...preservedRecord,restoredDocumentId:null}} readOnly/></section>}</article>}{!direct&&docs.map(d=><article className="rm-card" key={d.id}><h2>{history&&<ResumeCardIcon kind="file"/>}{history?`Version ${d.documentVersion}${d.versionLabel?" — "+d.versionLabel:""}`:d.originalFileName}{history&&(d.protectionReasons?.length>0||isWorking(d))&&<span className="rm-history-shield"><ResumeCardIcon kind="shield"/></span>}</h2><p>{history?d.originalFileName:`Version ${d.documentVersion}`} {d.isCurrent?"- Last saved PDF":""} {isWorking(d)?"- Selected draft":""} | {formatHistoryBytes(d.fileSize)} | {d.createdAt?new Date(d.createdAt).toLocaleString():""}</p>{history&&d.versionNotes&&<p className="rm-history-notes">{d.versionNotes}</p>}{history&&<p className={(d.protectionReasons?.length||isWorking(d))?"rm-history-protected":""}>{(d.protectionReasons?.length||isWorking(d))?`Protected: ${[...(d.protectionReasons||[]),...(isWorking(d)?["Selected working draft"]:[])].join(" · ")}`:"No protection currently applied"}</p>}<div className="rm-actions"><button disabled={busy} type="button" data-rm-action="preview" aria-expanded={previewId===d.id&&!!preview} onClick={()=>open(d,false)}><ResumeCardIcon kind="eye"/> {previewId===d.id&&preview?"Close Preview":"Preview"}</button><button disabled={busy} type="button" data-rm-action="draft" onClick={()=>open(d,true)}><ResumeCardIcon kind="download"/> Download</button>{history&&onRestored&&active&&<button type="button" disabled={busy||isWorking(d)} data-rm-action="history" onClick={()=>restore(d)}><ResumeCardIcon kind="restore"/> {isWorking(d)?"Selected draft":"Restore Version"}</button>}{history&&<><button type="button" data-rm-action="edit" disabled={busy||!active} onClick={()=>{setEditing(d.id);setLabel(d.versionLabel??"");setNotes(d.versionNotes??"");}}><ResumeCardIcon kind="edit"/> Edit details</button><button type="button" data-rm-action={d.isPinned?"unprotect":"protect"} disabled={busy||!active} onClick={()=>changeDetails(d,{isPinned:!d.isPinned})}><ResumeCardIcon kind="shield"/> {d.isPinned?"Unprotect":"Protect"}</button><button type="button" data-rm-action="delete" disabled={busy||!active||isWorking(d)||d.isCurrent||Boolean(d.protectionReasons?.length)} onClick={()=>inspectDeletion(d,false)}><ResumeCardIcon kind="trash"/> Delete Version</button></>}</div>{history&&editing===d.id&&<div className="rm-history-edit"><label>Version label<input value={label} maxLength={200} disabled={busy} onChange={e=>setLabel(e.target.value)}/></label><label>Version notes<textarea value={notes} maxLength={2000} rows={3} disabled={busy} onChange={e=>setNotes(e.target.value)}/></label><div className="rm-actions"><button type="button" data-rm-action="cancel" disabled={busy} onClick={()=>setEditing(null)}>Cancel</button><button type="button" data-rm-action="save" disabled={busy||!active} onClick={()=>changeDetails(d,{versionLabel:label,versionNotes:notes})}>Save details</button></div></div>}{previewId===d.id&&preview&&<div><iframe title={`Resume PDF preview - Version ${d.documentVersion}`} src={preview} style={{width:"100%",height:"70vh",border:0}}/></div>}</article>)}

    {history&&modalOpen&&<dialog ref={deletionDialog} aria-label={clearOpen?"Clear Resume History":"Delete Version"} onCancel={e=>{e.preventDefault();closeDeletion();}} className="rm-history-popup"><div className="rm-actions rm-history-popup-header"><h2><ResumeCardIcon kind="trash"/> {clearOpen?"Clear History":`Delete Version ${deleteTarget?.documentVersion}`}</h2><button type="button" data-rm-action="cancel" disabled={busy} onClick={closeDeletion}>Close</button></div>{busy&&<p role="status">Loading deletion plan...</p>}{error&&<p role="alert">{error}</p>}{clearOpen&&<section className="rm-card rm-deletion-plan"><h2 style={historyTone("danger")}><ResumeCardIcon kind="trash"/> Clear Resume History</h2><label style={historyTone("info")}>Delete versions older than:<select value={cutoff} disabled={busy} onChange={e=>{setCutoff(e.target.value);setDeletionPlan(null);}}><option value="">Select a version to retain</option>{docs.map(d=><option key={d.id} value={d.id}>Version {d.documentVersion} — {cutoffStatus(d)}</option>)}</select></label><div style={{maxHeight:"12rem",overflow:"auto"}} aria-label="Version retention status">{docs.map(d=><p key={d.id} style={historyTone(d.protectionReasons?.length||isWorking(d)||d.isCurrent?"protect":cutoffVersion!=null&&d.documentVersion>=cutoffVersion?"success":"info")}>V{d.documentVersion} — {cutoffStatus(d)}</p>)}</div><p style={historyTone("success")}><ResumeCardIcon kind="shield"/> The selected version, newer versions and protected versions will remain.</p><p style={historyTone("link")}>Portfolio-linked versions remain protected.</p><p style={historyTone("warning")}>Current PDF and working draft remain protected.</p><div className="rm-actions"><button type="button" data-rm-action="preview" disabled={busy||!docs.some(d=>d.id===cutoff)} onClick={()=>inspectDeletion(docs.find(d=>d.id===cutoff),true)}><ResumeCardIcon kind="eye"/> Review deletion plan</button><button type="button" data-rm-action="cancel" disabled={busy} onClick={()=>{closeDeletion();}}>Cancel</button></div></section>}{history&&deletionPlan&&<section className="rm-card rm-deletion-plan" aria-label="Deletion plan"><h2 style={historyTone("danger")}><ResumeCardIcon kind="trash"/> {deletionPlan.clear?"Clear History":"Delete Version"} — V{deletionPlan.selected}</h2><p>{deletionPlan.eligible.length} eligible · {deletionPlan.blocked.length} protected</p><h3 style={historyTone("danger")}>Eligible versions</h3>{deletionPlan.eligible.length? <ul>{deletionPlan.eligible.map(d=><li key={d.id} style={historyTone("danger")}>Version {d.documentVersion}</li>)}</ul>:<p>No eligible versions.</p>}<h3 style={historyTone("success")}>Protected versions</h3><ul>{deletionPlan.blocked.map(d=><li key={d.id} style={historyTone("protect")}>Version {d.documentVersion}: {(d.protectionReasons||[]).join(" · ")}</li>)}</ul><p style={historyTone("success")}><ResumeCardIcon kind="shield"/> Shared PDFs must be retained while referenced.</p><p style={historyTone("danger")}><ResumeCardIcon kind="trash"/> Unreferenced PDFs may be removed after backend protection checks.</p>{deletionPlan.hasWorking?<p style={historyTone("warning")}>PDF impact unavailable until the selected working draft is resolved.</p>:deletionPlan.pdfAssets?<section aria-label="PDF asset impact"><h3 style={historyTone("info")}>PDF asset impact</h3><div aria-label="Physical PDF summary"><p>Physical PDFs affected: <strong>{deletionPlan.pdfAssets.length}</strong></p><p style={historyTone("success")}>Physical PDFs retained: <strong>{deletionPlan.pdfAssets.filter(a=>a.disposition==="retain").length}</strong></p><p style={historyTone("danger")}>Physical PDF cleanup candidates: <strong>{deletionPlan.pdfAssets.filter(a=>a.disposition==="cleanup_candidate").length}</strong></p></div>{deletionPlan.pdfAssets.map(a=><p key={a.assetId} style={historyTone(a.disposition==="cleanup_candidate"?"danger":"success")}><strong>{a.disposition==="cleanup_candidate"?"Cleanup candidate":"Retain PDF"}</strong> — Versions {a.affectedVersions.join(", ")} · {formatHistoryBytes(a.fileSize)}{a.remainingVersions.length?` · Remaining versions: ${a.remainingVersions.join(", ")}`:""}{a.protectionReasons.length?` · ${a.protectionReasons.join(" · ")}`:""}</p>)}<p>Potential storage recovery: <strong>{formatHistoryBytes(deletionPlan.potentialReclaimBytes)}</strong> (estimate only)</p></section>:<p style={historyTone("info")}>PDF impact unavailable from this backend.</p>}<p style={historyTone("warning")}>{deletionEnabled?"Deletion is available for this Resume.":"Deletion confirmation is disabled by the backend."} {deletionPlan.hasWorking?"Close this plan and resolve the selected working draft before clearing history.":""}</p><div className="rm-actions"><button type="button" data-rm-action="cancel" disabled={busy} onClick={closeDeletion}>Close plan</button><button type="button" data-rm-action="delete" disabled={!deletionEnabled||busy||!active||!!error||deletionPlan.hasWorking||!deletionPlan.eligible.length||deletionPlan.rowVersion!==version} onClick={confirmDeletion}><ResumeCardIcon kind="trash"/> Confirm deletion</button></div></section>}
</dialog>}
    {direct&&preview&&<div>{direct&&docs.find(d=>d.isCurrent)&&<button type="button" disabled={busy} data-rm-action="draft" onClick={()=>open(docs.find(d=>d.isCurrent),true)}><ResumeCardIcon kind="download"/> Download PDF</button>}<button type="button" data-rm-action="cancel" onClick={()=>{URL.revokeObjectURL(url.current);url.current="";setPreview("");}}>Close preview</button><iframe title="Resume PDF preview" src={preview}/></div>}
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
      <label>Resume name<input required maxLength={200} placeholder="e.g. Software Engineer - Professional Resume" value={draft.title} onChange={e=>change("title",e.target.value)}/></label>
      <label>Target role<input maxLength={200} placeholder="e.g. Full-Stack Software Engineer" value={draft.targetRole} onChange={e=>change("targetRole",e.target.value)}/></label>
      {!record && <label>Resume type<select value={draft.resumeType} onChange={e=>change("resumeType",e.target.value)}><option value="generated">Build a Resume</option><option value="uploaded">Upload an existing Resume</option></select></label>}
      {Object.entries(choices).map(([key,options])=><label key={key}>{({purpose:"Purpose",professionalField:"Professional field",visualStyle:"Visual style"})[key]}<select value={draft[key]} onChange={e=>change(key,e.target.value)}>{!options.some(([v])=>v===draft[key]) && <option value={draft[key]}>{draft[key]}</option>}{options.map(([v,name])=><option key={v} value={v}>{name}</option>)}</select></label>)}
      <label>Description<textarea rows={3} maxLength={2000} placeholder="e.g. Resume highlighting relevant experience, technical projects and professional qualifications." value={draft.description} onChange={e=>change("description",e.target.value)}/></label>
      <div className="rm-actions"><button type="button" onClick={onCancel}>Cancel</button><button className="rm-primary" type="submit" disabled={!draft.title.trim()}>{busy ? "Saving..." : "Save metadata"}</button></div>
    </fieldset>
  </form>;
}
const label = value => String(value || "Not specified").replace(/_/g, " ");
function ResumeCardIcon({kind}) {
 const paths={shield:"M12 2l8 4v6c0 5-8 10-8 10S4 17 4 12V6z M8 12l3 3 5-6",eye:"M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6",download:"M12 3v12 M7 10l5 5 5-5 M4 16v5h16v-5",file:"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h8",edit:"M12 20h9 M16 4l4 4 M4 16l12-12 4 4L8 20H4z",copy:"M8 8h12v12H8z M16 4H4v12",archive:"M3 4h18v5H3z M5 9v11h14V9 M10 13h4",restore:"M3 12a9 9 0 1 1 3 7 M3 4v8h8",trash:"M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7",role:"M3 7h18v13H3z M8 7V3h8v4 M3 12h18",target:"M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M12 12h.01",field:"M4 4h16v16H4z M8 8h8v8H8z",style:"M4 4h16v16H4z M4 10h16 M10 10v10"};
 return <svg className="rm-card-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]}/></svg>;
}
function ResumeCardPreview({id,onClose}) {
  const dialog=useRef(null);
  const [record,setRecord]=useState(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    const node=dialog.current;node.showModal();
    const controller=new AbortController();
    getResume(id,{signal:controller.signal}).then(r=>{if(!controller.signal.aborted)setRecord(r);}).catch(e=>{if(!controller.signal.aborted)setError(e.publicMessage||"Unable to load Resume.");});
    return ()=>{controller.abort();if(node.open)node.close();};
  },[id]);
  return <dialog ref={dialog} className="resume-manager rm-card-preview-dialog" aria-label="Resume preview" onCancel={e=>{e.preventDefault();onClose();}}><div className="rm-actions rm-card-preview-heading"><h2>{record?.title||"Resume preview"}</h2><button type="button" onClick={onClose}>Close preview</button></div>{error?<p role="alert">{error}</p>:!record?<p role="status">Loading Resume...</p>:record.resumeType==="generated"?<ResumeComposition record={record} readOnly/>:record.currentDocumentId?<ResumeDocuments record={record} direct onClose={onClose} onChanged={()=>{}}/>:<p>No uploaded PDF is available for this Resume.</p>}</dialog>;
}
function Manager() {
  const navigate=useNavigate();
  const { resumes, loading, error, refresh } = useResumeServerData();
  const [query, setQuery] = useState("");
  const [documents,setDocuments] = useState(null);
  const [cardPreview,setCardPreview]=useState(null);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState(null);
  const lock = useRef(false);
  async function perform(work) {
    if(lock.current) return;
    lock.current=true; setBusy(true); setMessage(null);
    try { await work(); }
    catch(e) { setMessage({error:true,text:[e?.publicMessage || e?.message || "Unable to complete the Resume operation.",e?.code,e?.status ? `HTTP ${e.status}` : ""].filter(Boolean).join(" — ")}); }
    finally { lock.current=false; setBusy(false); }
  }
  function removeResume(r) {
    if(!window.confirm(`Permanently delete "${r.title}" and its saved PDFs? This cannot be undone.`))return;
    return perform(async()=>{const fresh=await getResume(r.id);const result=await deleteResume(r.id,fresh.rowVersion);if(result?.deleted!==true||result.id!==r.id)throw Object.assign(new Error("Deletion not confirmed"),{publicMessage:"The server did not confirm deletion. Restart the development backend and check the DELETE response."});const remaining=await listResumes();if(!Array.isArray(remaining)||remaining.some(item=>item.id===r.id))throw Object.assign(new Error("Resume still exists"),{publicMessage:"The server still lists this Resume after deletion. Check the backend and database connection."});await refresh();setMessage({text:result.cleanupPending?"Resume deleted. Some PDF files require storage cleanup.":"Resume deleted permanently."});});
  }
  function transition(r,action) {
    if(!window.confirm(`${action} ${r.title}?`)) return;
    return perform(async()=>{await ({Duplicate:duplicateResume,Archive:archiveResume,Restore:restoreResume})[action](r.id,r.rowVersion);setMessage({text:`${action} completed.`});await refresh();});
  }
  const [status, setStatus] = useState("all");
  const [type, setType] = useState("all");
  const visible = resumes.filter(r => (status === "all" || r.recordStatus === status) && (type === "all" || r.resumeType === type) && [r.title,r.targetRole,r.professionalField,r.purpose].some(v => String(v || "").toLowerCase().includes(query.trim().toLowerCase())));
  const stats = [["Total",resumes.length],["Active",resumes.filter(r=>r.recordStatus === "active").length],["PDF ready",resumes.filter(r=>r.currentDocumentId).length],["Archived",resumes.filter(r=>r.recordStatus === "archived").length]];
  return <main className="resume-manager">
    <header className="rm-header"><div><h1>Resume Manager</h1><p>Create, organize and manage your professional resumes.</p></div><div className="rm-actions"><button type="button" onClick={()=>void refresh()} disabled={loading || busy || !!documents}>Refresh</button><button className="rm-primary" type="button" disabled={loading || busy || !!documents || !!error} onClick={()=>navigate("/resumes/manage/create")}>New Resume</button></div></header>
    <aside className="rm-notice"><strong>Existing browser resumes</strong><p>Your previous Resume builder remains available. Browser records are not yet migrated to the server.</p><Link to="/resumes/legacy">Open existing Resume builder</Link></aside>
    {message && <p className="rm-feedback" role={message.error ? "alert" : "status"}>{message.text}</p>}
    {cardPreview && <ResumeCardPreview key={cardPreview} id={cardPreview} onClose={()=>setCardPreview(null)}/>}
    {documents && <ResumePdfDialog key={documents.id} record={documents} onClose={()=>setDocuments(null)} onChanged={refresh}/>}
    <section className="rm-stats" aria-label="Resume statistics">{stats.map(([name,count])=><div key={name}><span>{name}</span><strong>{loading || error ? "—" : count}</strong></div>)}</section>
    <section className="rm-filters" aria-label="Resume filters"><label>Search<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search resumes..."/></label><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="archived">Archived</option></select></label><label>Type<select value={type} onChange={e=>setType(e.target.value)}><option value="all">All types</option><option value="generated">Generated</option><option value="uploaded">Uploaded</option></select></label></section>
    {loading ? <p role="status">Loading server resumes...</p> : error ? <div role="alert"><p>{error.publicMessage || "Unable to load server resumes."}</p><button type="button" onClick={()=>void refresh()}>Retry</button></div> : visible.length === 0 ? <div className="rm-empty"><h2>{resumes.length ? "No matching resumes" : "No server resumes yet"}</h2><p>{resumes.length ? "Try changing your filters." : "Existing browser resumes are preserved. Use New Resume to create server metadata. Open PDF documents to upload or preview a PDF."}</p></div> : <section className="rm-cards rm-content-cards" aria-label="Server resumes">{visible.map(r=><article className="rm-card" key={r.id}><h2 className="rm-card-title"><ResumeCardIcon kind="file"/>{r.title}</h2><p className="rm-card-role"><ResumeCardIcon kind="role"/>{r.targetRole || "No target role"}</p><div className="rm-tags"><span>{label(r.recordStatus)}</span><span>{label(r.resumeType)}</span></div><dl><dt><ResumeCardIcon kind="target"/>Purpose</dt><dd>{label(r.purpose)}</dd><dt><ResumeCardIcon kind="field"/>Professional field</dt><dd>{label(r.professionalField)}</dd><dt><ResumeCardIcon kind="style"/>Visual style</dt><dd>{label(r.visualStyle)}</dd><dt><ResumeCardIcon kind="file"/>PDF</dt><dd>{r.currentDocumentId ? "Available" : "Not saved"}</dd></dl><div className="rm-actions"><button type="button" className="rm-card-preview-button" disabled={busy||!!documents||(r.resumeType!=="generated"&&!r.currentDocumentId)} onClick={()=>setCardPreview(r.id)}><svg className="rm-card-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>Preview</button>{r.recordStatus === "active" ? <><button type="button" disabled={busy || !!documents} onClick={()=>navigate(`/resumes/manage/${r.id}/edit`)}><ResumeCardIcon kind="edit"/>Edit</button><button type="button" disabled={busy || !!documents || !r.rowVersion || r.resumeType!=="generated"} onClick={()=>void transition(r,"Duplicate")}><ResumeCardIcon kind="copy"/>Duplicate</button><button type="button" disabled={busy || !!documents || !r.rowVersion} onClick={()=>void transition(r,"Archive")}><ResumeCardIcon kind="archive"/>Archive</button></> : <button type="button" disabled={busy || !!documents || !r.rowVersion} onClick={()=>void transition(r,"Restore")}><ResumeCardIcon kind="restore"/>Restore</button>}</div><div className="rm-actions"><button type="button" disabled={busy || !!documents} onClick={()=>setDocuments(r)}><ResumeCardIcon kind="file"/>PDF documents</button><button type="button" className="rm-delete" disabled={busy || !!documents || !r.rowVersion} onClick={()=>void removeResume(r)}><ResumeCardIcon kind="trash"/>Delete</button></div></article>)}</section>}
  </main>;
}
function DedicatedEditor(){
  const {refresh} = useResumeServerData();
  const {resumeId}=useParams();const navigate=useNavigate();const location=useLocation();
  const [record,setRecord]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const [editorEpoch,setEditorEpoch]=useState(0);
  const [uploadedPdfDialog,setUploadedPdfDialog]=useState(null);
  async function refreshUploadedResume(){
    if(!record?.id)return;
    const fresh=await getResume(record.id);
    setRecord(fresh);
    void refresh().catch(() => {});
  }
  const [draftSaved,setDraftSaved]=useState(location.state?.resumeDraftSaved===true);
  const [pdfSaved,setPdfSaved]=useState(location.state?.resumePdfSaved===true);
  const lock=useRef(false);
  useEffect(()=>{if(!resumeId)return;const c=new AbortController();getResume(resumeId,{signal:c.signal}).then(r=>{if(!c.signal.aborted){if(r.recordStatus!=="active")setError("Resume is archived.");else setRecord(r);}}).catch(e=>{if(!c.signal.aborted)setError(e.publicMessage||"Unable to load Resume.");});return()=>c.abort();},[resumeId]);
  const close=()=>{if(!lock.current&&window.confirm("Return to Resume Manager? Unsaved changes will be discarded."))navigate("/resumes");};
  async function saveHistorical(doc,generate=false){
    if(lock.current)throw new Error("Another save is in progress.");
    lock.current=true;setBusy(true);setError("");setDraftSaved(false);setPdfSaved(false);
    try{const result=generate?await saveHistoricalPdf(record.id,doc.id,record.rowVersion):await restoreResumeVersion(record.id,doc.id,record.rowVersion);const saved=await getResume(record.id);const same=x=>String(x).toLowerCase()===String(doc.id).toLowerCase();if(generate&&(!result.reused||!same(result.document.id)))throw new Error("Existing PDF reuse could not be verified.");if(!same(saved.restoredDocumentId)||String(saved.currentDocumentId).toLowerCase()!==String(generate?result.document.id:record.currentDocumentId).toLowerCase())throw new Error("Restoration could not be verified. Reopen the Resume.");setRecord(saved); void refresh().catch(() => {});setDraftSaved(!generate);setPdfSaved(generate);}catch(e){setError(e.publicMessage||e.message);throw e;}finally{lock.current=false;setBusy(false);}
  }
  async function exitHistory(){
    if(lock.current||!window.confirm("Restore the saved editable composition? Unsaved editor changes will be discarded. The last saved PDF remains unchanged."))return false;
    lock.current=true;setBusy(true);setError("");setDraftSaved(false);
    try{if(record.restoredDocumentId)await exitResumeHistory(record.id,record.rowVersion);const saved=await getResume(record.id);if(saved.restoredDocumentId||String(saved.currentDocumentId).toLowerCase()!==String(record.currentDocumentId).toLowerCase())throw new Error("Editable draft restoration could not be verified. Reopen the Resume.");setRecord(saved); void refresh().catch(() => {});setEditorEpoch(v=>v+1);setPdfSaved(false);return true;}catch(e){setError(e.publicMessage||e.message);return false;}finally{lock.current=false;setBusy(false);}
  }
  async function save(updates,file){
    if(lock.current)return;
    lock.current=true;setBusy(true);setError("");setDraftSaved(false);setPdfSaved(false);
    try{
      let saved;
      if(!record)saved=await createResume(updates);
      else{const {resumeType:ignored,...fields}=updates;void ignored;saved=await updateResume(record.id,record.rowVersion,fields);}
      setRecord(saved); void refresh().catch(() => {});
      if(file){
        try{
          const result=await uploadResumeDocument(saved.id,saved.rowVersion,file);
          saved={...saved,rowVersion:result.rowVersion,currentDocumentId:result.document.id};
          setRecord(saved); void refresh().catch(() => {});
        }catch(e){
          setError("Draft saved, but PDF upload was not confirmed: "+[e.publicMessage||e.message||"Unknown error",e.code].filter(Boolean).join(" - "));
          return;
        }
      }
      if(!resumeId){navigate(`/resumes/manage/${saved.id}/edit`,{replace:true,state:{resumeDraftSaved:!file,resumePdfSaved:!!file}});}
      else if(file)setPdfSaved(true);
      else setDraftSaved(true);
    }catch(e){setError(e.publicMessage||e.message||"Save failed. Verify the record before retrying.");}
    finally{lock.current=false;setBusy(false);}
  }
  return <main className="resume-manager rm-dedicated"><Link className="rm-back-link" to="/resumes" onClick={e=>{e.preventDefault();close();}}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5m7-7-7 7 7 7"/></svg>Back to Resume Manager</Link>{error&&<p role="alert">{error}</p>}{draftSaved&&!error&&<p role="status" style={{color:"var(--success-color, #16a34a)",fontWeight:600}}>{record?.restoredDocumentId?"Historical Resume draft saved successfully.":"Draft saved successfully. You can continue editing your Resume."}</p>}{pdfSaved&&!error&&<p role="status" style={{color:"var(--success-color, #16a34a)",fontWeight:600}}>{record?.restoredDocumentId?"Existing PDF reused successfully. No new version created.":"Resume and PDF saved successfully. You can continue editing your Resume."}</p>}{resumeId&&!record?(!error&&<p>Loading Resume...</p>):(record?.resumeType==="generated"||record?.restoredDocumentId)?<ResumeComposition key={`${record.id}-${editorEpoch}`} record={record} busy={busy} onSave={save} onCancel={close} onRestored={saveHistorical} onExitHistory={exitHistory}/>:<>{record?.resumeType==="uploaded"&&<>
    <div className="rm-editor-toolbar">
  <div className="rm-actions" aria-label="Uploaded Resume PDF actions">
    <button
      type="button"
      data-rm-action="pdf"
      disabled={busy||!record.currentDocumentId}
      title={record.currentDocumentId?"View last saved PDF":"No saved PDF yet"}
      onClick={()=>setUploadedPdfDialog("pdf")}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/></svg>View PDF
    </button>
    <button
      type="button"
      data-rm-action="history"
      disabled={busy}
      onClick={()=>setUploadedPdfDialog("history")}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3 4v7h7M3 11a9 9 0 1 1 3 8M12 7v5l4 2"/></svg>Version History
    </button>
  </div>
</div>
    {uploadedPdfDialog&&<ResumePdfDialog
      key={`${record.id}-${uploadedPdfDialog}`}
      record={record}
      history={uploadedPdfDialog==="history"}
      onClose={()=>setUploadedPdfDialog(null)}
      onChanged={refreshUploadedResume}
    />}
  </>}
  <ResumeForm key={record?.id||"new"} record={record} busy={busy} onSave={save} onCancel={close}/>
  </>}</main>;
}
export default function ResumeManager() { return <Manager/>; }
export function ResumeEditor(){const {resumeId}=useParams();return <DedicatedEditor key={resumeId||"new"}/>;}
