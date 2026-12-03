import test from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { getFormattedBuffer } from "../helpers";

// Страницы лекций хранятся в WebP: JPEG, который sharp отдаёт по умолчанию,
// занимает в бакете в разы больше при том же виде.
test("getFormattedBuffer returns WebP regardless of the source format", async () => {
    const png = await sharp({
        create: { width: 40, height: 30, channels: 3, background: "#336699" },
    })
        .png()
        .toBuffer();

    const fs = await import("node:fs/promises");
    const os = await import("node:os");
    const path = await import("node:path");

    const file = path.join(await fs.mkdtemp(path.join(os.tmpdir(), "img-")), "slide.png");

    await fs.writeFile(file, png);

    const out = await getFormattedBuffer(file, 40, 30);
    const meta = await sharp(out).metadata();

    assert.equal(meta.format, "webp");

    await fs.unlink(file);
});
