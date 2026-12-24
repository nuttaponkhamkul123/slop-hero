# Slop Hero — NB3 Character Revamp Progress & Mode B Web Relay

## What's Already Done ✅

1. **`nb3-pixel-character-craft` V3 installed** at:
   `C:\Users\nuttapon\.agents\skills\nb3-pixel-character-craft`
2. **All 3 `studio_64` `ref1` character designs generated**:
   - `pixel_chars/warrior/raw/warrior_ref1.jpg`
   - `pixel_chars/mage/raw/mage_ref1.jpg`
   - `pixel_chars/rogue/raw/rogue_ref1.jpg`
3. **Warrior (`warrior`) — FULL 8-direction walk sheet DONE & QC PASSED!**
   - Canonical strips: `S, SE, E, NE, N` (`pixel_chars/warrior/strips/warrior_*.png`)
   - Assembled 8×8 sheet (`512×512`): `pixel_chars/warrior/out/warrior_walk_iso8.png`
   - Metadata: `pixel_chars/warrior/out/warrior_walk_iso8.meta.json`
   - QC: `pass: true`, `0` clip frames, `0` empty frames, `0` floating-foot rows
4. **Mage (`mage`) — `SE` pilot DONE**:
   - `pixel_chars/mage/strips/mage_SE.png`
5. **Rogue (`rogue`) — `SE` pilot DONE**:
   - `pixel_chars/rogue/strips/rogue_SE.png`

---

## Remaining 8 Sheets (Quota reset in ~4h56m, or run in Gemini / Flow Web)

For each row below, upload **Image 1** and **Image 2** in Nano Banana 3 / Gemini / Flow with aspect ratio **`4:3`**, resolution **`2K`**, and save the downloaded image to the target path.

| Target Save Path | Image 1 | Image 2 | Facing |
|---|---|---|---|
| `pixel_chars/mage/raw/mage_walk_S_2x4.jpg` | `pixel_chars/mage/raw/mage_ref1.jpg` | `C:\Users\nuttapon\.agents\skills\nb3-pixel-character-craft\mannequins\studio_64\iso8\cards\ref2_walk_S_2x4.png` | `S` (front) |
| `pixel_chars/mage/raw/mage_walk_E_2x4.jpg` | `pixel_chars/mage/raw/mage_ref1.jpg` | `C:\Users\nuttapon\.agents\skills\nb3-pixel-character-craft\mannequins\studio_64\iso8\cards\ref2_walk_E_2x4.png` | `E` (right profile) |
| `pixel_chars/mage/raw/mage_walk_NE_2x4.jpg` | `pixel_chars/mage/raw/mage_ref1.jpg` | `C:\Users\nuttapon\.agents\skills\nb3-pixel-character-craft\mannequins\studio_64\iso8\cards\ref2_walk_NE_2x4.png` | `NE` (back-right, ZERO eyes) |
| `pixel_chars/mage/raw/mage_walk_N_2x4.jpg` | `pixel_chars/mage/raw/mage_ref1.jpg` | `C:\Users\nuttapon\.agents\skills\nb3-pixel-character-craft\mannequins\studio_64\iso8\cards\ref2_walk_N_2x4.png` | `N` (back, ZERO eyes) |
| `pixel_chars/rogue/raw/rogue_walk_S_2x4.jpg` | `pixel_chars/rogue/raw/rogue_ref1.jpg` | `C:\Users\nuttapon\.agents\skills\nb3-pixel-character-craft\mannequins\studio_64\iso8\cards\ref2_walk_S_2x4.png` | `S` (front) |
| `pixel_chars/rogue/raw/rogue_walk_E_2x4.jpg` | `pixel_chars/rogue/raw/rogue_ref1.jpg` | `C:\Users\nuttapon\.agents\skills\nb3-pixel-character-craft\mannequins\studio_64\iso8\cards\ref2_walk_E_2x4.png` | `E` (right profile) |
| `pixel_chars/rogue/raw/rogue_walk_NE_2x4.jpg` | `pixel_chars/rogue/raw/rogue_ref1.jpg` | `C:\Users\nuttapon\.agents\skills\nb3-pixel-character-craft\mannequins\studio_64\iso8\cards\ref2_walk_NE_2x4.png` | `NE` (back-right, ZERO eyes) |
| `pixel_chars/rogue/raw/rogue_walk_N_2x4.jpg` | `pixel_chars/rogue/raw/rogue_ref1.jpg` | `C:\Users\nuttapon\.agents\skills\nb3-pixel-character-craft\mannequins\studio_64\iso8\cards\ref2_walk_N_2x4.png` | `N` (back, ZERO eyes) |

### Base Prompt (`4:3`, `2K`)

```text
Dress ALL 8 greyscale pixel-art mannequin poses in Image 2 (2 rows x 4 columns:
Top row = Frames 1-4, Bottom row = Frames 5-8 opposite stride) as the exact character
from Image 1, preserving EVERY pixel block position, limb angle, foot placement, and
body silhouette from Image 2.

STRICT 2x4 GRID & STYLE LOCK:
- Output a 4:3 image (2 rows x 4 columns = 8 frames) on a 100% flat solid #FF00FF magenta background.
- Match Image 2's EXACT coarse virtual pixel grid (180x135 blocks: ~54-59 virtual pixel blocks tall).
  Crisp hard-edged square pixel blocks ONLY — ZERO blur, ZERO anti-aliasing, ZERO ground shadow,
  ZERO text, ZERO grid lines.
- Keep all 8 frames strictly inside their slots with clean magenta gap between frames.
- Camera & Facing: <DIRECTION>.
- For S/E: Expressive 2x3 jewel anime pixel eyes with 1px white specular catchlight (NO mouth).
- For NE/N: BACK VIEW ONLY — strictly ZERO EYES, ZERO FACE VISIBLE!
```

## One-Click Extract & Assemble

Once the 8 files are saved in `pixel_chars/<class>/raw/`, run:

```powershell
powershell -ExecutionPolicy Bypass -File .\pixel_chars\assemble_all.ps1
```
