# Final Year Project Supervision and Student Learning Journal

## Release boundary
This specification is for the isolated `feature/final-year-project-supervision` branch. Do not merge into `render-deployment` or deploy until implementation, tests, migration review and explicit user approval are complete.

Use the existing `ProjectSupervision` assignment as the authoritative supervisor–student relationship. Do not create a parallel allocation system. Preserve existing allocations, meeting history, project stages, presentations and feedback.

## Academic dates and supervision requirement
- Official project supervision allocation began in November 2026.
- Tracking period: November 2026 through 31 August 2027.
- Chapters 1 and 2 presentation: 19 January 2027.
- Student online project-effort report deadline: 10 January 2027.
- Minimum supervisor effort: 135 verified supervision hours for EACH assigned student project.
- Aggregate supervisor target = 135 × number of assigned student projects. Hours cannot be transferred between students; there is no maximum.
- Student study hours are recorded separately. No minimum student study-hour threshold has been set; do not invent one.

Store timestamps consistently and display in the department's local time zone.

## Student project workspace
Provide a clearly labelled **Final Year Project** area linked to the student's existing project allocation. It should include:
- My Project: project title, supervisor, project details and approved allocation.
- Supervision Meetings: dated meeting records, attendance, supervisor feedback and next steps.
- Project Journal: timestamped learning notes and progress.
- Project Documents: private project-related uploads and version history.
- Project Progress: milestones, presentation requirements and report status.

### Study-session timer
1. Student starts a session; server records start time.
2. Student selects a project-work category and states the intended task.
3. Student adds timestamped jots: what was studied or built, what was learned, method used, result/output, difficulty and next step.
4. Student can pause and resume. Paused time is excluded.
5. Student ends the session; server calculates active duration.
6. Add idle warning/confirmation. A browser tab being open is not proof of work.
7. Prevent overlapping sessions and preserve an audit trail for start, pause, resume, end, edits and submissions.
8. Students may correct jot text, but preserve original text, editor and timestamps. Students cannot alter recorded time totals.

Count only active, non-overlapping intervals. Do not infer study hours from login time.

### Journal entries and evidence
Each entry should link to a session and capture date/time, task/topic, learning objective, student's own explanation, method/code/calculation/design/experiment/source examined, result and interpretation, difficulties, next action, and optional evidence. Evidence may include code, screenshots, data, documents, citations and supervisor feedback. Keep file versions and restrict access.

### Student project-effort report
The report should include student identity, programme, project title and supervisor; active study hours and session count; date/week/month breakdown; chronological jots and edit history; evidence; outputs; references; submission timestamp; and a distinction between student-claimed work and supervisor-verified work.

Students submit the Chapters 1 and 2 effort report online by **10 January 2027**. Late submissions must be flagged, not backdated. Time alone does not prove quality.

## Supervisor workspace and 135-hour target
For each assigned student, show target 135 hours, verified/pending/rejected hours, outstanding deficit, completion percentage, dated supervision activities, mode, duration, purpose, feedback, next action, student jots, submitted reports, evidence and review decisions.

Log each supervisor activity against the specific student project. Group supervision must record actual duration and the students/projects genuinely covered; do not multiply the duration by student count. Do not count group hours towards each student's 135-hour target until the department has approved an explicit allocation rule.

Only approved/verified supervisor entries count towards the 135-hour target. Preserve pending, approved, rejected and amended states with audit history. Show actual hours even above target. Never transfer excess hours between students.

## AI-assisted academic review
A supervisor may initiate AI-assisted review of a submitted report. Assess specificity, technical substance, alignment with the problem/aim/objectives/methodology, progression, evidence-to-claim consistency, technical plausibility, reference quality, repetition and unsupported/generic passages. Findings should cite relevant entries and suggest oral-verification questions.

AI analysis is advisory. Do not claim it proves authorship or misconduct, do not give definitive human-written/AI-written verdicts, and do not automatically fail a student or block presentation based only on an AI score. Store model/version, analysis date, input report version, findings and supervisor's decision.

Supervisor decisions: accept, request clarification/revision, invite oral verification, reject with reasons, or approve for presentation.

## Ready to Present Form
Printing is enabled only after the supervisor explicitly approves the student for the 19 January 2027 Chapters 1 and 2 presentation. Include institution/department, student name and matric number, programme/level, project title, problem statement, aim, objectives, literature-review pages, reference count/list, student study hours, report submission date, supervisor name and approval date, presentation details, approval status and unique verification number.

State that approval is an academic decision by the supervisor, not AI certification of originality.

## HOD / Project Coordinator monitoring
Show supervisors and assigned student counts; aggregate target (135 × assigned projects); individual project verified hours and deficits; pending verification; student study hours and report/evidence status; deadline compliance; AI review and supervisor decision; Ready to Present approvals; and exceptions for missing logs, weak evidence, overdue submissions or insufficient supervision.

Flag an individual project below 135 verified supervisor hours as **Below minimum supervision requirement** for HOD review. It is an evidence-based performance indicator, not an automatic disciplinary verdict. Show the affected student, deficit, dates and supporting audit evidence. Do not hide zero-hour students in aggregate statistics.

## Security, integrity and privacy
- Students can access only their own project records.
- Supervisors can access only their assigned students.
- HOD/project coordinator permissions must follow existing authorisation rules.
- Derive student, supervisor, role, assignment and approval state from authenticated server-side records; never trust browser-supplied IDs, durations or approval flags.
- Use server timestamps; reject overlapping/impossible intervals; preserve audit history.
- Validate upload content/type/size and store evidence privately, not at public URLs.
- Process only necessary submitted project material for AI review; label results advisory.
- Use reviewed database migrations; no destructive schema recreation.
- Test ownership, assignment boundaries, timer arithmetic, pauses, overlaps, group-session policy, report locks, AI audit, approval gating and printable form data.

## Acceptance criteria
1. Students can start, pause, resume and end sessions; server timestamps determine duration.
2. Jots are timestamped, versioned and linked to sessions/evidence.
3. Reports can be submitted by 10 January 2027; late submissions are visibly flagged.
4. Every assigned student project has its own 135-hour supervisor target.
5. Only verified supervision entries count.
6. Aggregate target is 135 × assigned projects; no cross-student transfer.
7. HOD can inspect each below-target project and its evidence.
8. AI review is advisory, traceable and followed by a human decision.
9. AI findings cannot automatically determine authorship, misconduct, failure or presentation eligibility.
10. Ready to Present Form requires supervisor approval.
11. Existing allocations, meetings, stages, presentations and production features remain intact.
12. Backend tests and frontend production build pass before merge or deployment.
