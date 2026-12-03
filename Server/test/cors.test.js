import assert from "node:assert/strict";
import { test } from "node:test";

process.env.NODE_ENV = "development";
process.env.CLIENT_URL = "https://client.example.com";
process.env.BACKEND_URL = "http://localhost:3000";

const { default: app } = await import("../src/app.js");

test("CORS allows the development frontend origin for credentialed preflight requests", async () => {
    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));

    try {
        const { port } = server.address();
        const preflight = (origin) => fetch(`http://127.0.0.1:${port}/api/auth/login`, {
            method: "OPTIONS",
            headers: {
                Origin: origin,
                "Access-Control-Request-Method": "POST",
                "Access-Control-Request-Headers": "content-type",
            },
        });
        const devResponse = await preflight("http://localhost:3001");
        const configuredResponse = await preflight("https://client.example.com");
        const backendResponse = await preflight("http://localhost:3000");

        assert.equal(devResponse.headers.get("access-control-allow-origin"), "http://localhost:3001");
        assert.equal(devResponse.headers.get("access-control-allow-credentials"), "true");
        assert.equal(configuredResponse.headers.get("access-control-allow-origin"), "https://client.example.com");
        assert.equal(backendResponse.headers.get("access-control-allow-origin"), null);
    } finally {
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    }
});
