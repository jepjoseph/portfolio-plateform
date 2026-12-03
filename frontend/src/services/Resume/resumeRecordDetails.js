// Explicit resume-safe field projection. No recursive object serialization.
const text = v => typeof v === "string" ? v.trim() : "";
const join = (...v) => [...new Set(v.map(text).filter(Boolean))].join(" | ");
const list = v => Array.isArray(v) ? [...new Set(v.map(x => text(x) || text(x?.text) || text(x?.nameSnapshot) || text(x?.name) || text(x?.label)).filter(Boolean))] : [];
function month(v) {
  const m = /^(\d{4})(?:-(0[1-9]|1[0-2])(?:-\d{2})?)?$/.exec(text(v));
  return m ? (m[2] ? ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(m[2])-1]+" "+m[1] : m[1]) : "";
}
const dates = d => [month(d?.startDate), d?.isCurrent === true ? "Present" : month(d?.endDate)].filter(Boolean).join(" - ");
const location = l => join(l?.city,l?.state || l?.region,l?.country);
export function resumeRecordDetails(key,r) {
  const out=[];
  const add=(id,label,value,enabled=true)=>{const values=Array.isArray(value)?value.filter(Boolean):[text(value)].filter(Boolean);if(values.length)out.push({id,label,values,enabled});};
  if(!r || typeof r!=="object")return out;
  switch(key){
    case "experience":
      add("dates","Employment dates",dates(r.dates));
      add("location","Location",location(r.location));
      add("employmentType","Employment type",r.position?.employmentType,false);
      add("overview","Professional description",r.overview);
      add("responsibilities","Responsibilities",list(r.responsibilities));
      add("achievements","Achievements",list(r.achievements));
      add("technologies","Technologies",list(r.technologies));
      add("skills","Skills",list(r.skills));
      add("leadership","Leadership",r.leadership?.description,false);
      break;
    case "education":
      add("field","Field of study",r.credential?.fieldOfStudy);
      add("dates","Education dates",dates(r.dates));
      add("location","Location",location(r.location));
      add("description","Description",r.description);
      add("honors","Honors",list(r.academic?.honors));
      add("coursework","Coursework",list(r.coursework),false);
      add("activities","Activities",list(r.activities),false);
      break;
    case "projects":
      add("organization","Organization",r.organization?.name);
      add("role","Role",r.role);
      add("dates","Project dates",dates(r.dates));
      add("summary","Description",r.presentation?.shortSummary);
      add("solution","Solution",r.solution?.overview);
      add("technologies","Technologies",list(r.technologies));
      add("awards","Awards",list(r.awards));
      break;
    case "skills":
      add("category","Category",r.category,false);
      add("proficiency","Proficiency",r.proficiency?.level,false);
      add("description","Description",r.description,false);
      break;
    case "certifications":
      add("issuer","Issuing organization",r.issuingOrganization?.name);
      add("issued","Issued",month(r.dates?.issueDate));
      add("expires","Expires",month(r.dates?.expirationDate));
      add("description","Description",r.description,false);
      break;
    case "training":
      add("provider","Provider",r.provider?.name);
      add("dates","Training dates",dates(r.dates));
      add("duration","Duration",typeof r.completion?.durationHours==="number" && r.completion.durationHours>0 ? `${r.completion.durationHours} hours`: "");
      add("description","Description",r.description);
      add("topics","Topics",list(r.topics),false);
      add("outcomes","Learning outcomes",list(r.learningOutcomes));
      break;
  }
  return out;
}
