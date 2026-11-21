
import { spawn } from "node:child_process";
import ffprobe from "ffprobe-static";
import generateError from "../../utils/generateError.js";

// Extract video duration using FFprobe
const getVideoDuration = (file) => {
    return new Promise((resolve, reject) => {

        const process = spawn(ffprobe.path, [
            "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            "-i", "pipe:0",
        ]);

        let output = "";
        let errorOutput = "";

        process.stdout.on("data", (chunk) => {
            output += chunk.toString();
        });

        process.stderr.on("data", (chunk) => {
            errorOutput += chunk.toString();
        });

        process.on("error", reject);

        process.on("close", (code) => {
            if (code !== 0) {
                return resolve(null);
            }

            const duration = Number(output.trim());

            resolve(Number.isFinite(duration) ? duration : null);
        });

        // Send video buffer to FFprobe
        process.stdin.end(file.buffer);
    });
};


// Validate video durations
const validateVideoDuration = async (videos) => {

    const videoResults = await Promise.all(
        videos.map(async (video, index) => ({
            videoNumber: index + 1,
            duration: await getVideoDuration(video),
        }))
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
            message:
                video.duration === null
                    ? "Unable to read video duration"
                    : "Video duration must be between 5 and 60 seconds",
        }));

        throw error;
    }

    return videoResults;
};

export { validateVideoDuration };
