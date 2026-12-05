import test from "node:test";
import assert from "node:assert/strict";

import {
    getCompanyVerificationDocument,
} from "../src/features/auth/companyVerification/company.verification.document.service.js";

const COMPANY_ID = "00000000-0000-4000-8000-000000000020";
const DOCUMENT_ID = "00000000-0000-4000-8000-000000000030";

const samples = [
    {
        extension: "pdf",
        resourceType: "raw",
        bytes: Buffer.from("%PDF-1.7 test"),
        mime: "application/pdf",
    },
    {
        extension: "jpg",
        resourceType: "image",
        bytes: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
        mime: "image/jpeg",
    },
    {
        extension: "png",
        resourceType: "image",
        bytes: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        mime: "image/png",
    },
    {
        extension: "webp",
        resourceType: "image",
        bytes: Buffer.from("RIFF0000WEBP"),
        mime: "image/webp",
    },
];

const makeDependencies = (sample, overrides = {}) => {
    const document = {
        id: DOCUMENT_ID,
        companyId: COMPANY_ID,
        documentType: "COMMERCIAL_REGISTRATION",
        url: `https://res.cloudinary.com/demo/${sample.resourceType}/authenticated/v1/company-doc.${sample.extension}`,
        publicId: "company-doc",
        resourceType: sample.resourceType,
        company: { name: "Example Company" },
    };
    const cloudinaryAsset = {
        public_id: document.publicId,
        resource_type: sample.resourceType,
        type: "authenticated",
        format: sample.extension,
        secure_url: document.url,
    };
    const queried = [];
    const storageCalls = [];
    const storage = {
        api: {
            resource: async (publicId, options) => {
                storageCalls.push({ method: "api.resource", args: [publicId, options] });
                if (
                    publicId !== cloudinaryAsset.public_id ||
                    options.resource_type !== cloudinaryAsset.resource_type ||
                    options.type !== cloudinaryAsset.type
                ) {
                    throw Object.assign(new Error("Not found"), {
                        error: { http_code: 404 },
                    });
                }
                return { ...cloudinaryAsset };
            },
        },
        utils: {
            private_download_url: (...args) => {
                storageCalls.push({ method: "private_download_url", args });
                return "https://api.cloudinary.com/secure-download";
            },
        },
    };
    return {
        queried,
        document,
        cloudinaryAsset,
        storageCalls,
        storage,
        db: {
            companyDocument: {
                findFirst: async (query) => {
                    queried.push(query);
                    return query.where.id === DOCUMENT_ID &&
                        query.where.companyId === COMPANY_ID
                        ? document
                        : null;
                },
            },
        },
        fetchImpl: async () =>
            new Response(sample.bytes, {
                headers: {
                    "content-type": sample.mime,
                    "content-length": String(sample.bytes.length),
                },
            }),
        ...overrides,
    };
};

for (const sample of samples) {
    test(`verification document retrieval validates and returns ${sample.mime}`, async () => {
        const dependencies = makeDependencies(sample);
        const result = await getCompanyVerificationDocument({
            companyId: COMPANY_ID,
            documentId: DOCUMENT_ID,
            disposition: "attachment",
            ...dependencies,
        });

        assert.equal(result.contentType, sample.mime);
        assert.equal(result.buffer.toString(), sample.bytes.toString());
        assert.match(result.contentDisposition, /^attachment;/);
        assert.match(result.filename, new RegExp(`\\.${sample.extension}$`));
        assert.deepEqual(dependencies.storageCalls[0], {
            method: "api.resource",
            args: [
                dependencies.document.publicId,
                { resource_type: sample.resourceType, type: "authenticated" },
            ],
        });
        assert.equal(dependencies.storageCalls[1].method, "private_download_url");
        assert.equal(dependencies.storageCalls[1].args[2].type, "authenticated");
        assert.ok(dependencies.storageCalls[1].args[2].expires_at > Date.now() / 1000);
        assert.equal(
            dependencies.storageCalls[1].args[1],
            sample.resourceType === "image" ? sample.extension : undefined
        );
        assert.deepEqual(dependencies.queried[0].where, {
            id: DOCUMENT_ID,
            companyId: COMPANY_ID,
        });
    });
}

test("upload assets are fetched through a short-lived signed Cloudinary download URL", async () => {
    const sample = samples[0];
    const dependencies = makeDependencies(sample);
    dependencies.document.url = dependencies.document.url.replace("/authenticated/", "/upload/");
    dependencies.cloudinaryAsset.type = "upload";
    dependencies.cloudinaryAsset.secure_url = dependencies.document.url;
    let fetchedUrl;
    dependencies.fetchImpl = async (url) => {
        fetchedUrl = String(url);
        return new Response(sample.bytes, {
            headers: { "content-type": sample.mime },
        });
    };

    const result = await getCompanyVerificationDocument({
        companyId: COMPANY_ID,
        documentId: DOCUMENT_ID,
        ...dependencies,
    });

    assert.equal(result.contentType, sample.mime);
    assert.equal(fetchedUrl, "https://api.cloudinary.com/secure-download");
    assert.notEqual(fetchedUrl, dependencies.document.url);
    assert.equal(dependencies.storageCalls.length, 2);
    assert.equal(dependencies.storageCalls[0].method, "api.resource");
    assert.equal(dependencies.storageCalls[1].method, "private_download_url");
    assert.equal(dependencies.storageCalls[1].args[2].type, "upload");
    assert.ok(dependencies.storageCalls[1].args[2].expires_at > Date.now() / 1000);
    assert.equal(result.buffer.toString(), sample.bytes.toString());
});

test("verification document retrieval does not return a document owned by another company", async () => {
    const sample = samples[0];
    const dependencies = makeDependencies(sample);

    await assert.rejects(
        getCompanyVerificationDocument({
            companyId: "00000000-0000-4000-8000-000000000099",
            documentId: DOCUMENT_ID,
            ...dependencies,
        }),
        (error) => error.status === 404
    );
    assert.equal(dependencies.queried.length, 1);
});

test("verification document retrieval rejects an HTML error page", async () => {
    const sample = samples[0];
    const dependencies = makeDependencies(sample, {
        fetchImpl: async () =>
            new Response("<html>not found</html>", {
                headers: { "content-type": "text/html" },
            }),
    });

    await assert.rejects(
        getCompanyVerificationDocument({
            companyId: COMPANY_ID,
            documentId: DOCUMENT_ID,
            ...dependencies,
        }),
        (error) => error.status === 415
    );
});

test("verification document retrieval reports an interrupted Cloudinary body transfer", async () => {
    const sample = samples[0];
    const streamError = Object.assign(new Error("socket reset"), {
        code: "ECONNRESET",
    });
    const dependencies = makeDependencies(sample, {
        fetchImpl: async () =>
            new Response(
                new ReadableStream({
                    start(controller) {
                        controller.error(streamError);
                    },
                }),
                { headers: { "content-type": sample.mime } }
            ),
    });

    await assert.rejects(
        getCompanyVerificationDocument({
            companyId: COMPANY_ID,
            documentId: DOCUMENT_ID,
            ...dependencies,
        }),
        (error) =>
            error.status === 502 &&
            error.message === "Connection to document storage was interrupted"
    );
});

test("verification document retrieval retries an interrupted transfer using the same verified asset", async () => {
    const sample = samples[0];
    let fetchCalls = 0;
    const dependencies = makeDependencies(sample, {
        fetchImpl: async () => {
            fetchCalls += 1;
            if (fetchCalls === 1) {
                return new Response(
                    new ReadableStream({
                        start(controller) {
                            controller.error(Object.assign(new Error("socket reset"), {
                                code: "ECONNRESET",
                            }));
                        },
                    }),
                    { headers: { "content-type": sample.mime } }
                );
            }
            return new Response(sample.bytes, {
                headers: { "content-type": sample.mime },
            });
        },
    });

    const result = await getCompanyVerificationDocument({
        companyId: COMPANY_ID,
        documentId: DOCUMENT_ID,
        ...dependencies,
    });

    assert.equal(result.buffer.toString(), sample.bytes.toString());
    assert.equal(fetchCalls, 2);
    assert.equal(
        dependencies.storageCalls.filter((call) => call.method === "private_download_url").length,
        2
    );
});

test("verification document retrieval reports a Cloudinary body transfer timeout", async () => {
    const sample = samples[0];
    const timeoutError = Object.assign(new Error("transfer timed out"), {
        name: "TimeoutError",
    });
    const dependencies = makeDependencies(sample, {
        fetchImpl: async () =>
            new Response(
                new ReadableStream({
                    start(controller) {
                        controller.error(timeoutError);
                    },
                }),
                { headers: { "content-type": sample.mime } }
            ),
    });

    await assert.rejects(
        getCompanyVerificationDocument({
            companyId: COMPANY_ID,
            documentId: DOCUMENT_ID,
            ...dependencies,
        }),
        (error) =>
            error.status === 504 &&
            error.message === "Document storage did not respond in time"
    );
});

test("Cloudinary metadata lookup recovers a delivery type when the saved URL format is unfamiliar", async () => {
    const sample = samples[0];
    const dependencies = makeDependencies(sample);
    dependencies.document.url = "https://assets.example.invalid/legacy/document";

    const result = await getCompanyVerificationDocument({
            companyId: COMPANY_ID,
            documentId: DOCUMENT_ID,
            ...dependencies,
        });

    assert.equal(result.contentType, sample.mime);
    assert.equal(dependencies.storageCalls[0].method, "api.resource");
    assert.equal(dependencies.storageCalls[1].method, "private_download_url");
});

test("private Cloudinary assets are retrieved using the verified private delivery type", async () => {
    const sample = samples[1];
    const dependencies = makeDependencies(sample);
    dependencies.document.url = "https://assets.example.invalid/legacy/document";
    dependencies.cloudinaryAsset.type = "private";

    const result = await getCompanyVerificationDocument({
        companyId: COMPANY_ID,
        documentId: DOCUMENT_ID,
        ...dependencies,
    });

    assert.equal(result.contentType, sample.mime);
    assert.equal(dependencies.storageCalls[0].args[1].type, "authenticated");
    assert.equal(dependencies.storageCalls[1].args[1].type, "upload");
    assert.equal(dependencies.storageCalls[2].args[1].type, "private");
    assert.equal(dependencies.storageCalls[3].method, "private_download_url");
    assert.equal(dependencies.storageCalls[3].args[2].type, "private");
});

test("verification document retrieval reports a missing Cloudinary asset", async () => {
    const sample = samples[0];
    const dependencies = makeDependencies(sample);
    dependencies.storage.api.resource = async () => {
        throw Object.assign(new Error("Not found"), {
            error: { http_code: 404 },
        });
    };

    await assert.rejects(
        getCompanyVerificationDocument({
            companyId: COMPANY_ID,
            documentId: DOCUMENT_ID,
            ...dependencies,
        }),
        (error) =>
            error.status === 404 &&
            error.message.includes("Cloudinary could not find an asset")
    );
});

test("Cloudinary metadata authorization failures are reported without exposing provider details", async () => {
    const sample = samples[0];
    const dependencies = makeDependencies(sample);
    dependencies.storage.api.resource = async () => {
        throw Object.assign(new Error("secret provider response"), {
            error: { http_code: 401, message: "secret provider response" },
        });
    };

    await assert.rejects(
        getCompanyVerificationDocument({
            companyId: COMPANY_ID,
            documentId: DOCUMENT_ID,
            ...dependencies,
        }),
        (error) =>
            error.status === 502 &&
            error.message.includes("Cloudinary API credentials and access") &&
            !error.message.includes("secret provider response")
    );
});

test("verification document retrieval rejects oversized payloads", async () => {
    const sample = samples[0];
    const dependencies = makeDependencies(sample, {
        fetchImpl: async () =>
            new Response(Buffer.alloc(5 * 1024 * 1024 + 1), {
                headers: {
                    "content-type": "application/pdf",
                    "content-length": String(5 * 1024 * 1024 + 1),
                },
            }),
    });

    await assert.rejects(
        getCompanyVerificationDocument({
            companyId: COMPANY_ID,
            documentId: DOCUMENT_ID,
            ...dependencies,
        }),
        (error) => error.status === 413
    );
});

test("verification document retrieval rejects redirects outside Cloudinary", async () => {
    const sample = samples[0];
    const dependencies = makeDependencies(sample, {
        fetchImpl: async () =>
            new Response(null, {
                status: 302,
                headers: { location: "http://127.0.0.1/private" },
            }),
    });

    await assert.rejects(
        getCompanyVerificationDocument({
            companyId: COMPANY_ID,
            documentId: DOCUMENT_ID,
            ...dependencies,
        }),
        (error) => error.status === 502
    );
});
