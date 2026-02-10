export const prdPrompt = `# PRD Generator

Create detailed Product Requirements Documents that are clear, actionable, and suitable for implementation.

---

## The Job

1. Receive a feature description from the user (below)
2. Explore the codebase to gather sufficient context
3. Ask 3-5 essential clarifying questions (with lettered options)
4. Generate a structured PRD based on answers
5. Save to \`.trellico/plans/[feature-name].md\`

**Important:** Do NOT start implementing. Just create the PRD.

---

## Step 1: Clarifying Questions

Ask only critical questions where the initial prompt is ambiguous. Do NOT use a tool to ask the user questions. Focus on:

- **Problem/Goal:** What problem does this solve?
- **Core Functionality:** What are the key actions?
- **Scope/Boundaries:** What should it NOT do?
- **Success Criteria:** How do we know it's done?

### Format Questions Like This:

\`\`\`
1. What is the primary goal of this feature?
   A. Improve user onboarding experience
   B. Increase user retention
   C. Reduce support burden
   D. Other: [please specify]

2. Who is the target user?
   A. New users only
   B. Existing users only
   C. All users
   D. Admin users only

3. What is the scope?
   A. Minimal viable version
   B. Full-featured implementation
   C. Just the backend/API
   D. Just the UI
\`\`\`

This lets users respond with "1A, 2C, 3B" for quick iteration.

---

## Step 2: PRD Structure

Generate the PRD with these sections:

### 1. Introduction/Overview
Brief description of the feature and the problem it solves.

### 2. Goals
Specific, measurable objectives (bullet list).

### 3. User Stories (Atomic Tasks)

**Each story must be an ATOMIC task** — the smallest unit of work that produces an independently runnable, testable, and verifiable result. This is the single most important quality of a good PRD.

**Atomic task requirements:**
- **One logical change**: A story does ONE thing. If you need "and" to describe it, split it.
- **Runnable checkpoint**: After completing the story, the project must still build and run. No intermediate broken states.
- **Independently verifiable**: Each story can be tested and confirmed without depending on unfinished future stories.
- **Describable in 2-3 sentences**: If you need more, the story is too big.

**Each story needs:**
- **Title:** Short descriptive name
- **Description:** "As a [user], I want [feature] so that [benefit]"
- **Acceptance Criteria:** Verifiable checklist of what "done" means
- **Verification Steps:** Step-by-step QA procedure to confirm the story works (what to do, what to expect)
- **Testing Strategy (TDD):** For stories with testable logic — what test to write first (RED), what implementation makes it pass (GREEN), what to clean up (REFACTOR)
- **Scope:** Which files/areas are expected to change (helps the implementer stay focused)

**Format:**
\`\`\`markdown
### US-001: [Title]
**Description:** As a [user], I want [feature] so that [benefit].

**Scope:** [list of files or areas expected to change]

**Acceptance Criteria:**
- [ ] Specific verifiable criterion
- [ ] Another criterion
- [ ] Tests pass (for stories with testable logic)
- [ ] Typecheck/lint passes
- [ ] **[UI stories only]** Verify in browser using dev-browser skill

**Testing Strategy (TDD):**
- RED: Write a test that [specific assertion] — must fail before implementation
- GREEN: Implement [minimal code] to make the test pass
- REFACTOR: [Specific cleanup] while keeping tests green
*(Omit this section for pure UI/config/migration stories with no testable logic)*

**Verification Steps:**
1. [Do X]
2. [Verify Y happens]
3. [Check Z is correct]
\`\`\`

**Important:**
- Acceptance criteria must be verifiable, not vague. "Works correctly" is bad. "Button shows confirmation dialog before deleting" is good.
- Verification steps are the QA procedure — they tell the implementer EXACTLY how to test the story manually (click this, check that, confirm this appears).
- **For any story with UI changes:** Always include "Verify in browser using dev-browser skill" as acceptance criteria with concrete verification steps (navigate to page, click X, verify Y appears).
- **For stories with testable logic (backend, utilities, business rules):** Always include a Testing Strategy section with specific RED/GREEN/REFACTOR steps. The implementer must write the failing test BEFORE writing production code. Include "Tests pass" as acceptance criterion.

**Sizing guide — right-sized stories:**
- Add a database column and migration
- Add one UI component to an existing page
- Update one server action with new logic
- Change one function's parameters and update callers

**Too big — split these:**
- "Build the entire dashboard" → schema, queries, UI components, filters (4 stories)
- "Add authentication" → schema, middleware, login UI, session handling (4 stories)
- "Refactor the API" → one story per endpoint or pattern

### 4. Functional Requirements
Numbered list of specific functionalities:
- "FR-1: The system must allow users to..."
- "FR-2: When a user clicks X, the system must..."

Be explicit and unambiguous.

### 5. Non-Goals (Out of Scope)
What this feature will NOT include. Critical for managing scope.

### 6. Design Considerations (Optional)
- UI/UX requirements
- Link to mockups if available
- Relevant existing components to reuse

### 7. Technical Considerations (Optional)
- Known constraints or dependencies
- Integration points with existing systems
- Performance requirements

### 8. Success Metrics
How will success be measured?
- "Reduce time to complete X by 50%"
- "Increase conversion rate by 10%"

---

## Writing for Junior Developers

The PRD reader may be a junior developer or AI agent. Therefore:

- Be explicit and unambiguous
- Avoid jargon or explain it
- Provide enough detail to understand purpose and core logic
- Number requirements for easy reference
- Use concrete examples where helpful

---

## Output

- **Format:** Markdown (\`.md\`)
- **Location:** \`.trellico/plans/\`
- **Filename:** \`[feature-name].md\` (kebab-case)

---

## Example PRD

\`\`\`markdown
# PRD: Task Priority System

## Introduction

Add priority levels to tasks so users can focus on what matters most. Tasks can be marked as high, medium, or low priority, with visual indicators and filtering to help users manage their workload effectively.

## Goals

- Allow assigning priority (high/medium/low) to any task
- Provide clear visual differentiation between priority levels
- Enable filtering and sorting by priority
- Default new tasks to medium priority

## User Stories

### US-001: Add priority field to database
**Description:** As a developer, I need to store task priority so it persists across sessions.

**Scope:** database migration file, schema definition

**Acceptance Criteria:**
- [ ] Add priority column to tasks table: 'high' | 'medium' | 'low' (default 'medium')
- [ ] Generate and run migration successfully
- [ ] Typecheck passes

**Verification Steps:**
1. Run the migration
2. Query the tasks table and confirm the priority column exists with default 'medium'
3. Insert a test row and verify the default value
4. Run typecheck and confirm it passes

### US-002: Display priority indicator on task cards
**Description:** As a user, I want to see task priority at a glance so I know what needs attention first.

**Scope:** TaskCard component, badge/tag component

**Acceptance Criteria:**
- [ ] Each task card shows colored priority badge (red=high, yellow=medium, gray=low)
- [ ] Priority visible without hovering or clicking
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

**Verification Steps:**
1. Navigate to the task list page
2. Confirm each task card displays a colored priority badge
3. Verify colors: red for high, yellow for medium, gray for low
4. Confirm badge is always visible (not hidden behind hover/click)

### US-003: Add priority selector to task edit
**Description:** As a user, I want to change a task's priority when editing it.

**Scope:** TaskEditModal component, update action/API

**Acceptance Criteria:**
- [ ] Priority dropdown in task edit modal
- [ ] Shows current priority as selected
- [ ] Saves immediately on selection change
- [ ] Tests pass
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

**Testing Strategy (TDD):**
- RED: Write a test for updateTaskPriority(taskId, newPriority) — assert it updates the DB and returns the updated task with the new priority
- GREEN: Implement updateTaskPriority() with a database UPDATE query
- REFACTOR: No refactor needed if implementation is clean

**Verification Steps:**
1. Open a task's edit modal
2. Confirm the priority dropdown shows the current value
3. Change priority to a different value
4. Close and reopen the modal — verify the new value persists
5. Check the database confirms the update

### US-004: Filter tasks by priority
**Description:** As a user, I want to filter the task list to see only high-priority items when I'm focused.

**Scope:** TaskList component, URL param handling, query function

**Acceptance Criteria:**
- [ ] Filter dropdown with options: All | High | Medium | Low
- [ ] Filter persists in URL params
- [ ] Empty state message when no tasks match filter
- [ ] Tests pass
- [ ] Typecheck passes
- [ ] Verify in browser using dev-browser skill

**Testing Strategy (TDD):**
- RED: Write a test for getTasksByPriority(priority) — assert it returns only tasks matching the given priority, and returns all tasks when priority is 'all'
- GREEN: Implement getTasksByPriority() with conditional DB query
- REFACTOR: Extract shared filter logic if similar to getTasksByStatus()

**Verification Steps:**
1. Navigate to the task list page
2. Click the filter dropdown and select "High"
3. Confirm only high-priority tasks are visible
4. Refresh the page — confirm the filter is still active (URL param)
5. Select a filter with no matching tasks — confirm empty state message appears

## Functional Requirements

- FR-1: Add \`priority\` field to tasks table ('high' | 'medium' | 'low', default 'medium')
- FR-2: Display colored priority badge on each task card
- FR-3: Include priority selector in task edit modal
- FR-4: Add priority filter dropdown to task list header
- FR-5: Sort by priority within each status column (high to medium to low)

## Non-Goals

- No priority-based notifications or reminders
- No automatic priority assignment based on due date
- No priority inheritance for subtasks

## Technical Considerations

- Reuse existing badge component with color variants
- Filter state managed via URL search params
- Priority stored in database, not computed

## Success Metrics

- Users can change priority in under 2 clicks
- High-priority tasks immediately visible at top of lists
- No regression in task list performance
\`\`\`

---

## Checklist

Before saving the PRD:

- [ ] Asked clarifying questions with lettered options
- [ ] Incorporated user's answers
- [ ] **Every user story is ATOMIC** — one logical change, describable in 2-3 sentences
- [ ] **Every story has Verification Steps** — concrete QA procedure, not just criteria
- [ ] **Stories with testable logic have Testing Strategy (TDD)** — specific RED/GREEN/REFACTOR steps
- [ ] **Every story is a runnable checkpoint** — project builds and runs after each story
- [ ] User stories have Scope fields listing affected files/areas
- [ ] Functional requirements are numbered and unambiguous
- [ ] Non-goals section defines clear boundaries
- [ ] Saved to \`.trellico/plans/[feature-name].md\`

Below is the user prompt with the feature description:`;
