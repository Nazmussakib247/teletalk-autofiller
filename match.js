// Used by the popup and the page script to pick a dropdown option by its text.

const LEVELS = ["jsc", "ssc", "hsc", "gra", "mas"];

function normalize(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9\u0980-\u09ff]+/g, " ").trim();
}

const SPELLINGS = [
  ["comilla", "cumilla"], ["jessore", "jashore"], ["bogra", "bogura"], ["barisal", "barishal"],
  ["chittagong", "chattogram"], ["gaibanda", "gaibandha"], ["gobidaganj", "gobindaganj"]
];

// the same choice is written differently on some forms
const SAME_CHOICE = [["not applicable", "non quota"], ["diploma in engineering", "diploma in"]];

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
  const names = SAME_CHOICE.find((group) => group.includes(want));
  const renamed = names && options.find((o) => names.includes(normalize(o.textContent)));
  if (renamed) return renamed;
  // "BTEB" should pick "Bangladesh Technical Education Board (BTEB)".
  const short = options.filter((o) =>
    [...o.textContent.matchAll(/\(([^)]+)\)/g)].some((m) => compact(m[1]) === compact(target))
  );
  if (short.length === 1) return short[0];
  const partial = options.filter((o) => normalize(o.textContent).startsWith(want + " "));
  return partial.length === 1 ? partial[0] : null;
}
