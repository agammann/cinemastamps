const STORAGE = "cinemastamps.review.v1";

export class ReviewConflict extends Error {}

export function openReviewStorage(storage) {
  let saved = storage.getItem(STORAGE);
  function check() {
    if (storage.getItem(STORAGE) !== saved)
      throw new ReviewConflict(
        "This review changed in another tab. Your changes were not saved. Copy any open draft and export any unsaved notes, then reload and try again.",
      );
  }
  return {
    initial: saved,
    check,
    save(review, connected = false) {
      const next = JSON.stringify(review);
      if (!connected) check();
      storage.setItem(STORAGE, next);
      saved = next;
    },
  };
}
