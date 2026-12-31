import { makeTokenizer } from "@tokenizer/http";
import { parseFromTokenizer } from "music-metadata";
import { type Song } from "../../../typings/index.js";

const READ_TIMEOUT_MS = 5_000;
const CHUNK_SIZE = 32 * 1_024;

function fileNameWithoutExtension(url: string): string {
    const fileName = new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? "";
    try {
        return decodeURIComponent(fileName).replace(/\.[^.]+$/u, "");
    } catch {
        return fileName;
    }
}

/**
 * Reads the tags and duration of a directly linked media file, using HTTP range requests.
 * Resolves to `undefined` if the URL is not a media file, or if the duration can't be read.
 */
export async function readDirectMediaSong(url: string): Promise<Song | undefined> {
    try {
        const tokenizer = await makeTokenizer(url, {
            abortSignal: AbortSignal.timeout(READ_TIMEOUT_MS),
            minimumChunkSize: CHUNK_SIZE,
        });

        try {
            const mimeType = tokenizer.fileInfo.mimeType?.toLowerCase() ?? "";
            if (mimeType.startsWith("text/")) {
                return undefined;
            }

            const { common, format } = await parseFromTokenizer(tokenizer, {
                // Without a duration in the header, derive it from other parts of the file.
                // Estimate it for MP3, instead of reading the whole file.
                duration: true,
                estimateDuration: true,
                // Keep names such as "AC/DC" whole
                id3v23Separator: "",
                skipCovers: true,
            });
            const duration = format.duration ?? 0;
            if (!Number.isFinite(duration) || duration <= 0) {
                return undefined;
            }

            return {
                id: url,
                title: common.title?.trim() || fileNameWithoutExtension(url) || url,
                url,
                duration,
                thumbnail: "",
                author: (common.artists?.join(", ") ?? common.artist)?.trim() || undefined,
            };
        } finally {
            await tokenizer.close();
        }
    } catch {
        return undefined;
    }
}
