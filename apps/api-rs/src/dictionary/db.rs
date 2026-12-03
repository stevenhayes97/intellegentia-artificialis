use std::cell::RefCell;
use std::path::PathBuf;

use rusqlite::{Connection, OpenFlags};

/// The bundled Lewis & Short database the TypeScript API ships (`apps/api/lewis_short.db`).
/// `LEWIS_SHORT_DB` overrides the path, for a deploy that copies the file elsewhere.
pub fn database_path() -> PathBuf {
    std::env::var_os("LEWIS_SHORT_DB")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../api/lewis_short.db")))
}

fn open() -> Connection {
    let path = database_path();
    // immutable=1 reads the bundled file without creating -wal/-shm beside it.
    let uri = format!("file:{}?mode=ro&immutable=1", path.display());
    Connection::open_with_flags(
        uri,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .unwrap_or_else(|err| panic!("could not open the dictionary at {}: {err}", path.display()))
}

thread_local! {
    static DB: RefCell<Option<Connection>> = const { RefCell::new(None) };
}

/// Run `f` with this thread's read-only connection, opening it on first use.
pub fn with_db<T>(f: impl FnOnce(&Connection) -> T) -> T {
    DB.with(|cell| {
        let mut slot = cell.borrow_mut();
        let conn = slot.get_or_insert_with(open);
        f(conn)
    })
}
