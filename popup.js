const FIELD_IDS = [...document.querySelectorAll("input[id]:not([type=file]), select[id]")].map((el) => el.id);
const IMAGES = [
  { input: "photoInput", key: "photoDataUrl", width: 300, height: 300, maxKb: 100, crop: true },
  { input: "sigInput", key: "sigDataUrl", width: 300, height: 80, maxKb: 60, crop: false }
];
const statusEl = document.getElementById("status");

function setStatus(msg) {
  statusEl.textContent = msg;
}

const expList = document.getElementById("experiences");

function addExperience(job = {}) {
  const card = document.getElementById("expTemplate").content.firstElementChild.cloneNode(true);
  for (const el of card.querySelectorAll("[data-key]")) {
    if (el.type === "checkbox") el.checked = Boolean(job[el.dataset.key]);
    else el.value = job[el.dataset.key] || "";
  }
  card.querySelector(".removeExp").addEventListener("click", () => card.remove());
  expList.appendChild(card);
}

function collectExperiences() {
  return [...expList.children].map((card) => {
    const job = {};
    for (const el of card.querySelectorAll("[data-key]")) {
      job[el.dataset.key] = el.type === "checkbox" ? el.checked : el.value.trim();
    }
    return job;
  }).filter((job) => Object.values(job).some(Boolean));
}

// move a profile saved by version 2.8 to the new names, once
async function migrateOldProfile() {
  const old = await chrome.storage.local.get(null);
  if (old.migrated) return;
  const renames = {
    care_of: "present_careof", village: "present_village", district: "present_district", upazila: "present_upazila",
    post_office: "present_post", post_code: "present_postcode", ssc_gpa: "ssc_result", hsc_gpa: "hsc_result",
    grad_exam: "gra_exam", grad_subject: "gra_subject", grad_uni: "gra_institute", grad_cgpa: "gra_result",
    grad_year: "gra_year", grad_duration: "gra_duration", masters_exam: "mas_exam", masters_subject: "mas_subject",
    masters_uni: "mas_institute", masters_cgpa: "mas_result", masters_year: "mas_year", masters_duration: "mas_duration",
    birth_reg: "breg", dictation_writer: "is_dictation_required", dept_status: "dep_status"
  };
  const moved = { migrated: true };
  for (const [from, to] of Object.entries(renames)) {
    if (old[from] && !old[to]) moved[to] = old[from];
  }
  if (old.experiences?.some((job) => "org" in job)) {
    moved.experiences = old.experiences.map((job) => ({
      employment_type: job.employed_on === "Private" ? "Private Organization" : "",
      designation: job.post, organization: job.org, office_address: job.address,
      job_start_date: job.start, job_end_date: job.end, job_description: job.desc
    }));
  }
  for (const [from, image] of [["photoBase64", IMAGES[0]], ["sigBase64", IMAGES[1]]]) {
    if (old[from] && !old[image.key]) {
      const blob = await (await fetch(old[from])).blob();
      moved[image.key] = await prepareImage(blob, image).catch(() => undefined);
    }
  }
  await chrome.storage.local.set(moved);
}

// resize to the required size and lower JPEG quality until it is under the limit
async function prepareImage(file, { width, height, maxKb, crop }) {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, width, height);

  // photo is center cropped, signature is fitted so no stroke gets cut
  const pick = crop ? Math.max : Math.min;
  const scale = pick(width / bitmap.width, height / bitmap.height);
  const w = bitmap.width * scale;
  const h = bitmap.height * scale;
  ctx.drawImage(bitmap, (width - w) / 2, (height - h) / 2, w, h);

  for (let quality = 0.92; quality > 0.2; quality -= 0.08) {
    const url = canvas.toDataURL("image/jpeg", quality);
    const bytes = (url.length - url.indexOf(",") - 1) * 0.75;
    if (bytes <= maxKb * 1000) return url;
  }
  throw new Error(`Image could not be reduced below ${maxKb} KB.`);
}

async function loadProfile() {
  await migrateOldProfile();
  const data = await chrome.storage.local.get([...FIELD_IDS, "experiences", "photoDataUrl", "sigDataUrl"]);
  for (const id of FIELD_IDS) {
    const el = document.getElementById(id);
    if (data[id] === undefined) continue;
    if (el.type === "checkbox") el.checked = data[id];
    else el.value = data[id];
  }
  (data.experiences || []).forEach(addExperience);
  if (data.photoDataUrl || data.sigDataUrl) setStatus("Saved profile loaded (images ready).");
}

async function saveProfile() {
  const payload = {};
  for (const id of FIELD_IDS) {
    const el = document.getElementById(id);
    payload[id] = el.type === "checkbox" ? el.checked : el.value.trim();
  }
  payload.experiences = collectExperiences();
  payload.migrated = true;
  for (const image of IMAGES) {
    const file = document.getElementById(image.input).files[0];
    if (file) payload[image.key] = await prepareImage(file, image);
  }
  await chrome.storage.local.set(payload);
  setStatus("Profile saved.");
}

async function fillActiveTab() {
  await saveProfile();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = "";
  try {
    host = new URL(tab.url).hostname;
  } catch (e) {}
  if (!/(^|\.)teletalk\.com\.bd$/.test(host)) {
    setStatus("Not a teletalk.com.bd page. Nothing was filled.");
    return;
  }

  const data = await chrome.storage.local.get([...FIELD_IDS, "experiences", "photoDataUrl", "sigDataUrl"]);
  if (!data.name) {
    setStatus("Add your name and details first. Nothing was filled.");
    return;
  }
  const message = { type: "FILL_FORM", data };
  setStatus("Filling...");
  let resp;
  try {
    resp = await chrome.tabs.sendMessage(tab.id, message);
  } catch (err) {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content.js"] });
    resp = await chrome.tabs.sendMessage(tab.id, message);
  }

  if (!resp || resp.error) {
    setStatus(`Could not fill form. ${resp?.error || ""}`);
    return;
  }
  const missed = resp.missed.length ? `\nNot filled, check these: ${resp.missed.join(", ")}` : "";
  setStatus((resp.ok ? `Filled ${resp.filledCount} fields.` : "No matching fields found.") + missed);
}

async function clearProfile() {
  if (!confirm("Delete all saved profile data and images?")) return;
  await chrome.storage.local.clear();
  location.reload();
}

document.getElementById("addExpBtn").addEventListener("click", () => addExperience());
document.getElementById("clearBtn").addEventListener("click", () => run(clearProfile));
document.getElementById("tabBtn").addEventListener("click", () => chrome.tabs.create({ url: "popup.html" }));

function run(action) {
  action().catch((err) => setStatus(`Error: ${err.message}`));
}

document.getElementById("saveBtn").addEventListener("click", () => run(saveProfile));
document.getElementById("fillBtn").addEventListener("click", () => run(fillActiveTab));
run(loadProfile);
