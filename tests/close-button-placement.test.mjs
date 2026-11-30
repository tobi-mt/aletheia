import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const primitives = read("../src/components/surfaces/surface-primitives.tsx");
const app = read("../src/components/aletheia-app.tsx");
const reader = read("../src/components/bible-reader.tsx");

// Walk backwards from a close button to the opening tag of its parent element.
function parentOpeningTag(lines, index) {
  let depth = 0;
  for (let j = index - 1; j >= Math.max(0, index - 80); j -= 1) {
    const line = lines[j];
    const closes = (line.match(/<\/(div|section)>/g) ?? []).length;
    const opens = (line.match(/<(div|section)\b(?![^>]*\/>)/g) ?? []).length;
    depth += closes - opens;
    if (depth < 0) return line.trim();
  }
  return "";
}

test("modal corner close is a true 44px circle that global min-width resets cannot shrink", () => {
  const definition = primitives.slice(primitives.indexOf("export function ModalCornerCloseButton"), primitives.indexOf("export function ToggleSwitch"));
  assert.match(definition, /!absolute right-4 top-4 z-20 !size-11 !min-h-11 !min-w-11/);
  assert.doesNotMatch(app, /<ModalCornerCloseButton [^\n]*className="[^"]*\bsize-(8|9|10)\b/);
});

test("every modal corner close has reserved space so it never overlaps header text", () => {
  const lines = app.split("\n");
  const usages = lines.map((line, index) => ({ line, index })).filter(({ line }) => line.includes("<ModalCornerCloseButton "));
  assert.ok(usages.length >= 20);
  for (const { line, index } of usages) {
    const parent = parentOpeningTag(lines, index);
    const where = `line ${index + 1}: ${parent.slice(0, 120)}`;
    if (/<section\b/.test(parent) || /className="absolute /.test(parent)) continue;
    if (line.includes("!right-0 !top-0")) {
      assert.match(parent, /\bpr-1[46]\b/, where);
    } else {
      assert.match(parent, /\bpr-16\b/, where);
      assert.doesNotMatch(parent, /\bsm:pr-(?:0|1[0-5]|[1-9])\b/, where);
    }
  }
});

test("Bible reader tray closes are 44px and the settings tray keeps its close on screen", () => {
  assert.equal(reader.match(/onClick=\{onClose\} className="grid !size-11 !min-w-11 shrink-0/g)?.length, 4);
  const settings = reader.slice(reader.indexOf("function ReaderSettingsSheet"), reader.indexOf("function TranslationSheet"));
  assert.match(settings, /maxHeight: `calc\(100dvh - \$\{bottomOffset\} - 5\.5rem\)`/);
  assert.match(settings, /flex shrink-0 items-center justify-between/);
  assert.match(settings, /min-h-0 flex-1 space-y-4 overflow-y-auto/);
});
