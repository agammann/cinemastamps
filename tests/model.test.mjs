import test from "node:test";
import assert from "node:assert/strict";
import {
  canRestoreFile,
  exportReview,
  newReview,
  timecode,
  validStamp,
  validateVideoUrl,
  companionBase,
  pairingBase,
} from "../shared/model.mjs";
test("only compatible local files can be offered for review restoration", () => {
  const file = { name: "cut.mp4", size: 100 };
  const saved = { kind: "file", needsFile: true, name: file.name };
  // Older reviews and disconnected uploads have no recorded file size.
  assert.equal(canRestoreFile(saved, file), true);
  assert.equal(canRestoreFile({ ...saved, size: 100 }, file), true);
  assert.equal(canRestoreFile({ ...saved, size: 101 }, file), false);
  assert.equal(canRestoreFile({ ...saved, name: "other.mp4" }, file), false);
  assert.equal(canRestoreFile({ ...saved, needsFile: false }, file), false);
  assert.equal(canRestoreFile({ ...saved, kind: "url" }, file), false);
});
test("timecode handles hours, zero and invalid values", () => {
  assert.equal(timecode(0), "00:00");
  assert.equal(timecode(61.9), "01:01");
  assert.equal(timecode(3661), "01:01:01");
  assert.equal(timecode(NaN), "00:00");
});
test("exports sort feedback, preserve precise times and exclude connection credentials", () => {
  const review = newReview();
  review.token = "secret";
  review.stamps = [
    { id: "b", kind: "great", time: 12.345, note: 'Good, "timing"\nKeep it' },
    { id: "a", kind: "confusing", time: 2, note: "=SUM(A1)" },
  ];
  const csv = exportReview(review, "csv");
  assert.ok(csv.indexOf("Confusing") < csv.indexOf("Great moment"));
  assert.ok(csv.includes("12.345"));
  assert.ok(csv.includes('""timing""'));
  assert.ok(csv.includes("'=SUM"));
  const json = JSON.parse(exportReview(review, "json"));
  assert.equal(json.token, undefined);
  assert.equal(json.stamps[1].time, 12.345);
});
test("rejects invalid time and executable video URL schemes", () => {
  assert.equal(
    Boolean(validStamp({ id: "a", kind: "great", time: -1, note: "" })),
    false,
  );
  assert.throws(() => validateVideoUrl("javascript:alert(1)"));
  assert.throws(() =>
    validateVideoUrl("https://user:password@example.com/movie.mp4"),
  );
  assert.equal(
    validateVideoUrl("https://example.com/movie.mp4"),
    "https://example.com/movie.mp4",
  );
});

test("pairing prefers the configured public origin and retains older companion fallback", () => {
  const addresses = ["http://192.0.2.20:4318"];
  assert.equal(pairingBase("http://127.0.0.1:14318", {
    publicBase: "http://127.0.0.1:14318/", addresses,
  }), "http://127.0.0.1:14318");
  assert.equal(pairingBase("http://127.0.0.1:14318", {
    publicBase: "https://screening.example:8443", addresses,
  }), "https://screening.example:8443");
  assert.equal(pairingBase("http://127.0.0.1:14318", { addresses: [] }), "http://127.0.0.1:14318");
  assert.equal(pairingBase("http://127.0.0.1:14318", { addresses }), addresses[0]);
  assert.equal(pairingBase("http://192.0.2.30:14318", { addresses }), "http://192.0.2.30:14318");
  assert.equal(pairingBase("http://127.0.0.1:14318", {}), "http://127.0.0.1:14318");
  assert.equal(companionBase("not a URL"), "");
  assert.equal(companionBase("https://screening.example/path"), "");
});
