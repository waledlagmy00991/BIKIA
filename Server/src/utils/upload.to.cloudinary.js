
import cloudinary from "../config/cloudinary.js";
import { Readable } from "node:stream";


console.log("Cloudinary:", typeof cloudinary);
console.log("Uploader:", typeof cloudinary?.uploader);
console.log("Upload:", typeof cloudinary?.uploader?.upload);
console.log("Upload Stream:", typeof cloudinary?.uploader?.upload_stream);


const uploadToCloudinary = async (file, folder = "Bikia/listing") => {
    if (!file?.buffer) {
        throw new Error("Invalid file: buffer is missing");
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
