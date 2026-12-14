# Pull Request

## Summary

Briefly describe the shaders, templates, modules, or fixes in this PR.

## Checklist

- [ ] Strict ES3 verified (`var`, `function () {}` only in `.jsx` files)
- [ ] Zero external WASM imports verified (`imports === 0`)
- [ ] Catalog IDs, `sfx-map.json`, and `recipes.json` verified with zero broken assets
- [ ] `npm run build:scriptui` synced cleanly
- [ ] `npm test` passed 5/5 checks
