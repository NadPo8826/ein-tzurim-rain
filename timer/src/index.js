/**
 * Starts the daily read of the rain page at 9:00 in Israel, summer and winter.
 * GitHub's own schedule can be hours late, so it is only a backup.
 *
 * The address of this Worker shows whether the token still works.
 */
const REPO = "NadPo8826/ein-tzurim-rain";
const DISPATCH = `https://api.github.com/repos/${REPO}/actions/workflows/rain.yml/dispatches`;
const PAGE = "https://nadpo8826.github.io/ein-tzurim-rain/rain.json";

const israel = (date, options) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem", ...options }).format(date);
const day = (date) => israel(date, { year: "numeric", month: "2-digit", day: "2-digit" });
const hour = (date) => Number(israel(date, { hour: "2-digit", hourCycle: "h23" }));

const start = (token, ref) =>
  fetch(DISPATCH, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${(token ?? "").trim()}`,
      "User-Agent": "rain-timer",
    },
    body: JSON.stringify({ ref }),
  });

/** was the published page read today, at 9:00 or later? When in doubt, no */
async function readToday(now) {
  try {
    const res = await fetch(`${PAGE}?t=${now.getTime()}`);
    const at = new Date((await res.json()).readAt);
    return day(at) === day(now) && hour(at) >= 9;
  } catch {
    return false;
  }
}

export default {
  async scheduled(event, env) {
    const now = new Date(event.scheduledTime);
    // 6:00 and 7:00 UTC are both set: one of them is 9:00 in Israel
    if (hour(now) !== 9 || (await readToday(now))) return;
    const res = await start(env.GITHUB_TOKEN, "main");
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  },

  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/") return new Response(null, { status: 404 });
    // a branch that does not exist: GitHub checks the token and starts nothing
    const res = await start(env.GITHUB_TOKEN, "token-check");
    const expires = res.headers.get("github-authentication-token-expiration");
    const text =
      res.status === 422
        ? `הטיימר מחובר. עמוד הגשם יתעדכן כל יום ב-9:00.${expires ? ` המפתח בתוקף עד ${expires.slice(0, 10)}.` : ""}`
        : res.status === 401
          ? "המפתח של GitHub לא נכון או שפג תוקפו."
          : res.status === 403 || res.status === 404
            ? "למפתח אין הרשאה להפעיל את עמוד הגשם."
            : `GitHub לא ענה כרגיל (${res.status}). אפשר לנסות שוב בעוד כמה דקות.`;
    return new Response(
      `<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>טיימר הגשם</title><p style="font:20px system-ui;margin:2em">${text}</p></html>`,
      { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
    );
  },
};
