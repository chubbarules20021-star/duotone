# V13 upstream integration — staging only

Upstream iOS 7.7.5 source commit: e946f690fed0ee90a7caa6215b11837ff16efa2e
V12 baseline: bf27dcb2dc5c75350691c7426b02bfcc01fefbaa

Do not build or publish this staging branch until the remaining overlapping source files are reconciled and checked. Existing V12 branch unchanged. Kept personal build workflows and app identity; deferred upstream widget extension because Wax extension signing is not verified. App dependencies require lockfile regeneration using npm install.

Overlapping files initially retained from V12 (app.json and package.json manually combined):
- App.tsx
- modules/duotone-remote-commands/ios/DuotoneRemoteCommandsModule.swift
- src/api/albunsDoArtista.ts
- src/api/playlists.ts
- src/api/ytMusic.ts
- src/components/Input.tsx
- src/components/LinhaDaLetra.tsx
- src/components/LyricsView.tsx
- src/components/PlayerRoot.tsx
- src/components/ShareFriendSheet.tsx
- src/components/SocialProfileView.tsx
- src/components/YouTubePlayerView.tsx
- src/hooks/useMusicSearch.ts
- src/lib/albunsDoArtista.ts
- src/lib/aparencia.ts
- src/lib/cancoesDoYtMusic.ts
- src/lib/capaDoEcraBloqueado.ts
- src/lib/destinos.ts
- src/navigation/BarraDeSeparadores.tsx
- src/navigation/RootNavigator.tsx
- src/screens/LibraryGroupScreen.tsx
- src/screens/ListeningStatsScreen.tsx
- src/screens/SearchScreen.tsx
- src/screens/SettingsScreen.tsx
- src/state/doca.ts
- src/state/recomendacoes.ts
