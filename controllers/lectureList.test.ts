import assert from "node:assert/strict";
import test from "node:test";
import LectureController from "./lectureController";
import type { RequestWithUser } from "../middleware/Token";
import LectureResolver from "../services/Lecture";
import UserResolver from "../services/User";

// The badge is decided on the server so the rule lives in one place. These cases
// pin the two ways it must not fire: a record without a date, and a reader whose
// visit has never been recorded.

const lectureController = new LectureController();

const capture = () => {
    const state: { body?: any } = {};
    const res = {
        json(body: unknown) {
            state.body = body;

            return this;
        },
        status() {
            return this;
        },
    };

    return { state, res };
};

const answerWith = (items: unknown[], seenAt: Date | null) => {
    LectureResolver.findPage = (async () => ({
        items,
        page: 1,
        pages: 1,
        total: items.length,
        limit: 10,
    })) as unknown as typeof LectureResolver.findPage;

    UserResolver.seenAt = (async () => seenAt) as unknown as typeof UserResolver.seenAt;
};

// A mongoose document carries the path on itself as well as in `toObject()`, and
// the controller reads `item.createdAt` — the same shape has to be faked here.
const doc = (extra: Record<string, unknown>) => ({
    ...extra,
    toObject: () => ({ _id: "lecture-1", topic: "Anatomia", ...extra }),
});

test("marks a lecture created after the reader's last visit", async () => {
    answerWith([doc({ createdAt: "2026-11-30T12:00:00.000Z" })], new Date("2026-11-29T12:00:00.000Z"));
    const { state, res } = capture();

    await lectureController.getAll({ user: { id: "u1" }, query: {} } as unknown as RequestWithUser, res as never);

    assert.equal(state.body.payload.items[0].isNew, true);
});

test("leaves a lecture created before the visit alone", async () => {
    answerWith([doc({ createdAt: "2026-11-28T12:00:00.000Z" })], new Date("2026-11-29T12:00:00.000Z"));
    const { state, res } = capture();

    await lectureController.getAll({ user: { id: "u1" }, query: {} } as unknown as RequestWithUser, res as never);

    assert.equal(state.body.payload.items[0].isNew, false);
});

test("an undated lecture is never new", async () => {
    answerWith([doc({})], new Date("2026-11-29T12:00:00.000Z"));
    const { state, res } = capture();

    await lectureController.getAll({ user: { id: "u1" }, query: {} } as unknown as RequestWithUser, res as never);

    assert.equal(state.body.payload.items[0].isNew, false);
});

test("a reader with no recorded visit gets no badges", async () => {
    answerWith([doc({ createdAt: "2026-11-30T12:00:00.000Z" })], null);
    const { state, res } = capture();

    await lectureController.getAll({ user: { id: "u1" }, query: {} } as unknown as RequestWithUser, res as never);

    assert.equal(state.body.payload.items[0].isNew, false);
});
