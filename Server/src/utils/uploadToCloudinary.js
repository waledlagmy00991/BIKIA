import cloudinary from "../config/cloudinary.js";
import { Readable } from "node:stream";

const uploadToCloudinary = async (file) => {
    return new Promise((resolve, reject) => {
        const uploadStream = cloudinary.uploader.upload_stream(
            {
                resource_type: "auto",
                folder: "Bikia/listing"
            },
            (error, result) => {
                if (error) {
                    return reject(error);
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

        Readable.from([file.buffer]).pipe(uploadStream);
    });
};

export default uploadToCloudinary;
