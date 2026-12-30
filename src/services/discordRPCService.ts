import type { DiscordPresenceOptions } from '../types/discord';
import { invoke } from '@tauri-apps/api/core';
import { isTauri } from '../platform/runtime';
import { DEFAULT_DISCORD_CLIENT_ID } from '../config/discord';

const DISCORD_RPC_ENABLED_KEY = 'yorumi_discord_rpc_enabled';

class DiscordRPCService {
    private currentPresence: DiscordPresenceOptions | null = null;
    private activityStartTime: number | null = null;
    private currentActivityKey: string | null = null;

    public isEnabled(): boolean {
        if (typeof localStorage === 'undefined') return false;
        try {
            const raw = localStorage.getItem(DISCORD_RPC_ENABLED_KEY);
            return raw === 'true';
        } catch {
            return true;
        }
    }

    public async setEnabled(enabled: boolean): Promise<void> {
        try {
            localStorage.setItem(DISCORD_RPC_ENABLED_KEY, enabled ? 'true' : 'false');
        } catch {
            // ignore
        }
        if (!enabled) {
            const saved = this.currentPresence;
            await this.clearPresence();
            this.currentPresence = saved;
            return;
        }
        if (this.currentPresence) {
            await this.updatePresence(this.currentPresence);
        }
    }

    public async updatePresence(options: DiscordPresenceOptions): Promise<boolean> {
        this.currentPresence = options;
        if (!this.isEnabled()) return false;
        if (!isTauri()) return false;
        try {
            return await invoke<boolean>('update_discord_presence', { presence: options, clientId: import.meta.env.VITE_DISCORD_CLIENT_ID || DEFAULT_DISCORD_CLIENT_ID });
        } catch { return false; }
    }

    public async clearPresence(): Promise<boolean> {
        this.currentPresence = null;
        this.currentActivityKey = null;
        this.activityStartTime = null;
        if (!isTauri()) return false;
        try { return await invoke<boolean>('clear_discord_presence'); } catch { return false; }
    }

    public setWatchingAnime(animeTitle: string, episodeNumber: number | string, episodeTitle?: string, coverImage?: string) {
        const activityKey = `anime_${animeTitle}_${episodeNumber}`;
        if (this.currentActivityKey !== activityKey) {
            this.currentActivityKey = activityKey;
            this.activityStartTime = Date.now();
        }

        const stateText = episodeTitle && episodeTitle !== `Episode ${episodeNumber}`
            ? `Episode ${episodeNumber}: ${episodeTitle}`
            : `Episode ${episodeNumber}`;

        const validCover = coverImage && coverImage.startsWith('http') ? coverImage : 'kagenime';

        this.updatePresence({
            type: 3, // 3 = WATCHING
            details: `Watching ${animeTitle}`,
            state: stateText,
            largeImageKey: validCover,
            largeImageText: animeTitle,
            smallImageKey: 'kagenime',
            smallImageText: 'Kagenime Anime',
            startTimestamp: this.activityStartTime || Date.now(),
        });
    }

    public setReadingManga(mangaTitle: string, chapterTitleOrNumber: number | string, pageNumber?: number, totalPages?: number) {
        const activityKey = `manga_${mangaTitle}_${chapterTitleOrNumber}`;
        if (this.currentActivityKey !== activityKey) {
            this.currentActivityKey = activityKey;
            this.activityStartTime = Date.now();
        }

        let stateText = typeof chapterTitleOrNumber === 'number' || !isNaN(Number(chapterTitleOrNumber))
            ? `Chapter ${chapterTitleOrNumber}`
            : `${chapterTitleOrNumber}`;

        if (pageNumber && totalPages) {
            stateText += ` (${pageNumber}/${totalPages})`;
        }

        this.updatePresence({
            type: 3, // 3 = WATCHING
            details: `Reading ${mangaTitle}`,
            state: stateText,
            largeImageKey: 'kagenime',
            largeImageText: mangaTitle,
            smallImageKey: 'kagenime',
            smallImageText: 'Kagenime Manga',
            startTimestamp: this.activityStartTime || Date.now(),
        });
    }

    public setReadingLightNovel(novelTitle: string, chapterTitleOrNumber: number | string) {
        const activityKey = `ln_${novelTitle}_${chapterTitleOrNumber}`;
        if (this.currentActivityKey !== activityKey) {
            this.currentActivityKey = activityKey;
            this.activityStartTime = Date.now();
        }

        const stateText = typeof chapterTitleOrNumber === 'number' || !isNaN(Number(chapterTitleOrNumber))
            ? `Chapter ${chapterTitleOrNumber}`
            : `${chapterTitleOrNumber}`;

        this.updatePresence({
            type: 3, // 3 = WATCHING
            details: `Reading ${novelTitle}`,
            state: stateText,
            largeImageKey: 'kagenime',
            largeImageText: novelTitle,
            smallImageKey: 'kagenime',
            smallImageText: 'Kagenime Light Novel',
            startTimestamp: this.activityStartTime || Date.now(),
        });
    }

    public setBrowsing(pageName: string) {
        const activityKey = `browsing_${pageName}`;
        if (this.currentActivityKey !== activityKey) {
            this.currentActivityKey = activityKey;
            this.activityStartTime = Date.now();
        }

        this.updatePresence({
            type: 0, // 0 = PLAYING
            details: 'Browsing Kagenime',
            state: pageName ? `Exploring ${pageName}` : 'In App',
            largeImageKey: 'kagenime',
            largeImageText: 'Kagenime',
            startTimestamp: this.activityStartTime || Date.now(),
        });
    }
}

export const discordRPCService = new DiscordRPCService();
export default discordRPCService;
