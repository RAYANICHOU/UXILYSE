import { z } from "zod";

const MAX_IMAGE_BASE64_CHARS = 600_000;
const MAX_TOTAL_IMAGE_BASE64_CHARS = 2_100_000;
const BASE64_PATTERN = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

const ImageSchema = z.object({
  name: z.string().max(180),
  mime: z.enum(["image/jpeg", "image/png"]),
  dataBase64: z
    .string()
    .min(32)
    .max(MAX_IMAGE_BASE64_CHARS)
    .regex(BASE64_PATTERN, "Image data must be valid base64"),
});

export const AuditInputSchema = z
  .object({
    url: z.string().max(2000).optional(),
    images: z.array(ImageSchema).max(4).default([]),
  })
  .superRefine(({ images }, ctx) => {
    const totalImageChars = images.reduce((total, image) => total + image.dataBase64.length, 0);
    if (totalImageChars > MAX_TOTAL_IMAGE_BASE64_CHARS) {
      ctx.addIssue({
        code: "custom",
        path: ["images"],
        message: "Combined image data exceeds the request limit",
      });
    }
  });

export type AuditInput = z.infer<typeof AuditInputSchema>;
