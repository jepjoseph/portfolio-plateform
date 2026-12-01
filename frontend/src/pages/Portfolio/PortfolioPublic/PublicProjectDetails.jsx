import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../../../services/apiClient.js";
import PortfolioProjectDetails from "../PortfolioView/PortfolioProjectDetails.jsx";
export default function PublicProjectDetails({project,routeKey,assetUrl,onBack}) {
  const navigate = useNavigate();
  const url = (kind,asset,download=false) => assetUrl ? assetUrl(project,kind,asset,download) : `${API_BASE_URL}/public/portfolio-assets/${project.projectKey}/${kind}/${asset.assetId}?${new URLSearchParams({routeKey,...(download?{download:"1"}:{})})}`;
  const valid = asset => /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(asset?.assetId || "");
  const media = (project.publicMedia || []).filter(valid).map((asset,i)=>({...asset,id:asset.assetId,name:asset.name || `Project ${asset.type || "media"} ${i+1}`,previewUrl:url("media",asset)}));
  const supportingDocuments = (project.publicDocuments || []).filter(valid).map((asset,i)=>({...asset,id:asset.assetId,name:asset.name || `Supporting document ${i+1}`,previewUrl:url("documents",asset),downloadUrl:asset.allowDownload === true ? url("documents",asset,true) : ""}));
  return <PortfolioProjectDetails project={{...project,media,supportingDocuments}} onBack={onBack || (()=>navigate(`/${routeKey}`))} />;
}
