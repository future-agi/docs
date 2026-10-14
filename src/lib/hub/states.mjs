/**
 * The states a submission moves through (SPEC §3.1), in that order, with what the submitter is told in
 * each. /hub/submit lists every one under "What happens next".
 */
export const SUBMISSION_STATES = Object.freeze([
  { state: 'received', label: 'Received', meaning: 'Your upload is stored. Automated checks start in a moment.' },
  { state: 'checking', label: 'Checks running', meaning: 'The automated checks below run on your upload.' },
  { state: 'checks_failed', label: 'Checks failed', meaning: 'Each finding with its file and how to fix it. Fix them and publish again.' },
  { state: 'check_error', label: 'Checks could not run', meaning: 'We could not run the checks after three tries. A maintainer has been told and will run them again; you do not need to upload again.' },
  { state: 'in_review', label: 'In review', meaning: 'The checks passed. A Future AGI maintainer reviews it next.' },
  { state: 'changes_requested', label: 'Changes requested', meaning: "The maintainer's reason, and any notes next to the files they refer to. Answer with a new upload." },
  { state: 'rejected', label: 'Rejected', meaning: "The maintainer's reason. It is not listed." },
  { state: 'approved', label: 'Approved', meaning: 'Published as publisher/name@version, with the disclosure the maintainer confirmed.' },
  { state: 'withdrawn', label: 'Withdrawn', meaning: 'You took it back before a decision.' },
  { state: 'superseded', label: 'Replaced', meaning: 'Replaced by your newer upload of the same name and version, which goes on in its place.' }
]);
