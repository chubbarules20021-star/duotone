# Experimental CarPlay audio branch

Draft for authorised personal testing. No IPA has been compiled and no simulator or physical CarPlay test has run. Main is unchanged. Only the audio entitlement is requested.

The native menu uses Apple's list, search and Now Playing templates. The JS bridge uses the existing player, liked songs, playlists and search functions. The current source plays YouTube-backed tracks; this change does not add Spotify streaming, subscription features or alter streaming/authentication behaviour.

## Build prerequisites

- Regenerate package-lock.json with npm install and review the resulting diff. The lockfile is still the original; npm ci will not work until regenerated.
- Expo SDK 57 scene lifecycle support is required. Run expo prebuild --clean and inspect the generated plist, AppDelegate scene routing and native project. Ensure the CarPlay scene delegate is linked and registered. Test the phone app first.
- Proposed bundle ID: com.tyrobertson.duotone. Use a matching App ID and profile with the audio entitlement or change this ID to an existing matching App ID. Keep private keys and signing passwords out of GitHub.
- Configure your own EAS project and signing credentials. The existing preview profile is internal distribution.
- Open Duotone and sign in on the phone while parked before using its CarPlay app. Cold-start directly from CarPlay and background suspension/resumption remain untested.

## Test plan

1. Phone app opens, signs in, plays and maintains playback on lock screen.
2. Simulator and parked car display app icon and root list.
3. Liked songs and playlists select real tracks. Search displays existing search results and respects system keyboard restrictions.
4. Verify next, previous, pause, reconnect, logout, empty/offline lists.
5. Inspect actual signed entitlements and provisioning profile.

Limits: up to 100 rows per list, further capped by the CarPlay system, no pagination. Native compile and JS typecheck still required. No additional service credentials introduced.
