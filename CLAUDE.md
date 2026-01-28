# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

FloScriber is a React + TypeScript single-page application for real-time audio transcription, multi-language translation, and document formatting. It targets South African languages (12 languages including Afrikaans, Zulu, Xhosa, etc.) and includes a marketplace for proofreading/translation services with gamification. Built with Vite, no backend server -- all AI processing goes through Google Gemini API directly from the browser.

## Commands

```bash
npm install          # Install dependencies
npm run dev          # Start dev server at http://localhost:3000
npm run build        # Production build to dist/
npm run preview      # Preview production build
```

No test framework or linter is currently configured.

## Environment Setup

Set `GEMINI_API_KEY` in `.env.local` before running. The key is injected into the bundle at build time via `vite.config.ts` as both `process.env.API_KEY` and `process.env.GEMINI_API_KEY`.

## Architecture

### Data Flow

```
Browser Audio (Web Audio API, 16kHz PCM)
  -> Gemini Live API (real-time streaming transcription)
  -> Raw transcript in state
  -> Gemini API (formatting with language-specific linguist prompts)
  -> Formatted transcript displayed/exported
```

### Service Layer (`services/`)

- **geminiService.ts** -- Core AI integration. Handles transcription formatting, audio file processing, multi-language translation (with per-language linguist prompts), cover image generation, and document export (DOCX via `docx` library, PDF via `jsPDF`). All Gemini interactions flow through this file.
- **webScraperService.ts** -- 3-strategy web content extraction: (1) headless browser API, (2) Jina Reader API, (3) CORS proxies + Mozilla Readability fallback. Also handles sitemap URL extraction.
- **marketplaceService.ts** -- Mock proofreading job marketplace with in-memory data. Includes freelancer profiles, bidding, gamification (XP, levels, badges, tiers), and wallet system (ZAR + FloTokens). Not persisted.
- **jobService.ts** / **skillTests.ts** -- Job parsing and skill verification data.

### State Management

All state lives in `App.tsx` via React hooks. No external state library. Key persistence:
- `localStorage` key `audio_transcriber_sessions` -- saved sessions
- `localStorage` key `audio_transcriber_current_draft` -- auto-saved every 5 seconds
- Sessions store: live transcript, formatted transcript, language, theme, scripture options

### Audio Pipeline (in `App.tsx`)

1. `getUserMedia` with selected microphone device
2. `AudioContext` at 16000Hz sample rate
3. `ScriptProcessorNode` captures PCM chunks
4. Chunks sent to Gemini Live session via `sendRealtimeInput`
5. Streaming transcription received and accumulated
6. On stop: full transcript formatted via `formatTranscription()`

### Key Types (`types.ts`)

- `Session` -- saved transcription session (id, timestamps, transcripts, language, theme, options)
- `ScriptureOptions` -- formatting config for scripture theme (fonts, spacing, image style)
- `FreelancerProfile`, `ProofreadingJob`, `Bid` -- marketplace entities
- `TranslationResult` -- translation output with confidence score

### Component Hierarchy

`App.tsx` orchestrates everything. Major components:
- `TranscriptionDisplay` -- editable transcript area, the main content view
- `TurboTranslationGrid` -- parallel multi-language translation interface
- `ExportControls` -- DOCX/PDF export with theme-specific styling
- `JobBoard` / `ProofreaderPortal` / `AdminDashboard` -- marketplace modals
- `Controls` -- record/stop button
- Selectors: `LanguageSelector`, `ThemeSelector`, `MicrophoneSelector`

### Themes

Four formatting themes affect transcript output and document styling:
- **Default** -- standard markdown
- **Scripture** -- religious/ceremonial with cover images, custom fonts/spacing
- **Meeting Minutes** -- checkbox/bullet formatting
- **Professional** -- corporate document styling

## Key Patterns

- Async generators used for streaming content display (translations, formatting)
- Voice commands via Web Speech API (`hooks/useVoiceControl.ts`) -- listens when idle, pauses during recording
- Document export parses markdown to build styled DOCX/PDF (heading detection, inline bold/italic, blockquotes)
- `@` path alias maps to project root (configured in `vite.config.ts` and `tsconfig.json`)
- API key exposed in client bundle by design (frontend-only app, no backend proxy)
