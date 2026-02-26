export interface HelpArticle {
  id: string;
  title: string;
  category: "Getting started" | "Workspaces and tasks" | "Account and security" | "Billing";
  body: string;
}

export const HELP_ARTICLES: HelpArticle[] = [
  { id: "first-workspace", category: "Getting started", title: "Create your first workspace", body: "Open Dashboard and choose New workspace, or pick a template on the Templates page. A workspace holds its own tasks, members and activity log, and you become its owner." },
  { id: "invite", category: "Getting started", title: "Invite teammates", body: "Open the workspace, then Settings and Members. Enter an email and pick a role (admin, member or viewer). The invitation link works once and expires after a few days." },
  { id: "roles", category: "Workspaces and tasks", title: "What each role can do", body: "Owners and admins manage members and invitations. Members create and update tasks. Viewers can read but not change anything." },
  { id: "workflow", category: "Workspaces and tasks", title: "Task workflow", body: "Tasks move through To do, In progress, Blocked and Done. Every change is recorded in the activity log for the workspace." },
  { id: "analytics", category: "Workspaces and tasks", title: "Reading analytics", body: "Analytics shows tasks created and completed per day across your workspaces for 7, 14, 30 or 90 days, plus the current status mix." },
  { id: "verify-email", category: "Account and security", title: "Verify your email", body: "Use the link in the verification email, or choose Resend from the banner at the top of the app. You need a verified email to create API keys and to turn on emailed sign-in codes." },
  { id: "2fa", category: "Account and security", title: "Turn on two-factor authentication", body: "Open Security. Add the setup key to an authenticator app, enter the code, and save your recovery codes. You can also turn on emailed codes once your email is verified." },
  { id: "recovery", category: "Account and security", title: "Lost your authenticator?", body: "On the two-factor screen choose Recovery code and enter one of the codes you saved. Each code works once. Regenerate a fresh set in Security afterwards." },
  { id: "forgot", category: "Account and security", title: "Reset a forgotten password", body: "Choose Forgot password on the login page and enter your email. The link works once, expires in an hour, and signs you out everywhere when you set a new password." },
  { id: "api-keys", category: "Account and security", title: "Use an API key", body: "Create a key in Security, then send Authorization: Bearer <key> with calls to /api/v1 endpoints such as /api/v1/workspaces. Keys stop working when revoked or when the account is deactivated." },
  { id: "deactivate", category: "Account and security", title: "Deactivate or delete your account", body: "Deactivating signs you out everywhere and pauses API keys but keeps your data; log in again to reactivate. Deleting permanently removes your account and keys and cannot be undone. Both need your password." },
  { id: "plans", category: "Billing", title: "Plans and limits", body: "Free, Plus and Pro differ in how many workspaces, members, tasks and API keys you can have. Billing in this build is simulated: no card is charged and no money moves." },
  { id: "cancel", category: "Billing", title: "Cancel or change your plan", body: "Open Billing. Upgrades apply immediately. Cancelling keeps the plan until the end of the period, then moves you to Free. You can resume before then." },
];

export function searchArticles(query: string): HelpArticle[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return HELP_ARTICLES;
  return HELP_ARTICLES.filter((a) => {
    const text = `${a.title} ${a.category} ${a.body}`.toLowerCase();
    return terms.every((t) => text.includes(t));
  });
}
