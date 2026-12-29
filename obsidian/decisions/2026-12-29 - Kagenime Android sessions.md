---
type: decision
status: accepted
date: 2026-12-29
owners: []
source_paths: [community/server.mjs, src-tauri/mobile/android/KagenimeAccount.kt, src/context/AuthContext.tsx]
---

# Kagenime Android sessions

## Context

Community features require Google sign-in and a persistent database without changing the offline media library

## Decision

Use Credential Manager, verify the Google ID token and one-time nonce in a dedicated Node service, and keep each opaque session encrypted with Android Keystore. Partition the local session by HTTPS origin. Store only the digest on the server. Library synchronization is opt-in

## Alternatives

The previous chat bridge stored a bearer token in web storage. The media backend runs independently of account services and should not require Google credentials

## Consequences

Server configuration and Android certificate registration are required for sign-in. A single Node process owns the SQLite file and live chat notifications. Multiple replicas need shared storage and a message broker

## Validation

Run the community tests, sign in on two Android devices, send a message, change the profile, restart the server and verify logout and isolation
