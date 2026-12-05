import "dotenv/config";
import cloudinary from "../src/config/cloudinary.js";
import { prisma } from "../src/config/db.js";

const applyChanges = process.argv.includes("--apply");
const confirmChanges = process.argv.includes("--confirm-cloudinary-access-change");
const deliveryTypeFromUrl = (url) =>
    new URL(url).pathname.match(/\/(?:image|raw|video)\/(upload|private|authenticated)\//)?.[1];

const secureUrl = (document, asset) => {
    if (asset.secure_url) return asset.secure_url;

    const url = new URL(document.url);
    const authenticatedPath = url.pathname.replace(
        /\/(image|raw)\/upload\//,
        "/$1/authenticated/"
    );
    if (authenticatedPath === url.pathname) {
        throw new Error("Stored Cloudinary URL does not use upload delivery.");
    }

    url.pathname = authenticatedPath;
    return url.toString();
};

const main = async () => {
    if (applyChanges && !confirmChanges) {
        console.error("Refusing to apply storage changes without --confirm-cloudinary-access-change.");
        process.exitCode = 1;
        return;
    }

    const documents = await prisma.companyDocument.findMany({
        select: {
            id: true,
            publicId: true,
            resourceType: true,
            url: true,
        },
    });
    const publicDocuments = documents.filter(
        (document) => deliveryTypeFromUrl(document.url) === "upload"
    );

    if (!applyChanges) {
        console.log(
            `Dry run: ${publicDocuments.length} existing company verification document(s) need authenticated delivery. No changes were made. Re-run with --apply --confirm-cloudinary-access-change only after validating in a safe environment.`
        );
        return;
    }

    let secured = 0;
    let failed = 0;
    for (const document of publicDocuments) {
        try {
            let asset;
            try {
                asset = await cloudinary.api.resource(
                    document.publicId,
                    {
                        resource_type: document.resourceType,
                        type: "authenticated",
                    }
                );
            } catch {
                asset = await cloudinary.uploader.rename(
                    document.publicId,
                    document.publicId,
                    {
                        resource_type: document.resourceType,
                        type: "upload",
                        to_type: "authenticated",
                        invalidate: true,
                    }
                );
            }

            await prisma.companyDocument.update({
                where: { id: document.id },
                data: { url: secureUrl(document, asset) },
            });
            secured += 1;
        } catch {
            failed += 1;
            console.error(`Could not secure verification document ${document.id}.`);
        }
    }

    console.log(`Secured ${secured} document(s); ${failed} failed.`);
    if (failed) process.exitCode = 1;
};

try {
    await main();
} finally {
    await prisma.$disconnect();
}
