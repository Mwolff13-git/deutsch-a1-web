const databaseName = 'de-a1.standalone-clock-coordination';
const storeName = 'clock-progress-guard';
const coordinationUnavailable = () => ({ok: false, reason: 'coordination'});

function browserIndexedDB() {
  try { return globalThis.indexedDB; } catch { return undefined; }
}

// Every browser uses the same arbiter. Selecting Web Locks in one tab and
// IndexedDB in another would leave a race because the two do not share locks.
// This database stores no progress data: the overlapping readwrite transactions
// guard the synchronous localStorage read, comparison and write.
export function clockStorageCoordinator(indexedDB = browserIndexedDB()) {
  return operation => new Promise(resolve => {
    let database;
    let settled = false;
    function finish(result) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      try { database?.close(); } catch {}
      resolve(result);
    }
    const denied = () => finish(coordinationUnavailable());
    const timeout = setTimeout(denied, 6000);
    let open;
    try { open = indexedDB?.open(databaseName, 1); } catch { denied(); return; }
    if (!open) { denied(); return; }
    open.onblocked = denied;
    open.onerror = denied;
    open.onupgradeneeded = () => {
      try { open.result.createObjectStore(storeName); } catch {
        try { open.transaction?.abort(); } catch {}
        denied();
      }
    };
    open.onsuccess = () => {
      database = open.result;
      if (settled) { database.close(); return; }
      try {
        const transaction = database.transaction(storeName, 'readwrite');
        transaction.onabort = denied;
        transaction.onerror = denied;
        const latch = transaction.objectStore(storeName).get('exclusive');
        latch.onsuccess = () => {
          if (settled) return;
          // The first operation on a readwrite transaction cannot fire until
          // earlier transactions on the same store have released their slot.
          let result;
          try { result = operation(); } catch { result = {ok: false, reason: 'unavailable'}; }
          finish(result);
        };
      } catch { denied(); }
    };
  });
}
