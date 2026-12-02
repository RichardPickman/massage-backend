const sharp = require("sharp");
import * as fs from "fs";
import * as crypto from "crypto";

// WebP, not the format sharp defaults to: a 130-page lecture as JPEG is tens of
// megabytes in the bucket and as WebP q85 it is 8-15. The text on a slide stays
// crisp at this quality, and the whole archive already stores page images this
// way, so the client gets one format everywhere.
export const IMAGE_CONTENT_TYPE = "image/webp";

export const getFormattedBuffer = async (
  path: string,
  width = 1920,
  height = 1080
) =>
  sharp(fs.readFileSync(path))
    .resize({ height, width, fit: "contain" })
    .webp({ quality: 85 })
    .toBuffer();

export const getRandomName = (bytes = 16) =>
  crypto.randomBytes(bytes).toString("hex");
