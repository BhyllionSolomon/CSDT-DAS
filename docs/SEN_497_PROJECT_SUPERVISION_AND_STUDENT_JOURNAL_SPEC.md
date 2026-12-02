# SEN 497 Project Supervision and Student Learning Journal

## Status and release boundary

This is an implementation specification for an isolated feature branch. It must not be merged into `render-deployment` or deployed until the implementation, tests, migration review, and user approval are complete.

Existing project allocation and supervision features must remain intact. Reuse the existing `ProjectSupervision` assignment as the authoritative supervisor–student relationship; do not create a second allocation system.

## Academic dates and requirements

- Project supervision allocation began officially in November 2026.
- Tracking period: November 2026 through 31 August 2027.
- Student Chapters 1 and 2 presentation: 19 January 2027.
- Student online project-effort report submission deadline: 10 January 2027.
- Supervisor minimum: 135 verified supervision hours **for each assigned student's project**.
- A supervisor's aggregate minimum is 135 multiplied by the number of active assigned student projects. Hours are not shared across students and there is no maximum.
- Student study hours are recorded and evaluated separately. No student-hour minimum has been specified; do not invent one.

All dates should be stored as date/time values and displayed in the department's local time zone. The January dates refer to 2027.

## Student experience

Add a dedicated SEN 497 / My Project Work area linked to the student's existing project assignment.

### Study session timer

1. Student selects **Start Study Session**. The server records the start time; the student cannot backdate or edit the server timestamp.
2. Student selects the project-work category and enters a short intended task.
3. During the session, the student records timestamped learning jots: what they studied, what they understood, a problem encountered, an approach tried, a result, and the next step.
4. Student can pause and resume. A paused interval is not counted.
5. Student selects **End Session**. The server records the end time and calculates duration.
6. Add idle detection and a clear warning/confirmation before an unattended session is closed. Browser tab presence alone must never be treated as proof of study.
7. Prevent overlapping sessions. Keep server-side event timestamps and an immutable audit trail for start, pause, resume, end, edits, and submissions.
8. A student may correct the text of a jot, but edits must preserve the original text, editor, and timestamp history. Students must not be able to change recorded time totals.

Count only active, non-overlapping intervals. Do not infer hours from merely logging into CSDT-DAS.

### Jots and evidence

Each jot should capture:
- timestamp and session;
- topic/task and learning objective;
- student's explanation in their own words;
- method, code, calculation, design decision, experiment or source examined;
- result/output and what it means;
- difficulty or limitation;
- next action;
- optional supporting evidence (versioned file, source code, screenshot, data, citation, supervisor feedback).

Encourage concrete, project-specific explanations rather than generic statements such as "I studied Chapter One". Preserve versions of uploaded artefacts and submitted reports.

### Student report

Provide a report covering the official project period and a selected reporting cut-off. It should include:
- student name, matriculation number, programme, project title and supervisor;
- total active study hours and session count;
- day/week/month breakdown;
- chronological jots and edits;
- evidence and artefact links;
- work completed and outputs/results;
- references consulted, with bibliographic details/URLs/DOIs where available;
- a clear distinction between work claimed by the student and work verified by a supervisor;
- submission timestamp and immutable submitted version.

Students must submit the Chapters 1 and 2 project-effort report online by **10 January 2027**. The report is a record of effort and progress; it must not manufacture or inflate hours or claim that time alone proves quality.

## Supervisor experience

Add a supervisor dashboard based on existing assigned students.

For every assigned student project show:
- required supervision hours: 135;
- verified hours, pending hours, rejected hours and outstanding hours;
- completion percentage, capped at 100% for requirement status while still displaying actual hours above 135;
- dated supervision activities, duration, mode, purpose, feedback and next action;
- linked student jots, submitted reports and evidence;
- review decisions and reasons.

Supervisor time must be logged against one specific student project. For group supervision, record the actual duration and the students/projects genuinely covered; do not multiply one meeting's duration by the number of students. The department must define and approve the allocation rule for group sessions before they count towards each student's 135-hour total.

Only approved/verified supervisor entries count towards the 135-hour threshold. Retain submitted, pending, approved, rejected and amended states with audit history.

Supervisor total requirement = 135 × number of assigned student projects in the relevant cohort. Show both per-student and aggregate figures. Do not transfer excess hours from one student to another.

## AI-assisted review of student work

Provide an AI-assisted analysis step that the supervisor explicitly initiates after the student submits a report.

The analysis should evaluate and explain:
- specificity and technical substance of jots;
- alignment with the stated project problem, aim, objectives and methodology;
- progression and continuity across dates;
- whether later entries build on earlier work;
- evidence-to-claim consistency;
- technical correctness and plausibility of described outputs;
- quality and traceability of references;
- similarity/repetition within the student's own journal;
- generic, unsupported or suspiciously repetitive passages that merit human questioning.

The analysis must cite the relevant jot/report/evidence entries and produce actionable questions for an oral follow-up.

**Do not present AI-writing detection as proof of authorship or misconduct.** AI detectors are unreliable. Do not assign a definitive "human-written" or "AI-written" verdict, and do not automatically fail a student or block a form based only on an AI score. Label findings as indicators requiring supervisor review. Preserve the model/version, analysis date, input report version, findings and supervisor's final decision.

The supervisor must be able to record:
- accept;
- request clarification/revision;
- invite the student for an oral verification;
- reject with reasons;
- approve for presentation.

## Ready to Present Form

A student must not be able to print the official **Ready to Present Form** until the supervisor has reviewed the report and explicitly approved the student for the 19 January 2027 Chapters 1 and 2 presentation.

The printable form should include:
- institution/department heading;
- student full name and matriculation number;
- programme and level;
- project title;
- problem statement;
- aim;
- objectives;
- pages completed in the literature review;
- number of references and a reference list/appendix;
- student study hours and report submission date;
- supervisor name and approval date;
- presentation: Chapters 1 and 2, 19 January 2027;
- approval status and a unique verification/reference number.

The form should state that approval is a supervisor's academic decision, not an AI certification of originality.

## HOD / Project Coordinator monitoring

Provide a departmental dashboard with:
- supervisors and assigned student counts;
- each supervisor's aggregate target (135 × assigned students);
- per-student verified supervision hours and target attainment;
- supervisor activity logs and pending verification;
- students' study hours, submitted reports and evidence coverage;
- submission compliance for 10 January 2027;
- AI review status and supervisor decision;
- Ready to Present approvals;
- exception lists for missing logs, weak evidence, overdue submissions and insufficient supervision.

A supervisor below the 135-hour minimum on any assigned student project should be flagged as **Below minimum supervision requirement**. This is an evidence-based performance indicator for HOD review, not an automatic disciplinary verdict. Show the affected student, deficit, dates and audit evidence. Do not conceal students with low or zero logged hours in aggregate totals.

## Security, integrity and privacy

- Enforce role-based access: students see and submit only their own project records; supervisors see only assigned students; HOD/project coordinator access follows existing authorisation rules.
- Never trust studentId, supervisorId, duration, approval status or role supplied by the browser. Derive identity and assignments from authenticated server-side records.
- Use server timestamps for timer events; reject overlapping or impossible intervals; preserve audit history.
- Validate upload type, size and access; do not expose private evidence through public URLs.
- AI processing must use only the submitted project material necessary for review. Record that AI analysis is advisory.
- Keep the existing allocation, project-stage, meeting, presentation, and messaging workflows working.
- Add schema changes through reviewed database migrations; do not rely on destructive schema recreation or modify existing project allocations.
- Add tests for ownership, supervisor assignment boundaries, time calculation, pauses, overlaps, group-session handling, report submission locks, AI review audit, approval gating and printable form data.

## Acceptance criteria

1. A student can start, pause, resume and end a project study session; server timestamps determine duration.
2. Student jots are timestamped, versioned and linked to sessions and project evidence.
3. A student can submit a report by the 10 January 2027 deadline; late submission is visibly flagged rather than silently backdated.
4. A supervisor sees a separate 135-hour target for every assigned student.
5. Only verified supervision entries count towards each student's 135 hours.
6. Supervisor aggregate target equals 135 × assigned student projects, with no cross-student hour transfer.
7. The HOD can identify individual student projects below the supervisor-hour minimum and inspect the underlying records.
8. A supervisor can initiate an AI-assisted quality review, inspect cited findings, and record a human decision.
9. AI findings alone cannot automatically determine authorship, misconduct, failure or presentation eligibility.
10. Ready to Present Form printing is available only after supervisor approval and includes all required student/project particulars.
11. Existing CSDT-DAS project allocation and other production features remain unaffected.
12. Backend tests and frontend production build pass before any merge or deployment.
