import cloudinary from "../config/cloudinary.js";
import { Readable } from "node:stream";
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const LOCAL_LISTING_DIR = path.resolve(process.cwd(), "uploads", "listings");

function hasCloudinaryConfig() {
    return Boolean(
        process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
        process.env.CLOUDINARY_API_KEY?.trim() &&
        process.env.CLOUDINARY_API_SECRET?.trim()
    );
}

const uploadToLocalDisk = async (file) => {
    const ext = path.extname(file.originalname || "") || (file.mimetype?.startsWith("video/") ? ".mp4" : ".jpg");
    const filename = `${randomUUID()}${ext.toLowerCase()}`;
    await mkdir(LOCAL_LISTING_DIR, { recursive: true });
    await writeFile(path.join(LOCAL_LISTING_DIR, filename), file.buffer);

    const backendUrl = (process.env.BACKEND_URL || `http://localhost:${process.env.PORT || 3000}`).replace(/\/+$/, "");
    const resourceType = file.mimetype?.startsWith("video/") ? "video" : "image";

    return {
        url: `${backendUrl}/uploads/listings/${filename}`,
        public_id: `local:${filename}`,
        resource_type: resourceType,
        format: ext.replace(/^\./, ""),
        bytes: file.buffer.length,
        duration: null,
    };
};

const uploadToCloudinary = async (file, folder = "Bikia/listing") => {
    if (!file?.buffer) {
        throw new Error("Invalid file: buffer is missing");
    }

    if (!hasCloudinaryConfig()) {
        return uploadToLocalDisk(file);
    }

    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                resource_type: "auto",
                folder,
            },
            (error, result) => {
                if (error) {
                    return reject(error);
                }

                if (!result) {
                    return reject(new Error("Cloudinary returned no result"));
                }

                resolve({
                    url: result.secure_url,
                    public_id: result.public_id,
                    resource_type: result.resource_type,
                    format: result.format,
                    bytes: result.bytes,
                    duration: result.duration,
                });
            }
        );

        const readable = Readable.from([file.buffer]);

        readable.on("error", reject);
        uploadStream.on("error", reject);

        readable.pipe(uploadStream);
    });
};

export default uploadToCloudinary;
