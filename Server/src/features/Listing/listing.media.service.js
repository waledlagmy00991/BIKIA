
import { spawn } from "node:child_process";
import ffprobe from "ffprobe-static";
import generateError from "../../utils/generate.error.js";
import { writeFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { randomUUID } from "node:crypto";

// Extract video duration using FFprobe
const getVideoDuration = async (file) => {
    if (!file?.buffer) {
        return { duration: null, error: "Video buffer is missing" };
    }

    const extension = extname(file.originalname || "") || ".mp4";
    const tempFilePath = join(tmpdir(), `bikia-${randomUUID()}${extension}`);

    try {
        // Save video buffer to a temporary file
        await writeFile(tempFilePath, file.buffer);

        const result = await new Promise((resolve) => {
            const ffprobeProcess = spawn(ffprobe.path, [
                "-v", "error",
                "-show_entries", "format=duration",
                "-of", "default=noprint_wrappers=1:nokey=1",
                tempFilePath,
            ], { windowsHide: true });

            let output = "";
            let errorOutput = "";

            ffprobeProcess.stdout.on("data", (chunk) => {
                output += chunk.toString();
            });

            ffprobeProcess.stderr.on("data", (chunk) => {
                errorOutput += chunk.toString();
            });

            ffprobeProcess.on("error", (error) => {
                resolve({
                    duration: null,
                    error: error.message,
                });
            });

            ffprobeProcess.on("close", (code) => {
                if (code !== 0) {
                    return resolve({
                        duration: null,
                        error: errorOutput.trim() || `FFprobe exited with code ${code}`,
                    });
                }

                const duration = Number(output.trim());

                resolve({
                    duration: Number.isFinite(duration) ? duration : null,
                    error: null,
                });
            });
        });

        return result;

    } catch (error) {
        return {
            duration: null,
            error: error.message,
        };
    } finally {
        await unlink(tempFilePath).catch(() => { });
    }
};


// Validate video durations
const validateVideoDuration = async (videos) => {
    const videoResults = await Promise.all(
        videos.map(async (video, index) => {
            const result = await getVideoDuration(video);

            return {
                videoNumber: index + 1,
                duration: result.duration,
                error: result.error,
            };
        })
    );

    const invalidVideos = videoResults.filter(
        (video) =>
            video.duration === null ||
            video.duration < 5 ||
            video.duration > 60
    );


    if (invalidVideos.length > 0) {
        const error = generateError(
            "Some videos have invalid duration",
            400
        );

        error.details = invalidVideos.map((video) => ({
            videoNumber: video.videoNumber,
            duration: video.duration,
            message: video.duration === null
                ? "Unable to read video duration"
                : "Video duration must be between 5 and 60 seconds",
            ffprobeError: video.error,
        }));

        throw error;
    }

    return videoResults;
};

export { validateVideoDuration };
