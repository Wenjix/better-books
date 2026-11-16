# ElevenLabs: the generated audio

The narration and every sound effect in this build were generated with ElevenLabs. This file is the record of that. It is written by `npm run narration` and `npm run sfx` from `public/content/audio/audio.json`, so it describes the files as they are now; do not edit it by hand.

| | |
| --- | --- |
| Narration generated | 2026-11-16 |
| Sound effects generated | 2026-11-16 |
| Tool | `@elevenlabs/cli` (`elevenlabs 1.8.0`): `text-to-speech convert_with_timestamps` and `text-to-sound-effects convert` |
| Account tier, as the CLI reports it | `creator` |
| Audio that ships | 2.08 MB in 13 files |

**Terms.** ElevenLabs Terms of Service (non-EEA), last updated 9 October 2026, https://elevenlabs.io/terms-of-use, as read on 2026-11-16. Section 1(c)(ii): on a paid plan "you may use the Services for commercial purposes"; on the free plan, section 1(c)(i), only for non-commercial ones, which is why the scripts refuse to run on a free account. Section 4(c)(ii): "you retain all rights in and to your Output." Check the terms again if the plan changes.

**No key is kept here.** The CLI holds its own sign-in in the system keychain. The scripts call the CLI and never read, print or store a credential. No file in this repository contains one.

**Nothing is generated while the book is read.** These are files in the build. The service was used while the build was made, and only then.

## Narration

A synthetic voice: the stock voice **George** (voice id `JBFqnCBsd6RMkjVDRZzb`, category `premade`; not a cloned voice and not a person's). Model `eleven_multilingual_v2`. Settings: stability 0.7, similarity_boost 0.75, style 0, speed 0.8. The text is the page's own, from `book.json`, unchanged.

| Clip | File | Length | Loudness | Peak | Pace | Timing |
| --- | --- | --- | --- | --- | --- | --- |
| page | `page.mp3` | 44.629 s | -18.5 LUFS | -2.5 dB | 140 words a minute | `page.timing.json`, one anchor for each of 104 words |

## Sound effects

Generated from the written descriptions in `public/content/audio/sfx.json`. Each was then trimmed, faded and brought to its group's level. "Level" is loudness (LUFS) for the longer sounds, and the level of the sounding part for the short ones, which are too short for a loudness reading.

| Id | File | Length | Level | Peak | Model | Take | Chosen | Description given |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ambient_field | `audio/ambient_field.wav` | 30 s | -24 dB (lufs) | -7.1 dB | `eleven_text_to_sound_v3` | `ambient_field__v3__v3.wav` | kept by ear | Open field ambience, light wind through tall grass, very distant muffled cannon rumble, no voices, no music, seamless loop |
| cannon_1 | `audio/cannon_1.mp3` | 5 s | -20.4 dB (lufs) | -3.8 dB | `eleven_text_to_sound_v2` | `cannon_1__v2__v3.mp3` | kept by ear | Single distant cannon shot, muffled, long rolling echo across open country |
| cannon_2 | `audio/cannon_2.mp3` | 5 s | -20.4 dB (lufs) | -3.4 dB | `eleven_text_to_sound_v2` | `cannon_2__v2__v2.mp3` | kept by ear | Single distant cannon shot, muffled, long rolling echo across open country |
| cannon_3 | `audio/cannon_3.mp3` | 5 s | -20.5 dB (lufs) | -3.4 dB | `eleven_text_to_sound_v2` | `cannon_3__v2__v2.mp3` | picked by measurement; not yet heard | Single distant cannon shot, muffled, long rolling echo across open country |
| cannon_4 | `audio/cannon_4.mp3` | 4.978 s | -21.5 dB (lufs) | -3.4 dB | `eleven_text_to_sound_v2` | `cannon_4__v2__v2.mp3` | picked by measurement; not yet heard | Single distant cannon shot, muffled, long rolling echo across open country |
| page_turn | `audio/page_turn.mp3` | 1.46 s | -22.5 dB (active) | -3.4 dB | `eleven_text_to_sound_v3` | `page_turn__v3__v2.mp3` | picked by measurement; not yet heard | Heavy paper book page turning slowly, close, dry |
| plate_lift | `audio/plate_lift.mp3` | 2.463 s | -22.7 dB (lufs) | -3.4 dB | `eleven_text_to_sound_v3` | `plate_lift__v3__v3.mp3` | picked by measurement; not yet heard | Large canvas lifting, soft cloth movement, low airy swell |
| plate_open | `audio/plate_open.mp3` | 3.934 s | -22.5 dB (lufs) | -3.4 dB | `eleven_text_to_sound_v2` | `plate_open__v2__v2.mp3` | picked by measurement; not yet heard | Slow deep airy swell opening into a wide outdoor space, wind rising gently |
| plate_close | `audio/plate_close.mp3` | 2.966 s | -22.4 dB (lufs) | -7.7 dB | `eleven_text_to_sound_v3` | `plate_close__v3__v2.mp3` | picked by measurement; not yet heard | Soft airy swell settling down into a quiet room |
| pinch | `audio/pinch.mp3` | 0.48 s | -26.6 dB (active) | -7.1 dB | `eleven_text_to_sound_v2` | `pinch__v2__v3.mp3` | picked by measurement; not yet heard | Very soft small wooden click |
| note_open | `audio/note_open.mp3` | 1 s | -26.5 dB (active) | -10.5 dB | `eleven_text_to_sound_v2` | `note_open__v2__v1.mp3` | picked by measurement; not yet heard | Thin paper slip sliding out |
| mark_place | `audio/mark_place.mp3` | 0.968 s | -26.5 dB (active) | -8.9 dB | `eleven_text_to_sound_v3` | `mark_place__v3__v1.mp3` | picked by measurement; not yet heard | Wax seal pressed onto thick paper, soft thud |

Every take that was generated, including those not used, is kept in `auditions/`, which is not committed. `auditions/ledger.json` lists each request.
