import e from "express";
import Multer from "multer";
import lectureController from "../controllers/lectureController";
import JwtMiddleware from "../middleware/Token";

const lecture = new lectureController();

const router = e();

// A lecture is a pile of pages: the largest one in production has 62 of them, so
// 150 files and 200 MB per batch leave room for a 130-slide lecture from a phone
// with headroom. Without an explicit limit Multer accepts any size, and the
// failure then surfaces as a broken upload instead of a message.
export const MAX_LECTURE_FILES = 150;
export const MAX_LECTURE_BATCH_BYTES = 200 * 1024 * 1024;

const upload = Multer({
    dest: "./static/lectures",
    limits: { files: MAX_LECTURE_FILES, fileSize: 10 * 1024 * 1024 },
});

router.post(
    "/create",
    JwtMiddleware,
    upload.array("images", MAX_LECTURE_FILES),
    lecture.create,
);
// Reading is signed-in only: the content is for a class, and an open list is an
// open door for automated traffic.
router.get("/all", JwtMiddleware, lecture.getAll);
router.put(
    "/update/:id",
    JwtMiddleware,
    upload.array("images", MAX_LECTURE_FILES),
    lecture.update,
);
router.delete("/remove/:id", JwtMiddleware, lecture.remove);

router.get("/:id", JwtMiddleware, lecture.get);

export default router;
