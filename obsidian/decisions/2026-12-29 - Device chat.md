---
type: decision
status: superseded
date: 2026-12-29
owners: []
source_paths: [community/social.mjs, community/test.mjs]
---

# Device chat

Retired on 2026-12-30. Kagenime removes peer discovery, chats, episode threads, friends, rankings and clans. The Android profile and viewing statistics remain. Existing databases are left intact. The original decision below is retained for historical context

## Context

Android users want live conversation and a transcript that stays on their own devices

## Decision

Use authenticated discovery to pair WebRTC data channels. Persist the latest 300 messages locally under origin and user ID. Read sender identity from the verified discovery record. Keep episode comments, friend edges and clan membership in the account database

## Alternatives

The previous HTTP message feed required a central archive. A LAN-only room would prevent users on different networks meeting. A relay could improve connectivity but would carry messages through a third party

## Consequences

Users must be online concurrently. Direct peers can discover each other's IP addresses after opting in. A restrictive NAT may prevent delivery. Discovery is limited to 64 active devices per process and three per user. Existing historical tables remain untouched on upgrades. No endpoint serves them

## Validation

Run community/test.mjs to confirm that retired actions return 404 and profile access remains restricted
