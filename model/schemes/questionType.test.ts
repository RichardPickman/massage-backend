import test from "node:test";
import assert from "node:assert/strict";
import questionModel from "./Question";

// Old questions have no `type`, and they must keep working as single choice
// instead of being migrated or rejected.
test("a question without a type reads as single choice", async () => {
    const question = new questionModel({
        question: "Które narzędzie służy do usuwania kamienia?",
        answers: [
            { id: "a", text: "Kiretka" },
            { id: "b", text: "Kleszcze" },
        ],
        correctAnswers: ["a"],
    });

    await question.validate();

    assert.equal(question.type, "single");
});

test("a multiple-choice question keeps its type", async () => {
    const question = new questionModel({
        question: "Pacjentowi po ekstrakcji należy zalecić:",
        answers: [
            { id: "a", text: "Nie palić" },
            { id: "b", text: "Nie pić alkoholu" },
            { id: "c", text: "Unikać wysiłku" },
            { id: "d", text: "Płukać intensywnie" },
        ],
        correctAnswers: ["a", "b", "c"],
        type: "multiple",
    });

    await question.validate();

    assert.equal(question.type, "multiple");
});

test("an unknown type is refused", async () => {
    const question = new questionModel({
        question: "?",
        answers: [{ id: "a", text: "?" }],
        correctAnswers: ["a"],
        type: "drag-drop",
    });

    await assert.rejects(() => question.validate());
});
