import {
    DeleteObjectCommand,
    GetObjectCommand,
    PutObjectCommand,
    S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Response } from "express";
import { getBucketConfig } from "../config";

import {
    getFormattedBuffer,
    getRandomName,
    IMAGE_CONTENT_TYPE,
} from "../helpers";
import { isNewFor, markPage } from "../helpers/novelty";
import { readPageQuery } from "../helpers/pagination";

import type { RequestWithUser } from "../middleware/Token";
import LectureResolver from "../services/Lecture";
import UserResolver from "../services/User";

const { accesskey, secretkey, region, bucketname } = getBucketConfig();

const s3 = new S3Client({
    credentials: {
        accessKeyId: accesskey,
        secretAccessKey: secretkey,
    },
    region: region,
});

interface LectureDocument {
    _id: unknown;
    topic?: string;
    teacher?: string[];
    lesson?: string[];
    date?: string;
    images?: string[];
    author?: unknown;
    toObject?: () => Record<string, unknown>;
}

const isOwner = (author: unknown, req: RequestWithUser) =>
    Boolean(req.user) &&
    (req.user.role === "admin" || String(author ?? "") === req.user.id);

// Multipart fields arrive as strings; a repeated field arrives as an array.
const toStringArray = (value: unknown): string[] => {
    if (Array.isArray(value)) {
        return value.filter(
            (item): item is string =>
                typeof item === "string" && item.trim().length > 0,
        );
    }

    if (typeof value === "string" && value.trim()) {
        return [value.trim()];
    }

    return [];
};

// The edit form sends the S3 keys it wants to keep as a JSON array, so removed
// images can be deleted from the bucket as well as the record.
const parseKeepImages = (value: unknown): string[] | null => {
    if (Array.isArray(value)) {
        return value.filter((item): item is string => typeof item === "string");
    }

    if (typeof value !== "string") {
        return null;
    }

    try {
        const parsed: unknown = JSON.parse(value);

        return Array.isArray(parsed)
            ? parsed.filter((item): item is string => typeof item === "string")
            : [value];
    } catch {
        return [value];
    }
};

const getImageUrl = async (key: string) =>
    getSignedUrl(s3, new GetObjectCommand({ Bucket: bucketname, Key: key }), {
        expiresIn: 3600,
    });

const uploadImage = async (file: Express.Multer.File) => {
    const buffer = await getFormattedBuffer(file.path);
    const imageName = getRandomName();

    await s3.send(
        new PutObjectCommand({
            Bucket: bucketname,
            Key: imageName,
            Body: buffer,
            // The bytes are re-encoded, so the uploaded mimetype would lie: a PNG
            // from a phone arrived with `image/png` over WebP content.
            ContentType: IMAGE_CONTENT_TYPE,
        }),
    );

    return imageName;
};

const removeImage = async (key: string) => {
    try {
        await s3.send(
            new DeleteObjectCommand({ Bucket: bucketname, Key: key }),
        );
    } catch (e) {
        // A missing object must not keep the lecture record alive.
        console.log("Lecture image delete failed:", key, e);
    }
};

// Multer caps a single file; this caps the batch, so a 130-slide upload gets a
// sentence instead of a half-finished record.
const BATCH_LIMIT_BYTES = 200 * 1024 * 1024;

const batchTooLarge = (files: Express.Multer.File[]) =>
    files.reduce((total, file) => total + (file.size || 0), 0) > BATCH_LIMIT_BYTES;

class LectureController {
    async create(req: RequestWithUser & { files: unknown }, res: Response) {
        const { topic } = req.body;
        const files = Array.isArray(req.files) ? req.files : [];

        if (!topic) {
            return res.status(400).json({
                message: "Incorrect inputs",
                code: "common.invalidInputs",
            });
        }

        if (!req.user) {
            return res.status(401).json({
                message: "Not authorised",
                code: "auth.notAuthorised",
            });
        }

        if (batchTooLarge(files)) {
            return res.status(413).json({
                message: "Batch is larger than 200 MB",
                code: "common.batchTooLarge",
            });
        }

        const imagesNames = [];

        for (const file of files) {
            try {
                imagesNames.push(await uploadImage(file));
            } catch (e) {
                console.log("Lecture image upload failed:", e);

                return res.status(502).json({
                    message: "Image upload failed",
                    code: "common.imageUploadFailed",
                });
            }
        }

        const result = await LectureResolver.create({
            topic,
            teacher: toStringArray(req.body.teacher),
            lesson: toStringArray(req.body.lesson),
            date: req.body.date,
            images: imagesNames,
            author: req.user.id,
        });

        res.json({
            message: "Item created successfully",
            code: "lecture.created",
            payload: result,
        });

        return;
    }

    async update(req: RequestWithUser & { files: unknown }, res: Response) {
        const { id } = req.params;

        const existing = (await LectureResolver.find(
            id,
        )) as LectureDocument | null;

        if (!existing) {
            return res.status(404).json({
                message: "Lecture not found",
                code: "lecture.notFound",
            });
        }

        if (!isOwner(existing.author, req)) {
            return res.status(403).json({
                message: "Not allowed",
                code: "common.forbidden",
            });
        }

        const files = Array.isArray(req.files) ? req.files : [];

        if (batchTooLarge(files)) {
            return res.status(413).json({
                message: "Batch is larger than 200 MB",
                code: "common.batchTooLarge",
            });
        }

        const keepImages = parseKeepImages(req.body.keepImages);
        const existingImages = existing.images ?? [];

        // No keepImages field means a legacy client that only appends.
        const keptImages =
            keepImages === null
                ? existingImages
                : existingImages.filter((image) => keepImages.includes(image));
        const removedImages =
            keepImages === null
                ? []
                : existingImages.filter((image) => !keepImages.includes(image));

        const addedImages = [];

        for (const file of files) {
            try {
                addedImages.push(await uploadImage(file));
            } catch (e) {
                console.log("Lecture image upload failed:", e);

                return res.status(502).json({
                    message: "Image upload failed",
                    code: "common.imageUploadFailed",
                });
            }
        }

        const fields: Record<string, unknown> = {};

        if (req.body.topic !== undefined) {
            fields.topic = req.body.topic;
        }

        if (req.body.teacher !== undefined) {
            fields.teacher = toStringArray(req.body.teacher);
        }

        if (req.body.lesson !== undefined) {
            fields.lesson = toStringArray(req.body.lesson);
        }

        if (req.body.date !== undefined) {
            fields.date = req.body.date;
        }

        if (keepImages !== null || addedImages.length > 0) {
            fields.images = [...keptImages, ...addedImages];
        }

        let result;

        try {
            result = await LectureResolver.update(id, fields);
        } catch (e) {
            console.log("Lecture update failed:", e);

            // The newly uploaded objects are not referenced by any record yet.
            await Promise.all(addedImages.map((image) => removeImage(image)));

            return res.status(500).json({
                message: "Lecture update failed",
                code: "lecture.updateFailed",
            });
        }

        // Delete objects only once the record has stopped pointing at them.
        await Promise.all(removedImages.map((image) => removeImage(image)));

        res.json({
            message: "Lecture updated successfully",
            code: "lecture.updated",
            payload: result,
        });

        return;
    }

    async get(req: RequestWithUser, res: Response) {
        const { id } = req.params;

        const lecture = (await LectureResolver.find(
            id,
        )) as LectureDocument | null;

        if (!lecture) {
            // `code` is the machine-readable reason everywhere else; this one used
            // to carry the HTTP status, which the client must not have to guess.
            return res
                .status(404)
                .json({ message: "Not found", code: "lecture.notFound" });
        }

        const images = await Promise.all(
            (lecture.images ?? []).map((image) => getImageUrl(image)),
        );

        const fields = (lecture.toObject ? lecture.toObject() : { ...lecture }) as Record<
            string,
            unknown
        >;

        // A reader who arrives by a direct link should still learn that the lecture
        // is new; lists carry the flag, and this page did not.
        const seenAt = req.user ? await UserResolver.seenAt(req.user.id) : null;

        // The viewer needs signed URLs; the edit form needs the keys to keep or
        // delete stored objects.
        res.json({
            message: "successful",
            payload: {
                ...fields,
                images,
                imageKeys: lecture.images ?? [],
                isNew: isNewFor(fields?.createdAt as Date | undefined, seenAt),
                seenAt: seenAt?.toISOString() ?? null,
            },
        });

        return;
    }

    // Always one page: a request carrying no parameters asks for page 1 at the
    // default size, so no client has to send a parameter to get an answer it
    // can read.
    async getAll(req: RequestWithUser, res: Response) {
        const query = readPageQuery(req.query);

        const page = await LectureResolver.findPage(query);
        // The badge is decided here rather than on the client: one rule, one place,
        // so a second deployment for another group inherits it unchanged.
        const seenAt = req.user ? await UserResolver.seenAt(req.user.id) : null;
        const items = markPage(page.items, seenAt);

        // The reader's own mark travels with the list: the client needs it to know
        // whether this page has anything new at all, and asking again would be a
        // second query for a value the server already has in hand.
        res.json({
            message: "return lectures",
            payload: { ...page, items, seenAt: seenAt?.toISOString() ?? null },
        });

        return;
    }

    async remove(req: RequestWithUser, res: Response) {
        const id = req.params.id;

        const existing = (await LectureResolver.find(
            id,
        )) as LectureDocument | null;

        if (!existing) {
            return res.status(404).json({
                message: "Lecture not found",
                code: "lecture.notFound",
            });
        }

        if (!isOwner(existing.author, req)) {
            return res.status(403).json({
                message: "Not allowed",
                code: "common.forbidden",
            });
        }

        await Promise.all(
            (existing.images ?? []).map((image) => removeImage(image)),
        );

        const removeLecture = await LectureResolver.delete(id);

        res.json({ message: "Removed successfully", payload: removeLecture });

        return;
    }
}

export default LectureController;
