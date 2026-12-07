# Spec Delta

## ADDED Requirements

### Requirement: Answers about the visitor are never stored in the shared cache
An answer SHALL NOT be written to the runtime cache when the question or the answer carries details about the visitor or their organisation: a name, employer, team, job opening, project, contact details, or anything they said about their own situation. A question containing an email address, a phone number or a link SHALL be skipped without a model call. Any other answer SHALL be stored only after a model check says it carries no such details. The check SHALL fail closed: with no model key, no remaining budget, a timeout, an error or an unclear reply, the answer SHALL NOT be stored. The check SHALL run after the response, and SHALL have its own daily budget, separate from visitor questions, upgrades and semantic checks. A background upgrade SHALL apply the same check to the new answer before replacing an entry.

#### Scenario: Two recruiters ask basically the same question
- **WHEN** a recruiter introduces themselves and their company and asks whether Chiranjeev is a fit, and a second recruiter from another company later asks basically the same question
- **THEN** the first recruiter's answer is not stored, and the second recruiter never receives the first one's name, company or contact details

#### Scenario: Contact details in the question
- **WHEN** a first question contains an email address, a phone number or a link
- **THEN** its answer is not stored, and no model call is made to decide

#### Scenario: An answer that addresses the asker
- **WHEN** a neutral question's answer addresses the visitor or their organisation (for example "the role on your team at Stripe")
- **THEN** the answer is not stored

#### Scenario: Neutral first-person question
- **WHEN** a question is only about Chiranjeev or his work, even phrased in the first person ("I'm curious what stack InvoiceChaser used")
- **THEN** its answer is checked once and stored as before

#### Scenario: The check cannot decide
- **WHEN** the check times out, fails, returns an unclear reply, or its daily budget is used up
- **THEN** the answer is not stored, and the skip is logged with its reason and the question's hash only
