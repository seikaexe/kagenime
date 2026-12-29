---
type: decision
status: accepted
date: 2026-12-29
owners: []
source_paths: [src-tauri/mobile/android/DeviceGoogle.kt, community/server.mjs, src-tauri/mobile/android/KagenimeAccount.kt, src/context/AuthContext.tsx]
---

# Kagenime Android sessions

## Context

The Android app must let users select an account without typing an address. Community features require a verified remote identity. Media playback and device profiles work independently

## Decision

Choose one mode at build time. Without a service origin, Google Play services asks the user for access to their Google profile. The native app requests UserInfo over HTTPS, checks the verified email and subject and keeps the grant out of persistent storage and JavaScript. Encrypt each device profile and a separate 30-day active session using Android Keystore. The device profile cannot authenticate requests to the community service

For a configured community service use Credential Manager, verify the Google ID token and one-time nonce in a dedicated Node service, and keep each opaque session encrypted with Android Keystore. Partition the local session by HTTPS origin. Store only the digest on the server. Library synchronization is opt-in

## Alternatives

The previous chat bridge stored a bearer token in web storage. The media backend runs independently of account services and should not require Google credentials

## Consequences

Register each Android package and signing certificate with Google. A device login does not enable social requests or cross-device synchronization. A community build requires the configured service at login. Never downgrade a failed server login to a local session

## Validation

Test two swipes, Android back, cancellation and logout with tests/android-welcome.mjs. On a registered Android device check switching Google accounts and restoring the same profile. For a server build, run the community tests, sign in on two Android devices, send a message, change the profile, restart the server and verify logout and isolation
