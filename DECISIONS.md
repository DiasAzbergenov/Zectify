# Release decisions
- Continue the SAMRUK jury checkout at 5fe3ba8. Keep the original 3D Dias model and v1 bytes.
- Tests use synthetic wallet and checkout data. The optional public probes exercise network access separately from a private payment or proof. Compare testnet heights from the same endpoint to detect obvious inconsistencies. A stale endpoint can still pass.
- Use the original commitment for recovery. Verify first, then create a fresh private receipt exclusively. Never attempt a second send automatically.
- The lightwalletd field definitions follow https://github.com/zcash/lightwallet-protocol/blob/main/walletrpc/service.proto . The public probe uses grpcio and protobuf as optional Python dependencies.
- Preserve existing licenses. Release includes frontend notices. Check rights to SpecGuard, supplied mesh, rendered art and recording before distribution. PyMuPDF 1.28.2 is listed under AGPL or Artifex commercial terms. No ownership or licensing changes are implied.
- Zectify is the public product name. Keep the internal package and all v1 proof identifiers. The new ZECTIFY_LIVE and ZECTIFY_LOCAL_REVIEW switches coexist with legacy settings. Conflicts and invalid values disable the respective feature.
