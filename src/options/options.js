const webhookUrlEl = document.getElementById("webhookUrl");
const saveBtnEl = document.getElementById("saveBtn");
const statusEl = document.getElementById("status");

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#ff9b9b" : "#c2cef2";
}

async function load() {
  const settings = await chrome.storage.sync.get({
    webhookUrl: "http://127.0.0.1:19274/api/v1/ext/snapshot?source_type={sourceType}&uid={uid}"
  });

  webhookUrlEl.value = settings.webhookUrl;
}

async function save() {
  await chrome.storage.sync.set({
    webhookUrl: webhookUrlEl.value.trim()
  });
  setStatus("Saved.");
}

saveBtnEl.addEventListener("click", () => {
  save().catch((error) => setStatus(error.message || String(error), true));
});

load().catch((error) => setStatus(error.message || String(error), true));
