# AHOJ Image Factory

Private Drive intake → originals → approved categories → optimized WebP → registry → GitHub/asset storage → CI → Render.

| Role | Master target | Aspect ratio | Typical optimized size |
| --- | --- | --- | --- |
| Full-screen background | 1440×3120 or higher | 9:19.5 | 250–700 KB |
| Stage background | 1440×3120 or higher | 9:19.5 | 250–700 KB |
| Vocabulary/exercise | 1024×1024 or higher | 1:1 | 60–150 KB |
| Reading | 1920×1080 or higher | 16:9 | 100–300 KB |

The sizes are targets, not hard compression limits. Never enlarge a low-resolution source and call it native high resolution. Validate actual image decoding, dimensions, aspect ratio, duplicate content hash, rights/approval, and intended content IDs. Keep original files. Do not upload arbitrary inbox images to the public repository. Only publish explicitly approved images with explicit existing target paths; never use Drive's public sharing as a production CDN. Preserve a private mapping of source ID, content SHA-256, target role, optimized dimensions/bytes, approval, and publishing status. Repeated runs must be idempotent. Use cache-busting asset URLs when replacing existing images. Large asset collections should live in object storage, with a versioned manifest; avoid bulk prefetch.

First transfer established for the two owner-approved forest assets; both retain original 857×1536 pixel dimensions (legacy exception). The permanent full-size image pipeline and further asset mappings require verification.
