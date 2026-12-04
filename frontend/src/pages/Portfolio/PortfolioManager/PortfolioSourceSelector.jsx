import { useState, useEffect } from "react";
import { listResumes } from "../../../services/Resume/resumeService.js";
import { listResumeDocuments } from "../../../services/Resume/resumeDocumentService.js";
function resumeSettings(record) { return {resumeDetails:{schemaVersion:1,documentVersionMode:"fixed",documentId:record.currentDocumentId,displayMode:"card",allowView:true,allowDownload:true,enablePiP:true,showDescription:true,showUpdatedDate:false}}; }
function ResumeSettings({record,value,onChange,disabled}) {
  const [docs,setDocs]=useState([]); const [error,setError]=useState(false);
  useEffect(()=>{let active=true; listResumeDocuments(record.id).then(v=>{if(active)setDocs(v);}).catch(()=>{if(active)setError(true);});return()=>{active=false;};},[record.id]);
  const update=(key,v)=>onChange({...value,[key]:v});
  return <div className="pm-source-content"><p>Review this PDF for private contact information before publication. Publication is not enabled yet.</p>{error&&<p role="alert">Could not load PDF versions.</p>}<label>Fixed PDF version<select disabled={disabled||error} value={value.documentId} onChange={e=>update("documentId",e.target.value)}>{!docs.some(d=>d.id===value.documentId)&&<option value={value.documentId}>Selected PDF</option>}{docs.map(d=><option key={d.id} value={d.id}>Version {d.documentVersion} - {d.originalFileName}</option>)}</select></label><label>Display style<select disabled={disabled} value={value.displayMode} onChange={e=>update("displayMode",e.target.value)}>{["card","button","embedded"].map(v=><option key={v}>{v}</option>)}</select></label>{[["allowView","Allow viewing"],["allowDownload","Show download"],["enablePiP","Enable PiP"],["showDescription","Show description"],["showUpdatedDate","Show updated date"]].map(([key,label])=><label key={key}><input type="checkbox" disabled={disabled} checked={value[key]} onChange={e=>update(key,e.target.checked)}/>{label}</label>)}</div>;
}
import ProjectDisplaySettings from "./ProjectDisplaySettings.jsx";

import { useProjectData } from "../../../context/ProjectDataContext.jsx";
import { useExperienceData } from "../../../context/ExperienceDataContext.jsx";
import { useEducationData } from "../../../context/EducationDataContext.jsx";
import { useSkillData } from "../../../context/SkillDataContext.jsx";
import { useCertificationData } from "../../../context/CertificationDataContext.jsx";
import { useTrainingData } from "../../../context/TrainingDataContext.jsx";

import {
  SECTION_SOURCE_TYPES,
} from "../../../services/Portfolio/portfolioCompositionService.js";

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function recordLabel(record, sectionKey) {
  const candidates = {
    projects: [
      record.title,
      record.name,
    ],
    experience: [
      record.position?.title,
      record.jobTitle,
      record.title,
      record.organization?.name,
    ],
    education: [
      record.credential?.name,
      record.institution?.name,
    ],
    skills: [
      record.name,
    ],
    certifications: [
      record.name,
      record.title,
    ],
    resume: [record.title],
    training: [
      record.title,
      record.name,
    ],
  };

  return (candidates[sectionKey] || [])
    .map(text)
    .find(Boolean) || record.id;
}

function recordKey(value) {
  return text(value).toLowerCase();
}

function normalizeLibrary(records) {
  const unique = new Map();

  for (const record of Array.isArray(records) ? records : []) {
    const id = recordKey(record?.id);

    if (id && !unique.has(id)) {
      unique.set(id, record);
    }
  }

  return [...unique.values()];
}

function LibrarySelector({
  sectionKey,
  label,
  library,
  records,
  items,
  disabled,
  onChange,
}) {
  const [query, setQuery] = useState("");

  const sourceType = SECTION_SOURCE_TYPES[sectionKey];

  const selected = items.filter(
    item => item.sectionKey === sectionKey,
  );

  const selectedIds = new Set(
    selected.map(item => recordKey(item.sourceRecordId)),
  );

  const available = normalizeLibrary(records);

  const availableIds = new Set(
    available.map(record => recordKey(record.id)),
  );

  const filtered = available.filter(record =>
    recordLabel(record, sectionKey)
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );

  const unavailable = selected.filter(
    item => !availableIds.has(recordKey(item.sourceRecordId)),
  );

  const libraryReady =
    !library.isLoading && !library.error;

  const locked = disabled || !libraryReady;

  const toggle = record => {
    if (locked) return;

    const id = recordKey(record.id);

    if (selectedIds.has(id)) {
      onChange(items.filter(item =>
        !(
          item.sectionKey === sectionKey &&
          recordKey(item.sourceRecordId) === id
        ),
      ));

      return;
    }

    if (items.length >= 200) return;

    onChange([
      ...items,
      {
        sectionKey,
        sourceType,
        sourceRecordId: record.id,
        sortOrder: selected.length,
        settings: sectionKey === "resume" ? resumeSettings(record) : {},
      },
    ]);
  };

  const selectFiltered = () => {
    if (locked) return;

    const additions = filtered
      .filter(record =>
        !selectedIds.has(recordKey(record.id)),
      )
      .slice(0, Math.max(0, 200 - items.length))
      .map((record, index) => ({
        sectionKey,
        sourceType,
        sourceRecordId: record.id,
        sortOrder: selected.length + index,
        settings: sectionKey === "resume" ? resumeSettings(record) : {},
      }));

    onChange([...items, ...additions]);
  };

  const clear = () => {
    if (locked) return;

    onChange(
      items.filter(item => item.sectionKey !== sectionKey),
    );
  };

  return (
    <details className="pm-source-library">
      <summary>
        <strong>{label}</strong>
        <span>{selected.length} selected</span>
      </summary>

      <div className="pm-source-content">

        {library.isLoading && (
          <p role="status">Loading library...</p>
        )}

        {library.error && (
          <p className="pm-error" role="alert">
            This library could not be loaded.
            Existing selections have been preserved.
          </p>
        )}

        <input
          type="search"
          className="pm-source-search"
          placeholder={`Search ${label.toLowerCase()}...`}
          aria-label={`Search ${label}`}
          value={query}
          onChange={event => setQuery(event.target.value)}
          disabled={locked}
        />

        <div className="pm-actions">
          <button
            type="button"
            className="pm-button"
            disabled={locked || items.length >= 200}
            onClick={selectFiltered}
          >
            Select matching records
          </button>

          <button
            type="button"
            className="pm-button"
            disabled={locked || selected.length === 0}
            onClick={clear}
          >
            Clear selection
          </button>
        </div>

        <div className="pm-source-records">
          {filtered.map(record => {
            const checked = selectedIds.has(
              recordKey(record.id),
            );

            return (
              <div key={record.id}>
              <label className="pm-source-record">
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={
                    locked ||
                    (!checked && items.length >= 200)
                  }
                  onChange={() => toggle(record)}
                />

                <span>{recordLabel(record, sectionKey)}</span>

                {checked && (
                  <small className="pm-source-linked">
                    Linked
                  </small>
                )}
              </label>
              {checked && sectionKey === "projects" && <ProjectDisplaySettings record={record} disabled={locked} value={selected.find(item=>recordKey(item.sourceRecordId)===recordKey(record.id))?.settings?.projectDetails} onChange={value=>onChange(items.map(item=>item.sectionKey===sectionKey && recordKey(item.sourceRecordId)===recordKey(record.id)?{...item,settings:{...item.settings,projectDetails:value}}:item))}/>}
              {checked && sectionKey === "resume" && <ResumeSettings record={record} disabled={locked} value={selected.find(item=>recordKey(item.sourceRecordId)===recordKey(record.id)).settings.resumeDetails} onChange={value=>onChange(items.map(item=>item.sectionKey===sectionKey&&recordKey(item.sourceRecordId)===recordKey(record.id)?{...item,settings:{...item.settings,resumeDetails:value}}:item))}/>}
              </div>
            );
          })}

          {libraryReady && filtered.length === 0 && (
            <p>No matching records.</p>
          )}
        </div>

        {libraryReady && unavailable.length > 0 && (
          <div className="pm-source-unavailable">
            <strong>Unavailable linked records</strong>

            <p>
              These records may have been archived,
              deleted or removed from the active library.
            </p>

            {unavailable.map(item => (
              <div
                className="pm-source-record"
                key={item.sourceRecordId}
              >
                <span>{item.sourceRecordId}</span>

                <button
                  type="button"
                  className="pm-button"
                  disabled={disabled}
                  onClick={() => onChange(
                    items.filter(candidate =>
                      !(
                        candidate.sectionKey === sectionKey &&
                        recordKey(candidate.sourceRecordId) ===
                          recordKey(item.sourceRecordId)
                      ),
                    ),
                  )}
                >
                  Unlink
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </details>
  );
}

function Stage17SingletonSelector({
  sections,
  onSectionVisibilityChange,
  disabled,
}) {
  if (typeof onSectionVisibilityChange !== "function") {
    return null;
  }

  const entries = [
    {
      key: "profile",
      label: "Profile",
      description:
        "Include the Profile information configured above.",
    },
    {
      key: "summary",
      label: "About / Summary",
      description:
        "Include the About / Summary configured above.",
    },
  ];

  return (
    <>
      {entries.map(entry => {
        const section = sections.find(
          item => item.sectionKey === entry.key
        );

        if (!section) return null;

        return (
          <details
            key={entry.key}
            className="pm-source-library"
          >
            <summary>
              <strong>{entry.label}</strong>
              <span>
                {section.isVisible ? "Included" : "Not included"}
              </span>
            </summary>

            <div className="pm-source-content">
              <p>{entry.description}</p>

              <label className="pm-source-record">
                <input
                  type="checkbox"
                  checked={section.isVisible === true}
                  disabled={disabled}
                  onChange={event =>
                    onSectionVisibilityChange(
                      entry.key,
                      event.target.checked
                    )
                  }
                />

                <span>Include {entry.label}</span>
              </label>
            </div>
          </details>
        );
      })}
    </>
  );
}

export default function PortfolioSourceSelector({
  onSectionVisibilityChange,
  items,
  sections,
  disabled,
  onChange,
}) {
  const projects = useProjectData();
  const experience = useExperienceData();
  const education = useEducationData();
  const skills = useSkillData();
  const certifications = useCertificationData();
  const training = useTrainingData();

  const [resumes,setResumes]=useState({isLoading:true,error:null,records:[]});
  useEffect(()=>{let active=true;listResumes().then(records=>{if(active)setResumes({isLoading:false,error:null,records:records.filter(r=>r.recordStatus==="active"&&r.currentDocumentId)});}).catch(error=>{if(active)setResumes({isLoading:false,error,records:[]});});return()=>{active=false;};},[]);
  const libraries = {
    resume:{label:"Resume",library:resumes,records:resumes.records},
    projects: {
      label: "Projects",
      library: projects,
      records: projects.activeProjects,
    },
    experience: {
      label: "Experience",
      library: experience,
      records: experience.activeExperiences,
    },
    education: {
      label: "Education",
      library: education,
      records: education.activeEducationRecords,
    },
    skills: {
      label: "Skills",
      library: skills,
      records: skills.activeSkills,
    },
    certifications: {
      label: "Certifications",
      library: certifications,
      records: certifications.certifications,
    },
    training: {
      label: "Training",
      library: training,
      records: training.activeTrainingRecords,
    },
  };

  return (
    <section className="pm-source-selector">
      <h3>Select Portfolio content</h3>

      <p>
        Link existing library records to this Portfolio.
        Unlinking does not delete the original record.
      </p>

      <p className="pm-section-meta">
        {items.length} of 200 library records selected.
      </p>

      {sections.map(section => {
          if (
            section.sectionKey === "profile" ||
            section.sectionKey === "summary"
          ) {
            return (
              <Stage17SingletonSelector
                key={section.sectionKey}
                sections={[section]}
                disabled={disabled}
                onSectionVisibilityChange={
                  onSectionVisibilityChange
                }
              />
            );
          }

          if (!libraries[section.sectionKey]) {
            return null;
          }

          const entry = libraries[section.sectionKey];

          return (
            <LibrarySelector
              key={section.sectionKey}
              sectionKey={section.sectionKey}
              label={
                entry.label +
                (section.isVisible ? "" : " (hidden)")
              }
              library={entry.library}
              records={entry.records}
              items={items}
              disabled={disabled}
              onChange={onChange}
            />
          );
        })}
    </section>
  );
}
