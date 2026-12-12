import test from "node:test";
import assert from "node:assert/strict";
import { UploadQueue, fileIssue } from "../src/features/admin/shared/upload-queue.ts";
const file = (name: string) => new File(["photo"], name, { type: "image/jpeg", lastModified: 1 });
const tick = () => new Promise(resolve => setTimeout(resolve, 10));
test("uploads continue after failure, max two active, retry keeps the file", async () => {
  let active = 0, peak = 0; let fail = true;
  const queue = new UploadQueue(async f => { active++; peak = Math.max(active, peak); await tick(); active--; if (f.name === "a.jpg" && fail) throw new Error("Connection failed"); }, () => {});
  assert.equal(queue.add([file("a.jpg"), file("b.jpg"), file("c.jpg"), file("a.jpg")]), 1);
  await new Promise(resolve => setTimeout(resolve, 80));
  assert.equal(peak, 2); assert.deepEqual(queue.jobs.map(j => j.state), ["error", "completado", "completado"]);
  fail = false; queue.retry(queue.jobs[0].key); await tick(); await tick();
  assert.ok(queue.jobs.every(j => j.state === "completado"));
});
test("folder filtering and HEIC explanations are explicit", () => {
  assert.match(fileIssue(file("photo.heic"))!, /HEIC\/HEIF/);
  for (const name of ["a.zip", "a.pdf", "a.exe", "a.mov"]) assert.ok(fileIssue(file(name)));
  assert.equal(fileIssue(file("a.jpg")), null);
});
