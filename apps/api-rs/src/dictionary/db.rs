use std::cell::RefCell;
use std::path::PathBuf;

use rusqlite::{Connection, OpenFlags};

/// The bundled Lewis & Short database the TypeScript API ships (`apps/api/lewis_short.db`, joined from
/// its committed parts by `npm install` or `npm run db:join`).
/// `LEWIS_SHORT_DB` overrides the path, for a deploy that copies the file elsewhere.
pub fn database_path() -> PathBuf {
    std::env::var_os("LEWIS_SHORT_DB")
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from(concat!(env!("CARGO_MANIFEST_DIR"), "/../api/lewis_short.db")))
}

/// Turns off SQLite's memory statistics, once, before the first connection initializes the
/// library. With them on (the bundled build's default), every allocation takes one process-wide
/// mutex, so threads that each query their own connection wait on one another: the golden check
/// ran slower on four threads than on one.
fn configure_sqlite() {
    static CONFIGURE: std::sync::Once = std::sync::Once::new();
    CONFIGURE.call_once(|| {
        // SAFETY: called before any connection exists (every open goes through here first), and
        // `Once` keeps other threads out until it returns. Past initialization it would only
        // return SQLITE_MISUSE and change nothing.
        unsafe {
            rusqlite::ffi::sqlite3_config(rusqlite::ffi::SQLITE_CONFIG_MEMSTATUS, 0i32);
        }
    });
}

fn open() -> Connection {
    configure_sqlite();
    let path = database_path();
    // immutable=1 reads the bundled file without creating -wal/-shm beside it.
    let uri = format!("file:{}?mode=ro&immutable=1", path.display());
    Connection::open_with_flags(
        uri,
        OpenFlags::SQLITE_OPEN_READ_ONLY | OpenFlags::SQLITE_OPEN_URI | OpenFlags::SQLITE_OPEN_NO_MUTEX,
    )
    .unwrap_or_else(|err| panic!("could not open the dictionary at {} (npm run db:join builds it): {err}", path.display()))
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
