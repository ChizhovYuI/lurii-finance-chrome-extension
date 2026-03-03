const manifest = chrome.runtime.getManifest();

const titleEl = document.getElementById("title");
const versionEl = document.getElementById("version");
const descriptionEl = document.getElementById("description");

if (titleEl) {
  titleEl.textContent = manifest.name || "Lurii Finance Chrome Extension";
}

if (versionEl) {
  versionEl.textContent = manifest.version || "-";
}

if (descriptionEl && manifest.description) {
  descriptionEl.textContent = manifest.description;
}
