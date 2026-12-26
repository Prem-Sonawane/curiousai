// Test only. Replaces Firebase and Chart.js, so nothing leaves the computer.
globalThis.ops = [];
globalThis.docs = { completedSessions: [], sessionRequests: [], admins: [], settings: [], registrationCounts: [], studentReports: [] };
globalThis.listError = null; // set to make every query .get() fail
globalThis.snapshotErrors = {}; // collection name -> error, to make its live queries fail
globalThis.readError = null; // set to make every document read fail
globalThis.writeError = null; // set to make the next document write fail (one-shot when `once`)
globalThis.written = []; // [path, data] for every write, so tests can see what was stored
// Every network request the page makes, apart from the final test result.
globalThis.networkLog = [];
{
  const realFetch = globalThis.fetch;
  globalThis.fetch = (url, ...rest) => { if (url !== "/result") networkLog.push(String(url)); return realFetch(url, ...rest); };
}
globalThis.alert = (m) => ops.push(`alert ${m}`);
globalThis.confirm = (m) => { ops.push(`confirm ${m}`); return true; };

(() => {
  const collection = (name) => {
    // Only "==" filters are used by the page.
    const query = (filters = []) => {
      const rows = () => docs[name].filter((d) => filters.every(([f, v]) => d.data[f] === v));
      const snapshot = () => ({ docs: rows().map((d) => ({ id: d.id, data: () => d.data })) });
      return {
        where: (field, _op, value) => query([...filters, [field, value]]),
        orderBy: () => query(filters),
        limit: () => query(filters),
        get: async () => {
          ops.push(`list ${name} ${filters.map(([f, v]) => `${f}==${v}`).join(" ")}`);
          if (listError) throw listError;
          return snapshot();
        },
        onSnapshot: (next, error) => { if (snapshotErrors[name]) error?.(snapshotErrors[name]); else next(snapshot()); return () => {}; },
      };
    };
    return {
      ...query(),
      add: async () => { ops.push(`add ${name}`); },
      doc: (id) => ({
        set: async (data) => {
          ops.push(`set ${name}/${id}`);
          if (writeError) { const e = writeError; if (e.once) writeError = null; throw e; }
          written.push([`${name}/${id}`, data]);
          if (name === "sessionRequests" || name === "registrationCounts") { docs[name] = docs[name].filter((d) => d.id !== id); docs[name].push({ id, data }); }
          if (name === "settings") { docs.settings = docs.settings.filter((d) => d.id !== id); docs.settings.push({ id, data }); settingWatchers.forEach((f) => f()); }
        },
        update: async (d) => { ops.push(`update ${name}/${id} ${d.status}`); },
        delete: async () => { ops.push(`delete ${name}/${id}`); },
        get: async () => {
          ops.push(`get ${name}/${id}`);
          if (readError) throw readError;
          const found = docs[name]?.find((d) => d.id === id);
          return { exists: !!found, data: () => found?.data };
        },
        // Only settings are watched live here; other documents never change during a test.
        onSnapshot: (next) => {
          if (name !== "settings") return () => {};
          ops.push(`watch ${name}/${id}`);
          const send = () => { const found = docs.settings.find((d) => d.id === id); next({ exists: !!found, data: () => found?.data }); };
          settingWatchers.add(send); send();
          return () => settingWatchers.delete(send);
        },
      }),
    };
  };
  const settingWatchers = new Set();
  const authListeners = [];
  globalThis.switchUser = (user) => { auth.currentUser = user; authListeners.forEach((f) => f(user)); };
  const auth = {
    currentUser: null,
    signInWithPhoneNumber: async () => { ops.push("sendOTP"); return { confirm: async () => ({ user: { uid: "u1" } }) }; },
    // Test accounts: the email is also the uid. Any other password fails.
    signInWithEmailAndPassword: async (email, password) => {
      if (password !== "correct") throw new Error("wrong password");
      switchUser({ uid: email });
    },
    signOut: async () => { ops.push("signOut"); switchUser(null); },
    onAuthStateChanged: (listener) => { authListeners.push(listener); },
  };
  globalThis.firebase = {
    initializeApp() {},
    auth: Object.assign(() => auth, { RecaptchaVerifier: class { clear() {} } }),
    firestore: Object.assign(() => ({
      collection,
      // Like Firestore: writes are queued during the transaction and committed at the end.
      runTransaction: async (fn) => {
        const writes = [];
        const result = await fn({ get: (ref) => ref.get(), set: (ref, data) => { writes.push([ref, data]); } });
        for (const [ref, data] of writes) await ref.set(data);
        return result;
      },
    }), { FieldValue: { serverTimestamp: () => 0 } }),
  };

  globalThis.Chart = class { destroy() {} };

})();
