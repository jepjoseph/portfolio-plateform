import { apiGet, apiPost } from "../apiClient.js";
import { resumePath, requireData } from "./resumeService.js";
const path = id => `${resumePath(id)}/documents`;
export const listResumeDocuments = async (id, options) => requireData(await apiGet(path(id), options), "documents");
export const getCurrentResumeDocument = async (id, options) => requireData(await apiGet(`${path(id)}/current`, options), "document");
export async function uploadResumeDocument(id, rowVersion, file, options) {
  if (!(file instanceof Blob) || !file.size || file.size > 15 * 1024 * 1024 || file.type !== "application/pdf") throw new TypeError("Select a PDF up to 15 MiB.");
  const body = new FormData();
  body.append("document", file, file.name || "resume.pdf");
  body.append("rowVersion", rowVersion);
  const result = await apiPost(path(id), body, options);
  requireData(result, "document");
  requireData(result, "rowVersion");
  return result.data;
}
export function fetchResumePdf(id, documentId, download = false, options = {}) {
  const doc = resumePath(documentId).split("/").pop();
  return apiGet(`${path(id)}/${doc}/${download ? "download" : "preview"}`, {...options, responseType: "pdf"});
}

export const restoreResumeVersion=async(id,doc,version,options)=>requireData(await apiPost(`${path(id)}/${resumePath(doc).split("/").pop()}/restore`,{rowVersion:version},options),"document");
export const exitResumeHistory=async(id,version)=>requireData(await apiPost(`${path(id)}/exit-history`,{rowVersion:version}),"exited");

export const saveHistoricalPdf=async(id,doc,version)=>{const result=await apiPost(`${path(id)}/${resumePath(doc).split("/").pop()}/save-pdf`,{rowVersion:version});requireData(result,"document");requireData(result,"rowVersion");return result.data;};

export const listResumeHistory=async(id,options)=>requireData(await apiGet(`${path(id)}/history`,options),"documents");
export const updateResumeVersionMetadata=async(id,doc,expected,values,options)=>requireData(await apiPost(`${path(id)}/${resumePath(doc).split("/").pop()}/metadata`,{expected,values},options),"metadata");
export async function planResumeDeletion(id,doc,rowVersion,clear,options){
 const result=await apiPost(`${path(id)}/${resumePath(doc).split("/").pop()}/${clear?"clear-plan":"delete-plan"}`,{rowVersion},options);
 requireData(result,"eligible");requireData(result,"blocked");return result.data;
}

export async function confirmResumeDeletion(id,doc,rowVersion,clear,expectedIds,options){
 const result=await apiPost(`${path(id)}/${resumePath(doc).split("/").pop()}/${clear?"clear-history":"delete-version"}`,{rowVersion,expectedIds,confirm:true},options);
 requireData(result,"eligible");requireData(result,"cleanup");return result.data;
}
