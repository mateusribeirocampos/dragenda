# tar extraction compatibility

The API's sqlite3/node-gyp and Expo SDK 54 still use tar 6/7's Node.js
stream extraction and `sync: true` signatures. tar 8 fixes the archive
vulnerabilities, but uses an input option and separate synchronous methods.

This adapter translates only those extraction signatures. Archive parsing,
path validation and extraction remain in upstream tar 8. It does not provide
general compatibility for the other tar 6/7 APIs.

Both consuming projects set `install-links=true` so npm copies this local
package and resolves its patched tar dependency during `npm ci`.

Run the integration checks after installing the API and mobile dependencies:

```sh
node --test packages/tar-compat/extraction.test.cjs
```

Remove this adapter and its overrides when sqlite3/node-gyp and Expo support
tar 8 directly. Do not replace it with a plain tar 8 override: installation
from source and Expo template extraction require the Node stream adapter.
