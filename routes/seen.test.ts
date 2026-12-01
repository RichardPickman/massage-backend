import "../helpers/slowBufferCompat";
import assert from "node:assert/strict";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import test, { after, before } from "node:test";
import * as jwt from "jsonwebtoken";
import errorHandler from "../middleware/ErrorHandle/index";
import UserResolver from "../services/User";
import userRouter from "./userRouter";

process.env.SECRET_KEY = "spec-secret-key";

// The visit mark is the reader's own: it needs a session, and it must record the
// moment of the call rather than trusting a date sent by the client.
const calls: Array<{ id: string; at?: Date }> = [];

UserResolver.markSeen = (async (id: string, at?: Date) => {
    calls.push({ id, at });

    return { seenAt: at ?? new Date() } as never;
}) as typeof UserResolver.markSeen;

const app = express();
let server: Server;
let base = "";

app.use(express.json());
app.use("/api/users", userRouter);
app.use(errorHandler);

before(
    () =>
        new Promise<void>((resolve) => {
            server = app.listen(0, () => {
                const { port } = server.address() as AddressInfo;

                base = `http://127.0.0.1:${port}`;
                resolve();
            });
        }),
);

after(() => {
    server.close();
});

const token = () => jwt.sign({ id: "user-1", email: "a@students.local", role: "user" }, process.env.SECRET_KEY as string);

test("refuses a visit mark without a session", async () => {
    const response = await fetch(`${base}/api/users/seen`, { method: "POST" });

    assert.equal(response.status, 401);
    assert.equal(calls.length, 0);
});

test("records the visit of the signed-in reader", async () => {
    calls.length = 0;

    const response = await fetch(`${base}/api/users/seen`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token()}` },
    });
    const body = (await response.json()) as { payload: { seenAt: string } };

    assert.equal(response.status, 200);
    assert.equal(calls.length, 1);
    assert.equal(calls[0]?.id, "user-1");
    // No date travels with the request: the moment comes from the server clock, so
    // a client with a wrong clock cannot hide a novelty from itself.
    assert.equal(calls[0]?.at, undefined);
    assert.ok(!Number.isNaN(Date.parse(body.payload.seenAt)));
});
