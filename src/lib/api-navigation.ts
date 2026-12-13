/**
 * Auto-generated API navigation from OpenAPI spec
 */

export interface ApiNavItem {
  title: string;
  href: string;
  method: string;
}

export interface ApiNavGroup {
  title: string;
  items: ApiNavItem[];
}

export const apiNavigation: ApiNavGroup[] = [
  {
    "title": "Health",
    "items": [
      {
        "title": "Health check",
        "href": "/docs/api/health/healthcheck",
        "method": "GET"
      }
    ]
  },
  {
    "title": "Personas",
    "items": [
      {
        "title": "List personas",
        "href": "/docs/api/personas/listpersonas",
        "method": "GET"
      },
      {
        "title": "Create persona",
        "href": "/docs/api/personas/createpersona",
        "method": "POST"
      },
      {
        "title": "Update persona",
        "href": "/docs/api/personas/updatepersona",
        "method": "PATCH"
      },
      {
        "title": "Delete persona",
        "href": "/docs/api/personas/deletepersona",
        "method": "DELETE"
      },
      {
        "title": "Duplicate persona",
        "href": "/docs/api/personas/duplicatepersona",
        "method": "POST"
      }
    ]
  },
  {
    "title": "Agent Definitions",
    "items": [
      {
        "title": "List agent definitions",
        "href": "/docs/api/agent-definitions/listagentdefinitions",
        "method": "GET"
      },
      {
        "title": "Create agent definition",
        "href": "/docs/api/agent-definitions/createagentdefinition",
        "method": "POST"
      },
      {
        "title": "Get agent definition details",
        "href": "/docs/api/agent-definitions/getagentdefinition",
        "method": "GET"
      },
      {
        "title": "Delete agent definitions",
        "href": "/docs/api/agent-definitions/deleteagentdefinitions",
        "method": "DELETE"
      },
      {
        "title": "Fetch assistant from provider",
        "href": "/docs/api/agent-definitions/fetchassistantfromprovider",
        "method": "POST"
      },
      {
        "title": "Edit agent definition",
        "href": "/docs/api/agent-definitions/editagentdefinition",
        "method": "PATCH"
      },
      {
        "title": "Delete agent definition",
        "href": "/docs/api/agent-definitions/deleteagentdefinition",
        "method": "DELETE"
      },
      {
        "title": "List agent runs",
        "href": "/docs/api/agent-definitions/listagentruns",
        "method": "GET"
      }
    ]
  },
  {
    "title": "Agent Versions",
    "items": [
      {
        "title": "List agent versions",
        "href": "/docs/api/agent-versions/listagentversions",
        "method": "GET"
      },
      {
        "title": "Create new version of agent",
        "href": "/docs/api/agent-versions/createagentversion",
        "method": "POST"
      },
      {
        "title": "Get agent version details",
        "href": "/docs/api/agent-versions/getagentversion",
        "method": "GET"
      },
      {
        "title": "Get call executions for version",
        "href": "/docs/api/agent-versions/getversioncallexecutions",
        "method": "GET"
      },
      {
        "title": "Get eval summary for version",
        "href": "/docs/api/agent-versions/getversionevalsummary",
        "method": "GET"
      },
      {
        "title": "Activate agent version",
        "href": "/docs/api/agent-versions/activateagentversion",
        "method": "POST"
      },
      {
        "title": "Set production agent version",
        "href": "/docs/api/agent-versions/productionagentversion",
        "method": "POST"
      },
      {
        "title": "Restore agent version",
        "href": "/docs/api/agent-versions/restoreagentversion",
        "method": "POST"
      },
      {
        "title": "Change agent version",
        "href": "/docs/api/agent-versions/changeagentversion",
        "method": "POST"
      },
      {
        "title": "Delete agent version",
        "href": "/docs/api/agent-versions/deleteagentversion",
        "method": "DELETE"
      }
    ]
  },
  {
    "title": "Run Tests",
    "items": [
      {
        "title": "List test runs",
        "href": "/docs/api/run-tests/listruntests",
        "method": "GET"
      },
      {
        "title": "Create a New Test Run",
        "href": "/docs/api/run-tests/createruntest",
        "method": "POST"
      },
      {
        "title": "Get test run details",
        "href": "/docs/api/run-tests/getruntestdetails",
        "method": "GET"
      },
      {
        "title": "Update a test run",
        "href": "/docs/api/run-tests/updateruntest",
        "method": "PATCH"
      },
      {
        "title": "Update test run components",
        "href": "/docs/api/run-tests/updatetestcomponents",
        "method": "PATCH"
      },
      {
        "title": "Delete a test run",
        "href": "/docs/api/run-tests/deleteruntest",
        "method": "DELETE"
      },
      {
        "title": "Execute a test run",
        "href": "/docs/api/run-tests/executeruntest",
        "method": "POST"
      },
      {
        "title": "Get test executions",
        "href": "/docs/api/run-tests/gettestexecutions",
        "method": "GET"
      },
      {
        "title": "Get call executions for a test run",
        "href": "/docs/api/run-tests/getcallexecutions",
        "method": "GET"
      },
      {
        "title": "Get scenarios for a test run",
        "href": "/docs/api/run-tests/gettestscenarios",
        "method": "GET"
      },
      {
        "title": "Get evaluation summary",
        "href": "/docs/api/run-tests/getevalsummary",
        "method": "GET"
      },
      {
        "title": "Compare evaluation summaries",
        "href": "/docs/api/run-tests/compareevalsummaries",
        "method": "GET"
      },
      {
        "title": "Add evaluation configurations",
        "href": "/docs/api/run-tests/addevalconfigs",
        "method": "POST"
      },
      {
        "title": "Get evaluation config structure",
        "href": "/docs/api/run-tests/getevalconfigstructure",
        "method": "GET"
      },
      {
        "title": "Update evaluation configuration",
        "href": "/docs/api/run-tests/updateevalconfig",
        "method": "POST"
      },
      {
        "title": "Delete evaluation configuration",
        "href": "/docs/api/run-tests/deleteevalconfig",
        "method": "DELETE"
      },
      {
        "title": "Run new evaluations on test executions",
        "href": "/docs/api/run-tests/runnewevalsontestexecution",
        "method": "POST"
      },
      {
        "title": "Rerun test executions",
        "href": "/docs/api/run-tests/reruntestexecutions",
        "method": "POST"
      },
      {
        "title": "Delete test executions",
        "href": "/docs/api/run-tests/deletetestexecutions",
        "method": "POST"
      }
    ]
  },
  {
    "title": "Test Executions",
    "items": [
      {
        "title": "Get test execution details",
        "href": "/docs/api/test-executions/gettestexecutiondetails",
        "method": "GET"
      },
      {
        "title": "Get test execution status",
        "href": "/docs/api/test-executions/gettestexecutionstatus",
        "method": "GET"
      },
      {
        "title": "Get execution KPIs",
        "href": "/docs/api/test-executions/getkpis",
        "method": "GET"
      },
      {
        "title": "Get performance summary",
        "href": "/docs/api/test-executions/getperformancesummary",
        "method": "GET"
      },
      {
        "title": "Cancel test execution",
        "href": "/docs/api/test-executions/cancelexecution",
        "method": "POST"
      },
      {
        "title": "Delete test execution",
        "href": "/docs/api/test-executions/deletetestexecution",
        "method": "DELETE"
      },
      {
        "title": "Rerun call executions",
        "href": "/docs/api/test-executions/reruncalls",
        "method": "POST"
      },
      {
        "title": "Get call execution details",
        "href": "/docs/api/test-executions/getcallexecutiondetails",
        "method": "GET"
      },
      {
        "title": "Update call execution status",
        "href": "/docs/api/test-executions/updatecallexecution",
        "method": "PATCH"
      },
      {
        "title": "Delete call execution",
        "href": "/docs/api/test-executions/deletecallexecution",
        "method": "DELETE"
      }
    ]
  },
  {
    "title": "Eval Tasks",
    "items": [
      { "title": "List Eval Tasks", "href": "/docs/api/eval-tasks/list-eval-tasks-filtered", "method": "GET" },
      { "title": "Create Eval Task", "href": "/docs/api/eval-tasks/create-eval-task", "method": "POST" },
      { "title": "Get Eval Task", "href": "/docs/api/eval-tasks/get-eval-task", "method": "GET" },
      { "title": "Update Eval Task", "href": "/docs/api/eval-tasks/update-eval-task", "method": "PATCH" },
      { "title": "Delete Eval Task", "href": "/docs/api/eval-tasks/delete-eval-task", "method": "DELETE" },
      { "title": "Bulk Delete Eval Tasks", "href": "/docs/api/eval-tasks/bulk-delete-eval-tasks", "method": "POST" },
      { "title": "Pause Eval Task", "href": "/docs/api/eval-tasks/pause-eval-task", "method": "POST" },
      { "title": "Unpause Eval Task", "href": "/docs/api/eval-tasks/unpause-eval-task", "method": "POST" },
      { "title": "Eval Task Aggregations", "href": "/docs/api/eval-tasks/eval-task-aggregations", "method": "GET" }
    ]
  },
  {
    "title": "Custom Eval Configs",
    "items": [
      { "title": "List Custom Eval Configs", "href": "/docs/api/custom-eval-configs/list-configs-filtered", "method": "GET" },
      { "title": "Create Custom Eval Config", "href": "/docs/api/custom-eval-configs/create-custom-eval-config", "method": "POST" },
      { "title": "Get Custom Eval Config", "href": "/docs/api/custom-eval-configs/get-custom-eval-config", "method": "GET" },
      { "title": "Update Custom Eval Config", "href": "/docs/api/custom-eval-configs/update-custom-eval-config", "method": "PATCH" },
      { "title": "Delete Custom Eval Config", "href": "/docs/api/custom-eval-configs/delete-custom-eval-config", "method": "DELETE" },
      { "title": "Check Config Exists", "href": "/docs/api/custom-eval-configs/check-config-exists", "method": "POST" },
      {
        "title": "Run custom evaluation",
        "href": "/docs/api/custom-eval-configs/run-evaluation",
        "method": "POST"
      },
      {
        "title": "Get custom eval by name",
        "href": "/docs/api/custom-eval-configs/get-custom-eval-by-name",
        "method": "POST"
      }
    ]
  },
  {
    "title": "Observability",
    "items": [
      { "title": "OTLP Trace Ingestion", "href": "/docs/api/observability/otlp-ingestion", "method": "POST" },
      { "title": "List Projects", "href": "/docs/api/observability/list-projects", "method": "GET" },
      { "title": "List Traces", "href": "/docs/api/observability/list-traces", "method": "GET" },
      { "title": "List Observation Spans", "href": "/docs/api/observability/list-spans", "method": "GET" }
    ]
  },
  {
    "title": "Error Feed",
    "items": [
      { "title": "List Error Feed Issues", "href": "/docs/api/error-feed/list-issues", "method": "GET" },
      { "title": "Get & Update Error Feed Issue", "href": "/docs/api/error-feed/get-and-update-issue", "method": "PATCH" },
      { "title": "Error Feed Escalation Settings", "href": "/docs/api/error-feed/escalation-settings", "method": "PATCH" }
    ]
  },
  {
    "title": "Alerts",
    "items": [
      { "title": "List & Create Alert Rules", "href": "/docs/api/alerts/list-and-create-alerts", "method": "POST" },
      { "title": "Get, Update, Delete & Test Alert Rule", "href": "/docs/api/alerts/manage-alert", "method": "PATCH" }
    ]
  },
  {
    "title": "Derived Metrics",
    "items": [
      { "title": "List & Create Derived Metrics", "href": "/docs/api/derived-metrics/list-and-create-derived-metrics", "method": "POST" },
      { "title": "Get, Update & Preview Derived Metric", "href": "/docs/api/derived-metrics/get-and-update-derived-metric", "method": "PUT" },
      { "title": "Start & List Derived Metric Runs", "href": "/docs/api/derived-metrics/run-derived-metric", "method": "POST" }
    ]
  },
  {
    "title": "SDK Evaluations",
    "items": [
      { "title": "Run Standalone Evaluation", "href": "/docs/api/sdk-evaluations/run-eval", "method": "POST" },
      { "title": "List & Inspect SDK Eval Templates", "href": "/docs/api/sdk-evaluations/list-evals", "method": "GET" },
      { "title": "Configure External Evaluations", "href": "/docs/api/sdk-evaluations/configure-evaluations", "method": "POST" },
      { "title": "Evaluate CI/CD Pipeline", "href": "/docs/api/sdk-evaluations/evaluate-pipeline", "method": "POST" }
    ]
  },
  {
    "title": "Eval Templates",
    "items": [
      { "title": "List Eval Templates (v2)", "href": "/docs/api/eval-templates/list-eval-templates", "method": "POST" }
    ]
  },
  {
    "title": "Dataset Evals",
    "items": [
      { "title": "Add Dataset Eval", "href": "/docs/api/dataset-evals/add-dataset-eval", "method": "POST" },
      { "title": "Create Custom Eval Template", "href": "/docs/api/dataset-evals/create-custom-eval-template", "method": "POST" },
      { "title": "Delete Dataset Eval", "href": "/docs/api/dataset-evals/delete-dataset-eval", "method": "DELETE" },
      { "title": "Edit and Run Dataset Eval", "href": "/docs/api/dataset-evals/edit-and-run-eval", "method": "POST" },
      { "title": "Get Eval Structure", "href": "/docs/api/dataset-evals/get-eval-structure", "method": "GET" },
      { "title": "Get Eval Template Names", "href": "/docs/api/dataset-evals/get-eval-template-names", "method": "POST" },
      { "title": "List Dataset Evals", "href": "/docs/api/dataset-evals/list-dataset-evals", "method": "GET" },
      { "title": "Start Evals Process", "href": "/docs/api/dataset-evals/start-evals-process", "method": "POST" },
      {
        "title": "Stop user eval",
        "href": "/docs/api/dataset-evals/stop-user-eval",
        "method": "POST"
      }
    ]
  },
  {
    "title": "Prompt Hub",
    "items": [
      { "title": "List & Retrieve Prompt Templates", "href": "/docs/api/prompts/list-prompt-templates", "method": "GET" }
    ]
  },
  {
    "title": "Experiments",
    "items": [
      { "title": "List Experiments (v2)", "href": "/docs/api/experiments/list-experiments", "method": "GET" }
    ]
  },
  {
    "title": "Knowledge Base",
    "items": [
      { "title": "List & Create Knowledge Bases", "href": "/docs/api/knowledge-base/manage-knowledge-bases", "method": "POST" }
    ]
  },
  {
    "title": "Datasets",
    "items": [
      { "title": "List Datasets", "href": "/docs/api/datasets/list-datasets", "method": "GET" },
      { "title": "Get Dataset Table", "href": "/docs/api/datasets/get-dataset-table", "method": "GET" },
      { "title": "Download Dataset", "href": "/docs/api/datasets/download-dataset", "method": "GET" },
      { "title": "Create Dataset", "href": "/docs/api/datasets/create-dataset", "method": "POST" },
      { "title": "Create Empty Dataset", "href": "/docs/api/datasets/create-empty-dataset", "method": "POST" },
      { "title": "Upload Dataset from File", "href": "/docs/api/datasets/upload-dataset", "method": "POST" },
      { "title": "Create from HuggingFace", "href": "/docs/api/datasets/create-dataset-from-huggingface", "method": "POST" },
      { "title": "Clone Dataset", "href": "/docs/api/datasets/clone-dataset", "method": "POST" },
      { "title": "Duplicate Dataset", "href": "/docs/api/datasets/duplicate-dataset", "method": "POST" },
      { "title": "Add as New Dataset", "href": "/docs/api/datasets/add-as-new", "method": "POST" },
      { "title": "Update Dataset", "href": "/docs/api/datasets/update-dataset", "method": "PUT" },
      { "title": "Merge Dataset", "href": "/docs/api/datasets/merge-dataset", "method": "POST" },
      { "title": "Delete Dataset", "href": "/docs/api/datasets/delete-dataset", "method": "DELETE" },
      { "title": "Add Rows to Dataset", "href": "/docs/api/datasets/add-rows", "method": "POST" },
      { "title": "Add Rows from File", "href": "/docs/api/datasets/add-rows-from-file", "method": "POST" },
      { "title": "Add Empty Rows", "href": "/docs/api/datasets/add-empty-rows", "method": "POST" },
      { "title": "Add Rows from Existing", "href": "/docs/api/datasets/add-rows-from-existing", "method": "POST" },
      { "title": "Add Rows from HuggingFace", "href": "/docs/api/datasets/add-rows-from-huggingface", "method": "POST" },
      { "title": "Duplicate Rows", "href": "/docs/api/datasets/duplicate-rows", "method": "POST" },
      { "title": "Delete Rows", "href": "/docs/api/datasets/delete-rows", "method": "DELETE" },
      { "title": "Update Cell Value", "href": "/docs/api/datasets/update-cell-value", "method": "POST" },
      { "title": "Dataset Splits", "href": "/docs/api/datasets/splits", "method": "GET" },
      {
        "title": "Datasets API directory",
        "href": "/docs/api/datasets",
        "method": "GET"
      },
      {
        "title": "Refresh explanation summary",
        "href": "/docs/api/datasets/refresh-explanation-summary",
        "method": "POST"
      }
    ]
  },
  {
    "title": "Experiments",
    "items": [
      { "title": "Experiments Overview", "href": "/docs/api/experiments", "method": "" },
      { "title": "Create Experiment", "href": "/docs/api/experiments/create-experiment", "method": "POST" },
      { "title": "Read Experiments", "href": "/docs/api/experiments/read-experiments", "method": "GET" },
      { "title": "Update Experiment", "href": "/docs/api/experiments/update-experiment", "method": "PUT" },
      { "title": "Rerun Experiments", "href": "/docs/api/experiments/rerun-experiments", "method": "POST" },
      { "title": "Rerun Experiment Cells", "href": "/docs/api/experiments/rerun-cells", "method": "POST" },
      { "title": "Stop Experiment", "href": "/docs/api/experiments/stop-experiment", "method": "POST" },
      { "title": "Delete Experiments", "href": "/docs/api/experiments/delete-experiments", "method": "DELETE" },
      { "title": "Compare Configurations", "href": "/docs/api/experiments/compare-experiments", "method": "POST" }
    ]
  },
  {
    "title": "Dataset Columns",
    "items": [
      { "title": "Add Columns to Dataset", "href": "/docs/api/datasets/columns/add-columns", "method": "POST" },
      { "title": "Add Multiple Static Columns", "href": "/docs/api/datasets/columns/add-multiple-static-columns", "method": "POST" },
      { "title": "Add Static Column to Dataset", "href": "/docs/api/datasets/columns/add-static-column", "method": "POST" },
      { "title": "Delete Dataset Column", "href": "/docs/api/datasets/columns/delete-column", "method": "DELETE" },
      { "title": "Get Dataset Column Config", "href": "/docs/api/datasets/columns/get-column-config", "method": "GET" },
      { "title": "Get Dataset Column Details", "href": "/docs/api/datasets/columns/get-column-details", "method": "GET" },
      { "title": "Update Dataset Column Name", "href": "/docs/api/datasets/columns/update-column-name", "method": "PUT" },
      { "title": "Update Dataset Column Type", "href": "/docs/api/datasets/columns/update-column-type", "method": "PUT" }
    ]
  },
  {
    "title": "Dataset Run Prompt",
    "items": [
      { "title": "Add Run Prompt Column", "href": "/docs/api/datasets/run-prompt/add-run-prompt-column", "method": "POST" },
      { "title": "Edit Run Prompt Column", "href": "/docs/api/datasets/run-prompt/edit-run-prompt-column", "method": "POST" },
      { "title": "Get Run Prompt Column Values", "href": "/docs/api/datasets/run-prompt/get-column-values", "method": "POST" },
      { "title": "Get Model Voices", "href": "/docs/api/datasets/run-prompt/get-model-voices", "method": "GET" },
      { "title": "Get Run Prompt Column Config", "href": "/docs/api/datasets/run-prompt/retrieve-run-prompt-column-config", "method": "GET" },
      { "title": "Get Run Prompt Options", "href": "/docs/api/datasets/run-prompt/retrieve-run-prompt-options", "method": "GET" },
      { "title": "List TTS Voices", "href": "/docs/api/datasets/run-prompt/tts-voices", "method": "GET" },
      { "title": "Create TTS Voice", "href": "/docs/api/datasets/run-prompt/create-tts-voice", "method": "POST" }
    ]
  },
  {
    "title": "Dataset Analytics",
    "items": [
      { "title": "Dataset Annotation Summary", "href": "/docs/api/datasets/analytics/annotation-summary", "method": "GET" },
      { "title": "Dataset Eval Stats", "href": "/docs/api/datasets/analytics/eval-stats", "method": "GET" },
      { "title": "Dataset Explanation Summary", "href": "/docs/api/datasets/analytics/explanation-summary", "method": "GET" },
      { "title": "Run Prompt Stats", "href": "/docs/api/datasets/analytics/run-prompt-stats", "method": "GET" }
    ]
  },
  {
    "title": "Annotation Scores",
    "items": [
      { "title": "Create Score", "href": "/docs/api/annotations/scores/create-score", "method": "POST" },
      { "title": "Bulk Create Scores", "href": "/docs/api/annotations/scores/bulk-create-scores", "method": "POST" },
      { "title": "Get Scores for Source", "href": "/docs/api/annotations/scores/get-scores-for-source", "method": "GET" },
      { "title": "List Scores", "href": "/docs/api/annotations/scores/list-scores", "method": "GET" },
      { "title": "Delete Score", "href": "/docs/api/annotations/scores/delete-score", "method": "DELETE" },
      {
        "title": "Get annotation score",
        "href": "/docs/api/annotations/scores/get-score",
        "method": "GET"
      },
      {
        "title": "Update annotation score",
        "href": "/docs/api/annotations/scores/update-score",
        "method": "PATCH"
      }
    ]
  },
  {
    "title": "Annotation Labels",
    "items": [
      { "title": "Create Label", "href": "/docs/api/annotations/labels/create-label", "method": "POST" },
      { "title": "List Labels", "href": "/docs/api/annotations/labels/list-labels", "method": "GET" },
      { "title": "Get Label", "href": "/docs/api/annotations/labels/get-label", "method": "GET" },
      { "title": "Update Label", "href": "/docs/api/annotations/labels/update-label", "method": "PATCH" },
      { "title": "Delete Label", "href": "/docs/api/annotations/labels/delete-label", "method": "DELETE" },
      { "title": "Restore Label", "href": "/docs/api/annotations/labels/restore-label", "method": "POST" }
    ]
  },
  {
    "title": "Annotation Queues",
    "items": [
      { "title": "Create Queue", "href": "/docs/api/annotations/queues/create-queue", "method": "POST" },
      { "title": "List Queues", "href": "/docs/api/annotations/queues/list-queues", "method": "GET" },
      { "title": "Get Queue", "href": "/docs/api/annotations/queues/get-queue", "method": "GET" },
      { "title": "Update Queue", "href": "/docs/api/annotations/queues/update-queue", "method": "PATCH" },
      { "title": "Delete Queue", "href": "/docs/api/annotations/queues/delete-queue", "method": "DELETE" },
      { "title": "Update Status", "href": "/docs/api/annotations/queues/update-status", "method": "POST" },
      { "title": "Get Progress", "href": "/docs/api/annotations/queues/get-progress", "method": "GET" },
      { "title": "Get Analytics", "href": "/docs/api/annotations/queues/get-analytics", "method": "GET" },
      { "title": "Get Agreement", "href": "/docs/api/annotations/queues/get-agreement", "method": "GET" },
      { "title": "Export", "href": "/docs/api/annotations/queues/export", "method": "GET" },
      { "title": "Export to Dataset", "href": "/docs/api/annotations/queues/export-to-dataset", "method": "POST" },
      { "title": "Add Label to Queue", "href": "/docs/api/annotations/queues/add-label", "method": "POST" },
      { "title": "Remove Label", "href": "/docs/api/annotations/queues/remove-label", "method": "POST" },
      { "title": "Get or Create Default", "href": "/docs/api/annotations/queues/get-or-create-default", "method": "POST" },
      { "title": "Find Queues for Source", "href": "/docs/api/annotations/queues/find-queues-for-source", "method": "GET" },
      { "title": "Annotation Queue Automation Rules", "href": "/docs/api/annotations/queues/automation-rules", "method": "POST" },
      {
        "title": "Restore annotation queue",
        "href": "/docs/api/annotations/queues/restore-queue",
        "method": "POST"
      },
      {
        "title": "Hard-delete annotation queue",
        "href": "/docs/api/annotations/queues/hard-delete-queue",
        "method": "POST"
      }
    ]
  },
  {
    "title": "Queue Items",
    "items": [
      { "title": "List Items", "href": "/docs/api/annotations/items/list-items", "method": "GET" },
      { "title": "Add Items", "href": "/docs/api/annotations/items/add-items", "method": "POST" },
      { "title": "Bulk Remove Items", "href": "/docs/api/annotations/items/bulk-remove-items", "method": "POST" },
      { "title": "Get Annotate Detail", "href": "/docs/api/annotations/items/get-annotate-detail", "method": "GET" },
      { "title": "Get Next Item", "href": "/docs/api/annotations/items/get-next-item", "method": "GET" },
      { "title": "Submit Annotations", "href": "/docs/api/annotations/items/submit-annotations", "method": "POST" },
      { "title": "Complete Item", "href": "/docs/api/annotations/items/complete-item", "method": "POST" },
      { "title": "Skip Item", "href": "/docs/api/annotations/items/skip-item", "method": "POST" },
      { "title": "Get Item Annotations", "href": "/docs/api/annotations/items/get-item-annotations", "method": "GET" },
      { "title": "Assign Items", "href": "/docs/api/annotations/items/assign-items", "method": "POST" },
      { "title": "Release Item", "href": "/docs/api/annotations/items/release-item", "method": "POST" },
      { "title": "Review Queue Item", "href": "/docs/api/annotations/items/review-item", "method": "POST" },
      {
        "title": "Bulk review queue items",
        "href": "/docs/api/annotations/items/bulk-review",
        "method": "POST"
      }
    ]
  },
  {
    "title": "Bulk Annotation",
    "items": [
      { "title": "Bulk Annotate Spans", "href": "/docs/api/annotations/bulk/bulk-annotate-spans", "method": "POST" }
    ]
  },
  {
    "title": "Public Observe API",
    "items": [
      {
        "title": "Public Observe API (/tracer/public/v1)",
        "href": "/docs/api/observe-public",
        "method": "GET"
      }
    ]
  },
  {
    "title": "Webhooks, Insights & Skills",
    "items": [
      {
        "title": "Webhooks, Connections & Skills API",
        "href": "/docs/api/webhooks",
        "method": "GET"
      }
    ]
  }
];
