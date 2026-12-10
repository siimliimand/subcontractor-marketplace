import { desc, eq } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import {
  availabilityDeclarations,
  bookingReviews,
  bookings,
  calendarFeeds,
  companies,
  outreachEntries,
} from "./db/schema";
import { maskFeedUrl } from "./calendar/ics";
import { isFeedStale } from "./cron/calendar";

/**
 * Provider portal web pages: view-model assembly and server-rendered HTML for
 * the /u/ portal — the same pattern as the /e/, /t/ public token pages (inline
 * HTML, noindex, no-store, escaped output, no client framework, no new build
 * tooling). The route handlers live in providerPortal.ts so they share the
 * session-cookie and mail helpers; this module never imports it.
 */

export type PortalCompanyView = {
  company: { id: string; legalName: string; status: string };
  contactedRequests: number;
  bookings: Array<{
    id: string;
    trade: string;
    startDate: string;
    endDate: string;
    workersCount: number;
    outcome: string | null;
  }>;
  availability: { declarations: number; latestConfirmation: string | null };
  calendar: {
    feeds: Array<{
      id: string;
      urlMasked: string;
      state: string;
      stale: boolean;
      lastSuccessAt: string | null;
    }>;
  };
  reviews: Array<{ rating: number; comment: string | null; createdAt: string | null }>;
};

export type PortalUserRow = { id: string; email: string; role: string; status: string };

type ViewDb = DrizzleD1Database;

/**
 * The provider's own company view — identical payload to the JSON
 * `GET /u/company`; the API route and the home page consume the same
 * assembler so they cannot drift.
 */
export async function companyView(
  db: ViewDb,
  companyId: string,
  opts: { staleDays: number; now?: Date },
): Promise<PortalCompanyView | null> {
  const [company] = await db.select().from(companies).where(eq(companies.id, companyId)).limit(1);
  if (!company) return null;

  const [companyBookings, declarations, feeds, reviews, contacted] = await Promise.all([
    db.select().from(bookings).where(eq(bookings.companyId, companyId)).orderBy(desc(bookings.createdAt)).limit(50),
    db.select().from(availabilityDeclarations).where(eq(availabilityDeclarations.companyId, companyId)),
    db.select().from(calendarFeeds).where(eq(calendarFeeds.companyId, companyId)),
    db.select().from(bookingReviews).where(eq(bookingReviews.companyId, companyId)),
    db.select().from(outreachEntries).where(eq(outreachEntries.companyId, companyId)),
  ]);
  const contactedRequests = new Set(contacted.map((e) => e.requestId));

  const now = opts.now ?? new Date();

  return {
    company: {
      id: company.id,
      legalName: company.legalName,
      status: company.status,
    },
    contactedRequests: contactedRequests.size,
    bookings: companyBookings.map((b) => ({
      id: b.id,
      trade: b.trade,
      startDate: b.startDate,
      endDate: b.endDate,
      workersCount: b.workersCount,
      outcome: b.outcome,
    })),
    availability: {
      declarations: declarations.length,
      latestConfirmation: declarations.map((d) => d.lastConfirmedAt).sort().at(-1) ?? null,
    },
    calendar: {
      feeds: feeds.map((f) => ({
        id: f.id,
        urlMasked: maskFeedUrl(f.url),
        state: f.state,
        stale: isFeedStale(f, now, opts.staleDays),
        lastSuccessAt: f.lastSuccessAt,
      })),
    },
    reviews: reviews
      .filter((r) => !r.disputedAt)
      .map((r) => ({ rating: r.rating, comment: r.comment, createdAt: r.createdAt })),
  };
}

// --- HTML rendering ---

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function portalPage(bodyHtml: string, status = 200): Response {
  return new Response(
    `<!doctype html><html lang="en"><head><meta charset="utf-8">` +
      `<meta name="viewport" content="width=device-width,initial-scale=1">` +
      `<title>Subcrew — Provider Portal</title></head>` +
      `<body style="font-family:sans-serif;max-width:640px;margin:48px auto;padding:0 16px;color:#111;line-height:1.5">` +
      bodyHtml +
      `</body></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "X-Robots-Tag": "noindex",
        "Cache-Control": "no-store",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "no-referrer",
      },
    },
  );
}

/** Generic "not available" — used for consumed/invalid tokens AND for
 * pages the signed-in user may not see, so one tells the other nothing. */
export function notAvailablePortal(): Response {
  return portalPage(
    `<h1 style="color:#b91c1c">Link not available</h1>` +
      `<p style="color:#555">This link is not valid or has expired. If you received it by email, please use the original message or request a new link below.</p>` +
      entryFormsHtml(),
    404,
  );
}

function entryFormsHtml(message?: string): string {
  return `${
    message
      ? `<p style="background:#ecfdf5;border:1px solid #10b981;padding:10px 14px;border-radius:6px;font-size:14px">${escapeHtml(message)}</p>`
      : ""
}
<h2 style="font-size:16px">Request a login link</h2>
<p style="font-size:14px;color:#555">We will email a single-use link to your registered address.</p>
<form method="post" action="/u/" style="margin:8px 0 24px">
<label style="display:block;font-weight:600;font-size:14px" for="email">Work email</label>
<input type="email" id="email" name="email" required
  style="display:block;margin:4px 0 12px;padding:8px;border:1px solid #d1d5db;border-radius:6px;width:100%;box-sizing:border-box" />
<button type="submit" style="background:#2563eb;color:#fff;padding:10px 18px;border:0;border-radius:6px;font-size:15px">Email me a login link</button>
</form>
<h2 style="font-size:16px">Have a code?</h2>
<p style="font-size:14px;color:#555">Paste the code from your invitation or login email.</p>
<form method="get" action="/u/" style="margin:8px 0 24px">
<label style="display:block;font-weight:600;font-size:14px" for="token">Code</label>
<input type="text" id="token" name="token" autocomplete="off" required
  style="display:block;margin:4px 0 12px;padding:8px;border:1px solid #d1d5db;border-radius:6px;width:100%;box-sizing:border-box" />
<button type="submit" style="background:#e5e7eb;color:#111;padding:10px 18px;border:0;border-radius:6px;font-size:15px">Continue</button>
</form>`;
}

/** Entry page: request a login link by email, or paste a token. No company
 * data is ever rendered here. */
export function entryPageHtml(message?: string): Response {
  return portalPage(
    `<h1>Provider Portal</h1>\n${entryFormsHtml(message)}`,
  );
}

function dateLabel(iso: string | null): string {
  return iso ? escapeHtml(iso.slice(0, 10)) : "—";
}

/** Signed-in home: the provider's own company view. */
export function homePageHtml(view: PortalCompanyView): Response {
  const { company } = view;
  const bookingRows = view.bookings
    .map(
      (b) =>
        `<tr>` +
        `<td style="padding:6px 8px;border-bottom:1px solid #eee">${escapeHtml(b.trade)}</td>` +
        `<td style="padding:6px 8px;border-bottom:1px solid #eee">${dateLabel(b.startDate)} – ${dateLabel(b.endDate)}</td>` +
        `<td style="padding:6px 8px;border-bottom:1px solid #eee">${escapeHtml(String(b.workersCount))}</td>` +
        `<td style="padding:6px 8px;border-bottom:1px solid #eee">${escapeHtml(b.outcome ?? "open")}</td>` +
        `</tr>`,
    )
    .join("");
  const feedRows = view.calendar.feeds
    .map(
      (f) =>
        `<li style="margin-bottom:6px"><code style="font-size:13px">${escapeHtml(f.urlMasked)}</code> — ` +
        `${escapeHtml(f.state)}${f.stale ? ' <strong style="color:#b45309">stale</strong>' : ""} · ` +
        `last success ${dateLabel(f.lastSuccessAt)}</li>`,
    )
    .join("");
  const reviewRows = view.reviews
    .map(
      (r) =>
        `<li style="margin-bottom:6px"><strong>${escapeHtml(String(r.rating))}/5</strong> — ${escapeHtml(r.comment ?? "")} ` +
        `<span style="color:#888;font-size:13px">(${dateLabel(r.createdAt)})</span></li>`,
    )
    .join("");
  return portalPage(
    `<h1>${escapeHtml(company.legalName)}</h1>` +
      `<p style="font-size:14px;color:#555">Company status: <strong>${escapeHtml(company.status)}</strong> · ` +
      `Requests contacted: <strong>${escapeHtml(String(view.contactedRequests))}</strong></p>` +
      `<h2 style="font-size:16px">Bookings</h2>\n` +
      (view.bookings.length
        ? `<table style="border-collapse:collapse;width:100%;font-size:14px"><tr>` +
          `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #ddd">Trade</th>` +
          `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #ddd">Dates</th>` +
          `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #ddd">Workers</th>` +
          `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #ddd">Outcome</th></tr>${bookingRows}</table>`
        : `<p style="font-size:14px;color:#555">No bookings yet.</p>`) +
      `<h2 style="font-size:16px">Availability</h2>` +
      `<p style="font-size:14px"><strong>${escapeHtml(String(view.availability.declarations))}</strong> declarations · ` +
      `last confirmed ${dateLabel(view.availability.latestConfirmation)}</p>` +
      `<h2 style="font-size:16px">Calendar feeds</h2>\n` +
      (view.calendar.feeds.length
        ? `<ul style="padding-left:20px;font-size:14px">${feedRows}</ul>`
        : `<p style="font-size:14px;color:#555">No calendar feeds registered.</p>`) +
      `<h2 style="font-size:16px">Reviews</h2>\n` +
      (view.reviews.length
        ? `<ul style="padding-left:20px;font-size:14px">${reviewRows}</ul>`
        : `<p style="font-size:14px;color:#555">No reviews yet.</p>`) +
      PORTAL_PAGE_SCRIPT +
      navHtml(),
  );
}

function navHtml(): string {
  return `<p style="margin-top:24px;font-size:14px"><a href="/u/home">Home</a> · ` +
    `<a href="/u/users">Users</a> · ` +
    `<button type="button" data-action="logout" style="background:none;border:none;color:#2563eb;font-size:14px;padding:0;cursor:pointer;text-decoration:underline">Log out</button></p>`;
}

const PORTAL_PAGE_SCRIPT = `<script>
(function () {
  function api(path, body) {
    return fetch(path, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body || {}),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        return { ok: r.ok, data: data };
      });
    });
  }
  function show(msg, isError) {
    var el = document.getElementById("portal-status");
    el.textContent = msg;
    el.style.color = isError ? "#b91c1c" : "#047857";
  }
  document.addEventListener("click", function (ev) {
    var btn = ev.target.closest("[data-action]");
    if (!btn) return;
    var action = btn.getAttribute("data-action");
    if (action === "logout") {
      api("/u/auth/logout").then(function () { window.location.href = "/u/"; });
    } else if (action === "disable") {
      if (!window.confirm("Disable this user? Their sessions stop working immediately.")) return;
      api("/u/users/" + btn.getAttribute("data-user-id") + "/disable").then(function (res) {
        if (res.ok) { window.location.reload(); }
        else { show(res.data.error || "Could not disable the user.", true); }
      });
    }
  });
  var inviteForm = document.getElementById("invite-form");
  if (inviteForm) {
    inviteForm.addEventListener("submit", function (ev) {
      ev.preventDefault();
      api("/u/users", {
        email: document.getElementById("invite-email").value,
        role: document.getElementById("invite-role").value,
      }).then(function (res) {
        if (res.ok) { window.location.reload(); }
        else {
          var errors = {
            invite_suppressed: "This address is on the suppression list.",
            email_already_a_user: "This address already has a portal account.",
            invalid_email: "Please enter a valid email address.",
            owner_only: "Only owners can invite users."
          };
          show(errors[res.data.error] || "Could not send the invitation.", true);
        }
      });
    });
  }
})();
</script>`;

/** Owner-only users page. */
export function usersPageHtml(users: PortalUserRow[], currentUserId: string): Response {
  const rows = users
    .map(
      (u) =>
        `<tr>` +
        `<td style="padding:6px 8px;border-bottom:1px solid #eee">${escapeHtml(u.email)}</td>` +
        `<td style="padding:6px 8px;border-bottom:1px solid #eee">${escapeHtml(u.role)}</td>` +
        `<td style="padding:6px 8px;border-bottom:1px solid #eee">${escapeHtml(u.status)}</td>` +
        `<td style="padding:6px 8px;border-bottom:1px solid #eee">${
          u.id === currentUserId
            ? `<span style="color:#888;font-size:13px">this is you</span>`
            : u.status === "disabled"
              ? `<span style="color:#888;font-size:13px">—</span>`
              : `<button type="button" data-action="disable" data-user-id="${escapeHtml(u.id)}" style="background:#e5e7eb;color:#111;padding:6px 12px;border:0;border-radius:6px;font-size:13px">Disable</button>`
        }</td>` +
        `</tr>`,
    )
    .join("");
  return portalPage(
    `<h1>Company users</h1>` +
      `<p id="portal-status" style="font-size:14px;min-height:1.4em"></p>` +
      `<table style="border-collapse:collapse;width:100%;font-size:14px"><tr>` +
      `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #ddd">Email</th>` +
      `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #ddd">Role</th>` +
      `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #ddd">Status</th>` +
      `<th style="text-align:left;padding:6px 8px;border-bottom:2px solid #ddd"></th></tr>${rows}</table>` +
      `<h2 style="font-size:16px">Invite a user</h2>` +
      `<form id="invite-form" style="margin:8px 0 24px">` +
      `<label style="display:block;font-weight:600;font-size:14px" for="invite-email">Work email</label>` +
      `<input type="email" id="invite-email" required style="display:block;margin:4px 0 12px;padding:8px;border:1px solid #d1d5db;border-radius:6px;width:100%;box-sizing:border-box" />` +
      `<label style="display:block;font-weight:600;font-size:14px" for="invite-role">Role</label>` +
      `<select id="invite-role" style="display:block;margin:4px 0 12px;padding:8px;border:1px solid #d1d5db;border-radius:6px">` +
      `<option value="coordinator">Coordinator</option><option value="owner">Owner</option></select>` +
      `<button type="submit" style="background:#2563eb;color:#fff;padding:10px 18px;border:0;border-radius:6px;font-size:15px">Send invitation</button>` +
      `</form>` +
      `<noscript><p style="color:#b45309;font-size:14px">Inviting, disabling, and logging out require JavaScript.</p></noscript>` +
      PORTAL_PAGE_SCRIPT +
      navHtml(),
  );
}
