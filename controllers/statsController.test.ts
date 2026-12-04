import assert from "node:assert/strict";
import test from "node:test";
import StatsController from "./statsController";
import type { RequestWithUser } from "../middleware/Token";
import AttemptResolver from "../services/Attempt";

// The mini statistics on a quiz card colour a dot by whether the last attempt was
// passed. That verdict has to travel with the attempt, not with the quiz: the
// threshold stored on the attempt is the one it was actually scored against, and
// raising a quiz's threshold later must not repaint old results.

const statsController = new StatsController();

const capture = () => {
    const state: { body?: any; status?: number } = {};
    const res = {
        json(body: unknown) {
            state.body = body;

            return this;
        },
        status(code: number) {
            state.status = code;

            return this;
        },
    };

    return { state, res };
};

const answerWith = (attempts: unknown[]) => {
    AttemptResolver.findByUser = (async () => attempts) as unknown as typeof AttemptResolver.findByUser;
};

const attempt = (extra: Record<string, unknown>) => ({
    quiz: { _id: "quiz-1", title: "Kleszcze" },
    percent: 80,
    createdAt: new Date("2026-12-01T10:00:00.000Z"),
    ...extra,
});

test("the history carries the verdict of each attempt", async () => {
    answerWith([
        attempt({ percent: 80, passed: true }),
        attempt({ percent: 40, passed: false }),
    ]);

    const { state, res } = capture();

    await statsController.mine({ user: { id: "u1" } } as unknown as RequestWithUser, res as never);

    const history = state.body.payload.quizzes[0].history;

    assert.equal(history[0].passed, true);
    assert.equal(history[1].passed, false);
});

test("an attempt scored before the threshold existed reports no verdict", async () => {
    answerWith([attempt({ passed: undefined })]);

    const { state, res } = capture();

    await statsController.mine({ user: { id: "u1" } } as unknown as RequestWithUser, res as never);

    assert.equal(state.body.payload.quizzes[0].history[0].passed, null);
});

test("the per-quiz statistics carry the verdict too", async () => {
    AttemptResolver.findByUserAndQuiz = (async () => [
        attempt({ passed: true }),
    ]) as unknown as typeof AttemptResolver.findByUserAndQuiz;

    const { state, res } = capture();

    await statsController.forQuiz(
        { user: { id: "u1" }, params: { id: "quiz-1" } } as unknown as RequestWithUser,
        res as never,
    );

    assert.equal(state.body.payload.history[0].passed, true);
});
