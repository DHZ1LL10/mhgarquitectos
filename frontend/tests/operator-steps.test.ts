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

test("gallery keeps explicit selection, cover, confirmed bulk deletion and accessible reorder controls", () => {
  const media = readFileSync(new URL("../src/features/admin/shared/MediaEditor.tsx", import.meta.url), "utf8");
  assert.match(media, /checked=\{selected.includes\(image.id\)\}/);
  assert.match(media, /selected.length === 1/);
  assert.match(media, /confirmDelete\.current\?\.showModal/);
  assert.equal((media.match(/action\("remove"\)/g) || []).length, 1);
  assert.match(media, /confirmDelete\.current\?\.close\(\); void action\("remove"\)/);
  assert.match(media, /for \(const imageId of selected\)/);
  assert.match(media, /completed\+\+/);
  assert.match(media, /setSelected\(previous => previous.filter/);
  assert.match(media, /`\$\{base\}\/reorder`/);
  assert.match(media, /Mover antes/);
  assert.match(media, /Mover después/);
  assert.match(media, /draggable=\{!busy\}/);
  const css = readFileSync(new URL("../src/features/admin/admin.module.css", import.meta.url), "utf8");
  assert.match(css, /\.formSection\[hidden\]\s*\{\s*display:none/);
  assert.match(css, /\.mediaGrid\s*\{[^}]*repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(css, /max-width:1000px.*repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /max-width:380px.*grid-template-columns:1fr/);
});

test("operator permissions have unique controls and assignment guards preserve read-only access", () => {
  const source = (file: string) => readFileSync(new URL(`../src/features/admin/${file}`, import.meta.url), "utf8");
  const permissions = [...source("users/UserEditor.tsx").matchAll(/permission: "([a-z_.]+)"/g)].map(match => match[1]);
  assert.equal(new Set(permissions).size, permissions.length);
  assert.match(source("appointments/AppointmentDetailView.tsx"), /item.assigned_user_id === user.id/);
  assert.match(source("kitchens/KitchenDetailView.tsx"), /!can\(user, "clients.view"\)/);
  assert.match(source("shared/Assignment.tsx"), /assigned !== user.id/);
  for (const file of ["appointments/AppointmentsView.tsx", "kitchens/KitchensView.tsx"]) {
    assert.match(source(file), /appointments.manage_assigned.*\? "mine" : "all"/);
    assert.match(source(file), /scope=\$\{scope\}/);
  }
});
