// Remember demo mode even if a browser hand selects a link before the XR bundle loads.
if (new URLSearchParams(location.search).get("social") === "demo") {
  const selector = "#landing nav a, .sheet .back a";

  function keepDemoMode(link) {
    const destination = new URL(link.href);
    destination.searchParams.set("social", "demo");
    link.href = destination.href;
  }

  document.addEventListener("DOMContentLoaded", () => document.querySelectorAll(selector).forEach(keepDemoMode));
  document.addEventListener("click", (event) => {
    const link = event.target.closest?.(selector);
    if (link) keepDemoMode(link);
  }, true);
}
