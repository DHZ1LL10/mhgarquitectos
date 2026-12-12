import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
test("property steps preserve state and save before photos without replacing the gallery", () => {
  const form = readFileSync(new URL("../src/features/admin/PropertyForm.tsx", import.meta.url), "utf8");
  assert.equal((form.match(/hidden=\{step !== [0-5]\}/g) || []).length, 7);
  assert.match(form, /onSave\(\{ \.\.\.propertyInput\(draft\), status: "draft" \}, true\)/);
  assert.match(form, /onClick=\{\(\) => void navigate\(index\)\}/);
  const editor = readFileSync(new URL("../src/features/admin/properties/PropertyEditorView.tsx", import.meta.url), "utf8");
  assert.match(editor, /setSavedId\(saved.id\)/); assert.doesNotMatch(editor, /replace_images/);
});
