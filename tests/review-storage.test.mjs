import test from "node:test";
import assert from "node:assert/strict";
import { newReview } from "../shared/model.mjs";
import { openReviewStorage } from "../src/reviewStorage.mjs";

function storageFor(review) {
  const values = new Map([["cinemastamps.review.v1", JSON.stringify(review)]]);
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test("a stale tab cannot overwrite a note or silently retry its draft", () => {
  const review = newReview();
  review.stamps = [
    { id: "a", kind: "great", time: 7, note: "" },
    { id: "b", kind: "dragging", time: 21, note: "" },
  ];
  const storage = storageFor(review);
  const a = openReviewStorage(storage);
  const b = openReviewStorage(storage);
  const draft = JSON.parse(b.initial);
  draft.stamps[1].note = "Shorten";
  review.stamps[0].note = "Keep";
  a.save(review);
  assert.throws(() => b.save(draft), /reload/i);
  assert.throws(() => b.check(), /copy.*reload/i);
  assert.throws(() => b.save(draft), /reload/i);

  const reopened = openReviewStorage(storage);
  const latest = JSON.parse(reopened.initial);
  assert.deepEqual(latest, review);
  latest.stamps[1].note = draft.stamps[1].note;
  reopened.save(latest);
  assert.deepEqual(JSON.parse(openReviewStorage(storage).initial), latest);
});

test("replayed mount effects and consecutive edits respect the last save", () => {
  const storage = storageFor();
  const a = openReviewStorage(storage);
  const review = newReview();
  a.save(review);
  a.save(review);
  const b = openReviewStorage(storage);
  review.stamps.push({ id: "a", kind: "great", time: 7, note: "" });
  a.save(review);
  assert.throws(() => b.save(JSON.parse(b.initial)), /reload/i);
  assert.deepEqual(JSON.parse(openReviewStorage(storage).initial), review);
});
