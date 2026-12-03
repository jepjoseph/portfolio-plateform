import { useState, useRef, useEffect } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ResumeServerDataProvider, useResumeServerData } from "../../context/ResumeServerDataContext.jsx";
import { getResume, createResume, updateResume, duplicateResume, archiveResume, restoreResume, deleteResume, listResumes } from "../../services/Resume/resumeService.js";
import { listResumeDocuments, uploadResumeDocument, fetchResumePdf } from "../../services/Resume/resumeDocumentService.js";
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
import { portfolioBackendService as portfolioApi } from "../../services/Portfolio/portfolioBackendService.js";
import { normalizePublicPortfolioRoute, isSupportedPublicSnapshot } from "../../services/Portfolio/portfolioPublicRouteUtils.js";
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
  const doc=new jsPDF({unit:"mm",format:model.config.pageSize});
  const width=doc.internal.pageSize.getWidth()-32;
  const bottom=doc.internal.pageSize.getHeight()-16;
  const font=model.config.font;
  const cfg=model.config;
  const rgb=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16));
  const appearance={rgb:rgb(cfg.accent),size:cfg.density==="extra"?9:cfg.density==="compact"?10:11,spacing:cfg.density==="compact"||cfg.density==="extra"?1.2:1.4,weight:1};
  const paint=()=>{doc.setFillColor(...rgb(cfg.background));doc.rect(0,0,doc.internal.pageSize.getWidth(),doc.internal.pageSize.getHeight(),"F");};
  paint();
  let y=17;
  function write(value,size=appearance.size,bold=false,url="") {
    if(!value)return;
    doc.setFont(font,bold?"bold":"normal");doc.setFontSize(size);
    doc.setTextColor(...(url?[20,91,131]:bold?appearance.rgb:rgb(cfg.text)));
    const step=size*0.3*appearance.spacing+appearance.weight;
    for(const line of doc.splitTextToSize(String(value),width)) {
      if(y+step>bottom){doc.addPage();paint();y=17;}
      if(url)doc.textWithLink(line,16,y,{url});else doc.text(line,16,y);
      y+=step;
    }
  }
  if(model.pictureUrl){
    const picture=await loadResumePdfPicture(model.pictureUrl);
    const scale=Math.min(32/picture.width,38/picture.height);
    const w=picture.width*scale,h=picture.height*scale;
    doc.addImage(picture.data,"PNG",(doc.internal.pageSize.getWidth()-w)/2,y,w,h);
    y+=h+5;
  }
  write(model.name,22,true);write(model.targetRole,16,true);if(String(model.role||"").trim().toLowerCase()!==String(model.targetRole||"").trim().toLowerCase())write(model.role,12);write(model.contact);
  if(model.summary){y+=3;write("Professional summary",13,true);write(model.summary);}
  for(const section of model.sections){
    if(!section.records.length)continue;
    if(y+24>bottom){doc.addPage();paint();y=17;}
    y+=3;write(section.title,13,true);
    for(const entry of section.records){
      if(y+16>bottom){doc.addPage();paint();y=17;}
      y+=2;write(entry.title,appearance.size,true);
      for(const field of entry.fields){
        if(["responsibilities","achievements","honors","outcomes","awards"].includes(field.id)){
          for(const value of field.values)write("- "+value);
        }else write(field.label+": "+field.values.join("; "));
      }
    }
  }
  for(const link of model.links){y+=2;write(link.title,12,true);write(link.url,10,false,link.url);}
  return new File([doc.output("blob")],"resume.pdf",{type:"application/pdf"});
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
function ResumeComposition({record,busy,onSave,onCancel}) {
  const [savedPdfOpen,setSavedPdfOpen]=useState(false);
  const [draft,setDraft]=useState(()=>metadata(record));
  const change=(key,value)=>{setDraft(old=>({...old,[key]:value}));if(key==="purpose")setSections(old=>arrangeResumeSections(old,value));};
  const {profile}=useProfileData();
  const p=useProjectData(), e=useExperienceData(), ed=useEducationData(), s=useSkillData(), c=useCertificationData(), t=useTrainingData();
  const groups={projects:p.activeProjects,experience:e.activeExperiences,education:ed.activeEducationRecords,skills:s.activeSkills,certifications:c.activeCertifications,training:t.activeTrainingRecords};
  const [sections,setSections]=useState(()=>{const existing=[...(record.sections||[])].sort((a,b)=>a.sortOrder-b.sortOrder);const all=[...existing,...Object.keys(compositionTypes).filter(k=>!existing.some(x=>x.sectionKey===k)).map(sectionKey=>({sectionKey,isVisible:true,settings:{}}))];return existing.length?all:arrangeResumeSections(all,record.purpose);});
  const [items,setItems]=useState(()=>[...(record.items||[])].sort((a,b)=>a.sortOrder-b.sortOrder));
  const [summary,setSummary]=useState(()=>typeof record.draftData?.summary==="string"?record.draftData.summary:"");
  const [portfolioUrl,setPortfolioUrl]=useState(()=>typeof record.draftData?.externalPortfolioUrl==="string"?record.draftData.externalPortfolioUrl:"");
  const [headerSelections,setHeaderSelections]=useState(()=>record.draftData?.headerSelections||{});
  const [summaryMeta,setSummaryMeta]=useState(()=>record.draftData?.summaryMeta||{});
  const [overrides,setOverrides]=useState(()=>migrateResumeAppearance(record.draftData));
  const config=resolveResumeAppearance({purpose:draft.purpose,professionalField:draft.professionalField,visualStyle:draft.visualStyle,overrides});
  const template=config.template;
  const override=(key,value)=>setOverrides(old=>({...old,[key]:value}));
  const [preview,setPreview]=useState(false);
  const preparing=useRef(false);
  const [portfolioChoices,setPortfolioChoices]=useState([]);
  const [portfolioLoading,setPortfolioLoading]=useState(false);
  const [portfolioError,setPortfolioError]=useState("");
  const [internalId,setInternalId]=useState(()=>record.draftData?.internalPortfolioId||"");
  async function loadPortfolios(){
    setPortfolioLoading(true);setPortfolioError("");
    try{const result=await portfolioApi.listPortfolios();if(!Array.isArray(result.portfolios))throw new Error();setPortfolioChoices(result.portfolios);}
    catch{setPortfolioError("Unable to load Portfolios. Existing selection preserved.");}
    finally{setPortfolioLoading(false);}
  }
  async function resolvePortfolio(){
    if(!internalId)return null;
    const result=await portfolioApi.getPublication(internalId);
    const route=normalizePublicPortfolioRoute(result.primaryRoute);
    if(!route||result.publication?.isPublished!==true)throw new Error("Selected Portfolio is not published.");
    const publicResult=await portfolioApi.getPublicPortfolio(route);
    if(!isSupportedPublicSnapshot(publicResult.snapshot))throw new Error("Selected Portfolio is unavailable.");
    return {title:portfolioChoices.find(x=>x.id===internalId)?.title||"Portfolio",url:`https://portfolio.motich.com/${route}`};
  }
  const selected=k=>items.filter(x=>x.sectionKey===k).map(x=>(groups[k]||[]).find(r=>r.id===x.sourceRecordId)).filter(Boolean);
  const detailsFor=(k,r)=>resumeRecordDetails(k,r);
  const fieldEnabled=(item,field)=>item?.settings?.resumeFields?.[field.id] ?? field.enabled;
  function setField(k,id,field,enabled){setItems(old=>old.map(item=>item.sectionKey===k&&item.sourceRecordId===id?{...item,settings:{...item.settings,resumeFields:{...item.settings?.resumeFields,[field]:enabled}}}:item));}
  const contentSections=sections.filter(x=>x.isVisible&&x.sectionKey!=="portfolios").map(x=>({title:resumeSectionTitle(draft.purpose,x.sectionKey),key:x.sectionKey,records:selected(x.sectionKey).map(r=>({id:r.id,title:recordLabel(r,x.sectionKey),fields:detailsFor(x.sectionKey,r).filter(field=>fieldEnabled(items.find(item=>item.sectionKey===x.sectionKey&&item.sourceRecordId===r.id),field))}))})).filter(x=>x.records.length);
  const header=buildSelectedResumeHeader(profile,headerSelections);
  const density=config.density==="auto"?"standard":config.density;
  const appearance={accent:config.accent,size:density==="extra"?9:density==="compact"?10:11,spacing:density==="standard"?1.4:1.2,weight:1};
  const appearanceGuidance=[purposeGuidance[draft.purpose],fieldGuidance[draft.professionalField]].filter(Boolean).join(" ");
  const aiDraft={professionalGoals:appearanceGuidance,targetRole:draft.targetRole,template,headerSelections,summary,skills:selected("skills").map(r=>({name:recordLabel(r,"skills")})),experiences:selected("experience").map(r=>({position:recordLabel(r,"experience")})),projects:selected("projects").map(r=>({name:recordLabel(r,"projects")})),education:selected("education").map(r=>({degree:recordLabel(r,"education")})),certifications:selected("certifications").map(r=>({name:recordLabel(r,"certifications")}))};
  const [error,setError]=useState("");
  const unavailable=[p,e,ed,s,c,t].some(x=>x.isLoading||x.error);
  function move(index,delta){setSections(old=>{const next=[...old];const j=index+delta;if(j<0||j>=next.length)return old;[next[index],next[j]]=[next[j],next[index]];return next;});}
  function toggle(k,id){setItems(old=>old.some(x=>x.sectionKey===k&&x.sourceRecordId===id)?old.filter(x=>!(x.sectionKey===k&&x.sourceRecordId===id)):[...old,{sectionKey:k,sourceType:compositionTypes[k],sourceRecordId:id,settings:{}}]);}
  async function save(ev){ev.preventDefault();if(preparing.current)return;preparing.current=true;try{setError("");if(!draft.title.trim()){setError("Enter a Resume name in Resume configuration.");return;}if(items.length>200||sections.length>40){setError("Maximum 200 records and 40 sections.");return;}if(portfolioUrl.trim()){try{const u=new URL(portfolioUrl);if(!["https:","http:"].includes(u.protocol))throw new Error();}catch{setError("Enter a valid HTTP or HTTPS Portfolio URL.");return;}}const generate=ev.nativeEvent.submitter?.value==="pdf";let internal=null;let file=null;
try{
  internal=await resolvePortfolio();
  if(generate){
    if(headerSelections.pictureId&&!header.picture?.imageUrl)throw new Error("Selected profile picture is unavailable. Reload the Profile or choose another picture.");
    if(items.some(x=>x.sectionKey!=="portfolios"&&!selected(x.sectionKey).some(r=>r.id===x.sourceRecordId)))throw new Error("Resolve unavailable professional records before generating a PDF.");
    const links=[internal,portfolioUrl.trim()?{title:"External Portfolio",url:portfolioUrl.trim()}:null].filter(Boolean);
    file=await makeResumePdf({config,template,visualStyle:draft.visualStyle,pictureUrl:header.picture?.imageUrl,name:header.name,targetRole:draft.targetRole,role:header.professionalTitle,contact:[header.email,header.phone,header.location,header.linkedin,header.website].filter(Boolean).join(" | "),summary,sections:contentSections,links});
  }
}catch(e){setError(e.message||"Unable to prepare Resume PDF.");return;}
const nextSections=sections.filter(x=>x.sectionKey!=="portfolios");if(internal)nextSections.push({sectionKey:"portfolios",isVisible:true,settings:{}});
const nextItems=items.filter(x=>x.sectionKey!=="portfolios");if(internal)nextItems.push({sectionKey:"portfolios",sourceType:"portfolio",sourceRecordId:internalId,settings:{}});
const counts={};const {resumeType: ignoredType,...fields}=draft; void ignoredType; await onSave({...fields,title:fields.title.trim(),sections:nextSections.map((x,i)=>({...x,sortOrder:i})),items:nextItems.map(x=>({...x,sortOrder:counts[x.sectionKey]=(counts[x.sectionKey]??-1)+1})),draftData:{...record.draftData,summary,summaryMeta,headerSelections,template,appearanceV1:overrides,internalPortfolioId:internalId,internalPortfolioUrl:internal?.url||"",externalPortfolioUrl:portfolioUrl.trim()}},file); }finally{preparing.current=false;}}
  const placementStyle=key=>({gridColumn:config.placement[key]==="left"?"1":config.placement[key]==="right"?"2":"1 / -1",background:config.ratio!==100&&config.placement[key]===(config.ratio>50?"right":"left")?config.sidebar:undefined});
  const renderPaper=()=>(<article className={`rm-paper rm-paper-${template} rm-paper-custom rm-layout-v1`} style={{background:config.background,color:config.text,fontFamily:config.font==="times"?"Georgia, serif":config.font==="courier"?"Courier New, monospace":"Arial, sans-serif","--resume-sidebar":config.sidebar,"--resume-secondary":config.secondary,gridTemplateColumns:config.ratio===100?"1fr":`minmax(0,${config.ratio}fr) minmax(0,${100-config.ratio}fr)`, "--resume-accent":appearance.accent,"--resume-spacing":appearance.spacing,"--resume-size":`${appearance.size*1.27}px`,"--resume-rule":`${appearance.weight}px`}}><header style={placementStyle("profile")}>{header.picture?.imageUrl&&<img className="rm-resume-profile-picture" src={header.picture.imageUrl} alt="Selected profile"/>}{header.name&&<h1>{header.name}</h1>}{draft.targetRole&&<h2>{draft.targetRole}</h2>}{header.professionalTitle&&header.professionalTitle.trim().toLowerCase()!==(draft.targetRole||"").trim().toLowerCase()&&<p>{header.professionalTitle}</p>}<p>{[header.email,header.phone,header.location,header.linkedin,header.website].filter(Boolean).join(" | ")}</p></header>{summary&&<section style={placementStyle("summary")}><h3>Professional summary</h3><p>{summary}</p></section>}{contentSections.map(x=><section key={x.key} style={placementStyle(x.key)}><h3>{x.title}</h3>{x.records.map(entry=><div className="rm-record-detail" key={entry.id}><p><strong>{entry.title}</strong></p>{entry.fields.map(field=>["responsibilities","achievements","honors","outcomes","awards"].includes(field.id)?<ul key={field.id}>{field.values.map(value=><li key={value}>{value}</li>)}</ul>:<p key={field.id}>{field.label}: {field.values.join("; ")}</p>)}</div>)}</section>)}{portfolioUrl&&<p style={placementStyle("portfolios")}>Portfolio: {portfolioUrl}</p>}</article>);
  return <form className="rm-form rm-composition" onSubmit={save} noValidate><h2>Edit Resume - {draft.title}</h2><p>Choose professional records and arrange sections. Saving changes structured content only; existing PDFs are preserved.</p>{error&&<p role="alert">{error}</p>}{unavailable&&<p role="status">Some professional libraries are loading or unavailable. Existing selections are preserved.</p>}<div className="rm-editor-toolbar"><div className="rm-actions"><button type="button" onClick={onCancel}>Cancel</button><button type="button" onClick={()=>setPreview(v=>!v)}>{preview?"Hide preview":"Private preview"}</button><button type="button" disabled={busy||!record.currentDocumentId} title={record.currentDocumentId?"View last saved PDF":"No saved PDF yet"} onClick={()=>setSavedPdfOpen(true)}>View PDF</button><button type="submit" className="rm-primary" disabled={unavailable}>Save Draft</button><button type="submit" value="pdf" className="rm-primary" disabled={unavailable||portfolioLoading}>Save Resume &amp; PDF</button></div></div><fieldset disabled={busy}><div className="rm-editor-grid"><div className="rm-editor-controls"><details><summary>Resume configuration</summary><label>Resume name<input required maxLength={200} placeholder="e.g. Software Engineer - Professional Resume" value={draft.title} onChange={e=>change("title",e.target.value)}/></label><label>Target role<input maxLength={200} placeholder="e.g. Full-Stack Software Engineer" value={draft.targetRole} onChange={e=>change("targetRole",e.target.value)}/></label><label>Description<textarea rows={3} maxLength={2000} placeholder="e.g. Resume highlighting relevant experience, technical projects and professional qualifications." value={draft.description} onChange={e=>change("description",e.target.value)}/></label><h3>Document appearance</h3>
{Object.entries(choices).map(([key,options])=><label key={key}>{({purpose:"Purpose",professionalField:"Professional field",visualStyle:"Visual style"})[key]}<select value={draft[key]} onChange={e=>change(key,e.target.value)}>{!options.some(([v])=>v===draft[key])&&<option value={draft[key]}>{draft[key]}</option>}{options.map(([v,name])=><option key={v} value={v}>{name}</option>)}</select></label>)}
<p className="rm-appearance-guidance">{appearanceGuidance}</p>
<h3>Document template</h3><div className="rm-template-gallery">{Object.entries(resumeTemplates).map(([id,t])=><button type="button" key={id} aria-pressed={template===id} onClick={()=>setOverrides(old=>({...resetResumeAppearance(old,"layout"),template:id}))}><span className="rm-template-mini" style={{gridTemplateColumns:t.ratio===100?"1fr":`${t.ratio}fr ${100-t.ratio}fr`}}><i/>{t.ratio!==100&&<i/>}</span>{t.label}</button>)}</div>
<button type="button" onClick={()=>setOverrides(old=>resetResumeAppearance(old,"layout"))}>Reset layout defaults</button>
{config.ratio!==100&&<><label>Left column width: {config.ratio}%<input type="range" min="25" max="75" value={config.ratio} onChange={e=>override("ratio",Number(e.target.value))}/></label>{Object.entries(config.placement).map(([key,value])=><label key={key}>{key} placement<select value={value} onChange={e=>override("placement",{...config.placement,[key]:e.target.value})}><option value="full">Full width</option><option value="left">Left</option><option value="right">Right</option></select></label>)}</>}
<h3>Typography and page</h3><label>Font<select value={config.font} onChange={e=>override("font",e.target.value)}>{["helvetica","times","courier"].map(v=><option key={v}>{v}</option>)}</select></label><label>Density<select value={config.density} onChange={e=>override("density",e.target.value)}>{["auto","standard","compact","extra"].map(v=><option key={v}>{v}</option>)}</select></label><label>Page size<select value={config.pageSize} onChange={e=>override("pageSize",e.target.value)}><option value="letter">US Letter</option><option value="a4">A4</option></select></label><button type="button" onClick={()=>setOverrides(old=>resetResumeAppearance(resetResumeAppearance(old,"typography"),"page"))}>Reset typography and page</button><h3>Document colors</h3>{["accent","secondary","text","background","sidebar"].map(key=><label key={key}>{key}<input type="color" value={config[key]} onChange={e=>override(key,e.target.value)}/></label>)}<button type="button" onClick={()=>setOverrides(old=>resetResumeAppearance(old,"style"))}>Reset colors</button><button type="button" onClick={()=>setOverrides({})}>Reset all appearance defaults</button><p>Structural columns apply to the live and private previews. PDF column pagination is pending.</p></details><details><summary>Profile information</summary><ResumeHeaderBuilder hideHeaderPreview profile={profile||{}} selections={headerSelections} onChange={setHeaderSelections}/></details><details><summary>Professional summary</summary><ProfessionalSummaryBuilder profile={profile||{}} resumeDraft={aiDraft} summary={summary} summaryMeta={summaryMeta} documentType="resume" onChange={v=>{setSummary(v.summary);setSummaryMeta(v.summaryMeta);}}/></details><details><summary>Portfolio links</summary><div className="rm-actions"><button type="button" disabled={portfolioLoading} onClick={()=>void loadPortfolios()}>Load my Portfolios</button>{portfolioError&&<span role="alert">{portfolioError}</span>}</div><label>Internal Portfolio<select value={internalId} onChange={ev=>setInternalId(ev.target.value)}><option value="">None</option>{internalId&&!portfolioChoices.some(x=>x.id===internalId)&&<option value={internalId}>Previously selected Portfolio</option>}{portfolioChoices.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label><label>External Portfolio URL<input type="url" maxLength={2000} value={portfolioUrl} onChange={ev=>setPortfolioUrl(ev.target.value)}/></label></details><details><summary>Information selector and section arrangement</summary><p className="rm-appearance-guidance">Purpose sets the recommended section order. Use Up and Down to customize it.</p><button type="button" onClick={()=>setSections(old=>arrangeResumeSections(old,draft.purpose))}>Reset to Purpose Layout</button>{sections.map((section,i)=>{const k=section.sectionKey;const records=Array.isArray(groups[k])?groups[k]:[];const selected=items.filter(x=>x.sectionKey===k);return <article className="rm-card" key={k}><div className="rm-actions"><h2>{resumeSectionTitle(draft.purpose,k)}</h2><button type="button" disabled={i===0} onClick={()=>move(i,-1)}>Up</button><button type="button" disabled={i===sections.length-1} onClick={()=>move(i,1)}>Down</button><label><input type="checkbox" checked={section.isVisible} onChange={ev=>setSections(old=>old.map(x=>x.sectionKey===k?{...x,isVisible:ev.target.checked}:x))}/>Visible</label></div>{records.map(r=>{const item=selected.find(x=>x.sourceRecordId===r.id);const fields=detailsFor(k,r);return <div key={r.id} className="rm-record-choice"><label><input type="checkbox" checked={Boolean(item)} onChange={()=>toggle(k,r.id)}/>{recordLabel(r,k)}</label>{item&&fields.length>0&&<details><summary>Information to include</summary>{fields.map(field=><label key={field.id}><input type="checkbox" checked={fieldEnabled(item,field)} onChange={ev=>setField(k,r.id,field.id,ev.target.checked)}/>{field.label}</label>)}</details>}</div>;})}{selected.filter(x=>!records.some(r=>r.id===x.sourceRecordId)).map(x=><div className="rm-actions" key={x.sourceRecordId}><span>Previously selected record (unavailable)</span><button type="button" onClick={()=>toggle(k,x.sourceRecordId)}>Remove selection</button></div>)}{!records.length&&!selected.length&&<p>No available records.</p>}</article>;})}</details></div><div className="rm-live"><h2>Live Resume</h2>{renderPaper()}</div></div></fieldset>{savedPdfOpen&&<ResumePdfDialog record={record} onClose={()=>setSavedPdfOpen(false)} onChanged={()=>{}}/>}{preview&&<div className="rm-preview-overlay" role="dialog" aria-label="Private Preview"><button type="button" onClick={()=>setPreview(false)}>Close preview</button>{renderPaper()}</div>}</form>;
}
function ResumePdfDialog({record,onClose,onChanged}) {
  const dialog=useRef(null);
  useEffect(()=>{
    const node=dialog.current;
    node.showModal();
    return ()=>{if(node.open)node.close();};
  },[]);
  return <dialog ref={dialog} className="rm-pdf-dialog resume-manager" aria-label="Saved Resume PDF" onCancel={e=>{e.preventDefault();onClose();}}>
    <ResumeDocuments record={record} direct onClose={onClose} onChanged={onChanged}/>
  </dialog>;
}
function ResumeDocuments({record,onClose,onChanged,direct=false}) {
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
      if(direct && r.currentDocumentId){return fetchResumePdf(record.id,r.currentDocumentId,false,{signal:c.signal}).then(blob=>{if(!c.signal.aborted){url.current=URL.createObjectURL(blob);setPreview(url.current);}});}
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
    {!direct&&active&&<form onSubmit={upload}><fieldset disabled={busy||!!error}><label>Select PDF<input key={version} type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/></label><button className="rm-primary" disabled={!file||!version} type="submit">{docs.length?"Save new PDF version":"Upload PDF"}</button></fieldset></form>}
    {!direct&&<h3>Document history</h3>}{!busy&&!error&&!docs.some(d=>d.isCurrent)&&<p>This Resume has not been saved as a PDF yet.</p>}
    {!direct&&docs.map(d=><article className="rm-card" key={d.id}><h2>{d.originalFileName}</h2><p>Version {d.documentVersion} {d.isCurrent?"- Current":""} | {(d.fileSize/1024).toFixed(1)} KiB | {d.createdAt?new Date(d.createdAt).toLocaleString():""}</p><div className="rm-actions"><button disabled={busy} type="button" onClick={()=>open(d,false)}>Preview</button><button disabled={busy} type="button" onClick={()=>open(d,true)}>Download</button></div></article>)}
    {preview&&<div>{direct&&docs.find(d=>d.isCurrent)&&<button type="button" disabled={busy} onClick={()=>open(docs.find(d=>d.isCurrent),true)}>Download PDF</button>}<button type="button" onClick={()=>{URL.revokeObjectURL(url.current);url.current="";setPreview("");}}>Close preview</button><iframe title="Resume PDF preview" src={preview}/></div>}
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
 const paths={file:"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h8",edit:"M12 20h9 M16 4l4 4 M4 16l12-12 4 4L8 20H4z",copy:"M8 8h12v12H8z M16 4H4v12",archive:"M3 4h18v5H3z M5 9v11h14V9 M10 13h4",restore:"M3 12a9 9 0 1 1 3 7 M3 4v8h8",trash:"M3 6h18 M9 6V3h6v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7",role:"M3 7h18v13H3z M8 7V3h8v4 M3 12h18",target:"M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M12 12h.01",field:"M4 4h16v16H4z M8 8h8v8H8z",style:"M4 4h16v16H4z M4 10h16 M10 10v10"};
 return <svg className="rm-card-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]}/></svg>;
}
function Manager() {
  const navigate=useNavigate();
  const { resumes, loading, error, refresh } = useResumeServerData();
  const [query, setQuery] = useState("");
  const [documents,setDocuments] = useState(null);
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
    {documents && <ResumePdfDialog key={documents.id} record={documents} onClose={()=>setDocuments(null)} onChanged={refresh}/>}
    <section className="rm-stats" aria-label="Resume statistics">{stats.map(([name,count])=><div key={name}><span>{name}</span><strong>{loading || error ? "â€”" : count}</strong></div>)}</section>
    <section className="rm-filters" aria-label="Resume filters"><label>Search<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search resumes..."/></label><label>Status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="all">All statuses</option><option value="active">Active</option><option value="archived">Archived</option></select></label><label>Type<select value={type} onChange={e=>setType(e.target.value)}><option value="all">All types</option><option value="generated">Generated</option><option value="uploaded">Uploaded</option></select></label></section>
    {loading ? <p role="status">Loading server resumes...</p> : error ? <div role="alert"><p>{error.publicMessage || "Unable to load server resumes."}</p><button type="button" onClick={()=>void refresh()}>Retry</button></div> : visible.length === 0 ? <div className="rm-empty"><h2>{resumes.length ? "No matching resumes" : "No server resumes yet"}</h2><p>{resumes.length ? "Try changing your filters." : "Existing browser resumes are preserved. Use New Resume to create server metadata. Open PDF documents to upload or preview a PDF."}</p></div> : <section className="rm-cards" aria-label="Server resumes">{visible.map(r=><article className="rm-card" key={r.id}><h2 className="rm-card-title"><ResumeCardIcon kind="file"/>{r.title}</h2><p className="rm-card-role"><ResumeCardIcon kind="role"/>{r.targetRole || "No target role"}</p><div className="rm-tags"><span>{label(r.recordStatus)}</span><span>{label(r.resumeType)}</span></div><dl><dt><ResumeCardIcon kind="target"/>Purpose</dt><dd>{label(r.purpose)}</dd><dt><ResumeCardIcon kind="field"/>Professional field</dt><dd>{label(r.professionalField)}</dd><dt><ResumeCardIcon kind="style"/>Visual style</dt><dd>{label(r.visualStyle)}</dd><dt><ResumeCardIcon kind="file"/>PDF</dt><dd>{r.currentDocumentId ? "Available" : "Not saved"}</dd></dl><div className="rm-actions">{r.recordStatus === "active" ? <><button type="button" disabled={busy || !!documents} onClick={()=>navigate(`/resumes/manage/${r.id}/edit`)}><ResumeCardIcon kind="edit"/>Edit</button><button type="button" disabled={busy || !!documents || !r.rowVersion || r.resumeType!=="generated"} onClick={()=>void transition(r,"Duplicate")}><ResumeCardIcon kind="copy"/>Duplicate</button><button type="button" disabled={busy || !!documents || !r.rowVersion} onClick={()=>void transition(r,"Archive")}><ResumeCardIcon kind="archive"/>Archive</button></> : <button type="button" disabled={busy || !!documents || !r.rowVersion} onClick={()=>void transition(r,"Restore")}><ResumeCardIcon kind="restore"/>Restore</button>}</div><div className="rm-actions"><button type="button" disabled={busy || !!documents} onClick={()=>setDocuments(r)}><ResumeCardIcon kind="file"/>PDF documents</button><button type="button" className="rm-delete" disabled={busy || !!documents || !r.rowVersion} onClick={()=>void removeResume(r)}><ResumeCardIcon kind="trash"/>Delete</button></div></article>)}</section>}
  </main>;
}
function DedicatedEditor(){
  const {resumeId}=useParams();const navigate=useNavigate();const location=useLocation();
  const [record,setRecord]=useState(null),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  const [draftSaved,setDraftSaved]=useState(location.state?.resumeDraftSaved===true);
  const lock=useRef(false);
  useEffect(()=>{if(!resumeId)return;const c=new AbortController();getResume(resumeId,{signal:c.signal}).then(r=>{if(!c.signal.aborted){if(r.recordStatus!=="active")setError("Resume is archived.");else setRecord(r);}}).catch(e=>{if(!c.signal.aborted)setError(e.publicMessage||"Unable to load Resume.");});return()=>c.abort();},[resumeId]);
  const close=()=>{if(!lock.current&&window.confirm("Return to Resume Manager? Unsaved changes will be discarded."))navigate("/resumes");};
  async function save(updates,file){if(lock.current)return;lock.current=true;setBusy(true);setError("");setDraftSaved(false);try{let saved;if(!record)saved=await createResume(updates);else{const {resumeType:ignored,...fields}=updates;void ignored;saved=await updateResume(record.id,record.rowVersion,fields);}if(file){try{await uploadResumeDocument(saved.id,saved.rowVersion,file);}catch(e){setRecord(saved);setError("Draft saved, but PDF upload failed: "+[e.publicMessage||e.message||"Unknown error",e.code].filter(Boolean).join(" - "));return;}}if(!file){setRecord(saved);if(!resumeId){navigate(`/resumes/manage/${saved.id}/edit`,{replace:true,state:{resumeDraftSaved:true}});}else{setDraftSaved(true);}return;}navigate("/resumes",{replace:true});}catch(e){setError(e.publicMessage||e.message||"Save failed. Verify the record before retrying.");}finally{lock.current=false;setBusy(false);}}
  return <main className="resume-manager rm-dedicated"><Link className="rm-back-link" to="/resumes" onClick={e=>{e.preventDefault();close();}}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5m7-7-7 7 7 7"/></svg>Back to Resume Manager</Link>{error&&<p role="alert">{error}</p>}{draftSaved&&!error&&<p role="status" style={{color:"var(--success-color, #16a34a)",fontWeight:600}}>Draft saved successfully. You can continue editing your Resume.</p>}{resumeId&&!record?(!error&&<p>Loading Resume...</p>):record?.resumeType==="generated"?<ResumeComposition key={record.id} record={record} busy={busy} onSave={save} onCancel={close}/>:<ResumeForm key={record?.id||"new"} record={record} busy={busy} onSave={save} onCancel={close}/>}</main>;
}
export default function ResumeManager() { return <ResumeServerDataProvider><Manager/></ResumeServerDataProvider>; }
export function ResumeEditor(){const {resumeId}=useParams();return <DedicatedEditor key={resumeId||"new"}/>;}
