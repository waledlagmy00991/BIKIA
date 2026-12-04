import assert from "node:assert/strict";
import { test } from "node:test";
import app from "../src/app.js";
import { prisma } from "../src/config/db.js";

test("listing categories are publicly readable and only include active categories", async () => {
    const originalFindMany = prisma.materialCategory.findMany;
    let query;
    prisma.materialCategory.findMany = async (args) => {
        query = args;
        return [{ id: "category-1", name: "Metals", isActive: true }];
    };

    const server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));

    try {
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api/listings/categories`);
        const body = await response.json();

        assert.equal(response.status, 200);
        assert.deepEqual(query.where, { eligibility: "ALLOWED", isActive: true });
        assert.equal(body.success, true);
        assert.deepEqual(body.data, [{ id: "category-1", name: "Metals", isActive: true }]);
    } finally {
        prisma.materialCategory.findMany = originalFindMany;
        await new Promise((resolve, reject) => {
            server.close((error) => error ? reject(error) : resolve());
        });
    }
});
