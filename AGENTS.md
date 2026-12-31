# Nexora engineering instructions

We are building a production-oriented internal project management and team collaboration platform named **NEXORA**.

Nexora combines Jira-style project and task management, Slack-style team communication, Google Sheets-style resource management, workforce time tracking, real-time notifications, and employee performance analytics.

## Mandatory technology stack

- Full-stack framework: Next.js App Router.
- Language: JavaScript ES6+ and JSX only.
- Styling: Tailwind CSS.
- Database: MongoDB with Mongoose.
- Package manager: npm.
- UI components: shadcn/ui configured for JavaScript.
- Icons: Lucide React.
- Typography: Geist or Inter.

Do not introduce TypeScript, TSX, Prisma, PostgreSQL, Firebase, Supabase, a separate Express backend, or microservices without my explicit approval.

Use compatible stable package versions. Verify package compatibility and licensing. Do not install unnecessary dependencies.

## Architecture

Follow a feature-based modular monolith architecture.

Separate:

- App Router pages and layouts.
- API route handlers.
- Feature-specific components.
- Business services.
- Data access repositories.
- Mongoose models.
- Validation schemas.
- Authentication and authorization.
- Shared utilities.
- External service integrations.
- Automated tests.

Use Server Components by default and Client Components only when interactivity requires them.

Keep route handlers thin. Centralize business logic in services. Prevent database models, credentials, and sensitive server-side utilities from entering client bundles.

Use JSDoc where useful for documenting JavaScript contracts.

## Naming conventions

- PascalCase for React components.
- camelCase for functions and variables.
- kebab-case for feature directories and API paths.
- Singular model names such as task.model.js.
- Service names such as task.service.js.
- Repository names such as task.repository.js.
- Validation names such as task.schema.js.
- UPPER_SNAKE_CASE for constants and environment variables.
- Meaningful, descriptive names throughout the codebase.

## Design requirements

Use the attached dashboard image as the primary visual reference.

Replace all WorkSync branding with Nexora.

Create an executive-grade SaaS interface inspired by Linear, Vercel, Stripe, and modern Notion.

Use a three-column layout:

1. Slim collapsible left navigation sidebar.
2. Spacious central workspace.
3. Collapsible right-side panel with Notifications and Messages tabs.

Use generous whitespace, thin 1px borders, consistent 10px card radius, accessible typography, minimal shadows, and restrained animations.

Light mode:
- Background: #F6F8F7
- Surface: #FFFFFF
- Elevated surface: #F1F5F3
- Border: #E2E8E4
- Primary text: #0F1714
- Muted text: #64746E
- Primary accent: #059669
- Active background: #ECFDF5

Dark mode:
- Background: #0F1412
- Surface: #161D1A
- Elevated surface: #1E2723
- Border: #26312C
- Primary text: #E8EFEA
- Muted text: #94A39B
- Primary accent: #10B981
- Active background: rgba(16,185,129,0.12)

Use centralized CSS design tokens. Avoid hardcoded colors across components, neon colors, excessive gradients, glassmorphism, and cluttered dashboard layouts.

## Core functional scope

- Public landing page, login, signup, and demo video modal.
- Invitation-only workspace access.
- Email verification and secure account recovery.
- Role-based and resource-level authorization.
- Admin-controlled member invitations and permissions.
- Project spaces, folders, and project membership.
- Task management with drag-and-drop Kanban boards.
- Priorities, deadlines, subtasks, comments, and reviews.
- Check-in, pause, resume, and checkout.
- Mandatory work summary during checkout.
- No mandatory work summary during pause.
- Employee timesheets.
- Email-based contact requests.
- Personal messaging and group messaging.
- Online presence, typing indicators, and read receipts.
- Real-time notifications.
- Admin announcements and company news.
- Spreadsheet-style prototype and resource management.
- Recently viewed projects and timestamped activity history.
- Starred projects and resources.
- Reports and performance graphs.
- Calendar, milestones, timelines, and sprints.
- Settings, theme preferences, and sign out.

## Security and database requirements

- Validate authentication and authorization on every protected server operation.
- Enforce workspace, project, and conversation membership.
- Prevent cross-workspace data access.
- Use secure password hashing and session management.
- Validate and sanitize untrusted input.
- Protect against IDOR, XSS, CSRF, NoSQL injection, brute-force attacks, and unauthorized file access.
- Apply appropriate rate limits.
- Use unique indexes and atomic database operations to prevent duplication.
- Use transactions where multiple writes must remain consistent.
- Handle concurrent updates explicitly.
- Never expose secrets or sensitive information in logs.
- Never use real company data in public demos.
- Store all timestamps in UTC and display them using the configured user timezone.

## Development workflow

We will implement this project phase by phase.

For every phase:

1. Inspect the existing repository and documentation.
2. Understand the current architecture before modifying files.
3. Identify dependencies, risks, and affected modules.
4. Implement only the requested phase.
5. Preserve previously completed functionality.
6. Avoid duplicate components, utilities, models, and business logic.
7. Run relevant linting, unit, integration, and end-to-end tests.
8. Run a production build when appropriate.
9. Update the relevant documentation.
10. Report actual results, failures, blockers, and remaining risks.

Do not fabricate test results. Do not claim a feature works unless it has been verified.

11. After completing every prompt or phase, inspect the git diff and staged/unstaged changes (without running `git commit` or `git push`), and automatically provide a detailed, Conventional Commits-style Git commit message with a clear title and concise bullet points summarizing everything implemented or modified.

Do not delete existing user data, reset the database, expose secrets, deploy to production, or make destructive changes without explicit approval.

Maintain this file throughout development. Stop after each requested phase. Read docs/SRS.md for pending decisions and docs/DEVELOPMENT_ROADMAP.md for dependencies. Keep assumptions separate from approved requirements. Use docs/DESIGN_SYSTEM.md if the original reference is unavailable.
