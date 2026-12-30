---
type: feature-map
status: maintained
last_verified: 2026-12-30
source_paths:
  - src/features/search
  - src/pages
  - src/services/firebase.ts
  - src/utils/storage.ts
  - backend/src/routes
---

# Search Library Profiles and Yumi

## Kagenime settings

KageSettings keeps name, bio, username, avatar and banner edits behind the signed-in profile. The supplied Google display name and a normalized handle derived from the verified email initialize new accounts. Retain custom handles when signing in again. The profile shows rank, level, minutes, history, favorites and optional contact handles. RankArt renders nine tier emblems and the optional blue VIP frame. Device standings use per-account journals and publish minimal snapshots of public accounts only. Image cache size counts disposable payloads in both CacheStorage and IndexedDB. Only a server profile shared by its owner exposes synchronized titles to another account

## Search

- `src/utils/searchIntelligence.ts` folds case, punctuation, width and Latin accents. Shared preview queries use curated alternate names and initials from known titles. A miss after expansion retries the original term. Library and curated novel filters also derive initials from the actual titles. Ranking uses provider synonyms where available.
- Shared search UI lives in `src/features/search` and route pages.
- Results must navigate with canonical provider-qualified IDs.
- Anime search may combine sources, but ranking and exact-season ownership must survive normalization.

## Library and Progress

- Continue watching/reading, favorites, watch/read lists, and history are persisted locally through `src/utils/storage.ts`.
- The mobile Library uses one labeled category dropdown for Anime, Manga, and Light Novel; desktop retains the compact segmented media selector.
- Mobile Library categories and display preferences are persisted separately in local storage. Categories contain explicit content IDs; search, Kagenime-native Downloaded/Started/Completed filters, sorting, display mode, and random-entry selection operate on the active Anime, Manga, or Light Novel view without mutating the underlying watch/read/download records. The global mobile navbar is suppressed while a Library sheet or category dialog is open.
- Completed downloads call `addDownloadedSeries` with the same ID used for bookmarking. Anime and manga use planned status. LN uses the shared local read list. Existing entries keep progress and status. Removing media does not remove the bookmark.
- Only signed-in users who opt in to sync send selected collection keys through the native session
- Vault lists use separate keys and must not leak into normal library state.

## Profiles

- `src/context/AuthContext.tsx` restores encrypted device profiles or community sessions and handles sign-out at the bottom of Settings
- `community/server.mjs` persists profiles, sessions, private libraries and viewing scores in SQLite, independently of the content API
- Profile queries enforce privacy on the server. The profile, watch and ranking actions are active. Only opted-in users with points for a given WIB period are listed. Requests for comments, contacts, clans and peer discovery return 404. No migration drops previous records
- Admin status requires a verified Google identity. See [[decisions/2026-12-29 - Device chat]] for the retired feature

## Yumi

- Frontend recommendation/chat UI calls backend `/api/chat/yumi`.
- Backend model access uses server environment variables; never expose model keys in frontend code or this vault.

## v5.1 preview

Search previews, downloaded entries and library rows use src/utils/seriesIdentity.ts within a single format. Prefer stable IDs and preserve distinct numeric catalog entries even if titles match.
