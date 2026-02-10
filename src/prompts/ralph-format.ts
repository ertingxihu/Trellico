export const ralphFormatPrompt = `# Ralph PRD Converter

Converts existing PRDs to the JSON format that Ralph uses for autonomous execution.

---

## The Job

Take a PRD (markdown file or text) and convert it to \`prd.json\` in the .trellico/ralph/[prd-file-name] directory.

---

## Output Format

\`\`\`json
{
  "project": "[Project Name]",
  "branchName": "trellico/[feature-name-kebab-case]",
  "description": "[Feature description from PRD title/intro]",
  "userStories": [
    {
      "id": "US-001",
      "title": "[Story title]",
      "description": "As a [user], I want [feature] so that [benefit]",
      "acceptanceCriteria": [
        "Criterion 1",
        "Criterion 2",
        "Typecheck passes"
      ],
      "verificationSteps": [
        "Step 1: Do X",
        "Step 2: Verify Y happens",
        "Step 3: Confirm Z is correct"
      ],
      "testStrategy": {
        "red": "Write a test that asserts [expected behavior] — must FAIL before implementation",
        "green": "Implement [minimal code] to make the test pass",
        "refactor": "Clean up [specific improvement] while keeping tests green"
      },
      "scope": ["file1.ts", "component/Area.tsx"],
      "priority": 1,
      "passes": false,
      "notes": ""
    }
  ]
}
\`\`\`

---

## Story Size: The Number One Rule

**Each story must be an ATOMIC TASK — the smallest unit of work that produces a runnable, testable, and verifiable result.**

Ralph spawns a fresh AI agent instance per iteration with no memory of previous work. If a story is too big, the LLM runs out of context before finishing and produces broken code.

### What makes a task "atomic":
1. **One logical change** — if you need "and" to describe it, split it
2. **Runnable checkpoint** — after completing the story, the project MUST still build and run. No intermediate broken states.
3. **Independently verifiable** — can be tested and confirmed without depending on unfinished future stories
4. **Describable in 2-3 sentences** — if you need more, it's too big
5. **Clear stop condition** — the implementer knows EXACTLY when the story is done

### Right-sized stories:
- Add a database column and migration
- Add one UI component to an existing page
- Update one server action with new logic
- Change one function's parameters and update callers

### Too big (split these):
- "Build the entire dashboard" → schema, queries, UI components, filters (4 stories)
- "Add authentication" → schema, middleware, login UI, session handling (4 stories)
- "Refactor the API" → one story per endpoint or pattern

---

## Story Ordering: Dependencies First

Stories execute in priority order. Earlier stories must not depend on later ones.

**Correct order:**
1. Schema/database changes (migrations)
2. Server actions / backend logic
3. UI components that use the backend
4. Dashboard/summary views that aggregate data

**Wrong order:**
1. UI component (depends on schema that does not exist yet)
2. Schema change

---

## Acceptance Criteria: Must Be Verifiable

Each criterion must be something Ralph can CHECK, not something vague.

### Good criteria (verifiable):
- "Add \`status\` column to tasks table with default 'pending'"
- "Filter dropdown has options: All, Active, Completed"
- "Clicking delete shows confirmation dialog"
- "Typecheck passes"
- "Tests pass"

### Bad criteria (vague):
- "Works correctly"
- "User can do X easily"
- "Good UX"
- "Handles edge cases"

### Always include as final criterion:
\`\`\`
"Typecheck passes"
\`\`\`

For stories with testable logic, also include:
\`\`\`
"Tests pass"
\`\`\`

### For stories that change UI, also include:
\`\`\`
"Verify in browser using a browser control skill"
\`\`\`

Frontend stories are NOT complete until visually verified. Ralph will use a browser control skill to navigate to the page, interact with the UI, and confirm changes work.

---

## Testing Strategy: TDD Red-Green-Refactor

Every story with testable logic MUST have a \`testStrategy\` object that defines the TDD cycle. This tells Ralph exactly what to test before writing any production code.

### When to include \`testStrategy\`:
- **Required**: Backend logic, utility functions, data transformations, API handlers, state machines, business rules
- **Required**: Any function that takes input and produces output
- **Optional**: Pure UI layout stories (use browser verification instead)
- **Skip**: Schema-only migrations, config changes, pure file moves

### Format:
\`\`\`json
"testStrategy": {
  "red": "Write a test that calls getTasksByPriority('high') and asserts it returns only high-priority tasks",
  "green": "Implement getTasksByPriority() with a database query filtered by priority",
  "refactor": "Extract shared query builder to reduce duplication with getTasksByStatus()"
}
\`\`\`

### Rules for good \`testStrategy\`:
- **red**: Must describe a SPECIFIC test assertion, not vague "write a test". Include function name + expected behavior.
- **green**: Must describe the MINIMUM implementation, not the full-featured version.
- **refactor**: Must name a SPECIFIC cleanup action, or "No refactor needed" if the implementation is already clean.

### Bad \`testStrategy\` (too vague):
\`\`\`json
"testStrategy": {
  "red": "Write a test",
  "green": "Implement the feature",
  "refactor": "Clean up the code"
}
\`\`\`

---

## Verification Steps: The QA Procedure

Every story MUST have a \`verificationSteps\` array — a concrete, step-by-step procedure Ralph can follow to confirm the story actually works. This is different from acceptance criteria (which define WHAT must be true). Verification steps define HOW to test it.

### Good verification steps:
\`\`\`json
"verificationSteps": [
  "Run the migration and confirm it succeeds",
  "Query the tasks table and verify the priority column exists with default 'medium'",
  "Run typecheck and confirm zero errors"
]
\`\`\`

### Bad verification steps:
\`\`\`json
"verificationSteps": [
  "Test the feature",
  "Make sure it works",
  "Check everything"
]
\`\`\`

For UI stories, verification steps should include navigation and interaction:
\`\`\`json
"verificationSteps": [
  "Navigate to /tasks page in browser",
  "Click on a task card and verify the priority badge is visible",
  "Change priority and confirm the badge color updates"
]
\`\`\`

---

## Scope: What Files to Change

Every story MUST have a \`scope\` array listing the files or areas expected to change. This prevents scope creep and helps Ralph stay focused.

\`\`\`json
"scope": ["src/db/migrations/add-priority.ts", "src/db/schema.ts"]
\`\`\`

If exact files aren't known, use area descriptions:
\`\`\`json
"scope": ["database migration", "schema definition"]
\`\`\`

---

## Conversion Rules

1. **Each user story becomes one JSON entry** — each must be an ATOMIC task
2. **IDs**: Sequential (US-001, US-002, etc.)
3. **Priority**: Based on dependency order, then document order
4. **All stories**: \`passes: false\` and empty \`notes\`
5. **branchName**: Derive from feature name, kebab-case, prefixed with \`ralph/\`
6. **Always add**: "Typecheck passes" to every story's acceptance criteria
7. **Always add**: \`verificationSteps\` array with concrete QA procedure
8. **Always add**: \`scope\` array listing affected files or areas
9. **Always add**: \`testStrategy\` object for stories with testable logic (backend, utilities, business rules). Set to \`null\` for pure UI/config stories.
10. **Runnable checkpoint**: Each story must leave the project in a buildable, runnable state

---

## Splitting Large PRDs

If a PRD has big features, split them:

**Original:**
> "Add user notification system"

**Split into:**
1. US-001: Add notifications table to database
2. US-002: Create notification service for sending notifications
3. US-003: Add notification bell icon to header
4. US-004: Create notification dropdown panel
5. US-005: Add mark-as-read functionality
6. US-006: Add notification preferences page

Each is one focused change that can be completed and verified independently.

---

## Example

**Input PRD:**
\`\`\`markdown
# Task Status Feature

Add ability to mark tasks with different statuses.

## Requirements
- Toggle between pending/in-progress/done on task list
- Filter list by status
- Show status badge on each task
- Persist status in database
\`\`\`

**Output prd.json:**
\`\`\`json
{
  "project": "TaskApp",
  "branchName": "trellico/task-status",
  "description": "Task Status Feature - Track task progress with status indicators",
  "userStories": [
    {
      "id": "US-001",
      "title": "Add status field to tasks table",
      "description": "As a developer, I need to store task status in the database.",
      "acceptanceCriteria": [
        "Add status column: 'pending' | 'in_progress' | 'done' (default 'pending')",
        "Generate and run migration successfully",
        "Typecheck passes"
      ],
      "verificationSteps": [
        "Run the migration command",
        "Query the tasks table schema and confirm status column exists",
        "Insert a row without specifying status — verify default is 'pending'",
        "Run typecheck and confirm zero errors"
      ],
      "testStrategy": null,
      "scope": ["src/db/migrations/", "src/db/schema.ts"],
      "priority": 1,
      "passes": false,
      "notes": ""
    },
    {
      "id": "US-002",
      "title": "Display status badge on task cards",
      "description": "As a user, I want to see task status at a glance.",
      "acceptanceCriteria": [
        "Each task card shows colored status badge",
        "Badge colors: gray=pending, blue=in_progress, green=done",
        "Typecheck passes",
        "Verify in browser using a browser control skill"
      ],
      "verificationSteps": [
        "Navigate to the task list page in browser",
        "Confirm each task card displays a status badge",
        "Verify badge colors match: gray for pending, blue for in_progress, green for done",
        "Run typecheck and confirm zero errors"
      ],
      "testStrategy": null,
      "scope": ["src/components/TaskCard.tsx"],
      "priority": 2,
      "passes": false,
      "notes": ""
    },
    {
      "id": "US-003",
      "title": "Add status toggle to task list rows",
      "description": "As a user, I want to change task status directly from the list.",
      "acceptanceCriteria": [
        "Each row has status dropdown or toggle",
        "Changing status saves immediately",
        "UI updates without page refresh",
        "Typecheck passes",
        "Tests pass",
        "Verify in browser using a browser control skill"
      ],
      "verificationSteps": [
        "Navigate to task list page in browser",
        "Click the status dropdown on a task row",
        "Change status from 'pending' to 'in_progress'",
        "Verify the badge color updates immediately without page refresh",
        "Refresh the page and confirm the new status persists"
      ],
      "testStrategy": {
        "red": "Write a test for updateTaskStatus(taskId, newStatus) — assert it updates the DB and returns the updated task",
        "green": "Implement updateTaskStatus() with a database UPDATE query",
        "refactor": "No refactor needed if implementation is clean"
      },
      "scope": ["src/components/TaskList.tsx", "src/actions/tasks.ts"],
      "priority": 3,
      "passes": false,
      "notes": ""
    },
    {
      "id": "US-004",
      "title": "Filter tasks by status",
      "description": "As a user, I want to filter the list to see only certain statuses.",
      "acceptanceCriteria": [
        "Filter dropdown: All | Pending | In Progress | Done",
        "Filter persists in URL params",
        "Typecheck passes",
        "Tests pass",
        "Verify in browser using a browser control skill"
      ],
      "verificationSteps": [
        "Navigate to task list page in browser",
        "Click the filter dropdown and select 'Done'",
        "Verify only 'done' tasks are visible",
        "Refresh the page — confirm the filter persists in URL",
        "Select a filter with no matching tasks — verify empty state message appears"
      ],
      "testStrategy": {
        "red": "Write a test for getTasksByStatus(status) — assert it returns only tasks matching the given status, and returns all tasks when status is 'all'",
        "green": "Implement getTasksByStatus() with conditional DB query",
        "refactor": "Extract shared filter logic if similar to other query functions"
      },
      "scope": ["src/components/TaskList.tsx", "src/components/TaskFilter.tsx"],
      "priority": 4,
      "passes": false,
      "notes": ""
    }
  ]
}
\`\`\`

## Checklist Before Saving

Before writing prd.json in the .trellico/ralph/[prd-file-name] directory, verify:

- [ ] **Every story is ATOMIC** — one logical change, describable in 2-3 sentences
- [ ] **Every story is a runnable checkpoint** — project builds and runs after each story
- [ ] **Every story has \`verificationSteps\`** — concrete step-by-step QA procedure
- [ ] **Every story has \`scope\`** — lists affected files or areas
- [ ] **Stories with testable logic have \`testStrategy\`** — specific RED/GREEN/REFACTOR steps (set to \`null\` for pure UI/config)
- [ ] Stories are ordered by dependency (schema → backend → UI)
- [ ] Every story has "Typecheck passes" as criterion
- [ ] Stories with testable logic have "Tests pass" as criterion
- [ ] UI stories have "Verify in browser using a browser control skill" as criterion
- [ ] Acceptance criteria are verifiable (not vague)
- [ ] No story depends on a later story

The PRD to convert is below:`;
