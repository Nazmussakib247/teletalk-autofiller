const FIELDS = [...document.querySelectorAll("input[id]:not([type=file]), select[id]")];
const FIELD_IDS = FIELDS.map((el) => el.id);
const IMAGES = [
  { input: "photoInput", preview: "photoPreview", key: "photoDataUrl", width: 300, height: 300, minKb: 40, maxKb: 100, crop: true },
  { input: "sigInput", preview: "sigPreview", key: "sigDataUrl", width: 300, height: 80, minKb: 3, maxKb: 60, crop: false }
];
const statusEl = document.getElementById("status");
const expList = document.getElementById("experiences");
const byId = (id) => document.getElementById(id);

function setStatus(msg) {
  statusEl.textContent = msg;
}

const getIcon = (name) => byId(`${name}Icon`).content.firstElementChild.cloneNode(true);

let answerBox = () => {};

function closeBox(answer) {
  if (byId("box").open) byId("box").close();
  answerBox(answer);
}

// message box inside the popup, resolves to true when the user confirms
function showBox({ icon, title, text, yes = "ঠিক আছে", ask = false }) {
  const box = byId("box");
  byId("boxIcon").replaceChildren(getIcon(icon));
  byId("boxTitle").textContent = title;
  byId("boxText").textContent = text;
  byId("boxYes").textContent = yes;
  byId("boxYes").className = ask ? "delete" : "";
  byId("boxNo").hidden = !ask;
  closeBox(false);
  box.showModal();
  byId(ask ? "boxNo" : "boxYes").focus();
  return new Promise((resolve) => (answerBox = resolve));
}

let toastTimer;

function showToast(text) {
  const toast = byId("toast");
  const icon = getIcon("good");
  icon.setAttribute("width", 24);
  icon.setAttribute("height", 24);
  toast.replaceChildren(icon, text);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), 3000);
}

// What each kind of box accepts. English text becomes capital like on Teletalk, except email.
// These are the same characters Teletalk's own check accepts.
const ONLY_ENGLISH = "এখানে শুধু ইংরেজিতে লিখুন।";
const ONLY_NUMBER = "এখানে শুধু ইংরেজি সংখ্যা লিখুন।";
const TYPES = {
  name: { remove: /[^a-zA-Z'. \-()]/g, message: ONLY_ENGLISH, capital: true },
  english: { remove: /[^~`!@#$%^&*()_+=[\]{}|;':",./<>?a-zA-Z0-9\- ]/g, message: ONLY_ENGLISH, capital: true },
  // joiners are removed when the profile is saved, removing them earlier breaks Avro typing
  bangla: { remove: /[^\u0980-\u09ff\u0964\u200c\u200d \-./,;:()]/g, message: "এখানে শুধু বাংলায় (ইউনিকোড, যেমন অভ্র) লিখুন।" },
  digits: { remove: /[^0-9]/g, message: ONLY_NUMBER, number: true },
  decimal: { remove: /[^0-9.]/g, message: ONLY_NUMBER, number: true },
  passport: { remove: /[^a-zA-Z0-9]/g, message: ONLY_ENGLISH, number: true, capital: true },
  email: { remove: /[^!-~]/g, message: ONLY_ENGLISH }
};

function toEnglishDigits(text) {
  return text.replace(/[০-৯]/g, (d) => "০১২৩৪৫৬৭৮৯".indexOf(d));
}

// changes that are not a mistake: Bangla digits to English, small letters to capital
function convert(text, type) {
  if (type?.number) text = toEnglishDigits(text);
  return type?.capital ? text.toUpperCase() : text;
}

function showHint(el, message) {
  const field = el.closest(".field");
  let hint = field.querySelector(".hint");
  field.classList.toggle("bad", Boolean(message));
  if (!message) return hint?.remove();
  if (!hint) {
    hint = document.createElement("div");
    hint.className = "hint";
    field.appendChild(hint);
  }
  hint.textContent = message;
}

// drop characters of the wrong language while typing or pasting
function cleanInput(el) {
  const type = TYPES[el.dataset.type];
  if (!type) return showHint(el, "");
  const caret = convert(el.value.slice(0, el.selectionStart), type).replace(type.remove, "").length;
  const before = convert(el.value, type);
  const after = before.replace(type.remove, "");
  if (after !== el.value) {
    el.value = after;
    el.setSelectionRange(caret, caret);
  }
  showHint(el, after !== before ? type.message : "");
}

const LENGTHS = { nid: [10, 13, 17], breg_no: [16, 17], mobile: [11], confirm_mobile: [11] };

// returns a message when Teletalk would reject the value
function findProblem(el) {
  const value = el.value.trim();
  const type = TYPES[el.dataset.type];
  if (el.id === "breg" && value === "No" && byId("has_nid").value === "No") return "NID অথবা জন্ম নিবন্ধন, যেকোনো একটি লাগবে।";
  if (!value) return "";
  if (type && value.replace(type.remove, "") !== value) return type.message;
  if (el.dataset.type === "name" && value.length < 3) return "পুরো নাম লিখুন।";
  if (LENGTHS[el.id] && !LENGTHS[el.id].includes(value.length)) return `${LENGTHS[el.id].join(" অথবা ")} সংখ্যার হতে হবে।`;
  if (el.id === "mobile" && !value.startsWith("01")) return "নম্বরটি 01 দিয়ে শুরু হতে হবে।";
  if (el.id === "confirm_mobile" && value !== byId("mobile").value.trim()) return "দুটি মোবাইল নম্বর মিলছে না।";
  if (el.id === "email" && !/^[^@\s]+@([a-z0-9-]+\.)+[a-z]{2,}$/i.test(value)) return "সঠিক ইমেইল লিখুন।";
  if (el.id.endsWith("_postcode") && !/^[1-9]\d{3}$/.test(value)) return "পোস্ট কোড ৪ সংখ্যার।";
  if (el.dataset.type === "decimal") {
    const max = byId(`${el.id}_type`).value.includes("4") ? 4 : 5;
    if (!/^\d(\.\d{1,2})?$/.test(value) || Number(value) < 1 || Number(value) > max) return `1 থেকে ${max} এর মধ্যে লিখুন, যেমন 3.50`;
  }
  return "";
}

const isHidden = (el) => Boolean(el.closest("[hidden]"));
const getLabel = (el) => el.closest("label").querySelector("span").textContent;
const getSection = (el) => el.closest(".section").dataset.title;

function visibleInputs() {
  return [...document.querySelectorAll(".field input, .field select")].filter((el) => !isHidden(el));
}

// mark wrong values and return them as lines for the status box
function checkProfile() {
  const problems = [];
  for (const el of visibleInputs()) {
    const problem = findProblem(el);
    showHint(el, problem);
    if (problem) {
      openSection(el);
      problems.push({ el, text: `${getSection(el)}, ${getLabel(el)}: ${problem}` });
    }
  }
  return problems;
}

// required fields that are still empty, grouped by section
function listEmpty() {
  const sections = {};
  for (const el of visibleInputs()) {
    if (!("required" in el.dataset)) continue;
    const section = (sections[getSection(el)] ||= { all: 0, empty: [] });
    section.all++;
    if (!el.value.trim()) section.empty.push(getLabel(el));
  }
  return Object.entries(sections).filter(([, s]) => s.empty.length)
    .map(([title, s]) => `${title}: ${s.empty.length === s.all ? "all" : s.empty.join(", ")}`);
}

const toBanglaDigits = (number) => String(number).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[d]);

// "complete" or the number of empty fields, beside each section title
function updateSectionStates() {
  for (const section of document.querySelectorAll(".section")) {
    const inputs = [...section.querySelectorAll("[data-required]")].filter((el) => !isHidden(el));
    const empty = inputs.filter((el) => !el.value.trim()).length;
    const state = section.querySelector("summary em");
    state.className = empty ? "" : "done";
    const isSame = byId("same_as_present").checked && section.contains(byId("same_as_present"));
    state.textContent = !inputs.length && !isSame ? "" : empty ? `${toBanglaDigits(empty)}টি বাকি` : "সম্পূর্ণ";
  }
}

function openSection(el) {
  el.closest(".section").open = true;
}

function setOptions(select, texts) {
  const old = select.value;
  select.replaceChildren(new Option("Select", ""), ...texts.map((text) => new Option(text, text)));
  select.value = texts.includes(old) ? old : "";
}

function subjectsFor(id, exam) {
  return exam ? SUBJECTS[id][exam] || SUBJECTS[id].default || [] : [];
}

// lists that depend on another dropdown: [parent, child, texts for the chosen parent]
const DEPENDENT = [
  ["present_district", "present_upazila", (value) => UPAZILAS[value] || []],
  ["permanent_district", "permanent_upazila", (value) => UPAZILAS[value] || []],
  ["ssc_exam", "ssc_group", (value) => subjectsFor("ssc_group", value)],
  ["hsc_exam", "hsc_group", (value) => subjectsFor("hsc_group", value)],
  ["gra_exam", "gra_subject", (value) => subjectsFor("gra_subject", value)]
];

function updateDependent(parentId) {
  for (const [parent, child, texts] of DEPENDENT) {
    if (parent === parentId) setOptions(byId(child), texts(byId(parent).value));
  }
}

// data-show="id=value|value" keeps a box hidden until that answer is chosen
function updateVisible() {
  for (const box of document.querySelectorAll("[data-show]")) {
    const [id, values] = box.dataset.show.split(/=(.*)/);
    const el = byId(id);
    const value = el.type === "checkbox" ? (el.checked ? "on" : "off") : el.value;
    box.hidden = !values.split("|").includes(value);
  }
  for (const card of expList.children) {
    card.querySelector(".end-date").hidden = card.querySelector("[data-key=currently_working]").checked;
  }
  const label = byId("quota_details").closest("label").querySelector("span");
  label.textContent = byId("quota").value === "Ethnic Minority" ? "Ethnicity Name" : "Name, Certificate No, Date etc.";
  updateSectionStates();
}

function fillLists(root) {
  const thisYear = new Date().getFullYear();
  const lists = {
    ...OPTIONS,
    district: Object.keys(UPAZILAS),
    year: Array.from({ length: thisYear - 1979 }, (_, i) => String(thisYear - i))
  };
  for (const select of root.querySelectorAll("select[data-options]")) {
    setOptions(select, lists[select.dataset.options]);
  }
}

function addExperience(job = {}) {
  const card = byId("expTemplate").content.firstElementChild.cloneNode(true);
  fillLists(card);
  for (const el of card.querySelectorAll("[data-key]")) {
    if (el.type === "checkbox") el.checked = Boolean(job[el.dataset.key]);
    else el.value = convert(job[el.dataset.key] || "", TYPES[el.dataset.type]);
  }
  card.querySelector(".removeExp").addEventListener("click", () => {
    card.remove();
    updateSectionStates();
  });
  expList.appendChild(card);
  updateVisible();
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
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("ছবিটি খোলা যাচ্ছে না, অন্য JPG বা PNG দিন।");
  });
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

  for (let quality = 1; quality > 0.2; quality -= 0.04) {
    const url = canvas.toDataURL("image/jpeg", quality);
    const bytes = (url.length - url.indexOf(",") - 1) * 0.75;
    if (bytes <= maxKb * 1000) return url;
  }
  throw new Error(`Image could not be reduced below ${maxKb} KB.`);
}

// answers that older versions did not ask for
function addNewAnswers(data) {
  const has = (prefix) => FIELD_IDS.some((id) => id.startsWith(prefix) && data[id]);
  if (data.nid && !data.has_nid) data.has_nid = "Yes";
  if (data.breg_no) data.breg = "Yes";
  if (data.passport_no) data.passport = "Yes";
  if (data.mobile && data.confirm_mobile === undefined) data.confirm_mobile = data.mobile;
  if (data.applicable_jsc === undefined) data.applicable_jsc = has("jsc_");
  if (data.applicable_mas === undefined) data.applicable_mas = Boolean(data.mas_exam || data.mas_subject || data.mas_institute);
  if (data.applicable_exp === undefined) data.applicable_exp = Boolean(data.experiences?.length);
  if (data.same_as_present === undefined) data.same_as_present = Boolean(data.present_district) && !has("permanent_");
}

const countBytes = (dataUrl) => atob(dataUrl.split(",")[1]).length;

const toKb = (bytes) => (bytes / 1024).toFixed(1);

// A new image must reach the minimum size, both the chosen file and the resized one.
async function prepareUpload(file, image) {
  const min = image.minKb * 1024;
  if (file.size < min) throw new Error(`${image.minKb} KB এর কম সাইজের ছবি দেওয়া যাবে না। এটি ${toKb(file.size)} KB।`);
  const dataUrl = await prepareImage(file, image);
  const bytes = countBytes(dataUrl);
  if (bytes < min) throw new Error(`${image.width}x${image.height} করার পর ছবিটি ${toKb(bytes)} KB হয়, অন্তত ${image.minKb} KB লাগবে। আরও পরিষ্কার ছবি দিন।`);
  return dataUrl;
}

function showPreview(image, dataUrl, note) {
  const box = byId(image.preview);
  const img = box.querySelector("img");
  img.hidden = !dataUrl;
  if (dataUrl) img.src = dataUrl;
  else img.removeAttribute("src");
  const size = dataUrl ? `${image.width}x${image.height}, ${toKb(countBytes(dataUrl))} KB (${image.minKb} to ${image.maxKb} KB)\n` : "";
  box.querySelector("p").textContent = size + note;
}

async function showSavedImage(image) {
  const dataUrl = (await chrome.storage.local.get(image.key))[image.key];
  showPreview(image, dataUrl, dataUrl ? "Saved" : "No image saved");
  // saved by an older version that had no minimum
  if (dataUrl && countBytes(dataUrl) < image.minKb * 1024) showHint(byId(image.input), `${image.minKb} KB এর কম। ছবিটি আবার দিন।`);
}

// show the resized image as soon as it is chosen
async function previewImage(image) {
  const input = byId(image.input);
  const file = input.files[0];
  showHint(input, "");
  if (!file) return showSavedImage(image);
  try {
    const dataUrl = await prepareUpload(file, image);
    if (input.files[0] === file) showPreview(image, dataUrl, "New, click Save Profile");
  } catch (err) {
    if (input.files[0] !== file) return;
    input.value = "";
    await showSavedImage(image);
    showHint(input, err.message);
  }
}

async function loadProfile() {
  fillLists(document);
  await migrateOldProfile();
  const data = await chrome.storage.local.get([...FIELD_IDS, "experiences", "photoDataUrl", "sigDataUrl"]);
  addNewAnswers(data);
  const unknown = [];
  for (const el of FIELDS) {
    const value = data[el.id];
    if (value === undefined) continue;
    if (el.type === "checkbox") {
      el.checked = value;
    } else if (el.tagName === "SELECT") {
      const option = value && findOption(el, value);
      if (option) el.value = option.value;
      else if (value) unknown.push({ el, value });
      updateDependent(el.id);
    } else {
      el.value = convert(value, TYPES[el.dataset.type]);
    }
  }
  (data.experiences || []).forEach(addExperience);
  updateVisible();
  for (const image of IMAGES) await showSavedImage(image);
  const lines = unknown.filter(({ el }) => !isHidden(el)).map(({ el, value }) => `${getSection(el)}, ${getLabel(el)}: ${value}`);
  unknown.forEach(({ el }) => openSection(el));
  // start with the first section that still needs something
  document.querySelector("summary em:not(.done):not(:empty)")?.closest(".section").setAttribute("open", "");
  if (lines.length) setStatus(`Select these again, the saved text is not in Teletalk's list:\n${lines.join("\n")}`);
  else if (data.photoDataUrl || data.sigDataUrl) setStatus("Saved profile loaded (images ready).");
}

async function saveProfile() {
  const { name: oldName } = await chrome.storage.local.get("name");
  const payload = {};
  for (const el of FIELDS) {
    if (el.dataset.type === "bangla") el.value = el.value.replace(/[\u200c\u200d]/g, "");
    payload[el.id] = el.type === "checkbox" ? el.checked : el.value.trim();
  }
  payload.experiences = collectExperiences();
  payload.migrated = true;
  for (const image of IMAGES) {
    const file = byId(image.input).files[0];
    if (file) payload[image.key] = await prepareUpload(file, image);
  }
  await chrome.storage.local.set(payload);
  for (const image of IMAGES) {
    if (!payload[image.key]) continue;
    byId(image.input).value = "";
    showHint(byId(image.input), "");
    showPreview(image, payload[image.key], "Saved");
  }
  const problems = checkProfile();
  const empty = listEmpty();
  let message = "Profile saved.";
  if (problems.length) message += `\nFix these:\n${problems.map((p) => p.text).join("\n")}`;
  if (empty.length) message += `\nStill empty:\n${empty.join("\n")}`;
  setStatus(message);
  return { problems, isUpdate: oldName !== undefined };
}

async function saveClicked() {
  const { problems, isUpdate } = await saveProfile();
  const done = isUpdate ? "প্রোফাইল আপডেট হয়ে সেভ হয়েছে।" : "প্রোফাইল সেভ হয়েছে।";
  showToast(problems.length ? `${done} তবে ভুল আছে, নিচে দেখুন।` : done);
}

// the result stays in the status line after the box is closed
function showResult(icon, title, text) {
  setStatus(text);
  showBox({ icon, title, text });
}

const NOT_FILLED = "ফর্ম পূরণ হয়নি";

const SECTION_NAMES = {
  jsc: "JSC/Class Eight", ssc: "SSC", hsc: "HSC", gra: "Graduation", mas: "Masters", exp: "Job Experiences"
};

// the saved profile without the parts that are hidden in the popup
async function getFormData() {
  const data = await chrome.storage.local.get([...FIELD_IDS, "experiences", "photoDataUrl", "sigDataUrl"]);
  for (const el of FIELDS) {
    if (isHidden(el)) data[el.id] = "";
  }
  if (!data.applicable_exp) data.experiences = [];
  if (!data.is_dictation_required) data.is_dictation_required = "No";
  return data;
}

async function fillActiveTab() {
  const { problems } = await saveProfile();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let host = "";
  try {
    host = new URL(tab.url).hostname;
  } catch (e) {}
  if (!/(^|\.)teletalk\.com\.bd$/.test(host)) {
    showResult("danger", NOT_FILLED, "Not a teletalk.com.bd page. Nothing was filled.");
    return;
  }

  const data = await getFormData();
  if (!data.name) {
    showResult("danger", NOT_FILLED, "Add your name and details first. Nothing was filled.");
    return;
  }
  if (problems.length) {
    problems[0].el.scrollIntoView({ block: "center" });
    showResult("danger", NOT_FILLED, `Fix these first. Nothing was filled.\n${problems.map((p) => p.text).join("\n")}`);
    return;
  }

  const message = { type: "FILL_FORM", data };
  setStatus("Filling...");
  let resp;
  try {
    resp = await chrome.tabs.sendMessage(tab.id, message);
  } catch (err) {
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["match.js", "content.js"] });
    resp = await chrome.tabs.sendMessage(tab.id, message);
  }

  if (!resp || resp.error) {
    showResult("danger", NOT_FILLED, `Could not fill form. ${resp?.error || ""}`);
    return;
  }
  const missed = resp.missed.length ? `\nNot filled, check these: ${resp.missed.join(", ")}` : "";
  const names = resp.optional.map((name) => SECTION_NAMES[name]).join(", ");
  const optional = names ? `\nLeft out: ${names}. লাগলে ফর্মে ওই অংশের "If Applicable" এ টিক দিন, নিজে থেকেই পূরণ হবে।` : "";
  if (resp.ok) showResult("good", "ফর্ম পূরণ হয়েছে", `Filled ${resp.filledCount} fields.${optional}${missed}`);
  else showResult("danger", NOT_FILLED, `No matching fields found.${optional}${missed}`);
}

async function clearProfile() {
  const sure = await showBox({
    icon: "danger",
    title: "সব তথ্য মুছে ফেলবেন?",
    text: "সেভ করা প্রোফাইল, ছবি ও স্বাক্ষর মুছে যাবে। এগুলো আর ফেরত আনা যাবে না।",
    yes: "হ্যাঁ, মুছুন",
    ask: true
  });
  if (!sure) return;
  await chrome.storage.local.clear();
  location.reload();
}

document.addEventListener("input", (e) => {
  if (e.isComposing || !e.target.closest(".field")) return;
  cleanInput(e.target);
  updateSectionStates();
});
document.addEventListener("compositionend", (e) => {
  if (e.target.closest(".field")) cleanInput(e.target);
});
document.addEventListener("change", (e) => {
  updateDependent(e.target.id);
  if (e.target.id === "applicable_exp" && e.target.checked && !expList.children.length) addExperience();
  updateVisible();
  if (e.target.closest(".field") && e.target.value) showHint(e.target, findProblem(e.target));
});
for (const image of IMAGES) byId(image.input).addEventListener("change", () => run(() => previewImage(image)));
byId("addExpBtn").addEventListener("click", () => addExperience());
byId("boxYes").addEventListener("click", () => closeBox(true));
byId("boxNo").addEventListener("click", () => closeBox(false));
byId("box").addEventListener("cancel", () => closeBox(false));
byId("clearBtn").addEventListener("click", () => run(clearProfile));
byId("tabBtn").addEventListener("click", () => chrome.tabs.create({ url: "popup.html" }));

function run(action) {
  action().catch((err) => showResult("danger", "সমস্যা হয়েছে", `Error: ${err.message}`));
}

byId("saveBtn").addEventListener("click", () => run(saveClicked));
byId("fillBtn").addEventListener("click", () => run(fillActiveTab));
run(loadProfile);
