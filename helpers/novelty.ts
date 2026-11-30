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

export const isNewFor = (createdAt: MaybeDate, seenAt: MaybeDate) => {
    const created = toTime(createdAt);
    const seen = toTime(seenAt);

    if (created === null || seen === null) {
        return false;
    }

    return created > seen;
};
