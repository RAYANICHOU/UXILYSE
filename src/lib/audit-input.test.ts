import assert from "node:assert/strict";
import { test } from "node:test";
import { AuditInputSchema } from "./audit-input.ts";

const validImage = {
  name: "capture.jpg",
  mime: "image/jpeg",
  dataBase64: Buffer.alloc(24).toString("base64"),
};

test("accepts compressed JPEG and PNG captures", () => {
  assert.equal(
    AuditInputSchema.parse({
      images: [validImage, { ...validImage, mime: "image/png" }],
    }).images.length,
    2,
  );
});

test("rejects unsupported image types and malformed base64", () => {
  assert.throws(() =>
    AuditInputSchema.parse({
      images: [{ ...validImage, mime: "image/svg+xml" }],
    }),
  );
  assert.throws(() =>
    AuditInputSchema.parse({
      images: [{ ...validImage, dataBase64: "not-valid-base64-!!!" }],
    }),
  );
});

test("rejects image payloads that exceed the aggregate request budget", () => {
  const image = { ...validImage, dataBase64: "A".repeat(526_000) };
  assert.throws(() => AuditInputSchema.parse({ images: [image, image, image, image] }));
});
