import {useRefreshGuard} from "../services/useRefreshGuard.js";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  archiveProject as archiveProjectService,
  createProject as createProjectService,
  deleteProject as deleteProjectService,
  getProjects,
  restoreProject as restoreProjectService,
} from "../services/Project/projectService.js";

import { PROJECT_STORAGE_KEY } from "../services/Project/projectStorage.js";
import {
  fetchProjects,
  updateProjectApi,
} from "../services/Project/projectApiService.js";

/*
 * =========================================
 * Project Data Context
 * =========================================
 */

const ProjectDataContext = createContext(null);

/*
 * =========================================
 * Error Normalization
 * =========================================
 */

function normalizeContextError(error) {
  return {
    name: error?.name || "ProjectError",

    code: error?.code || "PROJECT_OPERATION_ERROR",

    message:
      error?.publicMessage ||
      error?.message ||
      "The Project Library operation could not be completed.",

    fieldErrors: error?.fieldErrors || error?.validation?.fieldErrors || {},

    errors: error?.errors || error?.validation?.errors || [],

    warnings: error?.warnings || error?.validation?.warnings || [],

    projectId: error?.projectId || error?.details?.projectId || "",
  };
}

/*
 * =========================================
 * Warning Normalization
 * =========================================
 */

function normalizeOperationWarnings(result) {
  const operationWarnings = Array.isArray(result?.warnings)
    ? result.warnings
    : [];

  const assetCleanupWarning = result?.assetCleanupWarning;

  if (!assetCleanupWarning) {
    return operationWarnings;
  }

  const cleanupMessage =
    typeof assetCleanupWarning === "string"
      ? assetCleanupWarning
      : assetCleanupWarning?.publicMessage ||
        assetCleanupWarning?.message ||
        "The Project was saved, but one or more unused files could not be removed.";

  return [
    ...operationWarnings,

    {
      code: "PROJECT_ASSET_CLEANUP_WARNING",
      field: "media",
      message: cleanupMessage,
    },
  ];
}

/*
 * =========================================
 * Project Data Provider
 * =========================================
 */

export function ProjectDataProvider({ children, scope }) {
  const [projects, setProjects] = useState([]);

  const [isLoading, setIsLoading] = useState(true);

  const [loadStatus, setLoadStatus] = useState("idle");

  const [saveStatus, setSaveStatus] = useState("idle");

  const [operation, setOperation] = useState(null);

  const [error, setError] = useState(null);

  const [warnings, setWarnings] = useState([]);

  const [backendStatus, setBackendStatus] = useState("idle");

  const [backendError, setBackendError] = useState(null);

  /*
   * =========================================
   * Load Project Records
   * =========================================
   */

  const refreshBackendProjects = useCallback(async (options = {}) => {
  setBackendStatus("loading");
  setBackendError(null);

  try {
    const records = await fetchProjects(options);

    if (!Array.isArray(records)) {
      throw new TypeError("The Project API did not return a Project array.");
    }

    setBackendStatus("success");

    // Do not replace browser-local Project records.
    return records;
  } catch (caughtError) {
    setBackendStatus("error");
    setBackendError(normalizeContextError(caughtError));
    throw caughtError;
  }
}, []);
  const refreshGuard = useRefreshGuard("project");
  const refreshProjects = useCallback(
    async ({ includeArchived = true, preserveCurrentRecords = false } = {}) => {
      if (!scope) throw new Error("Authenticated module scope required.");
      const request = refreshGuard.begin();
      setIsLoading(true);
      setLoadStatus("loading");

      try {
        const records = await fetchProjects();

        if (!Array.isArray(records)) {
          throw new TypeError(
            "The Project API did not return a Project array."
          );
        }

        const filteredRecords = includeArchived
          ? records
          : records.filter(
              (project) => project.recordStatus !== "archived"
            );

        if (request.current()) {
        setProjects(filteredRecords);
        setLoadStatus("success");
        setError(null);

        }
        return filteredRecords;
      } catch (caughtError) {
        if (request.current()) {
        const normalizedError = normalizeContextError(caughtError);

        if (!preserveCurrentRecords) {
          setProjects([]);
        }

        setLoadStatus("error");
        setError(normalizedError);

        }
        throw caughtError;
      } finally {
        if (request.latest()) setIsLoading(false);
      }
    },
    [],
  );

  /*
   * =========================================
   * Silent Local Synchronization
   * =========================================
   *
   * Used after a successful mutation. This
   * avoids showing the full loading state
   * every time a Project is saved.
   */

  const synchronizeProjects = useCallback(async () => {
    const records = await fetchProjects();

    if (!Array.isArray(records)) {
      throw new TypeError(
        "The Project API did not return a Project array."
      );
    }

    setProjects(records);
    setLoadStatus("success");

    return records;
  }, []);

  /*
   * =========================================
   * Initial Load
   * =========================================
   */


  /*
   * =========================================
   * Cross-Tab Synchronization
   * =========================================
   */

  useEffect(() => {
    if (!scope) return;
    if (typeof window === "undefined") {
      return undefined;
    }

    const handleStorageChange = (event) => {
      if (
        event.storageArea !== window.localStorage ||
        event.key !== PROJECT_STORAGE_KEY
      ) {
        return;
      }

      refreshProjects({
        includeArchived: true,
        preserveCurrentRecords: true,
      }).catch(() => {
        /*
         * Keep the current in-memory collection
         * when another tab writes invalid data.
         */
      });
    };

    window.addEventListener("storage", handleStorageChange);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [refreshProjects]);

  /*
   * =========================================
   * Shared Operation Runner
   * =========================================
   */

  const runOperation = useCallback(
    async (nextOperation, action) => {
      setOperation({
        ...nextOperation,
        status: "loading",
      });

      setSaveStatus("saving");
      setError(null);
      setWarnings([]);

      try {
        const result = await action();

        /*
         * The service has already completed the
         * Project metadata and IndexedDB asset
         * transaction at this point.
         */

        await synchronizeProjects();

        const operationWarnings = normalizeOperationWarnings(result);

        setWarnings(operationWarnings);
        setSaveStatus("success");

        setOperation({
          ...nextOperation,
          status: "success",
        });

        /*
         * Create and update services return:
         *
         * {
         *   project,
         *   warnings,
         *   assetCleanupWarning
         * }
         *
         * Archive, restore, and delete may
         * return the Project directly.
         */

        return result?.project || result;
      } catch (caughtError) {
        const normalizedError = normalizeContextError(caughtError);

        setError(normalizedError);
        setWarnings(normalizedError.warnings);
        setSaveStatus("error");

        setOperation({
          ...nextOperation,
          status: "error",
        });

        throw caughtError;
      }
    },
    [synchronizeProjects],
  );

  /*
   * =========================================
   * Create Project
   * =========================================
   */

  const createProject = useCallback(
    (projectData, options = {}) =>
      runOperation(
        {
          type: "create",
          projectId: projectData?.id || "",
        },
        () => createProjectService(projectData, options),
      ),
    [runOperation],
  );

  /*
   * =========================================
   * Update Project
   * =========================================
   */

  const updateProject = useCallback(
    (projectId, projectData, options = {}) =>
      runOperation(
        {
          type: "update",
          projectId,
        },
        async () => {
          const {
            mediaUploads = [],
            documentUploads = [],
            removedAssetStorageKeys = [],
          } = options;

          if (
            mediaUploads.length > 0 ||
            documentUploads.length > 0 ||
            removedAssetStorageKeys.length > 0
          ) {
            throw new Error(
              "Project file changes are temporarily disabled until backend asset synchronization is verified.",
            );
          }

          const currentProject = projects.find(
            (project) => project.id === projectId,
          );

          if (!currentProject) {
            throw new Error(
              "The selected Project is not available in the current backend collection.",
            );
          }

          const rowVersion = currentProject.rowVersion;

          if (typeof rowVersion !== "string" || !rowVersion.trim()) {
            throw new Error(
              "This Project does not have a valid backend rowVersion. Refresh the page before editing.",
            );
          }

          const project = await updateProjectApi(
            projectId,
            projectData,
            rowVersion,
          );

          return { project, warnings: [] };
        },
      ),
    [runOperation, projects],
  );

  /*
   * =========================================
   * Archive Project
   * =========================================
   */

  const archiveProject = useCallback(
    (projectOrId) => {
      const projectId =
        typeof projectOrId === "string" ? projectOrId : projectOrId?.id;

      return runOperation(
        {
          type: "archive",
          projectId,
        },
        () => archiveProjectService(projectId),
      );
    },
    [runOperation],
  );

  /*
   * =========================================
   * Restore Project
   * =========================================
   */

  const restoreProject = useCallback(
    (projectOrId) => {
      const projectId =
        typeof projectOrId === "string" ? projectOrId : projectOrId?.id;

      return runOperation(
        {
          type: "restore",
          projectId,
        },
        () => restoreProjectService(projectId),
      );
    },
    [runOperation],
  );

  /*
   * =========================================
   * Delete Project
   * =========================================
   */

  const deleteProject = useCallback(
    (projectOrId) => {
      const projectId =
        typeof projectOrId === "string" ? projectOrId : projectOrId?.id;

      return runOperation(
        {
          type: "delete",
          projectId,
        },
        () => deleteProjectService(projectId),
      );
    },
    [runOperation],
  );

  /*
   * =========================================
   * Utility Actions
   * =========================================
   */

  const getProjectById = useCallback(
    (projectId, { includeArchived = true } = {}) => {
      const project =
        projects.find((record) => record.id === projectId) || null;

      if (project?.recordStatus === "archived" && !includeArchived) {
        return null;
      }

      return project;
    },
    [projects],
  );

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const clearWarnings = useCallback(() => {
    setWarnings([]);
  }, []);

  const resetSaveStatus = useCallback(() => {
    setSaveStatus("idle");
    setOperation(null);
  }, []);

  /*
   * =========================================
   * Derived Project Collections
   * =========================================
   */

  const activeProjects = useMemo(
    () => projects.filter((project) => project.recordStatus !== "archived"),
    [projects],
  );

  const archivedProjects = useMemo(
    () => projects.filter((project) => project.recordStatus === "archived"),
    [projects],
  );

  /*
   * =========================================
   * Context Value
   * =========================================
   */

  const value = useMemo(
    () => ({
      projects,
      activeProjects,
      archivedProjects,

      isLoading,
      isSaving: saveStatus === "saving",

      loadStatus,
      saveStatus,
      operation,

      error,
      warnings,

       backendStatus,
    backendError,

      refreshProjects,
      refreshBackendProjects,
      getProjectById,

      createProject,
      updateProject,
      archiveProject,
      restoreProject,
      deleteProject,

      clearError,
      clearWarnings,
      resetSaveStatus,
    }),
    [
      projects,
      activeProjects,
      archivedProjects,
      isLoading,
      loadStatus,
      saveStatus,
      operation,
      error,
      warnings,
       backendStatus,
    backendError,
      refreshProjects,
      refreshBackendProjects,
      getProjectById,
      createProject,
      updateProject,
      archiveProject,
      restoreProject,
      deleteProject,
      clearError,
      clearWarnings,
      resetSaveStatus,
    ],
  );

  return (
    <ProjectDataContext.Provider value={value}>
      {children}
    </ProjectDataContext.Provider>
  );
}

/*
 * =========================================
 * Project Data Hook
 * =========================================
 */

export function useProjectData() {
  const context = useContext(ProjectDataContext);

  if (!context) {
    throw new Error("useProjectData must be used inside ProjectDataProvider.");
  }

  return context;
}

export default ProjectDataContext;
