import assert from "node:assert/strict";
import test from "node:test";
import { isNewFor, markPage } from "./novelty";

const now = new Date("2026-11-30T12:00:00Z");
const earlier = new Date("2026-11-29T12:00:00Z");
const later = new Date("2026-12-01T12:00:00Z");

test("marks a record created after the last visit", () => {
    assert.equal(isNewFor(later, now), true);
});

test("leaves a record created before the last visit alone", () => {
    assert.equal(isNewFor(earlier, now), false);
});

test("a record created at the exact moment of the visit is not new", () => {
    // Strictly greater: the visitor has seen the list that contains it.
    assert.equal(isNewFor(now, now), false);
});

test("an undated record is never new", () => {
    // The 27 quizzes that predate the timestamps: a fake date would mark the whole
    // archive as new, and that is worse than no badge at all.
    assert.equal(isNewFor(undefined, now), false);
    assert.equal(isNewFor(null, now), false);
});

test("a reader with no recorded visit gets no badges", () => {
    // First visit: nothing can be "new since last time", and lighting up every
    // lecture teaches the reader to ignore the badge.
    assert.equal(isNewFor(later, null), false);
    assert.equal(isNewFor(later, undefined), false);
});

test("accepts the strings an API round trip produces", () => {
    assert.equal(isNewFor("2026-12-01T12:00:00.000Z", "2026-11-30T12:00:00.000Z"), true);
    assert.equal(isNewFor("2026-11-29T12:00:00.000Z", "2026-11-30T12:00:00.000Z"), false);
});

test("an unparseable date is not a date", () => {
    assert.equal(isNewFor("not a date", now), false);
    assert.equal(isNewFor(now, "not a date"), false);
});

test("markPage turns documents into plain objects with the flag", () => {
    // A mongoose document hides its fields behind toObject(); spreading it directly
    // puts internals on the wire and the client renders nothing.
    const document = {
        createdAt: later,
        toObject: () => ({ _id: "x", title: "Test" }),
    };

    const [row] = markPage([document], now);

    assert.deepEqual(row, { _id: "x", title: "Test", isNew: true });
    assert.equal("toObject" in (row as object), false);
});

test("markPage keeps working when it is handed a plain object", () => {
    const [row] = markPage([{ createdAt: later, title: "Test" }], now);

    assert.deepEqual(row, { createdAt: later, title: "Test", isNew: true });
});
