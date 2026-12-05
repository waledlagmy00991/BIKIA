import cloudinary from "../../../config/cloudinary.js";
import { prisma } from "../../../config/db.js";
import generateError from "../../../utils/generate.error.js";

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const CLOUDINARY_TRANSFER_TIMEOUT_MS = 60_000;
const MAX_CLOUDINARY_TRANSFER_ATTEMPTS = 2;
const MIME_BY_FORMAT = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
};
const DOCUMENT_LABELS = {
    COMMERCIAL_REGISTRATION: "Commercial Registration",
    TAX_REGISTRATION: "Tax Registration",
};
const MIME_EXTENSIONS = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
};

const getDeliveryTypeHint = (url) => {
    try {
        const match = new URL(url).pathname.match(
            /\/(?:image|raw)\/(upload|private|authenticated)\//
        );
        return match?.[1] ?? null;
    } catch {
        return null;
    }
};

const getCloudinaryErrorStatus = (error) =>
    error?.error?.http_code ?? error?.http_code ?? error?.status;

const getCloudinaryAsset = async ({ document, storage }) => {
    if (!document.publicId?.trim()) {
        throw generateError("The saved verification document has no Cloudinary public ID", 422);
    }
    if (!["image", "raw"].includes(document.resourceType)) {
        throw generateError("This Cloudinary resource type is not supported for verification documents", 415);
    }

    const deliveryTypeHint = getDeliveryTypeHint(document.url);
    const deliveryTypes = [
        ...new Set([
            deliveryTypeHint,
            "authenticated",
            "upload",
            "private",
        ].filter(Boolean)),
    ];

    for (const deliveryType of deliveryTypes) {
        let asset;
        try {
            asset = await storage.api.resource(
                document.publicId,
                {
                    resource_type: document.resourceType,
                    type: deliveryType,
                }
            );
        } catch (error) {
            if (getCloudinaryErrorStatus(error) === 404) continue;
            console.error("[company-verification-document] Cloudinary metadata request failed", {
                status: getCloudinaryErrorStatus(error) ?? null,
            });
            throw generateError(
                "Unable to verify the saved document with Cloudinary. Check server-side Cloudinary API credentials and access.",
                502
            );
        }
        if (
            asset.public_id !== document.publicId ||
            asset.resource_type !== document.resourceType ||
            asset.type !== deliveryType
        ) {
            throw generateError("Cloudinary returned metadata that does not match the saved document", 502);
        }
        return asset;
    }

    console.error("[company-verification-document] Cloudinary asset not found", { status: 404 });
    throw generateError("Cloudinary could not find an asset for the saved public ID and supported delivery types", 404);
};

const detectMimeType = (buffer) => {
    if (buffer.subarray(0, 5).toString("ascii") === "%PDF-") return "application/pdf";
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
    if (
        buffer.subarray(0, 8).equals(
            Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
        )
    ) {
        return "image/png";
    }
    if (
        buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
        buffer.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
        return "image/webp";
    }
    return null;
};

const readLimitedBody = async (response) => {
    const declaredLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_DOCUMENT_BYTES) {
        throw generateError("Verification document exceeds the 5MB limit", 413);
    }

    if (!response.body) {
        throw generateError("Stored verification document is empty", 502);
    }

    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_DOCUMENT_BYTES) {
            await reader.cancel();
            throw generateError("Verification document exceeds the 5MB limit", 413);
        }
        chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks, size);
};

const isCloudinaryHost = (hostname) =>
    hostname === "cloudinary.com" ||
    hostname.endsWith(".cloudinary.com") ||
    hostname === "cloudinary.net" ||
    hostname.endsWith(".cloudinary.net");

const fetchFromCloudinary = async (url, fetchImpl) => {
    const signal = AbortSignal.timeout(CLOUDINARY_TRANSFER_TIMEOUT_MS);
    let target = new URL(url);

    for (let redirects = 0; redirects <= 3; redirects += 1) {
        if (target.protocol !== "https:" || !isCloudinaryHost(target.hostname.toLowerCase())) {
            throw generateError("Document storage returned an invalid location", 502);
        }

        const response = await fetchImpl(target.href, {
            redirect: "manual",
            signal,
        });
        if ([301, 302, 303, 307, 308].includes(response.status)) {
            const location = response.headers.get("location");
            if (!location || redirects === 3) {
                throw generateError("Unable to retrieve the stored verification document", 502);
            }
            await response.body?.cancel();
            target = new URL(location, target);
            continue;
        }

        if (response.url && !isCloudinaryHost(new URL(response.url).hostname.toLowerCase())) {
            throw generateError("Document storage returned an invalid location", 502);
        }
        return response;
    }

    throw generateError("Unable to retrieve the stored verification document", 502);
};

const safeFilename = (companyName, documentType, extension) => {
    const clean = (value) =>
        String(value)
            .replace(/[\u0000-\u001f\u007f/\\:"*?<>|]/g, "-")
            .replace(/\s+/g, "-")
            .trim()
            .slice(0, 80);

    const companySegment = clean(companyName) || "Company";
    const documentSegment = clean(DOCUMENT_LABELS[documentType] ?? "Verification Document");
    return `${companySegment}-${documentSegment}.${extension}`;
};

const contentDisposition = (disposition, filename) => {
    const fallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
    const encoded = encodeURIComponent(filename).replace(/[!'()*]/g, (character) =>
        `%${character.charCodeAt(0).toString(16).toUpperCase()}`
    );
    return `${disposition}; filename="${fallback}"; filename*=UTF-8''${encoded}`;
};

const buildSourceUrl = ({ asset, storage }) => {
    if (!["upload", "private", "authenticated"].includes(asset.type)) {
        throw generateError("Cloudinary returned an unsupported delivery type", 415);
    }

    return storage.utils.private_download_url(
        asset.public_id,
        asset.resource_type === "image" ? asset.format : undefined,
        {
            resource_type: asset.resource_type,
            type: asset.type,
            expires_at: Math.floor(Date.now() / 1000) + 120,
            attachment: false,
        }
    );
};

const isCloudinaryTransferTimeout = (error, errorCode) =>
    error?.name === "TimeoutError" ||
    error?.name === "AbortError" ||
    errorCode === "ETIMEDOUT" ||
    errorCode === "UND_ERR_CONNECT_TIMEOUT" ||
    errorCode === "UND_ERR_BODY_TIMEOUT";

const isCloudinaryTransferInterruption = (errorCode) =>
    typeof errorCode === "string" &&
    (/^UND_ERR_/.test(errorCode) ||
        ["ECONNRESET", "EPIPE", "ENETUNREACH", "ECONNREFUSED"].includes(errorCode));

const retrieveCloudinaryDocument = async ({ asset, storage, fetchImpl }) => {
    for (let attempt = 1; attempt <= MAX_CLOUDINARY_TRANSFER_ATTEMPTS; attempt += 1) {
        try {
            const sourceUrl = buildSourceUrl({ asset, storage });
            const upstream = await fetchFromCloudinary(sourceUrl, fetchImpl);
            if (!upstream.ok) {
                console.error("[company-verification-document] Cloudinary delivery returned an error", {
                    status: upstream.status,
                });
                throw generateError(
                    upstream.status === 404
                        ? "Cloudinary could not find the stored document. Its saved reference or delivery settings may not match the asset."
                        : "Unable to retrieve the stored verification document",
                    upstream.status === 404 ? 404 : 502
                );
            }

            const responseType = upstream.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
            if (
                responseType &&
                responseType !== "application/octet-stream" &&
                !Object.prototype.hasOwnProperty.call(MIME_EXTENSIONS, responseType)
            ) {
                throw generateError("Stored verification document is not a supported file", 415);
            }

            return {
                buffer: await readLimitedBody(upstream),
                responseType,
            };
        } catch (error) {
            if (error?.status) throw error;

            const errorCode = error?.cause?.code ?? error?.code ?? null;
            const timedOut = isCloudinaryTransferTimeout(error, errorCode);
            const interrupted = isCloudinaryTransferInterruption(errorCode);
            console.error("[company-verification-document] Cloudinary document transfer failed", {
                attempt,
                errorName: error?.name ?? "Error",
                errorCode,
            });

            if ((timedOut || interrupted) && attempt < MAX_CLOUDINARY_TRANSFER_ATTEMPTS) {
                continue;
            }
            if (timedOut) {
                throw generateError("Document storage did not respond in time", 504);
            }
            if (interrupted) {
                throw generateError("Connection to document storage was interrupted", 502);
            }
            throw generateError("Unable to retrieve the stored verification document", 502);
        }
    }

    throw generateError("Unable to retrieve the stored verification document", 502);
};

const getCompanyVerificationDocument = async ({
    companyId,
    documentId,
    disposition = "inline",
    db = prisma,
    storage = cloudinary,
    fetchImpl = globalThis.fetch,
}) => {
    if (!["inline", "attachment"].includes(disposition)) {
        throw generateError("Invalid document disposition", 400);
    }

    const document = await db.companyDocument.findFirst({
        where: { id: documentId, companyId },
        select: {
            id: true,
            documentType: true,
            url: true,
            publicId: true,
            resourceType: true,
            company: { select: { name: true } },
        },
    });
    if (!document) {
        throw generateError("Verification document not found", 404);
    }
    const asset = await getCloudinaryAsset({ document, storage });
    const format = asset.format?.toLowerCase();
    if (!format || !Object.prototype.hasOwnProperty.call(MIME_BY_FORMAT, format)) {
        throw generateError("This verification document format is not supported", 415);
    }
    const { buffer, responseType } = await retrieveCloudinaryDocument({
        asset,
        storage,
        fetchImpl,
    });
    const contentType = detectMimeType(buffer);
    if (!contentType || contentType !== MIME_BY_FORMAT[format]) {
        throw generateError("Stored verification document has an invalid file format", 415);
    }
    if (responseType && responseType !== "application/octet-stream" && responseType !== contentType) {
        throw generateError("Stored verification document has an invalid content type", 415);
    }

    const extension = MIME_EXTENSIONS[contentType];
    const filename = safeFilename(document.company.name, document.documentType, extension);

    return {
        buffer,
        contentType,
        filename,
        contentDisposition: contentDisposition(disposition, filename),
    };
};

export {
    getCompanyVerificationDocument,
    detectMimeType,
    getCloudinaryAsset,
    fetchFromCloudinary,
};
