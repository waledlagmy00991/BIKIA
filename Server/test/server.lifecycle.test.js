import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { startServer } from "../src/server.js";

test("server startup starts the worker and shutdown drains HTTP and worker before disconnecting", async () => {
    const events = [];
    const signals = new EventEmitter();
    const errors = [];
    let closeHttp;
    let finishWorkerStop;
    const server = {
        close(callback) {
            events.push("http-close");
            closeHttp = callback;
        },
    };
    const application = {
        listen(port, callback) {
            events.push(`listen:${port}`);
            callback();
            return server;
        },
    };

    const runtime = await startServer({
        application,
        connectDatabase: async () => events.push("database-connect"),
        disconnectDatabase: async () => events.push("database-disconnect"),
        startWorker: () => {
            events.push("worker-start");
            return () => {
                events.push("worker-stop");
                return new Promise((resolve) => {
                    finishWorkerStop = resolve;
                });
            };
        },
        signals,
        port: 0,
        logger: {
            log() {},
            error(...args) {
                errors.push(args);
            },
        },
    });

    assert.deepEqual(events, ["database-connect", "worker-start", "listen:0"]);
    signals.emit("SIGTERM");
    assert.ok(events.includes("http-close"));
    assert.ok(events.includes("worker-stop"));

    let shutdownFinished = false;
    const shutdown = runtime.shutdown("SIGTERM").then(() => {
        shutdownFinished = true;
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(shutdownFinished, false);
    assert.equal(events.includes("database-disconnect"), false);

    finishWorkerStop();
    closeHttp();
    await shutdown;

    assert.equal(shutdownFinished, true);
    assert.equal(events[events.length - 1], "database-disconnect");
    assert.deepEqual(errors, []);
});

test("SIGINT shutdown closes the HTTP server and rejects new requests", async () => {
    const signals = new EventEmitter();
    const application = createServer((request, response) => {
        response.end("ready");
    });
    const runtime = await startServer({
        application,
        connectDatabase: async () => {},
        disconnectDatabase: async () => {},
        startWorker: () => async () => {},
        signals,
        port: 0,
        logger: {
            log() {},
            error() {},
        },
    });
    await new Promise((resolve) => runtime.server.once("listening", resolve));
    const address = runtime.server.address();
    const url = `http://127.0.0.1:${address.port}`;

    const response = await fetch(url, { headers: { connection: "close" } });
    assert.equal(await response.text(), "ready");

    signals.emit("SIGINT");
    await runtime.shutdown("SIGINT");
    await assert.rejects(fetch(url));
});
