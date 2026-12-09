# ISABELLA 3D
Experimental regional weather viewer. Zero recurring cost target.

Terrain: TINITALY 1.1 INGV, CC BY 4.0, native 10 m; generate quantized mesh tiles offline, with progressive detail. Imagery: authorized Sentinel-2 or regional orthophotos, retain attribution. Buildings: OSM ODbL, separate derived database, measured heights where available and estimated heights explicitly marked. Radar: integrate IRIDE georeferenced volumes, distinguish observed from reconstructed heights. No paid ion services, no scraping. Current viewer is an ellipsoid-only prototype; no real terrain, imagery, buildings or radar yet. Validate licensing per dataset before ingestion. Keep production repositories unchanged.

## Mandatory radar ingestion contract
IRIDE is the sole upstream radar acquisition system. ISABELLA must consume only existing IRIDE published artifacts, including available volumes, centroids, vectors and timestamps. No direct or fallback requests to DPC or OPERA, no duplicate acquisition workflows. Preserve source attribution and licenses; report stale or missing artifacts rather than independently acquiring radar. Exact artifact paths and schemas must be verified before implementation. Do not modify IRIDE without explicit approval.
