// Resume appearance defaults, version 1. No professional content is modified.
const keys = ["profile","summary","experience","education","projects","skills","certifications","training","portfolios"];
const layout = (label, ratio, left = [], full = []) => ({label, ratio, placement:Object.fromEntries(keys.map(k=>[k,ratio===100||full.includes(k)?"full":left.includes(k)?"left":"right"]))});
export const resumeTemplates = {
 classic:layout("Classic Professional",100),
 left_sidebar:layout("Modern Left Sidebar",32,["profile","skills","certifications","training","portfolios"]),
 right_sidebar:layout("Modern Right Sidebar",68,["profile","summary","experience","education","projects"]),
 executive:layout("Executive",100),
 balanced:layout("Balanced Two Columns",50,["summary","experience","projects"],["profile"]),
 technical:layout("Technical Professional",35,["profile","skills","certifications","training","portfolios"]),
 academic:layout("Academic",100),
 creative:layout("Creative Professional",38,["profile","skills","training","certifications","portfolios"])
};
export const resumePurposeDefaults = {
 professional:{template:"classic",style:"professional",font:"helvetica"},student:{template:"classic",style:"modern",font:"helvetica"},researcher:{template:"academic",style:"academic",font:"times"},creative:{template:"creative",style:"modern",font:"helvetica"},developer_engineer:{template:"technical",style:"technical",font:"helvetica"},entrepreneur:{template:"executive",style:"professional",font:"helvetica"},educator:{template:"academic",style:"academic",font:"times"},freelancer:{template:"left_sidebar",style:"modern",font:"helvetica"}
};
export const resumeFieldDefaults = {
 technology_engineering:{font:"helvetica"},corporate_business:{font:"helvetica"},academic_research:{font:"times"},art_design:{font:"helvetica"},architecture_product_design:{font:"helvetica"},healthcare_science:{font:"helvetica"}
};
export const resumeStyleDefaults = {
 professional:{accent:"#20364f",secondary:"#536579",text:"#263238",background:"#ffffff",sidebar:"#e8edf2",font:"helvetica"},technical:{accent:"#174c73",secondary:"#397d9d",text:"#202e3b",background:"#ffffff",sidebar:"#e5eef5",font:"helvetica"},modern:{accent:"#176b70",secondary:"#4a9a98",text:"#263238",background:"#ffffff",sidebar:"#e5f0ef",font:"helvetica"},academic:{accent:"#563a30",secondary:"#8b7465",text:"#252525",background:"#ffffff",sidebar:"#f2ece6",font:"times"}
};
const valid = (obj,k)=>typeof k==="string"&&Object.hasOwn(obj,k);
const pick=(v,allowed,fallback)=>allowed.includes(v)?v:fallback;
const color=(v,fallback)=>typeof v==="string"&&/^#[0-9a-f]{6}$/i.test(v)?v:fallback;
export function resolveResumeAppearance({purpose,professionalField,visualStyle,overrides={}}={}) {
 const p=resumePurposeDefaults[valid(resumePurposeDefaults,purpose)?purpose:"professional"];
 const f=resumeFieldDefaults[valid(resumeFieldDefaults,professionalField)?professionalField:"technology_engineering"];
 const style=valid(resumeStyleDefaults,visualStyle)?visualStyle:p.style;
 const s=resumeStyleDefaults[style];
 const template=valid(resumeTemplates,overrides.template)?overrides.template:p.template;
 const t=resumeTemplates[template];
 const ratio=t.ratio===100?100:Number.isFinite(overrides.ratio)?Math.min(75,Math.max(25,overrides.ratio)):t.ratio;
 const placement=Object.fromEntries(keys.map(k=>[k,ratio===100?"full":pick(overrides.placement?.[k],["full","left","right"],t.placement[k])]));
 return {version:1,template,style,ratio,placement,font:pick(overrides.font,["helvetica","times","courier"],s.font||f.font||p.font),density:pick(overrides.density,["auto","standard","compact","extra"],"auto"),pageSize:pick(overrides.pageSize,["letter","a4"],"letter"),pageTarget:pick(overrides.pageTarget,[1,2,0],1),...Object.fromEntries(["accent","secondary","text","background","sidebar"].map(k=>[k,color(overrides[k],s[k])]))};
}
export function migrateResumeAppearance(draftData={}) {
 if(draftData.appearanceV1&&typeof draftData.appearanceV1==="object"&&!Array.isArray(draftData.appearanceV1))return {...draftData.appearanceV1};
 const old=draftData.template;
 return typeof old==="string"?{template:"classic",font:old==="technical"?"courier":old==="academic"?"times":"helvetica"}:{};
}
export function resetResumeAppearance(overrides,group) {
 const fields={layout:["template","ratio","placement"],style:["accent","secondary","text","background","sidebar"],typography:["font","density"],page:["pageSize","pageTarget"]};
 if(group==="all")return {};
 return Object.fromEntries(Object.entries(overrides||{}).filter(([k])=>!(fields[group]||[group]).includes(k)));
}
