# charGen data

JSON rules data for `/dh/charGen.html`. The generator is setting-neutral; settings are optional presets.

| Path | Contents |
|---|---|
| `core.json` (also `domainFiles`, the list of domain files to load, and `shop`, the equipment catalog) | Traits, trait array, defaults (gold mode, loadout size), ranges, tiers, class→domain table, advancement, ancestries, communities, death moves |
| `classes/<class>.json` | Class features, subclasses (foundation / specialization / mastery), starting stats. Witch only for now |
| `domains/<domain>.json` | Domain cards (`id, name, domain, level, type, recall, effect`). Dread (full) and Sage (sheet cards only) |
| `settings/<setting>.json` | Optional preset. `andaluria.json`: community/ancestry/class notes, Session Zero questions, monster-hunter weapons and armor by tier |
| `characters/<name>.json` | Saved characters. `mirela.json` is the test fixture. Characters carry copied rules text so they print the same if data changes |

## Conventions
- Rules text is copied into the character, not referenced.
- Overrides (gold mode, flat gold) live on the character (`goldMode`, `gold`, `goldNote`).
- Mirela's sheet is canonical over the vault's Witch note for Hex, Herbal Remedies, Enchanted Talisman, and the Blighting Strike / Voice of Dread / Umbral Veil card text.

## Known conflicts
- Vault Witch note vs sheet: Hex, Herbal Remedies, Tethered vs Enchanted Talisman wording.
- Dread card levels: Terrify listed L1 but sits in the L2 band; Dark Army, Eldritch Flesh, Damnation are L6 against a 7–10 band.
- Mirela's old sheet showed "Armor Score 6"; the generator computes armor base + shield bonus (3) and shows spare dashed slots.

All data is a transcription for personal use. Daggerheart © Darrington Press; Witch/Dread are homebrew/playtest.
