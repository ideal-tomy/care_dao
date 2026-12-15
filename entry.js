const journal =
  ["/", "/stage"].includes(location.pathname) &&
  !new URLSearchParams(location.search).has("legacy");

if (import.meta.env) {
  // Vite resolves referenced images while compiling these sheets.
  if (journal) await import("./experience.css");
  else await import("./legacy-styles.js");
} else {
  // The standalone Node server serves native ES modules.
  const names = journal
    ? ["experience"]
    : ["style", "reference-style", "release-style", "care-history", "stage"];
  await Promise.all(
    names.map(
      (name) =>
        new Promise((resolve, reject) => {
          const link = document.createElement("link");
          link.rel = "stylesheet";
          link.href = "/" + name + ".css";
          link.onload = resolve;
          link.onerror = reject;
          document.head.append(link);
        }),
    ),
  );
}
if (journal) await import("./experience.js");
else await import("./app.js");
