function dispatchEvents(el) {
  ["input", "change", "blur"].forEach((type) => el.dispatchEvent(new Event(type, { bubbles: true })));
}

function getLabelText(el) {
  const lbl = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest("label");
  if (lbl) return lbl.textContent.trim();
  const td = el.closest("td");
  return td && td.previousElementSibling ? td.previousElementSibling.textContent.trim() : "";
}

// keys are possible id/name values; regex is the label fallback
function findElement(keys, regex, tags) {
  for (const key of keys) {
    for (const el of document.querySelectorAll(`[id="${key}"], [name="${key}"]`)) {
      if (tags.includes(el.tagName) && el.type !== "hidden") return el;
    }
  }
  if (!regex) return null;
  for (const el of document.querySelectorAll(tags.join(","))) {
    if (el.type === "hidden" || el.disabled) continue;
    const parts = [el.id, el.name, el.placeholder || "", getLabelText(el)];
    if (parts.some((p) => regex.test(p))) return el;
  }
  return null;
}

function normalize(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]+/g, " ").trim();
}

const SPELLINGS = [["comilla", "cumilla"], ["jessore", "jashore"], ["bogra", "bogura"], ["barisal", "barishal"], ["chittagong", "chattogram"]];

function compact(text) {
  let result = normalize(text).replace(/ /g, "");
  for (const [old, current] of SPELLINGS) result = result.replace(old, current);
  return result;
}

// exact match first; partial only when the option starts with the value and only one option does
function findOption(select, target) {
  const want = normalize(target);
  if (!want) return null;
  const options = [...select.options].filter((o) => o.value !== "");
  const exact = options.find((o) => normalize(o.textContent) === want || normalize(o.value) === want);
  if (exact) return exact;
  const same = options.filter((o) => compact(o.textContent) === compact(target));
  if (same.length === 1) return same[0];
  // "BTEB" should pick "Bangladesh Technical Education Board (BTEB)".
  const short = options.filter((o) =>
    [...o.textContent.matchAll(/\(([^)]+)\)/g)].some((m) => compact(m[1]) === compact(target))
  );
  if (short.length === 1) return short[0];
  const partial = options.filter((o) => normalize(o.textContent).startsWith(want + " "));
  return partial.length === 1 ? partial[0] : null;
}

function waitFor(check, timeoutMs = 4500) {
  return new Promise((resolve) => {
    const start = Date.now();
    (function poll() {
      const result = check();
      if (result) return resolve(result);
      if (Date.now() - start > timeoutMs) return resolve(false);
      setTimeout(poll, 150);
    })();
  });
}

function formatDate(el, value) {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match || el.type === "date") return value;
  const [, y, m, d] = match;
  const hint = `${el.placeholder || ""} ${getLabelText(el)}`.toLowerCase();
  const format = hint.match(/dd([\/\-.])mm\1yyyy/);
  return format ? [d, m, y].join(format[1]) : value;
}

function setInput(el, value) {
  if (["radio", "checkbox", "file", "hidden"].includes(el.type)) return false;
  if (el.maxLength > 0 && value.length > el.maxLength) return false;
  el.value = value;
  dispatchEvents(el);
  return el.value !== "";
}

async function fillField(data, field, wait) {
  const [key, keys, regex] = field;
  const tags = ["INPUT", "SELECT", "TEXTAREA"];
  const attempt = () => {
    const el = findElement(keys, regex, tags);
    if (!el || el.disabled || el.type === "file") return false;
    if (el.tagName === "SELECT") {
      const option = findOption(el, data[key]);
      if (!option) return false;
      el.value = option.value;
      dispatchEvents(el);
      return true;
    }
    return setInput(el, key === "dob" ? formatDate(el, data[key]) : data[key]);
  };
  return wait ? waitFor(attempt) : attempt();
}

// for NID, birth registration and passport: pick "Yes" first, then type the number
async function fillNumber(value, choiceKey, keys, regex) {
  const choice = findElement([choiceKey], null, ["SELECT"]);
  if (choice) {
    const yes = findOption(choice, "Yes");
    if (!yes) return false;
    choice.value = yes.value;
    dispatchEvents(choice);
  }
  return waitFor(() => {
    const el = findElement(keys, regex, ["INPUT"]);
    return el && !el.disabled && setInput(el, value);
  }, choice ? 2000 : 0);
}

function setFile(keys, regex, dataUrl, filename) {
  const el = findElement(keys, regex, ["INPUT"]);
  if (!el || el.type !== "file" || el.disabled) return false;
  const [header, base64] = dataUrl.split(",");
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const transfer = new DataTransfer();
  transfer.items.add(new File([bytes], filename, { type: header.match(/:(.*?);/)[1] }));
  el.files = transfer.files;
  dispatchEvents(el);
  return true;
}

// [profile key, possible id/name values, label regex, wait for dependent dropdown]
function buildFields() {
  const fields = [
    ["name", ["name", "applicant_name", "fullname"], /applicant.?name|full.?name/i],
    ["name_bn", ["name_bn", "name_bangla", "bn_name", "applicant_name_bn"], /name.*(bangla|bn\b)|আবেদনকারীর নাম/i],
    ["father", ["father", "father_name", "fathername", "fname", "f_name"], /^(?!.*(bn|bangla)).*father/i],
    ["mother", ["mother", "mother_name", "mothername", "mname", "m_name"], /^(?!.*(bn|bangla)).*mother/i],
    ["father_bn", ["father_bn", "fathername_bn"], /father.*(bangla|bn\b)|পিতার নাম/i],
    ["mother_bn", ["mother_bn", "mothername_bn"], /mother.*(bangla|bn\b)|মাতার নাম/i],
    ["nationality", ["nationality"], /nationality/i],
    ["spouse_name", ["spouse_name"], /spouse/i],
    ["dep_status", ["dep_status", "dept_status", "departmental_status"], /departmental.?(status|candidate)/i],
    ["present_careof", ["present_careof"], /present.*care.?of/i],
    ["permanent_careof", ["permanent_careof"], /permanent.*care.?of/i],
    ["is_dictation_required", ["is_dictation_required", "dictation_writer", "writer", "shruti_lekhok"], /dictation|writer|শ্রুতি/i],
    ["dob", ["dob", "date_of_birth", "birth_date"], /date.?of.?birth|(^|[^a-z])dob([^a-z]|$)/i],
    ["gender", ["gender", "sex"], /gender/i],
    ["religion", ["religion"], /religion/i],
    ["marital_status", ["marital_status", "marital"], /marital/i],
    ["quota", ["quota"], /quota/i],
    ["mobile", ["mobile", "mobile_no", "phone"], /^(?!.*(confirm|retype)).*mobile/i],
    ["mobile", ["confirm_mobile", "confirm_mobile_no", "retype_mobile"], /(confirm|retype).?mobile/i],
    ["email", ["email", "email_address"], /e-?mail/i]
  ];

  for (const [prefix, short, word] of [["present", "pre", "present"], ["permanent", "per", "permanent"]]) {
    const add = (part, extra, pattern, wait) => fields.push([
      `${prefix}_${part}`,
      [`${prefix}_${part}`, `${short}_${part}`, ...extra.map((e) => `${prefix}_${e}`)],
      new RegExp(`${word}.*(${pattern})`, "i"),
      wait
    ]);
    add("district", ["district_id", "dist"], "district");
    add("upazila", ["upazila_id", "ps", "thana"], "upazill?a|thana", true);
    add("village", ["address"], "village|road|house");
    add("post", ["post_office", "po"], "post.?office");
    add("postcode", ["post_code", "pcode", "zip"], "post.?code");
  }

  for (const level of ["jsc", "ssc", "hsc", "gra", "mas"]) {
    const word = { gra: "gra(d|duation)?", mas: "mas(ters?)?" }[level] || level;
    const add = (part, pattern, wait) => fields.push([
      `${level}_${part}`,
      [`${level}_${part}`, `${level}_${part}_id`],
      new RegExp(`${word}.*(${pattern})`, "i"),
      wait
    ]);
    add("exam", "exam");
    if (level === "gra" || level === "mas") {
      add("subject", "subject", true);
      add("institute", "institute|university");
      add("duration", "duration");
    } else {
      add("board", "board", true);
      add("roll", "roll");
      if (level === "jsc") add("institute", "institute|school");
      else add("group", "group|subject", true);
    }
    add("result_type", "result.?type", true);
    add("result", "result$|gpa|cgpa", true);
    add("year", "year", true);
  }
  return fields;
}

// "If applicable" boxes keep a section disabled until they are ticked
function tick(box) {
  if (box && !box.checked && !box.disabled) box.click();
  return Boolean(box && box.checked);
}

function enableSection(name, words) {
  let box = document.querySelector(`[name="if_applicable_${name}"]`);
  if (!box) {
    box = [...document.querySelectorAll('input[type="checkbox"]')].find((el) => {
      // never treat the declaration or another special box as an "If applicable" box,
      // and ignore large wrappers that only contain those words somewhere
      if (/declar|agree|info_ok|same|currently/i.test(`${el.id} ${el.name}`)) return false;
      const row = el.closest("tr, fieldset, label, .row, .form-group");
      return row && row.textContent.length < 200 && /if applicable/i.test(row.textContent) && words.test(row.textContent);
    });
  }
  tick(box);
}

// b_day / b_month / b_year dropdowns used by some forms
function fillSplitDate(value) {
  const [year, month, day] = value.split("-");
  const parts = [["b_day", [String(Number(day)), day]], ["b_month", [month, String(Number(month))]], ["b_year", [year]]];
  let done = false;
  for (const [key, candidates] of parts) {
    const select = findElement([key], null, ["SELECT"]);
    if (!select) continue;
    const option = candidates.map((c) => findOption(select, c)).find(Boolean);
    if (option) {
      select.value = option.value;
      dispatchEvents(select);
      done = true;
    }
  }
  return done;
}

// [saved key, form field, fallback selector]
const JOB_FIELDS = [
  ["employment_type", "employment_type", 'select[name*="employ" i], select[name*="job_type" i]'],
  ["designation", "designation", '[name*="desig" i]'],
  ["organization", "organization", '[name*="organi" i]'],
  ["office_address", "office_address", '[name*="office_address" i]'],
  ["job_start_date", "job_start_date", '[name*="start_date" i]'],
  ["job_end_date", "job_end_date", '[name*="end_date" i]'],
  ["job_description", "job_description", 'textarea[name*="desc" i], textarea[name*="resp" i]']
];

function findJobControl(index, field, fallback) {
  return document.querySelector(`[name="job[${index}][${field}]"]`) || document.querySelectorAll(fallback)[index] || null;
}

async function fillExperiences(experiences, record) {
  enableSection("exp", /experience/i);
  // only the first block on the form has "Currently working", so that job goes first
  experiences = [...experiences].sort((a, b) => Boolean(b.currently_working) - Boolean(a.currently_working));
  for (let i = 0; i < experiences.length; i++) {
    const job = experiences[i];
    if (i > 0 && !findJobControl(i, "designation", JOB_FIELDS[1][2])) {
      const button = document.querySelector("#addNewJob") ||
        [...document.querySelectorAll('button, input[type="button"], a')].find((el) => /add (more|new)/i.test(el.textContent || el.value));
      if (button) button.click();
      await waitFor(() => findJobControl(i, "designation", JOB_FIELDS[1][2]), 2000);
    }
    if (job.currently_working) {
      tick(findJobControl(i, "currently_working", '[name*="currently" i]'));
    }
    for (const [key, field, fallback] of JOB_FIELDS) {
      if (!job[key] || (key === "job_end_date" && job.currently_working)) continue;
      const el = findJobControl(i, field, fallback);
      let ok = false;
      if (el && !el.disabled && el.tagName === "SELECT") {
        const option = findOption(el, job[key]);
        if (option) {
          el.value = option.value;
          dispatchEvents(el);
          ok = true;
        }
      } else if (el && !el.disabled) {
        ok = setInput(el, job[key]);
      }
      record(ok, `experience ${i + 1} ${key}`);
    }
  }
}

// only when the user turned this on: answer "Yes" in the Other Qualifications section
function fillOtherQualifications(record) {
  const sections = [...document.querySelectorAll("fieldset, section, table, div")]
    .filter((el) => /other qualification/i.test(el.textContent))
    .map((el) => ({ el, selects: [...el.querySelectorAll("select")] }))
    .filter((s) => s.selects.length && !s.el.querySelector('[name="name"], [name="ssc_exam"]'))
    .sort((a, b) => a.selects.length - b.selects.length);
  if (!sections.length) return record(false, "other qualifications");
  for (const select of sections[0].selects) {
    const option = findOption(select, "Yes");
    if (!option) continue;
    select.value = option.value;
    dispatchEvents(select);
    record(true, "other qualifications");
  }
}

function tickDeclaration() {
  const box = [...document.querySelectorAll('input[type="checkbox"]')].find((el) =>
    /declar|agree|info_ok/i.test(`${el.id} ${el.name}`) || /i declare|true and complete/i.test(getLabelText(el)));
  return tick(box);
}

async function fillTeletalkForm(data) {
  // Teletalk loads the upazila list and field scripts late. Filling earlier loses values.
  const loaded = await waitFor(() => document.readyState === "complete", 20000);
  if (!loaded) throw new Error("The page has not finished loading. Wait or reload it, then fill again.");
  // One second after loading, Teletalk clears the declaration box. Let that happen first.
  const [page] = performance.getEntriesByType("navigation");
  await waitFor(() => !page || (page.loadEventEnd > 0 && performance.now() - page.loadEventEnd > 1500), 3000);
  let filledCount = 0;
  const missed = [];
  const record = (ok, key) => {
    if (ok) filledCount++;
    else if (!missed.includes(key)) missed.push(key);
  };

  const has = (prefix) => ["exam", "roll", "subject", "institute", "result"].some((p) => data[`${prefix}_${p}`] && !(p === "exam" && /^(ssc|hsc)$/.test(prefix)));
  if (has("jsc")) enableSection("jsc", /jsc|class (8|eight)/i);
  if (has("ssc")) enableSection("ssc", /ssc/i);
  if (has("hsc")) enableSection("hsc", /hsc/i);
  if (has("gra")) enableSection("gra", /graduation/i);
  const wantsMasters = Boolean(data.mas_exam || data.mas_subject || data.mas_institute);
  if (wantsMasters) enableSection("mas", /master/i);

  for (const field of buildFields()) {
    const [key, keys, regex, wait] = field;
    if (!data[key]) continue;
    const level = key.slice(0, 3);
    if (["jsc", "ssc", "hsc", "gra", "mas"].includes(level) && !has(level)) continue;
    const exists = findElement(keys, regex, ["INPUT", "SELECT", "TEXTAREA"]);
    // a form without a confirm box should not be reported as a miss
    if (!exists && keys[0] === "confirm_mobile") continue;
    // Only some posts ask for Class 8, so a form without it is not a problem.
    if (!exists && level === "jsc") continue;
    if (key === "dob" && !exists && fillSplitDate(data.dob)) {
      filledCount++;
      continue;
    }
    // a "No" default is not worth reporting when the form lacks the question
    if (!exists && ["is_dictation_required", "dep_status", "nationality"].includes(key)) continue;
    record(await fillField(data, field, wait && exists), key);
  }

  // "No" for birth registration / passport when no number is saved
  for (const [choiceKey, numberKey, keys] of [["breg", "breg_no", ["breg", "birth_reg", "b_reg"]], ["passport", "passport_no", ["passport", "passport_id"]]]) {
    const choice = findElement(keys, null, ["SELECT"]);
    const option = choice && !data[numberKey] && data[choiceKey] && findOption(choice, data[choiceKey]);
    if (option) {
      choice.value = option.value;
      dispatchEvents(choice);
      filledCount++;
    }
  }

  const numbers = [
    ["nid", "nid", ["nid_no", "national_id", "nid"], /national.?id|(^|[^a-z])nid([^a-z]|$)/i],
    ["breg_no", "breg", ["breg_no"], /birth.?reg/i],
    ["passport_no", "passport", ["passport_no"], /passport/i]
  ];
  for (const [key, choiceKey, keys, regex] of numbers) {
    if (data[key]) record(await fillNumber(data[key], choiceKey, keys, regex), key);
  }
  if (data.photoDataUrl) record(setFile(["photo", "applicant_photo", "pic"], /photo/i, data.photoDataUrl, "photo.jpg"), "photo");
  if (data.sigDataUrl) record(setFile(["signature", "sig", "applicant_signature"], /signature/i, data.sigDataUrl, "signature.jpg"), "signature");

  // no separate permanent address saved means it is the same as present
  const hasPermanent = Object.keys(data).some((k) => k.startsWith("permanent_") && data[k]);
  const sameBox = document.querySelector('[name="same_as_present"]');
  if (!hasPermanent && data.present_district && sameBox) record(tick(sameBox), "same as present");

  if (data.experiences?.length) await fillExperiences(data.experiences, record);
  if (data.opt_other_qualifications) fillOtherQualifications(record);
  if (data.opt_declaration) record(tickDeclaration(), "declaration");

  return { ok: filledCount > 0, filledCount, missed };
}

if (!window.teletalkFillerLoaded) {
  window.teletalkFillerLoaded = true;
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg?.type !== "FILL_FORM") return;
    if (!/(^|\.)teletalk\.com\.bd$/.test(location.hostname)) return;
    fillTeletalkForm(msg.data || {})
      .then(sendResponse)
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  });
}
