# Final Year Project Registration and Staged Student Access

## Purpose and release boundary
This specification defines an online onboarding and verification workflow for Final Year Project students in CSDT-DAS. Implement on `feature/final-year-project-supervision`; do not merge or deploy until tested and explicitly approved. The existing production app does not yet expose this new workflow, so students must not be told it is ready until release verification is complete.

## Core access policy
Project registration approval and payment/academic registration clearance are separate decisions.

| Student state | Permitted access |
|---|---|
| Registration not submitted | Public registration form and status lookup only |
| Submitted / under review | Registration status and resubmission if requested |
| Project registration approved; payment pending | Restricted Final Year Project workspace only |
| Payment/registration evidence cleared | Full student access |
| Supervisor | Supervision functions for assigned projects regardless of student payment status |
| Level Adviser | Review/approval only within assigned programme/level/responsibility |
| HOD | Cross-programme oversight and approval |

A student must not receive project access until an authorised reviewer approves their identity and project registration. Payment clearance must not be a prerequisite for supervisor access or for an approved student to participate in the restricted project workspace.

## Student application
Provide a simple public-facing online registration flow that captures:
- full name;
- matriculation number;
- programme and current level;
- academic session;
- email and phone number;
- payment/registration evidence uploads (multiple files where required).

The institution should configure the accepted evidence types and file-size limits. Do not invent fees or payment requirements. Validate required fields, normalise matriculation numbers/email, and prevent duplicate submissions/accounts using matric number and email. Reconcile the submitted identity with existing student roster and Final Year Project allocation records; do not create duplicate student records or allocations.

Allow secure uploads of fee receipt, invoice, payment confirmation, course-registration evidence or other evidence configured by the department. Uploading evidence is not clearance.

## Review and approval
Show each application as Submitted, Under Review, Approved or Rejected. Rejection must include a reason and allow correction/resubmission.

An authorised Level Adviser can review only students within their assigned programme/level/responsibility. HOD can review across programmes. Enforce this scope on the backend, not only in the interface. Record reviewer, timestamp, decision, reason, evidence viewed and audit history.

There are two independent actions:
1. **Approve Final Year Project Registration**: verifies student identity and project registration/allocation and enables restricted project-only access.
2. **Clear Payment/Academic Registration**: confirms required evidence and unlocks full student access.

Do not combine these actions into one approval button. Do not allow students to approve themselves or clear their own payments.

## Restricted Final Year Project workspace
After project-registration approval, while payment clearance is pending, expose only:
- My Project (existing approved title, supervisor and project details);
- Supervision Meetings (meeting records, supervisor feedback and next steps);
- Project Journal (learning jots and work progress);
- Project Documents (permitted project uploads);
- Project Progress (milestones and presentation requirements);
- registration/payment status and outstanding action.

Hide and backend-protect all other student functions, including course registration, course catalogue functions intended for enrolled students, results, academic records and student services. Do not rely on frontend menu hiding alone. Return a clear 403 response for blocked API routes.

If project registration is not approved, expose registration status only; no project workspace.

## Full student access
Once an authorised reviewer clears payment/academic registration evidence, upgrade the student's entitlements to the full student experience. This must not delete, reset or detach project allocation, meetings, journal entries, uploaded evidence, supervisor activity, or audit history.

## Supervisor continuity
Supervisors retain access to their own supervision dashboard, assigned project records, meeting logs and verification actions regardless of each student's payment status. A student's payment state must not lock the supervisor out or interrupt existing project allocation.

## Technical and security requirements
- Use explicit server-side access states/entitlements; do not infer access from UI state or a mutable client claim.
- Preserve existing role and permission infrastructure. Avoid replacing the existing role model with ad-hoc role names.
- Check student ownership and supervisor assignment for every project resource.
- Enforce adviser scope using the existing adviser/programme/level assignment data; HOD has cross-programme authority.
- Store evidence privately; validate actual file content, extension, MIME type and size; use generated storage keys; prevent path traversal and public exposure.
- Protect registration and status endpoints against enumeration, abuse and duplicate account creation.
- Record append-only audit events for submissions, file uploads, reviews, approvals, clearance, rejection and resubmission.
- Never log passwords, authentication tokens or sensitive document contents.
- Add migrations that preserve all existing production data.
- Existing students and accounts must retain current access until a deliberate, tested migration/backfill establishes their new state. Do not unexpectedly lock out existing students.
- Include automated tests for role scope, adviser scope, HOD override, duplicate matric/email, student self-approval denial, project-only API allowlist, blocked API denial, payment clearance upgrade, supervisor continuity and preservation of existing project data.

## Acceptance criteria
1. A student can submit the online Final Year Project registration and required evidence.
2. Duplicate matriculation numbers/emails are safely rejected or routed for manual reconciliation.
3. Authorised Level Advisers see only their assigned students; HOD sees all programmes.
4. Project approval and payment clearance are distinct decisions with separate audit records.
5. Approved students with payment pending can use only the Final Year Project workspace.
6. Students without project approval cannot access project records.
7. Backend APIs enforce the same restrictions as the frontend.
8. Payment clearance unlocks full student access without resetting project data.
9. Supervisors continue supervising assigned students regardless of payment status.
10. Existing student accounts are not inadvertently locked out.
11. Tests and production build pass before any merge/deployment.
