# Release build of the Rust dictionary service.
#
# Build from the repository root, because the service bundles the dictionary from apps/api:
#   docker build -f apps/api-rs/Dockerfile -t api-rs .
#   docker run --rm -p 3001:3000 -e RATE_LIMIT=off api-rs
#
# Runtime variables: PORT (default 3000), WEB_ORIGIN, RATE_LIMIT=off (when only the
# Express API reaches it), LEWIS_SHORT_DB (already set to the copy in this image).

FROM rust:1.97-slim-bookworm AS build
WORKDIR /src/apps/api-rs

# Dependencies first, against stub sources, so code changes do not rebuild them.
COPY apps/api-rs/Cargo.toml apps/api-rs/Cargo.lock ./
RUN mkdir -p src/bin \
 && echo 'fn main() {}' > src/main.rs \
 && echo 'fn main() {}' > src/bin/golden.rs \
 && touch src/lib.rs \
 && cargo build --release --locked --bin api-rs \
 && rm -rf src

COPY apps/api-rs/src ./src
# english_gloss.rs and paradigm_lookup.rs embed these files (shared with the TypeScript API) at compile time.
COPY apps/api/src/dictionary/english-function-words.json apps/api/src/dictionary/usual-namesakes.json ../api/src/dictionary/
# Make sure cargo sees the real sources as newer than the stub build.
RUN touch src/main.rs src/lib.rs && cargo build --release --locked --bin api-rs

# The dictionary is committed in parts (apps/api/db-parts.mjs): join them and check the result.
FROM debian:bookworm-slim AS dictionary
WORKDIR /db
COPY apps/api/lewis_short.db.part* apps/api-rs/lewis_short.db.sha256 ./
RUN cat lewis_short.db.part* > lewis_short.db && sha256sum -c lewis_short.db.sha256

FROM debian:bookworm-slim
RUN useradd --system --no-create-home --uid 10001 api
WORKDIR /app
COPY --from=build /src/apps/api-rs/target/release/api-rs /app/api-rs
COPY --from=dictionary /db/lewis_short.db /app/lewis_short.db
ENV LEWIS_SHORT_DB=/app/lewis_short.db \
    PORT=3000
USER api
EXPOSE 3000
CMD ["/app/api-rs"]
