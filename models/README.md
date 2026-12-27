# Regimental models

Start with the [Swedish clothing references](../Sweden/Field-guide.md#regimental-clothing-and-officers) and the three IDs in [sweden.json](../sweden.json). The current add-ons reuse installed uniforms. The model work can proceed separately from the [firing experiments](../research/firing/README.md).

| Display name | Unit key |
|---|---|
| Dalregementet | `Dalregementet` |
| Västmanland | `Vastmanland` |
| Västerbotten, early | `Vasterbottens_Early` |

Use a folder per unit key for original source art, previews and notes on issue date, rank and sources. Keep extracted reference files under the ignored `local/` directory at the project root. Review licensing and size before committing artwork to the public repository.

[sweden.cjs](../sweden.cjs) assigns soldier, officer and drummer references. [field.cjs](../field.cjs) builds the alternative officer motion trial. Both touch the same unit rows. Check the three roles at several zoom levels and during firing, reloading and marching before changing the common build.
