import { apiGet, apiPost, apiPatch, apiDelete } from "../apiClient.js";
export function resumePath(id) {
  if (typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new TypeError("Invalid Resume ID.");
  return `/resumes/${id}`;
}
export function requireData(result, key) {
  if (result?.status !== "success" || result.data?.[key] == null) throw new Error("Invalid Resume API response.");
  return result.data[key];
}
export const listResumes = async (options) => requireData(await apiGet("/resumes", options), "resumes");
export const getResume = async (id, options) => requireData(await apiGet(resumePath(id), options), "resume");
export const createResume = async (draft, options) => requireData(await apiPost("/resumes", draft, options), "resume");
export const updateResume = async (id, rowVersion, updates, options) => requireData(await apiPatch(resumePath(id), {rowVersion, updates}, options), "resume");
const transition = async (id, action, rowVersion, options) => requireData(await apiPost(`${resumePath(id)}/${action}`, {rowVersion}, options), "resume");
export const duplicateResume = (id, version, options) => transition(id, "duplicate", version, options);
export const archiveResume = (id, version, options) => transition(id, "archive", version, options);
export const restoreResume = (id, version, options) => transition(id, "restore", version, options);
export const deleteResume = async (id,rowVersion) => requireData(await apiDelete(resumePath(id),{body:{rowVersion}}),"resume");