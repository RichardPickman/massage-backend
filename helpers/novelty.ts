// "New" is a fact about a reader, not about a record.
//
// A lecture or a quiz is new to somebody when it appeared after the moment that
// person last opened a list. Two rules keep this from lying:
//
//   * no date on the record means no badge. The quizzes that predate this feature
//     carry no `createdAt`, and inventing one from `_id` would mark the whole
//     archive as new on the first day;
//   * no `seenAt` on the reader means no badges either. On the very first visit
//     nothing can be "new since last time", and lighting up all 26 lectures
//     teaches the reader that the badge means nothing.

export type MaybeDate = Date | string | null | undefined;

const toTime = (value: MaybeDate) => {
    if (!value) {
        return null;
    }

    const time = new Date(value).getTime();

    return Number.isNaN(time) ? null : time;
};

/**
 * Turns a page of mongoose documents into plain objects with `isNew` on each.
 *
 * The conversion is the part that is easy to get wrong: adding a field to a
 * document and serialising it puts mongoose internals on the wire and hides the
 * real fields, so `toObject()` is not an optimisation but a requirement. The
 * fallback keeps the helper usable from tests that hand it plain objects.
 */
export const markPage = <T extends { createdAt?: MaybeDate; toObject?: () => object }>(
    items: T[],
    seenAt: MaybeDate,
) =>
    items.map((item) => {
        const plain = typeof item.toObject === "function" ? item.toObject() : item;

        return {
            ...(plain as Record<string, unknown>),
            isNew: isNewFor(item.createdAt, seenAt),
        };
    });

export const isNewFor = (createdAt: MaybeDate, seenAt: MaybeDate) => {
    const created = toTime(createdAt);
    const seen = toTime(seenAt);

    if (created === null || seen === null) {
        return false;
    }

    return created > seen;
};
